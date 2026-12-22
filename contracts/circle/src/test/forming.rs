use super::*;
use crate::{Error, MemberStatus};
use soroban_sdk::{
    testutils::{storage::Persistent, Address as _, AuthorizedFunction, Events as _},
    Bytes, Symbol,
};

fn create(s: &Setup, org: &Address, size: u32) -> u64 {
    s.client.create(
        org,
        &s.token.address,
        &C,
        &HOUR,
        &size,
        &invite_hash(&s.env),
    )
}

#[test]
fn create_sets_up_forming_circle_with_organizer_first() {
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 4);
    // The organiser signed.
    assert_eq!(s.env.auths()[0].0, org);
    assert_eq!(id, 1);
    let c = s.client.get_circle(&id);
    assert_eq!(c.status, CircleStatus::Forming);
    assert_eq!(c.organizer, org);
    assert_eq!(c.members.len(), 1);
    assert_eq!(c.members.get(0).unwrap().address, org);
    assert_eq!(c.round, 0);
    assert_eq!(s.client.circle_count(), 1);
    assert_eq!(s.client.get_member_circles(&org), addrs_u64(&s.env, &[1]));
    assert_eq!(create(&s, &org, 2), 2);
}

fn addrs_u64(env: &Env, ids: &[u64]) -> Vec<u64> {
    let mut v = Vec::new(env);
    for i in ids {
        v.push_back(*i);
    }
    v
}

#[test]
fn create_rejects_bad_parameters() {
    let s = Setup::new();
    let org = s.funded(0);
    let h = invite_hash(&s.env);
    let t = &s.token.address;
    let r = |c: i128, secs: u64, size: u32| s.client.try_create(&org, t, &c, &secs, &size, &h);
    assert_eq!(r(C, HOUR, 1), Err(Ok(code(Error::InvalidSize))));
    assert_eq!(r(C, HOUR, 21), Err(Ok(code(Error::InvalidSize))));
    assert_eq!(r(C, HOUR - 1, 4), Err(Ok(code(Error::InvalidRoundLength))));
    assert_eq!(
        r(C, 92 * DAY + 1, 4),
        Err(Ok(code(Error::InvalidRoundLength)))
    );
    assert_eq!(r(0, HOUR, 4), Err(Ok(code(Error::InvalidAmount))));
    assert_eq!(r(-5, HOUR, 4), Err(Ok(code(Error::InvalidAmount))));
    assert_eq!(
        r(crate::MAX_AMOUNT + 1, HOUR, 4),
        Err(Ok(code(Error::InvalidAmount)))
    );
    // Boundaries are allowed.
    assert!(r(C, HOUR, 2).is_ok());
    assert!(r(C, 92 * DAY, 20).is_ok());
}

#[test]
fn join_with_collateral_moves_funds_and_records_member() {
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 3);
    let m = s.funded(50 * UNIT);
    s.client.join(&m, &id, &secret(&s.env), &(20 * UNIT));
    assert_eq!(s.balance(&m), 30 * UNIT);
    assert_eq!(s.balance(&s.contract), 20 * UNIT);
    let mem = s.member(id, 1);
    assert_eq!(mem.address, m);
    assert_eq!(mem.collateral, 20 * UNIT);
    assert_eq!(mem.order, 1);
    assert_eq!(mem.status, MemberStatus::Joined);
    assert_eq!(s.client.get_member_circles(&m), addrs_u64(&s.env, &[id]));
    s.assert_books_balance();
}

#[test]
fn join_without_collateral_is_allowed() {
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 3);
    let m = s.funded(0);
    s.client.join(&m, &id, &secret(&s.env), &0);
    assert_eq!(s.member(id, 1).collateral, 0);
}

#[test]
fn joining_with_a_wrong_secret_fails() {
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 3);
    let m = s.funded(10 * UNIT);
    let wrong = Bytes::from_slice(&s.env, b"correct horse battery stapler");
    assert_eq!(
        s.client.try_join(&m, &id, &wrong, &0),
        Err(Ok(code(Error::WrongSecret)))
    );
    let empty = Bytes::new(&s.env);
    assert_eq!(
        s.client.try_join(&m, &id, &empty, &0),
        Err(Ok(code(Error::WrongSecret)))
    );
    assert_eq!(s.client.get_circle(&id).members.len(), 1);
}

