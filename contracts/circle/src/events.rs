use soroban_sdk::{contractevent, Address};

// Every event has the event name and the circle id as topics, so a
// client can filter one circle's events.

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Created {
    #[topic]
    pub circle_id: u64,
    pub organizer: Address,
    pub token: Address,
    pub contribution: i128,
    pub round_secs: u64,
    pub size: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Joined {
    #[topic]
    pub circle_id: u64,
    pub member: Address,
    pub collateral: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Left {
    #[topic]
    pub circle_id: u64,
    pub member: Address,
    pub returned: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct OrderSet {
    #[topic]
    pub circle_id: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Confirmed {
    #[topic]
    pub circle_id: u64,
    pub member: Address,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Started {
    #[topic]
    pub circle_id: u64,
    pub round_deadline: u64,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Contributed {
    #[topic]
    pub circle_id: u64,
    pub member: Address,
    pub round: u32,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Covered {
    #[topic]
    pub circle_id: u64,
    pub member: Address,
    pub round: u32,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Removed {
    #[topic]
    pub circle_id: u64,
    pub member: Address,
    pub round: u32,
    /// Collateral that went into this round's pot.
    pub forfeited: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PaidOut {
    #[topic]
    pub circle_id: u64,
    pub member: Address,
    pub round: u32,
    pub amount: i128,
    /// False if the transfer failed and the amount became claimable.
    pub delivered: bool,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct HeldBack {
    #[topic]
    pub circle_id: u64,
    pub member: Address,
    pub round: u32,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CollateralAdded {
    #[topic]
    pub circle_id: u64,
    pub member: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Refunded {
    #[topic]
    pub circle_id: u64,
    pub round: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Claimed {
    #[topic]
    pub circle_id: u64,
    pub member: Address,
    pub amount: i128,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Completed {
    #[topic]
    pub circle_id: u64,
    pub round: u32,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Cancelled {
    #[topic]
    pub circle_id: u64,
}
