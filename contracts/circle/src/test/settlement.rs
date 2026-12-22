use super::*;
use crate::{Error, MemberStatus};
use soroban_sdk::testutils::Address as _;

const FUNDS: i128 = 1_000 * UNIT;

/// Net result for a member after all claims: positive means they got back more than they put in.
fn net(s: &Setup, who: &Address, start: i128) -> i128 {
    s.balance(who) - start
}

fn claim_all(s: &Setup, id: u64, members: &[Address]) {
    for m in members {
        if s.client
            .get_circle(&id)
            .members
            .iter()
            .any(|x| x.address == *m && x.claimable > 0)
        {
            s.client.claim(m, &id);
        }
    }
}

#[test]
fn everyone_pays_early_and_rounds_settle_immediately() {
    let s = Setup::new();
    let (id, m) = s.active(&[0, 0, 0], FUNDS);
    let start_deadline = s.client.get_circle(&id).round_deadline;
    for round in 1..=3u32 {
        let c = s.client.get_circle(&id);
        assert_eq!(c.round, round);
        assert_eq!(c.round_deadline, start_deadline + HOUR * (round as u64 - 1));
        for a in &m {
            s.client.contribute(a, &id);
            s.assert_books_balance();
        }
    }
    let c = s.client.get_circle(&id);
    assert_eq!(c.status, CircleStatus::Completed);
    let h = s.client.get_history(&id);
    assert_eq!(h.len(), 3);
    // First recipient had two payments still owed and no collateral: 2C held back.
    let r1 = h.get(0).unwrap();
    assert_eq!(
        (r1.recipient, r1.pot, r1.held_back, r1.payout),
        (Some(0), 3 * C, 2 * C, C)
    );
    let r2 = h.get(1).unwrap();
    assert_eq!((r2.recipient, r2.held_back, r2.payout), (Some(1), C, 2 * C));
    let r3 = h.get(2).unwrap();
    assert_eq!((r3.recipient, r3.held_back, r3.payout), (Some(2), 0, 3 * C));
    assert_eq!(r3.paid.len(), 3);
    claim_all(&s, id, &m);
    for a in &m {
        assert_eq!(net(&s, a, FUNDS), 0);
    }
    assert_eq!(s.balance(&s.contract), 0);
}

#[test]
fn contribution_needs_the_member_signature() {
    let s = Setup::new();
    let (id, m) = s.active(&[0, 0, 0], FUNDS);
    s.client.contribute(&m[1], &id);
    let auths = s.env.auths();
    assert_eq!(auths[0].0, m[1]);
}

#[test]
fn first_recipient_stops_paying_and_is_covered_by_what_was_held() {
    let s = Setup::new();
    let (id, m) = s.active(&[0, 0, 0, 0], FUNDS);
    s.round_with_missing(id, &m, &[]);
    let first = s.member(id, 0);
    assert_eq!(first.received_round, 1);
    assert_eq!(first.collateral, 3 * C);
    assert_eq!(net(&s, &m[0], FUNDS), 0, "paid C, received C, 3C held");
    for round in 2..=4 {
        s.round_with_missing(id, &m, &[0]);
        s.assert_books_balance();
        let r = s.client.get_history(&id).get(round - 1).unwrap();
        assert_eq!(r.covered, addrs_u32(&s.env, &[0]));
        assert_eq!(r.pot, 4 * C, "the group still gets a full pot");
    }
    let c = s.client.get_circle(&id);
    assert_eq!(c.status, CircleStatus::Completed);
    assert_eq!(c.members.get(0).unwrap().status, MemberStatus::Active);
    claim_all(&s, id, &m);
    for a in &m {
        assert_eq!(net(&s, a, FUNDS), 0, "nobody loses");
    }
    assert_eq!(s.balance(&s.contract), 0);
}

fn addrs_u32(env: &Env, v: &[u32]) -> Vec<u32> {
    let mut out = Vec::new(env);
    for x in v {
        out.push_back(*x);
    }
    out
}

