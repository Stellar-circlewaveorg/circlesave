//! The guarantee test: thousands of random circles.
//!
//! For every circle it checks, after every single call, that the contract
//! holds exactly what it owes; and at the end, after all claims, that
//!
//! * every member who made every payment received at least what they paid in,
//! * more strongly, every member who was never removed did too
//!   (payments covered from their own collateral included),
//! * a removed member never lost more than they deposited,
//! * no money was created or destroyed.
//!
//! The run is split into 8 shards that cargo runs in parallel, 250 circles
//! each by default (2,000 in total). Set `GUARANTEE_CIRCLES` (per shard) and
//! `GUARANTEE_SEED` to run more or different circles.

use super::*;
use crate::{Error, MemberStatus};
use soroban_sdk::testutils::Address as _;
use std::vec::Vec as StdVec;

struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        // xorshift64*
        let mut x = self.0;
        x ^= x >> 12;
        x ^= x << 25;
        x ^= x >> 27;
        self.0 = x;
        x.wrapping_mul(0x2545_F491_4F6C_DD1D)
    }
    fn below(&mut self, n: u64) -> u64 {
        self.next() % n
    }
    fn range(&mut self, lo: u64, hi: u64) -> u64 {
        lo + self.below(hi - lo + 1)
    }
    fn chance(&mut self, percent: u64) -> bool {
        self.below(100) < percent
    }
}

#[derive(Clone, Copy, Debug)]
enum Behaviour {
    /// Always pays.
    Reliable,
    /// Pays with this percentage chance each round.
    Flaky(u64),
    /// Pays until this round, then never again.
    Quits(u32),
}

#[derive(Default, Debug)]
struct Stats {
    circles: u64,
    rounds: u64,
    members: u64,
    covered: u64,
    removed: u64,
    held_back_rounds: u64,
    refunded_rounds: u64,
    failed_payouts: u64,
    early_settles: u64,
    late_settles: u64,
    honest_members: u64,
    max_size: u32,
}

fn env_u64(name: &str, default: u64) -> u64 {
    std::env::var(name)
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(default)
}

fn owed_by(s: &Setup, id: u64) -> i128 {
    let c = s.client.get_circle(&id);
    let mut owed = 0;
    for m in c.members.iter() {
        owed += m.collateral + m.claimable;
        if m.paid_this_round {
            owed += c.contribution;
        }
    }
    owed
}

struct Sim<'a> {
    s: &'a Setup<'a>,
    rng: Rng,
    stats: Stats,
}

/// The accounting rule, checked after every call: the contract holds what
/// earlier circles still owe plus what this circle owes, to the stroop.
fn books(s: &Setup, id: u64, prior: i128) {
    assert_eq!(
        s.balance(&s.contract),
        prior + owed_by(s, id),
        "accounting rule broken in circle {id}"
    );
}

