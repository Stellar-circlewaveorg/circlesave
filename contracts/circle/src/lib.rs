//! CircleSave: rotating savings circles where a member who collects early
//! cannot leave the others unpaid.
//!
//! One contract manages many circles. It has no admin and no upgrade
//! function: nobody, including the organiser, can take the money.
//!
//! The rule that makes it safe: before a pot is paid out, the recipient must
//! have collateral covering every payment they still owe. Any shortfall is
//! held back from the pot as their collateral. See `docs/GUARANTEE.md`.
#![no_std]

mod error;
mod events;
mod storage;
mod types;

#[cfg(test)]
mod test;

pub use error::Error;
pub use types::*;

use soroban_sdk::{
    contract, contractimpl, panic_with_error, token, xdr::ToXdr, Address, Bytes, BytesN, Env, Vec,
};

#[contract]
pub struct CircleContract;

fn require(env: &Env, cond: bool, err: Error) {
    if !cond {
        panic_with_error!(env, err);
    }
}

fn find(circle: &Circle, who: &Address) -> Option<u32> {
    circle
        .members
        .iter()
        .position(|m| m.address == *who)
        .map(|i| i as u32)
}

fn find_member(env: &Env, circle: &Circle, who: &Address) -> (u32, Member) {
    match find(circle, who) {
        Some(i) => (i, circle.members.get_unchecked(i)),
        None => panic_with_error!(env, Error::NotMember),
    }
}

/// Recompute `order` fields and clear confirmations: any change to the
/// membership or order means everyone must agree again.
fn reset_confirmations(circle: &mut Circle) {
    let mut members = circle.members.clone();
    for i in 0..members.len() {
        let mut m = members.get_unchecked(i);
        m.order = i;
        m.status = MemberStatus::Joined;
        members.set(i, m);
    }
    circle.members = members;
}

fn terms_of(env: &Env, circle: &Circle) -> Terms {
    let mut order = Vec::new(env);
    for m in circle.members.iter() {
        order.push_back(m.address);
    }
    Terms {
        circle_id: circle.id,
        token: circle.token.clone(),
        contribution: circle.contribution,
        round_secs: circle.round_secs,
        size: circle.size,
        order,
    }
}

fn hash_terms(env: &Env, circle: &Circle) -> BytesN<32> {
    env.crypto()
        .sha256(&terms_of(env, circle).to_xdr(env))
        .to_bytes()
}

fn is_waiting(m: &Member) -> bool {
    m.status == MemberStatus::Active && m.received_round == 0
}

fn next_deadline(env: &Env, circle: &Circle) -> u64 {
    // Keep the agreed schedule. Only if settlement was more than a whole
    // round late does the next round get a full round from now.
    let scheduled = circle.round_deadline + circle.round_secs;
    let now = env.ledger().timestamp();
    if scheduled > now {
        scheduled
    } else {
        now + circle.round_secs
    }
}

/// Move all collateral to claimable and mark the circle completed.
fn complete(env: &Env, circle: &mut Circle) {
    let mut members = circle.members.clone();
    for i in 0..members.len() {
        let mut m = members.get_unchecked(i);
        m.claimable += m.collateral;
        m.collateral = 0;
        members.set(i, m);
    }
    circle.members = members;
    circle.status = CircleStatus::Completed;
    events::Completed {
        circle_id: circle.id,
        round: circle.round,
    }
    .publish(env);
}