#[test]
fn member_removed_before_their_turn_loses_what_they_paid() {
    let s = Setup::new();
    let half = C / 2;
    let (id, m) = s.active(&[0, 0, half, 0], FUNDS);
    s.round_with_missing(id, &m, &[]);
    s.round_with_missing(id, &m, &[2]);
    let removed = s.member(id, 2);
    assert_eq!(removed.status, MemberStatus::Removed);
    assert_eq!(removed.collateral, 0);
    let r2 = s.client.get_history(&id).get(1).unwrap();
    assert_eq!(r2.removed, addrs_u32(&s.env, &[2]));
    assert_eq!(r2.pot, 3 * C + half);
    assert_eq!(r2.held_back, C);
    assert_eq!(r2.payout, 2 * C + half);
    assert_eq!(
        s.client.try_contribute(&m[2], &id),
        Err(Ok(code(Error::MemberRemoved)))
    );
    assert_eq!(
        s.client.try_add_collateral(&m[2], &id, &C),
        Err(Ok(code(Error::MemberRemoved)))
    );
    // Removed member's turn is skipped: one round shorter.
    s.round_with_missing(id, &m, &[]);
    let c = s.client.get_circle(&id);
    assert_eq!(c.status, CircleStatus::Completed);
    assert_eq!(c.round, 3);
    assert_eq!(c.members.get(3).unwrap().received_round, 3);
    claim_all(&s, id, &m);
    assert_eq!(net(&s, &m[2], FUNDS + half), -(C + half));
    for i in [0usize, 1, 3] {
        assert!(net(&s, &m[i], FUNDS) >= 0);
    }
    assert_eq!(s.balance(&s.contract), 0);
}

#[test]
fn several_members_removed_in_one_round() {
    let s = Setup::new();
    let (id, m) = s.active(&[0, 0, 0, 0, 0, 0], FUNDS);
    s.round_with_missing(id, &m, &[]);
    s.round_with_missing(id, &m, &[3, 4]);
    let r2 = s.client.get_history(&id).get(1).unwrap();
    assert_eq!(r2.removed, addrs_u32(&s.env, &[3, 4]));
    assert_eq!(r2.recipient, Some(1));
    s.assert_books_balance();
    s.round_with_missing(id, &m, &[]);
    s.round_with_missing(id, &m, &[]);
    let c = s.client.get_circle(&id);
    assert_eq!(c.status, CircleStatus::Completed);
    assert_eq!(c.round, 4);
    claim_all(&s, id, &m);
    for i in [0usize, 1, 2, 5] {
        assert!(net(&s, &m[i], FUNDS) >= 0);
    }
    assert_eq!(net(&s, &m[3], FUNDS), -C);
    assert_eq!(s.balance(&s.contract), 0);
}

#[test]
fn recipient_who_did_not_pay_without_collateral_is_removed_and_next_receives() {
    let s = Setup::new();
    let (id, m) = s.active(&[0, 0, 0], FUNDS);
    s.round_with_missing(id, &m, &[0]);
    let c = s.client.get_circle(&id);
    assert_eq!(c.members.get(0).unwrap().status, MemberStatus::Removed);
    assert_eq!(c.members.get(1).unwrap().received_round, 1);
    let r1 = s.client.get_history(&id).get(0).unwrap();
    assert_eq!((r1.recipient, r1.pot, r1.held_back), (Some(1), 2 * C, C));
    s.round_with_missing(id, &m, &[]);
    assert_eq!(s.client.get_circle(&id).status, CircleStatus::Completed);
    claim_all(&s, id, &m);
    assert_eq!(net(&s, &m[1], FUNDS), 0);
    assert_eq!(net(&s, &m[2], FUNDS), 0);
    assert_eq!(
        net(&s, &m[0], FUNDS),
        0,
        "removed before paying anything: lost nothing"
    );
}

#[test]
fn recipient_who_did_not_pay_with_collateral_is_covered_and_still_receives() {
    let s = Setup::new();
    let (id, m) = s.active(&[3 * C, 0, 0], FUNDS);
    s.round_with_missing(id, &m, &[0]);
    let r1 = s.client.get_history(&id).get(0).unwrap();
    assert_eq!(r1.covered, addrs_u32(&s.env, &[0]));
    assert_eq!(r1.recipient, Some(0));
    // Collateral 3C - C covered = 2C, which exactly covers the 2C still owed.
    assert_eq!(r1.held_back, 0);
    assert_eq!(r1.payout, 3 * C);
    s.assert_books_balance();
}