impl<'a> Sim<'a> {
    fn run_circle(&mut self) -> (u64, StdVec<Address>, StdVec<i128>) {
        let s = self.s;
        let rng = &mut self.rng;
        let size = match rng.below(10) {
            0..=4 => rng.range(2, 6),
            5..=7 => rng.range(7, 12),
            _ => rng.range(13, 20),
        } as u32;
        // Odd amounts catch rounding mistakes.
        let c: i128 = (rng.range(1, 500) as i128) * UNIT / 10 + rng.below(UNIT as u64) as i128;
        let round_secs = rng.range(HOUR, 30 * DAY);
        let prior = s.balance(&s.contract);

        let mut behaviours = StdVec::new();
        let mut collateral = StdVec::new();
        for _ in 0..size {
            behaviours.push(match rng.below(100) {
                0..=54 => Behaviour::Reliable,
                55..=79 => Behaviour::Flaky(rng.range(50, 95)),
                _ => Behaviour::Quits(rng.range(1, size as u64) as u32),
            });
            collateral.push(match rng.below(10) {
                0..=3 => 0,
                4..=7 => (rng.below((size as u64) * 100) as i128) * c / 100,
                _ => c * (size as i128 - 1),
            });
        }
        let funds = c * (size as i128) * 3;
        let mut members = StdVec::new();
        let mut start_balance = StdVec::new();
        let org = s.funded(funds + collateral[0]);
        start_balance.push(funds + collateral[0]);
        let id = s.client.create(
            &org,
            &s.token.address,
            &c,
            &round_secs,
            &size,
            &invite_hash(&s.env),
        );
        members.push(org);
        if collateral[0] > 0 {
            s.client.add_collateral(&members[0], &id, &collateral[0]);
        }
        for col in collateral.iter().skip(1) {
            let m = s.funded(funds + col);
            start_balance.push(funds + col);
            s.client.join(&m, &id, &secret(&s.env), col);
            members.push(m);
            books(s, id, prior);
        }
        // Sometimes reorder; behaviours follow the member, not the slot.
        if rng.chance(50) {
            let mut idx: StdVec<usize> = (0..size as usize).collect();
            for i in (1..idx.len()).rev() {
                let j = rng.below(i as u64 + 1) as usize;
                idx.swap(i, j);
            }
            let ordered: StdVec<Address> = idx.iter().map(|&i| members[i].clone()).collect();
            s.client.set_order(&id, &addrs(&s.env, &ordered));
            members = ordered;
            behaviours = idx.iter().map(|&i| behaviours[i]).collect();
            start_balance = idx.iter().map(|&i| start_balance[i]).collect();
        }
        s.confirm_all(id, &members);
        s.client.start(&id);

        let mut honest = std::vec![true; size as usize];
        let mut guard = 0;
        loop {
            guard += 1;
            assert!(
                guard <= size + 1,
                "a circle cannot run more rounds than members"
            );
            let circle = s.client.get_circle(&id);
            if circle.status != CircleStatus::Active {
                break;
            }
            let round = circle.round;
            self.stats.rounds += 1;

            // Who pays this round. The last payer settles the round in the same call.
            let mut payers = StdVec::new();
            for i in 0..size as usize {
                if circle.members.get(i as u32).unwrap().status != MemberStatus::Active {
                    continue;
                }
                let pays = match behaviours[i] {
                    Behaviour::Reliable => true,
                    Behaviour::Flaky(p) => rng.chance(p),
                    Behaviour::Quits(r) => round <= r,
                };
                if pays {
                    payers.push(i);
                } else {
                    honest[i] = false;
                }
            }
            // Sometimes a member adds collateral mid-circle.
            if rng.chance(5) {
                let i = rng.below(size as u64) as usize;
                if circle.members.get(i as u32).unwrap().status == MemberStatus::Active {
                    let amt = (rng.range(1, 300) as i128) * c / 100;
                    s.sac.mint(&members[i], &amt);
                    start_balance[i] += amt;
                    s.client.add_collateral(&members[i], &id, &amt);
                    books(s, id, prior);
                }
            }
            // Sometimes the would-be recipient cannot receive (frozen account),
            // frozen only after they have paid so their record stays honest.
            let frozen = if rng.chance(8) {
                circle
                    .members
                    .iter()
                    .position(|m| m.status == MemberStatus::Active && m.received_round == 0)
            } else {
                None
            };
            // Pay in random order.
            for k in (1..payers.len()).rev() {
                let j = rng.below(k as u64 + 1) as usize;
                payers.swap(k, j);
            }
            let last = payers.len();
            // The frozen member must not be the one making the final payment.
            let frozen = frozen.filter(|f| payers.last() != Some(f));
            for (n, &i) in payers.iter().enumerate() {
                if n + 1 == last {
                    if let Some(f) = frozen {
                        s.sac.set_authorized(&members[f], &false);
                    }
                }
                s.client.contribute(&members[i], &id);
                books(s, id, prior);
            }
            let after = s.client.get_circle(&id);
            if after.status == CircleStatus::Active && after.round == round {
                // Not everyone paid: settling early must be refused.
                if rng.chance(30) {
                    assert_eq!(s.client.try_settle(&id), Err(Ok(code(Error::NotDue))));
                }
                if let Some(f) = frozen {
                    s.sac.set_authorized(&members[f], &false);
                }
                let late = if rng.chance(10) {
                    self.stats.late_settles += 1;
                    after.round_secs + rng.below(after.round_secs)
                } else {
                    1 + rng.below(600)
                };
                s.advance(after.round_deadline - s.now() + late);
                s.client.settle(&id);
                books(s, id, prior);
            } else {
                self.stats.early_settles += 1;
            }
            if let Some(f) = frozen {
                s.sac.set_authorized(&members[f], &true);
            }
            // A second settle of the same round is always refused.
            if rng.chance(20) {
                let now = s.client.get_circle(&id);
                if now.status == CircleStatus::Active {
                    assert_eq!(s.client.try_settle(&id), Err(Ok(code(Error::NotDue))));
                }
            }
            let rec = s.client.get_history(&id).last().unwrap();
            assert_eq!(rec.round, round);
            self.stats.covered += rec.covered.len() as u64;
            self.stats.removed += rec.removed.len() as u64;
            if rec.held_back > 0 {
                self.stats.held_back_rounds += 1;
            }
            if rec.recipient.is_none() {
                self.stats.refunded_rounds += 1;
            }
            if !rec.delivered {
                self.stats.failed_payouts += 1;
            }
        }

        let circle = s.client.get_circle(&id);
        assert_eq!(circle.status, CircleStatus::Completed);
        for m in circle.members.iter() {
            assert_eq!(m.collateral, 0, "all collateral is claimable at the end");
            assert!(!m.paid_this_round);
        }
        for (i, m) in members.iter().enumerate() {
            let mem = circle.members.get(i as u32).unwrap();
            assert_eq!(&mem.address, m);
            if mem.status == MemberStatus::Active {
                assert!(
                    mem.received_round > 0,
                    "every remaining member received a pot"
                );
            }
            if honest[i] {
                assert_eq!(mem.status, MemberStatus::Active, "a payer is never removed");
                self.stats.honest_members += 1;
            }
        }
        self.stats.circles += 1;
        self.stats.members += size as u64;
        self.stats.max_size = self.stats.max_size.max(size);
        (id, members, start_balance)
    }