/// Settle the current round. The caller has checked that it is due.
fn settle_round(env: &Env, circle: &mut Circle) {
    let id = circle.id;
    let round = circle.round;
    let c = circle.contribution;
    let n = circle.members.len();
    let mut members = circle.members.clone();

    // Money each member put into this round, so it can be returned if
    // nobody is left to receive.
    let mut round_in: Vec<i128> = Vec::new(env);
    let mut paid: Vec<u32> = Vec::new(env);
    let mut covered: Vec<u32> = Vec::new(env);
    let mut removed: Vec<u32> = Vec::new(env);
    let mut pot: i128 = 0;

    // Steps 1 to 3: collect missing payments from collateral.
    for i in 0..n {
        let mut m = members.get_unchecked(i);
        let mut put_in: i128 = 0;
        if m.status == MemberStatus::Active {
            if m.paid_this_round {
                put_in = c;
                paid.push_back(i);
            } else if m.collateral >= c {
                m.collateral -= c;
                m.total_paid += c;
                put_in = c;
                covered.push_back(i);
                events::Covered {
                    circle_id: id,
                    member: m.address.clone(),
                    round,
                    amount: c,
                }
                .publish(env);
            } else if m.received_round == 0 {
                put_in = m.collateral;
                m.collateral = 0;
                m.status = MemberStatus::Removed;
                removed.push_back(i);
                events::Removed {
                    circle_id: id,
                    member: m.address.clone(),
                    round,
                    forfeited: put_in,
                }
                .publish(env);
            } else {
                // A member who has received always has collateral for every
                // payment still owed (step 6 guarantees it).
                panic_with_error!(env, Error::InvariantBroken);
            }
        }
        m.paid_this_round = false;
        pot += put_in;
        round_in.push_back(put_in);
        members.set(i, m);
    }

    // Step 4: the recipient is the next active member who has not received.
    let mut recipient: Option<u32> = None;
    for i in 0..n {
        if is_waiting(&members.get_unchecked(i)) {
            recipient = Some(i);
            break;
        }
    }

    let Some(r) = recipient else {
        // Nobody left to receive: give everything back to where it came from.
        for i in 0..n {
            let amount = round_in.get_unchecked(i);
            if amount > 0 {
                let mut m = members.get_unchecked(i);
                if m.status == MemberStatus::Active {
                    m.total_paid -= c;
                }
                m.claimable += amount;
                members.set(i, m);
            }
        }
        circle.members = members;
        events::Refunded {
            circle_id: id,
            round,
        }
        .publish(env);
        storage::push_history(
            env,
            id,
            RoundRecord {
                round,
                settled_at: env.ledger().timestamp(),
                paid,
                covered,
                removed,
                recipient: None,
                pot,
                held_back: 0,
                payout: 0,
                delivered: true,
            },
        );
        complete(env, circle);
        return;
    };

    // Steps 5 and 6: hold back what the recipient still owes beyond their collateral.
    let mut waiting_after: i128 = 0;
    for i in 0..n {
        if i != r && is_waiting(&members.get_unchecked(i)) {
            waiting_after += 1;
        }
    }
    let mut rec = members.get_unchecked(r);
    let still_owed = c * waiting_after;
    let mut held_back = still_owed - rec.collateral;
    if held_back < 0 {
        held_back = 0;
    }
    if held_back > pot {
        panic_with_error!(env, Error::InvariantBroken);
    }
    let payout = pot - held_back;
    rec.collateral += held_back;
    rec.received_round = round;
    rec.total_received += payout;

    if held_back > 0 {
        events::HeldBack {
            circle_id: id,
            member: rec.address.clone(),
            round,
            amount: held_back,
        }
        .publish(env);
    }

    // Step 7: pay out; a failed transfer becomes claimable and never blocks the group.
    let mut delivered = true;
    if payout > 0 {
        let tok = token::TokenClient::new(env, &circle.token);
        let ok = matches!(
            tok.try_transfer(&env.current_contract_address(), &rec.address, &payout),
            Ok(Ok(()))
        );
        if !ok {
            delivered = false;
            rec.claimable += payout;
        }
    }
    events::PaidOut {
        circle_id: id,
        member: rec.address.clone(),
        round,
        amount: payout,
        delivered,
    }
    .publish(env);
    members.set(r, rec);
    circle.members = members;

    storage::push_history(
        env,
        id,
        RoundRecord {
            round,
            settled_at: env.ledger().timestamp(),
            paid,
            covered,
            removed,
            recipient: Some(r),
            pot,
            held_back,
            payout,
            delivered,
        },
    );

    // Step 8: finish, or start the next round.
    let anyone_waiting = circle.members.iter().any(|m| is_waiting(&m));
    if anyone_waiting {
        circle.round_deadline = next_deadline(env, circle);
        circle.round += 1;
    } else {
        complete(env, circle);
    }
}

fn all_paid(circle: &Circle) -> bool {
    circle
        .members
        .iter()
        .all(|m| m.status != MemberStatus::Active || m.paid_this_round)
}