#[test]
fn join_rejects_full_duplicate_negative_and_unknown() {
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 2);
    let sec = secret(&s.env);
    assert_eq!(
        s.client.try_join(&org, &id, &sec, &0),
        Err(Ok(code(Error::AlreadyMember)))
    );
    let a = s.funded(0);
    assert_eq!(
        s.client.try_join(&a, &id, &sec, &-1),
        Err(Ok(code(Error::InvalidAmount)))
    );
    s.client.join(&a, &id, &sec, &0);
    let b = s.funded(0);
    assert_eq!(
        s.client.try_join(&b, &id, &sec, &0),
        Err(Ok(code(Error::CircleFull)))
    );
    assert_eq!(
        s.client.try_join(&b, &99, &sec, &0),
        Err(Ok(code(Error::CircleNotFound)))
    );
}

#[test]
fn leave_returns_collateral_and_reorders() {
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 4);
    let a = s.funded(15 * UNIT);
    let b = s.funded(0);
    s.client.join(&a, &id, &secret(&s.env), &(15 * UNIT));
    s.client.join(&b, &id, &secret(&s.env), &0);
    s.client.leave(&a, &id);
    assert_eq!(s.balance(&a), 15 * UNIT);
    let c = s.client.get_circle(&id);
    assert_eq!(c.members.len(), 2);
    assert_eq!(c.members.get(1).unwrap().address, b);
    assert_eq!(c.members.get(1).unwrap().order, 1);
    assert_eq!(s.client.try_leave(&a, &id), Err(Ok(code(Error::NotMember))));
    assert_eq!(
        s.client.try_leave(&org, &id),
        Err(Ok(code(Error::OrganizerCannotLeave)))
    );
    s.assert_books_balance();
}

#[test]
fn leave_is_refused_once_active() {
    let s = Setup::new();
    let (id, m) = s.active(&[0, 0], 100 * UNIT);
    assert_eq!(
        s.client.try_leave(&m[1], &id),
        Err(Ok(code(Error::NotForming)))
    );
}

#[test]
fn set_order_requires_exact_permutation() {
    let s = Setup::new();
    let (id, m) = s.forming_full(&[0, 0, 0], 0);
    let e = &s.env;
    let stranger = Address::generate(e);
    assert_eq!(
        s.client
            .try_set_order(&id, &addrs(e, &[m[0].clone(), m[1].clone()])),
        Err(Ok(code(Error::BadOrder)))
    );
    assert_eq!(
        s.client
            .try_set_order(&id, &addrs(e, &[m[0].clone(), m[1].clone(), m[1].clone()])),
        Err(Ok(code(Error::BadOrder)))
    );
    assert_eq!(
        s.client
            .try_set_order(&id, &addrs(e, &[m[0].clone(), m[1].clone(), stranger])),
        Err(Ok(code(Error::BadOrder)))
    );
    s.client
        .set_order(&id, &addrs(e, &[m[2].clone(), m[0].clone(), m[1].clone()]));
    let c = s.client.get_circle(&id);
    assert_eq!(c.members.get(0).unwrap().address, m[2]);
    assert_eq!(c.members.get(0).unwrap().order, 0);
    assert_eq!(c.members.get(2).unwrap().address, m[1]);
    assert_eq!(c.members.get(2).unwrap().order, 2);
}

#[test]
fn set_order_needs_the_organizer_signature() {
    let s = Setup::new();
    let (id, m) = s.forming_full(&[0, 0, 0], 0);
    let order = addrs(&s.env, &[m[1].clone(), m[0].clone(), m[2].clone()]);
    s.client.set_order(&id, &order);
    let auths = s.env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, m[0]);
    match &auths[0].1.function {
        AuthorizedFunction::Contract((addr, name, _)) => {
            assert_eq!(addr, &s.contract);
            assert_eq!(name, &Symbol::new(&s.env, "set_order"));
        }
        _ => panic!("expected a contract call"),
    }
}

#[test]
fn order_changed_after_confirmation_requires_new_confirmations() {
    let s = Setup::new();
    let (id, m) = s.forming_full(&[0, 0, 0], 0);
    let old = s.client.terms_hash(&id);
    assert!(s
        .client
        .get_circle(&id)
        .members
        .iter()
        .all(|x| x.status == MemberStatus::Active));
    s.client.set_order(
        &id,
        &addrs(&s.env, &[m[0].clone(), m[2].clone(), m[1].clone()]),
    );
    let c = s.client.get_circle(&id);
    assert!(c.members.iter().all(|x| x.status == MemberStatus::Joined));
    assert_eq!(
        s.client.try_start(&id),
        Err(Ok(code(Error::NotAllConfirmed)))
    );
    // The old terms can no longer be confirmed.
    assert_eq!(
        s.client.try_confirm(&m[1], &id, &old),
        Err(Ok(code(Error::TermsMismatch)))
    );
    let new = s.client.terms_hash(&id);
    assert_ne!(old, new);
    s.confirm_all(id, &m);
    s.client.start(&id);
    assert_eq!(s.client.get_circle(&id).status, CircleStatus::Active);
}