    fn finish_circle(&mut self, id: u64, members: &[Address], start_balance: &[i128]) {
        let s = self.s;
        for m in members {
            let c = s.client.get_circle(&id);
            if c.members.iter().any(|x| x.address == *m && x.claimable > 0) {
                s.client.claim(m, &id);
            }
        }
        let c = s.client.get_circle(&id);
        let mut total_net: i128 = 0;
        for (i, m) in members.iter().enumerate() {
            let mem = c.members.get(i as u32).unwrap();
            assert_eq!(mem.claimable, 0);
            let net = s.balance(m) - start_balance[i];
            total_net += net;
            if mem.status == MemberStatus::Active {
                assert!(
                    net >= 0,
                    "member {i} of circle {id} stayed in but lost {} stroops",
                    -net
                );
            } else {
                assert!(
                    net >= -start_balance[i],
                    "removed member lost more than deposited"
                );
            }
        }
        assert_eq!(total_net, 0, "money is neither created nor destroyed");
    }
}

fn guarantee_shard(shard: u64) {
    let circles = env_u64("GUARANTEE_CIRCLES", 250);
    let seed = env_u64("GUARANTEE_SEED", 0x00C1_2C1E_5A7E) ^ (shard << 48);
    let batch = 25;
    let mut total = Stats::default();
    let mut done = 0;
    let mut b = 0u64;
    while done < circles {
        let s = Setup::new();
        let mut sim = Sim {
            s: &s,
            rng: Rng(seed ^ (b.wrapping_mul(0x9E37_79B9_7F4A_7C15) | 1)),
            stats: Stats::default(),
        };
        // Several circles share one contract; some claims wait until the end
        // of the batch so balances from different circles mix.
        let mut deferred = StdVec::new();
        for _ in 0..batch.min(circles - done) {
            let (id, members, start) = sim.run_circle();
            if sim.rng.chance(30) {
                deferred.push((id, members, start));
            } else {
                sim.finish_circle(id, &members, &start);
            }
            s.assert_books_balance();
            done += 1;
        }
        for (id, members, start) in deferred {
            sim.finish_circle(id, &members, &start);
        }
        s.assert_books_balance();
        assert_eq!(s.balance(&s.contract), 0, "nothing is left behind");
        let st = sim.stats;
        total.circles += st.circles;
        total.rounds += st.rounds;
        total.members += st.members;
        total.covered += st.covered;
        total.removed += st.removed;
        total.held_back_rounds += st.held_back_rounds;
        total.refunded_rounds += st.refunded_rounds;
        total.failed_payouts += st.failed_payouts;
        total.early_settles += st.early_settles;
        total.late_settles += st.late_settles;
        total.honest_members += st.honest_members;
        total.max_size = total.max_size.max(st.max_size);
        b += 1;
    }
    std::println!("guarantee shard {shard}: {total:#?}");
    // Each shard must actually exercise every path.
    assert!(total.covered > 0);
    assert!(total.removed > 0);
    assert!(total.held_back_rounds > 0);
    assert!(total.refunded_rounds > 0);
    assert!(total.failed_payouts > 0);
    assert!(total.early_settles > 0);
    assert!(total.late_settles > 0);
    assert_eq!(total.max_size, 20);
}

macro_rules! shards {
    ($($name:ident = $n:expr),* $(,)?) => {
        $(
            #[test]
            fn $name() {
                guarantee_shard($n);
            }
        )*
    };
}

shards!(
    guarantee_shard_0 = 0,
    guarantee_shard_1 = 1,
    guarantee_shard_2 = 2,
    guarantee_shard_3 = 3,
    guarantee_shard_4 = 4,
    guarantee_shard_5 = 5,
    guarantee_shard_6 = 6,
    guarantee_shard_7 = 7,
);

#[test]
fn a_stranger_cannot_take_anything() {
    let s = Setup::new();
    let (id, m) = s.active(&[C, C, C], 100 * C);
    s.round_with_missing(id, &m, &[]);
    let thief = Address::generate(&s.env);
    assert_eq!(
        s.client.try_claim(&thief, &id),
        Err(Ok(code(Error::NotMember)))
    );
    assert_eq!(
        s.client.try_contribute(&thief, &id),
        Err(Ok(code(Error::NotMember)))
    );
    assert_eq!(s.balance(&thief), 0);
}