#[contractimpl]
impl CircleContract {
    /// Create a circle. The organiser joins first, without collateral.
    pub fn create(
        env: Env,
        organizer: Address,
        token: Address,
        contribution: i128,
        round_secs: u64,
        size: u32,
        invite_hash: BytesN<32>,
    ) -> u64 {
        organizer.require_auth();
        require(
            &env,
            (types::MIN_SIZE..=types::MAX_SIZE).contains(&size),
            Error::InvalidSize,
        );
        require(
            &env,
            (types::MIN_ROUND_SECS..=types::MAX_ROUND_SECS).contains(&round_secs),
            Error::InvalidRoundLength,
        );
        require(
            &env,
            contribution > 0 && contribution <= types::MAX_AMOUNT,
            Error::InvalidAmount,
        );
        storage::extend_instance(&env);
        let id = storage::next_id(&env);
        let mut members = Vec::new(&env);
        members.push_back(Member {
            address: organizer.clone(),
            order: 0,
            status: MemberStatus::Joined,
            collateral: 0,
            paid_this_round: false,
            total_paid: 0,
            total_received: 0,
            received_round: 0,
            claimable: 0,
        });
        let circle = Circle {
            id,
            organizer: organizer.clone(),
            token: token.clone(),
            contribution,
            round_secs,
            size,
            status: CircleStatus::Forming,
            invite_hash,
            members,
            round: 0,
            round_deadline: 0,
        };
        storage::save_circle(&env, &circle);
        storage::add_member_circle(&env, &organizer, id);
        events::Created {
            circle_id: id,
            organizer,
            token,
            contribution,
            round_secs,
            size,
        }
        .publish(&env);
        id
    }

    /// Join a forming circle with the invite secret and optional collateral.
    pub fn join(env: Env, member: Address, circle_id: u64, invite_secret: Bytes, collateral: i128) {
        member.require_auth();
        storage::extend_instance(&env);
        let mut circle = storage::load_circle(&env, circle_id);
        require(
            &env,
            circle.status == CircleStatus::Forming,
            Error::NotForming,
        );
        require(
            &env,
            env.crypto().sha256(&invite_secret).to_bytes() == circle.invite_hash,
            Error::WrongSecret,
        );
        require(&env, find(&circle, &member).is_none(), Error::AlreadyMember);
        require(&env, circle.members.len() < circle.size, Error::CircleFull);
        require(
            &env,
            (0..=types::MAX_AMOUNT).contains(&collateral),
            Error::InvalidAmount,
        );
        if collateral > 0 {
            token::TokenClient::new(&env, &circle.token).transfer(
                &member,
                env.current_contract_address(),
                &collateral,
            );
        }
        circle.members.push_back(Member {
            address: member.clone(),
            order: 0,
            status: MemberStatus::Joined,
            collateral,
            paid_this_round: false,
            total_paid: 0,
            total_received: 0,
            received_round: 0,
            claimable: 0,
        });
        reset_confirmations(&mut circle);
        storage::save_circle(&env, &circle);
        storage::add_member_circle(&env, &member, circle_id);
        events::Joined {
            circle_id,
            member,
            collateral,
        }
        .publish(&env);
    }

    /// Leave a forming circle. Collateral is returned.
    pub fn leave(env: Env, member: Address, circle_id: u64) {
        member.require_auth();
        storage::extend_instance(&env);
        let mut circle = storage::load_circle(&env, circle_id);
        require(
            &env,
            circle.status == CircleStatus::Forming,
            Error::NotForming,
        );
        require(
            &env,
            member != circle.organizer,
            Error::OrganizerCannotLeave,
        );
        let (i, m) = find_member(&env, &circle, &member);
        circle.members.remove(i);
        reset_confirmations(&mut circle);
        storage::save_circle(&env, &circle);
        if m.collateral > 0 {
            token::TokenClient::new(&env, &circle.token).transfer(
                &env.current_contract_address(),
                &member,
                &m.collateral,
            );
        }
        events::Left {
            circle_id,
            member,
            returned: m.collateral,
        }
        .publish(&env);
    }

    /// Set the payout order. Every member must be listed exactly once.
    /// Clears all confirmations.
    pub fn set_order(env: Env, circle_id: u64, addresses: Vec<Address>) {
        storage::extend_instance(&env);
        let mut circle = storage::load_circle(&env, circle_id);
        circle.organizer.require_auth();
        require(
            &env,
            circle.status == CircleStatus::Forming,
            Error::NotForming,
        );
        require(
            &env,
            addresses.len() == circle.members.len(),
            Error::BadOrder,
        );
        let mut reordered: Vec<Member> = Vec::new(&env);
        for a in addresses.iter() {
            let Some(i) = find(&circle, &a) else {
                panic_with_error!(&env, Error::BadOrder);
            };
            // Reject duplicates.
            require(
                &env,
                !reordered.iter().any(|m| m.address == a),
                Error::BadOrder,
            );
            reordered.push_back(circle.members.get_unchecked(i));
        }
        circle.members = reordered;
        reset_confirmations(&mut circle);
        storage::save_circle(&env, &circle);
        events::OrderSet { circle_id }.publish(&env);
    }

