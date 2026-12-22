use soroban_sdk::{contracttype, Address, BytesN, Vec};

/// Smallest and largest group.
pub const MIN_SIZE: u32 = 2;
pub const MAX_SIZE: u32 = 20;
/// Round length limits in seconds: 1 hour to 92 days.
pub const MIN_ROUND_SECS: u64 = 3_600;
pub const MAX_ROUND_SECS: u64 = 92 * 86_400;
/// Upper bound on any single amount, far above real use, so that sums of
/// at most 20 members over at most 20 rounds can never overflow `i128`.
pub const MAX_AMOUNT: i128 = 1_000_000_000_000_000_000_000_000; // 1e24 stroops = 1e17 units

#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum CircleStatus {
    Forming,
    Active,
    Completed,
    Cancelled,
}

/// `Joined`: in the circle but has not confirmed the current terms.
/// `Active`: confirmed the current terms (while forming), then a paying member (while active).
/// `Removed`: missed a payment without enough collateral before receiving a pot.
#[contracttype]
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum MemberStatus {
    Joined,
    Active,
    Removed,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Member {
    pub address: Address,
    /// Position in the payout order, starting at 0.
    pub order: u32,
    pub status: MemberStatus,
    /// Money the contract holds for this member: deposits plus held-back pot.
    pub collateral: i128,
    pub paid_this_round: bool,
    /// Contributions credited to this member, from their wallet or their collateral.
    pub total_paid: i128,
    /// Pot money credited to this member (sent, or claimable if sending failed).
    pub total_received: i128,
    /// Round in which this member received the pot; 0 means not yet.
    pub received_round: u32,
    /// Money this member can take out with `claim`.
    pub claimable: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Circle {
    pub id: u64,
    pub organizer: Address,
    pub token: Address,
    pub contribution: i128,
    pub round_secs: u64,
    pub size: u32,
    pub status: CircleStatus,
    /// sha256 of the invite secret.
    pub invite_hash: BytesN<32>,
    /// Members in payout order.
    pub members: Vec<Member>,
    /// Current round, starting at 1. 0 while forming.
    pub round: u32,
    /// Unix time after which the current round can be settled without everyone paying.
    pub round_deadline: u64,
}

/// What every member agrees to with `confirm`. The terms hash is
/// sha256 of this value's XDR encoding (an `ScVal` map).
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Terms {
    pub circle_id: u64,
    pub token: Address,
    pub contribution: i128,
    pub round_secs: u64,
    pub size: u32,
    pub order: Vec<Address>,
}

/// A permanent record of one settled round, kept on-chain so a circle's
/// history can be verified after network event retention has expired.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RoundRecord {
    pub round: u32,
    pub settled_at: u64,
    /// Member positions that paid from their wallet before settlement.
    pub paid: Vec<u32>,
    /// Member positions whose payment was taken from collateral.
    pub covered: Vec<u32>,
    /// Member positions removed in this round.
    pub removed: Vec<u32>,
    /// Position of the recipient, or none if the round was refunded.
    pub recipient: Option<u32>,
    pub pot: i128,
    pub held_back: i128,
    pub payout: i128,
    /// False if the transfer failed and the payout became claimable.
    pub delivered: bool,
}

/// What a member would receive at their turn if everyone pays from now on.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PayoutQuote {
    /// Round in which the member is expected to receive. 0 if already received or removed.
    pub round: u32,
    pub pot: i128,
    pub held_back: i128,
    pub payout: i128,
    /// Payments the member still owes after receiving.
    pub still_owed: i128,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    NextId,
    Circle(u64),
    History(u64),
    MemberCircles(Address),
}