#[test]
fn join_and_leave_clear_confirmations() {
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 3);
    let a = s.funded(0);
    let b = s.funded(0);
    s.client.join(&a, &id, &secret(&s.env), &0);
    s.client.join(&b, &id, &secret(&s.env), &0);
    s.confirm_all(id, &[org.clone(), a.clone(), b.clone()]);
    s.client.leave(&b, &id);
    assert!(s
        .client
        .get_circle(&id)
        .members
        .iter()
        .all(|x| x.status == MemberStatus::Joined));
}

#[test]
fn confirm_only_when_full_and_by_members() {
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 3);
    let h = s.client.terms_hash(&id);
    assert_eq!(
        s.client.try_confirm(&org, &id, &h),
        Err(Ok(code(Error::NotFull)))
    );
    let a = s.funded(0);
    let b = s.funded(0);
    s.client.join(&a, &id, &secret(&s.env), &0);
    s.client.join(&b, &id, &secret(&s.env), &0);
    let h = s.client.terms_hash(&id);
    let stranger = Address::generate(&s.env);
    assert_eq!(
        s.client.try_confirm(&stranger, &id, &h),
        Err(Ok(code(Error::NotMember)))
    );
    let bad = BytesN::from_array(&s.env, &[7u8; 32]);
    assert_eq!(
        s.client.try_confirm(&a, &id, &bad),
        Err(Ok(code(Error::TermsMismatch)))
    );
}

#[test]
fn terms_hash_matches_the_documented_encoding() {
    // The SDK recomputes the hash off-chain as sha256(xdr(ScVal map of Terms)).
    use soroban_sdk::xdr::ToXdr;
    let s = Setup::new();
    let (id, m) = s.forming_full(&[0, 0], 0);
    let terms = crate::Terms {
        circle_id: id,
        token: s.token.address.clone(),
        contribution: C,
        round_secs: HOUR,
        size: 2,
        order: addrs(&s.env, &m),
    };
    let expected = s.env.crypto().sha256(&terms.to_xdr(&s.env)).to_bytes();
    assert_eq!(s.client.terms_hash(&id), expected);
}

#[test]
fn start_requires_full_and_confirmed() {
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 2);
    assert_eq!(s.client.try_start(&id), Err(Ok(code(Error::NotFull))));
    let a = s.funded(0);
    s.client.join(&a, &id, &secret(&s.env), &0);
    assert_eq!(
        s.client.try_start(&id),
        Err(Ok(code(Error::NotAllConfirmed)))
    );
    s.client.confirm(&org, &id, &s.client.terms_hash(&id));
    assert_eq!(
        s.client.try_start(&id),
        Err(Ok(code(Error::NotAllConfirmed)))
    );
    s.client.confirm(&a, &id, &s.client.terms_hash(&id));
    let t = s.now();
    s.client.start(&id);
    let c = s.client.get_circle(&id);
    assert_eq!(c.status, CircleStatus::Active);
    assert_eq!(c.round, 1);
    assert_eq!(c.round_deadline, t + HOUR);
    assert_eq!(s.client.try_start(&id), Err(Ok(code(Error::NotForming))));
    // Forming-only actions are now refused.
    let h = s.client.terms_hash(&id);
    assert_eq!(
        s.client.try_confirm(&a, &id, &h),
        Err(Ok(code(Error::NotForming)))
    );
    assert_eq!(
        s.client
            .try_set_order(&id, &addrs(&s.env, &[a.clone(), org.clone()])),
        Err(Ok(code(Error::NotForming)))
    );
    assert_eq!(s.client.try_cancel(&id), Err(Ok(code(Error::NotForming))));
    assert_eq!(
        s.client
            .try_join(&Address::generate(&s.env), &id, &secret(&s.env), &0),
        Err(Ok(code(Error::NotForming)))
    );
}