    /// Agree to the exact terms: token, amount, round length, size and order.
    /// Only possible once the circle is full.
    pub fn confirm(env: Env, member: Address, circle_id: u64, terms_hash: BytesN<32>) {
        member.require_auth();
        storage::extend_instance(&env);
        let mut circle = storage::load_circle(&env, circle_id);
        require(
            &env,
            circle.status == CircleStatus::Forming,
            Error::NotForming,
        );
        require(&env, circle.members.len() == circle.size, Error::NotFull);
        require(
            &env,
            terms_hash == hash_terms(&env, &circle),
            Error::TermsMismatch,
        );
        let (i, mut m) = find_member(&env, &circle, &member);
        m.status = MemberStatus::Active;
        circle.members.set(i, m);
        storage::save_circle(&env, &circle);
        events::Confirmed { circle_id, member }.publish(&env);
    }

    /// Start the circle once it is full and everyone has confirmed. Anyone can call it.
    pub fn start(env: Env, circle_id: u64) {
        storage::extend_instance(&env);
        let mut circle = storage::load_circle(&env, circle_id);
        require(
            &env,
            circle.status == CircleStatus::Forming,
            Error::NotForming,
        );
        require(&env, circle.members.len() == circle.size, Error::NotFull);
        require(
            &env,
            circle
                .members
                .iter()
                .all(|m| m.status == MemberStatus::Active),
            Error::NotAllConfirmed,
        );
        circle.status = CircleStatus::Active;
        circle.round = 1;
        circle.round_deadline = env.ledger().timestamp() + circle.round_secs;
        storage::save_circle(&env, &circle);
        events::Started {
            circle_id,
            round_deadline: circle.round_deadline,
        }
        .publish(&env);
    }

    /// Pay this round's contribution. If this is the last payment of the
    /// round, the round settles in the same call.
    pub fn contribute(env: Env, member: Address, circle_id: u64) {
        member.require_auth();
        storage::extend_instance(&env);
        let mut circle = storage::load_circle(&env, circle_id);
        require(
            &env,
            circle.status == CircleStatus::Active,
            Error::NotActive,
        );
        require(
            &env,
            env.ledger().timestamp() <= circle.round_deadline,
            Error::DeadlinePassed,
        );
        let (i, mut m) = find_member(&env, &circle, &member);
        require(&env, m.status == MemberStatus::Active, Error::MemberRemoved);
        require(&env, !m.paid_this_round, Error::AlreadyPaid);
        token::TokenClient::new(&env, &circle.token).transfer(
            &member,
            env.current_contract_address(),
            &circle.contribution,
        );
        m.paid_this_round = true;
        m.total_paid += circle.contribution;
        circle.members.set(i, m);
        events::Contributed {
            circle_id,
            member,
            round: circle.round,
            amount: circle.contribution,
        }
        .publish(&env);
        if all_paid(&circle) {
            settle_round(&env, &mut circle);
        }
        storage::save_circle(&env, &circle);
    }

    /// Settle the current round: when everyone has paid, or after the deadline.
    /// Anyone can call it.
    pub fn settle(env: Env, circle_id: u64) {
        storage::extend_instance(&env);
        let mut circle = storage::load_circle(&env, circle_id);
        require(
            &env,
            circle.status == CircleStatus::Active,
            Error::NotActive,
        );
        require(
            &env,
            all_paid(&circle) || env.ledger().timestamp() > circle.round_deadline,
            Error::NotDue,
        );
        settle_round(&env, &mut circle);
        storage::save_circle(&env, &circle);
    }

    /// Add collateral while the circle is forming or active. More collateral
    /// means less of your pot is held back.
    pub fn add_collateral(env: Env, member: Address, circle_id: u64, amount: i128) {
        member.require_auth();
        storage::extend_instance(&env);
        let mut circle = storage::load_circle(&env, circle_id);
        require(
            &env,
            circle.status == CircleStatus::Forming || circle.status == CircleStatus::Active,
            Error::CircleClosed,
        );
        require(
            &env,
            amount > 0 && amount <= types::MAX_AMOUNT,
            Error::InvalidAmount,
        );
        let (i, mut m) = find_member(&env, &circle, &member);
        require(
            &env,
            m.status != MemberStatus::Removed,
            Error::MemberRemoved,
        );
        token::TokenClient::new(&env, &circle.token).transfer(
            &member,
            env.current_contract_address(),
            &amount,
        );
        m.collateral += amount;
        circle.members.set(i, m);
        storage::save_circle(&env, &circle);
        events::CollateralAdded {
            circle_id,
            member,
            amount,
        }
        .publish(&env);
    }