#[test]
fn only_two_members_left() {
    let s = Setup::new();
    let (id, m) = s.active(&[0, 0, 0, 0], FUNDS);
    s.round_with_missing(id, &m, &[2, 3]);
    let c = s.client.get_circle(&id);
    assert_eq!(c.members.get(2).unwrap().status, MemberStatus::Removed);
    assert_eq!(c.members.get(3).unwrap().status, MemberStatus::Removed);
    let r1 = s.client.get_history(&id).get(0).unwrap();
    assert_eq!(
        (r1.recipient, r1.pot, r1.held_back, r1.payout),
        (Some(0), 2 * C, C, C)
    );
    s.round_with_missing(id, &m, &[0]);
    let c = s.client.get_circle(&id);
    assert_eq!(c.status, CircleStatus::Completed);
    claim_all(&s, id, &m);
    assert_eq!(net(&s, &m[0], FUNDS), 0);
    assert_eq!(net(&s, &m[1], FUNDS), 0);
    assert_eq!(s.balance(&s.contract), 0);
}

#[test]
fn last_in_line_removed_leaves_no_recipient_and_everything_is_returned() {
    let s = Setup::new();
    let partial = 4 * UNIT;
    let (id, m) = s.active(&[0, 0, partial], FUNDS);
    s.round_with_missing(id, &m, &[]);
    s.round_with_missing(id, &m, &[]);
    s.round_with_missing(id, &m, &[2]);
    let c = s.client.get_circle(&id);
    assert_eq!(c.status, CircleStatus::Completed);
    let r3 = s.client.get_history(&id).get(2).unwrap();
    assert_eq!(r3.recipient, None);
    assert_eq!(r3.removed, addrs_u32(&s.env, &[2]));
    // This round's contributions and the partial collateral are claimable.
    assert_eq!(c.members.get(2).unwrap().claimable, partial);
    assert_eq!(c.members.get(0).unwrap().claimable, C + 2 * C);
    assert_eq!(c.members.get(1).unwrap().claimable, C + C);
    // Refunded payments are not counted as paid.
    assert_eq!(c.members.get(0).unwrap().total_paid, 2 * C);
    s.assert_books_balance();
    claim_all(&s, id, &m);
    assert_eq!(net(&s, &m[0], FUNDS), C);
    assert_eq!(net(&s, &m[1], FUNDS), C);
    assert_eq!(net(&s, &m[2], FUNDS + partial), -2 * C);
    assert_eq!(s.balance(&s.contract), 0);
}

#[test]
fn recipient_without_trustline_gets_a_claim_and_the_group_continues() {
    let s = Setup::new();
    let (id, m) = s.active(&[0, 0, 0], FUNDS);
    s.client.contribute(&m[0], &id);
    s.client.contribute(&m[1], &id);
    // The first recipient's account can no longer receive the token.
    s.sac.set_authorized(&m[0], &false);
    s.client.contribute(&m[2], &id);
    let c = s.client.get_circle(&id);
    assert_eq!(c.round, 2, "the round settled despite the failed payment");
    let r1 = s.client.get_history(&id).get(0).unwrap();
    assert!(!r1.delivered);
    assert_eq!(c.members.get(0).unwrap().claimable, C);
    s.assert_books_balance();
    s.sac.set_authorized(&m[0], &true);
    assert_eq!(s.client.claim(&m[0], &id), C);
    assert_eq!(net(&s, &m[0], FUNDS), 0);
    s.assert_books_balance();
}

#[test]
fn settlement_called_twice_is_refused() {
    let s = Setup::new();
    let (id, m) = s.active(&[0, 3 * C, 3 * C], FUNDS);
    s.client.contribute(&m[0], &id);
    assert_eq!(s.client.try_settle(&id), Err(Ok(code(Error::NotDue))));
    s.advance(HOUR + 1);
    s.client.settle(&id);
    assert_eq!(s.client.try_settle(&id), Err(Ok(code(Error::NotDue))));
    assert_eq!(s.client.get_history(&id).len(), 1);
    s.assert_books_balance();
}

#[test]
fn settle_and_contribute_refused_when_not_active() {
    let s = Setup::new();
    let (id, m) = s.forming_full(&[0, 0], FUNDS);
    assert_eq!(s.client.try_settle(&id), Err(Ok(code(Error::NotActive))));
    assert_eq!(
        s.client.try_contribute(&m[0], &id),
        Err(Ok(code(Error::NotActive)))
    );
    s.client.start(&id);
    s.round_with_missing(id, &m, &[]);
    s.round_with_missing(id, &m, &[]);
    assert_eq!(s.client.get_circle(&id).status, CircleStatus::Completed);
    assert_eq!(s.client.try_settle(&id), Err(Ok(code(Error::NotActive))));
    assert_eq!(
        s.client.try_contribute(&m[0], &id),
        Err(Ok(code(Error::NotActive)))
    );
    assert_eq!(
        s.client.try_add_collateral(&m[0], &id, &C),
        Err(Ok(code(Error::CircleClosed)))
    );
}