#[test]
fn cancel_makes_collateral_claimable() {
    let s = Setup::new();
    let org = s.funded(5 * UNIT);
    let id = create(&s, &org, 3);
    s.client.add_collateral(&org, &id, &(5 * UNIT));
    let a = s.funded(7 * UNIT);
    s.client.join(&a, &id, &secret(&s.env), &(7 * UNIT));
    s.client.cancel(&id);
    let c = s.client.get_circle(&id);
    assert_eq!(c.status, CircleStatus::Cancelled);
    assert_eq!(c.members.get(1).unwrap().claimable, 7 * UNIT);
    assert_eq!(c.members.get(1).unwrap().collateral, 0);
    s.assert_books_balance();
    assert_eq!(s.client.claim(&a, &id), 7 * UNIT);
    assert_eq!(s.client.claim(&org, &id), 5 * UNIT);
    assert_eq!(s.balance(&a), 7 * UNIT);
    assert_eq!(s.balance(&org), 5 * UNIT);
    assert_eq!(
        s.client.try_claim(&a, &id),
        Err(Ok(code(Error::NothingToClaim)))
    );
    assert_eq!(s.balance(&s.contract), 0);
    assert_eq!(
        s.client.try_add_collateral(&a, &id, &UNIT),
        Err(Ok(code(Error::CircleClosed)))
    );
}

#[test]
fn cancel_needs_the_organizer_signature() {
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 3);
    s.client.cancel(&id);
    let auths = s.env.auths();
    assert_eq!(auths[0].0, org);
}

#[test]
fn quote_during_forming_uses_the_full_group() {
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 4);
    let q = s.client.quote_payout(&id, &org);
    assert_eq!(q.round, 1);
    assert_eq!(q.pot, 4 * C);
    assert_eq!(q.still_owed, 3 * C);
    assert_eq!(q.held_back, 3 * C);
    assert_eq!(q.payout, C);
    let a = s.funded(2 * C);
    s.client.join(&a, &id, &secret(&s.env), &(2 * C));
    let q = s.client.quote_payout(&id, &a);
    assert_eq!(q.round, 2);
    assert_eq!(q.still_owed, 2 * C);
    assert_eq!(q.held_back, 0);
    assert_eq!(q.payout, 4 * C);
}

#[test]
fn events_are_published_for_forming_actions() {
    use soroban_sdk::Event;
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 2);
    let created = crate::events::Created {
        circle_id: id,
        organizer: org.clone(),
        token: s.token.address.clone(),
        contribution: C,
        round_secs: HOUR,
        size: 2,
    };
    assert_eq!(
        s.env.events().all().filter_by_contract(&s.contract),
        std::vec![created.to_xdr(&s.env, &s.contract)]
    );
    let a = s.funded(0);
    s.client.join(&a, &id, &secret(&s.env), &0);
    let joined = crate::events::Joined {
        circle_id: id,
        member: a.clone(),
        collateral: 0,
    };
    assert_eq!(
        s.env.events().all().filter_by_contract(&s.contract),
        std::vec![joined.to_xdr(&s.env, &s.contract)]
    );
    s.client.confirm(&a, &id, &s.client.terms_hash(&id));
    let confirmed = crate::events::Confirmed {
        circle_id: id,
        member: a.clone(),
    };
    assert_eq!(
        s.env.events().all().filter_by_contract(&s.contract),
        std::vec![confirmed.to_xdr(&s.env, &s.contract)]
    );
}

#[test]
fn storage_ttl_is_extended_on_use() {
    let s = Setup::new();
    let org = s.funded(0);
    let id = create(&s, &org, 2);
    let ttl = s.env.as_contract(&s.contract, || {
        s.env
            .storage()
            .persistent()
            .get_ttl(&crate::DataKey::Circle(id))
    });
    assert!(
        ttl >= 119 * 17_280,
        "circle entry should live about 120 days, got {ttl}"
    );
}

/// Shared test vector: packages/sdk/test/terms.test.ts asserts the same hash,
/// so the app and the contract agree on what members confirm.
pub const TERMS_VECTOR_HEX: &str =
    "b4a05eaa55dab2e64e800e247b9e673bff112bc10a7fa2da4d959a47b61087e8";

#[test]
fn terms_hash_test_vector() {
    use soroban_sdk::xdr::ToXdr;
    let env = Env::default();
    let terms = crate::Terms {
        circle_id: 7,
        token: Address::from_str(
            &env,
            "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
        ),
        contribution: 100_000_000,
        round_secs: 604_800,
        size: 3,
        order: Vec::from_array(
            &env,
            [
                Address::from_str(
                    &env,
                    "GDDOA7B6KNRVFIU25JHINASNN2FHVFEV3LWFBAUOGLTNHA6ZXX5SPY4W",
                ),
                Address::from_str(
                    &env,
                    "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
                ),
                Address::from_str(
                    &env,
                    "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
                ),
            ],
        ),
    };
    let h = env.crypto().sha256(&terms.to_xdr(&env)).to_array();
    let hex: std::string::String = h.iter().map(|b| std::format!("{b:02x}")).collect();
    std::println!("terms vector: {hex}");
    assert_eq!(hex, TERMS_VECTOR_HEX);
}