    /// Take out everything claimable: collateral after completion or
    /// cancellation, a refund, or a payout that could not be delivered.
    pub fn claim(env: Env, member: Address, circle_id: u64) -> i128 {
        member.require_auth();
        storage::extend_instance(&env);
        let mut circle = storage::load_circle(&env, circle_id);
        let (i, mut m) = find_member(&env, &circle, &member);
        let amount = m.claimable;
        require(&env, amount > 0, Error::NothingToClaim);
        m.claimable = 0;
        circle.members.set(i, m);
        storage::save_circle(&env, &circle);
        token::TokenClient::new(&env, &circle.token).transfer(
            &env.current_contract_address(),
            &member,
            &amount,
        );
        events::Claimed {
            circle_id,
            member,
            amount,
        }
        .publish(&env);
        amount
    }

    /// Cancel a forming circle. All collateral becomes claimable.
    pub fn cancel(env: Env, circle_id: u64) {
        storage::extend_instance(&env);
        let mut circle = storage::load_circle(&env, circle_id);
        circle.organizer.require_auth();
        require(
            &env,
            circle.status == CircleStatus::Forming,
            Error::NotForming,
        );
        let mut members = circle.members.clone();
        for i in 0..members.len() {
            let mut m = members.get_unchecked(i);
            m.claimable += m.collateral;
            m.collateral = 0;
            members.set(i, m);
        }
        circle.members = members;
        circle.status = CircleStatus::Cancelled;
        storage::save_circle(&env, &circle);
        events::Cancelled { circle_id }.publish(&env);
    }

    // ----- Reads -----

    pub fn get_circle(env: Env, circle_id: u64) -> Circle {
        storage::load_circle(&env, circle_id)
    }

    pub fn get_members(env: Env, circle_id: u64) -> Vec<Member> {
        storage::load_circle(&env, circle_id).members
    }

    /// Settled rounds, oldest first.
    pub fn get_history(env: Env, circle_id: u64) -> Vec<RoundRecord> {
        storage::load_history(&env, circle_id)
    }

    /// Circles this address has created or joined.
    pub fn get_member_circles(env: Env, member: Address) -> Vec<u64> {
        storage::member_circles(&env, &member)
    }

    /// Number of circles ever created.
    pub fn circle_count(env: Env) -> u64 {
        storage::circle_count(&env)
    }

    /// The hash members must pass to `confirm`.
    pub fn terms_hash(env: Env, circle_id: u64) -> BytesN<32> {
        hash_terms(&env, &storage::load_circle(&env, circle_id))
    }

    /// What `member` would receive at their turn if every remaining member
    /// pays every round from now on, using their current collateral.
    pub fn quote_payout(env: Env, circle_id: u64, member: Address) -> PayoutQuote {
        let circle = storage::load_circle(&env, circle_id);
        let (i, m) = find_member(&env, &circle, &member);
        let in_line = |x: &Member| match circle.status {
            CircleStatus::Forming => true,
            _ => is_waiting(x),
        };
        let none = PayoutQuote {
            round: 0,
            pot: 0,
            held_back: 0,
            payout: 0,
            still_owed: 0,
        };
        if !in_line(&m)
            || circle.status == CircleStatus::Completed
            || circle.status == CircleStatus::Cancelled
        {
            return none;
        }
        let mut ahead: u32 = 0;
        let mut behind: i128 = 0;
        let mut paying: i128 = 0;
        for (j, x) in circle.members.iter().enumerate() {
            let j = j as u32;
            let counts = match circle.status {
                CircleStatus::Forming => true,
                _ => x.status == MemberStatus::Active,
            };
            if counts {
                paying += 1;
            }
            if in_line(&x) {
                if j < i {
                    ahead += 1;
                } else if j > i {
                    behind += 1;
                }
            }
        }
        if circle.status == CircleStatus::Forming {
            // Quote against the full group, as it will be when it starts.
            paying = circle.size as i128;
            behind = (circle.size - 1 - i) as i128;
        }
        let c = circle.contribution;
        let pot = c * paying;
        let still_owed = c * behind;
        let mut held_back = still_owed - m.collateral;
        if held_back < 0 {
            held_back = 0;
        }
        let first = if circle.round == 0 { 1 } else { circle.round };
        PayoutQuote {
            round: first + ahead,
            pot,
            held_back,
            payout: pot - held_back,
            still_owed,
        }
    }
}
