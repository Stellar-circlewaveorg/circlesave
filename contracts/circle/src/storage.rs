use crate::error::Error;
use crate::types::{Circle, DataKey, RoundRecord};
use soroban_sdk::{panic_with_error, Address, Env, Vec};

/// Ledgers close about every 5 seconds.
const DAY_IN_LEDGERS: u32 = 17_280;
/// Instance data (the id counter) lives as long as the contract is used.
const INSTANCE_EXTEND_TO: u32 = 120 * DAY_IN_LEDGERS;
const INSTANCE_THRESHOLD: u32 = 60 * DAY_IN_LEDGERS;
/// Circle data is extended on every use to 120 days, longer than the
/// longest allowed round (92 days), so an active circle never expires
/// between two rounds.
const PERSISTENT_EXTEND_TO: u32 = 120 * DAY_IN_LEDGERS;
const PERSISTENT_THRESHOLD: u32 = 60 * DAY_IN_LEDGERS;

pub fn extend_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(INSTANCE_THRESHOLD, INSTANCE_EXTEND_TO);
}

fn extend(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, PERSISTENT_THRESHOLD, PERSISTENT_EXTEND_TO);
}

pub fn next_id(env: &Env) -> u64 {
    let id: u64 = env
        .storage()
        .instance()
        .get(&DataKey::NextId)
        .unwrap_or(1u64);
    env.storage().instance().set(&DataKey::NextId, &(id + 1));
    id
}

pub fn circle_count(env: &Env) -> u64 {
    env.storage()
        .instance()
        .get::<_, u64>(&DataKey::NextId)
        .unwrap_or(1)
        - 1
}

pub fn load_circle(env: &Env, id: u64) -> Circle {
    let key = DataKey::Circle(id);
    match env.storage().persistent().get::<_, Circle>(&key) {
        Some(c) => {
            extend(env, &key);
            c
        }
        None => panic_with_error!(env, Error::CircleNotFound),
    }
}

pub fn save_circle(env: &Env, circle: &Circle) {
    let key = DataKey::Circle(circle.id);
    env.storage().persistent().set(&key, circle);
    extend(env, &key);
}

pub fn load_history(env: &Env, id: u64) -> Vec<RoundRecord> {
    let key = DataKey::History(id);
    match env.storage().persistent().get::<_, Vec<RoundRecord>>(&key) {
        Some(h) => {
            extend(env, &key);
            h
        }
        None => Vec::new(env),
    }
}

pub fn push_history(env: &Env, id: u64, record: RoundRecord) {
    let key = DataKey::History(id);
    let mut h = load_history(env, id);
    h.push_back(record);
    env.storage().persistent().set(&key, &h);
    extend(env, &key);
}

pub fn member_circles(env: &Env, who: &Address) -> Vec<u64> {
    let key = DataKey::MemberCircles(who.clone());
    match env.storage().persistent().get::<_, Vec<u64>>(&key) {
        Some(v) => {
            extend(env, &key);
            v
        }
        None => Vec::new(env),
    }
}

/// Remember that `who` joined circle `id`, so their personal record can be found later.
/// Entries are kept after leaving; readers check current membership.
pub fn add_member_circle(env: &Env, who: &Address, id: u64) {
    let key = DataKey::MemberCircles(who.clone());
    let mut v = member_circles(env, who);
    if !v.contains(id) {
        v.push_back(id);
        env.storage().persistent().set(&key, &v);
        extend(env, &key);
    }
}