#[test]
fn contribute_rules() {
    let s = Setup::new();
    let (id, m) = s.active(&[0, 0, 0], FUNDS);
    s.client.contribute(&m[0], &id);
    assert_eq!(
        s.client.try_contribute(&m[0], &id),
        Err(Ok(code(Error::AlreadyPaid)))
    );
    let stranger = s.funded(FUNDS);
    assert_eq!(
        s.client.try_contribute(&stranger, &id),
        Err(Ok(code(Error::NotMember)))
    );
    s.advance(HOUR + 1);
    assert_eq!(
        s.client.try_contribute(&m[1], &id),
        Err(Ok(code(Error::DeadlinePassed)))
    );
}

#[test]
fn late_settlement_keeps_schedule_unless_more_than_a_round_late() {
    let s = Setup::new();
    let (id, m) = s.active(&[5 * C, 5 * C, 5 * C], FUNDS);
    let d1 = s.client.get_circle(&id).round_deadline;
    s.advance(HOUR + 10);
    s.client.settle(&id);
    assert_eq!(s.client.get_circle(&id).round_deadline, d1 + HOUR);
    // Now settle more than a whole round late.
    s.advance(3 * HOUR);
    s.client.settle(&id);
    let c = s.client.get_circle(&id);
    assert_eq!(c.round_deadline, s.now() + HOUR);
    let _ = m;
}

#[test]
fn adding_collateral_reduces_what_is_held_back() {
    let s = Setup::new();
    let (id, m) = s.active(&[0, 0, 0, 0], FUNDS);
    let q = s.client.quote_payout(&id, &m[0]);
    assert_eq!((q.round, q.held_back, q.payout), (1, 3 * C, C));
    s.client.add_collateral(&m[0], &id, &(2 * C));
    let q = s.client.quote_payout(&id, &m[0]);
    assert_eq!((q.held_back, q.payout), (C, 3 * C));
    assert_eq!(
        s.client.try_add_collateral(&m[0], &id, &0),
        Err(Ok(code(Error::InvalidAmount)))
    );
    s.round_with_missing(id, &m, &[]);
    let r1 = s.client.get_history(&id).get(0).unwrap();
    assert_eq!((r1.held_back, r1.payout), (C, 3 * C));
    assert_eq!(s.member(id, 0).collateral, 3 * C);
    // After receiving, the quote is empty.
    assert_eq!(s.client.quote_payout(&id, &m[0]).round, 0);
    let q3 = s.client.quote_payout(&id, &m[3]);
    assert_eq!((q3.round, q3.held_back, q3.payout), (4, 0, 4 * C));
    s.assert_books_balance();
}

#[test]
fn later_turns_have_less_held_back() {
    let s = Setup::new();
    let (id, m) = s.forming_full(&[0, 0, 0, 0, 0], 0);
    let held: std::vec::Vec<i128> = m
        .iter()
        .map(|a| s.client.quote_payout(&id, a).held_back)
        .collect();
    assert_eq!(held, std::vec![4 * C, 3 * C, 2 * C, C, 0]);
}

#[test]
fn completed_circle_records_totals() {
    let s = Setup::new();
    let (id, m) = s.active(&[0, 0], FUNDS);
    s.round_with_missing(id, &m, &[]);
    s.round_with_missing(id, &m, &[]);
    let c = s.client.get_circle(&id);
    for mem in c.members.iter() {
        assert_eq!(mem.total_paid, 2 * C);
    }
    assert_eq!(c.members.get(0).unwrap().total_received, C);
    assert_eq!(c.members.get(0).unwrap().claimable, C);
    assert_eq!(c.members.get(1).unwrap().total_received, 2 * C);
    let ids = s.client.get_member_circles(&m[1]);
    assert_eq!(ids.len(), 1);
}

#[test]
fn many_circles_share_one_contract_without_mixing_money() {
    let s = Setup::new();
    let (a, ma) = s.active(&[0, 0, 0], FUNDS);
    let (b, mb) = s.active(&[C, 0], FUNDS);
    s.round_with_missing(a, &ma, &[]);
    s.round_with_missing(b, &mb, &[1]);
    s.assert_books_balance();
    assert_eq!(s.client.get_circle(&a).round, 2);
    assert_eq!(s.client.get_circle(&b).status, CircleStatus::Completed);
    let other = Address::generate(&s.env);
    assert_eq!(
        s.client.try_claim(&other, &b),
        Err(Ok(code(Error::NotMember)))
    );
}
