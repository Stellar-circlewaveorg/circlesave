use soroban_sdk::contracterror;

/// Every way a call can be refused. Numbers are stable: the SDK and app map them to messages.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    /// Group size must be between 2 and 20.
    InvalidSize = 1,
    /// Round length must be between 1 hour and 92 days.
    InvalidRoundLength = 2,
    /// Amount must be positive (contribution) or not negative (collateral), and not absurdly large.
    InvalidAmount = 3,
    /// No circle with this id.
    CircleNotFound = 4,
    /// Only allowed while the circle is forming.
    NotForming = 5,
    /// Only allowed while the circle is active.
    NotActive = 6,
    /// The circle already has `size` members.
    CircleFull = 7,
    /// The invite secret does not match.
    WrongSecret = 8,
    /// The address is already a member.
    AlreadyMember = 9,
    /// The address is not a member.
    NotMember = 10,
    /// The organiser cannot leave; they can cancel instead.
    OrganizerCannotLeave = 11,
    /// The new order must list every member exactly once.
    BadOrder = 12,
    /// Terms can only be confirmed, and the circle started, once it is full.
    NotFull = 13,
    /// The confirmed terms hash does not match the current terms.
    TermsMismatch = 14,
    /// Every member must confirm the current terms before the start.
    NotAllConfirmed = 15,
    /// This member has already paid this round.
    AlreadyPaid = 16,
    /// The round deadline has passed; settle the round first.
    DeadlinePassed = 17,
    /// The round cannot be settled yet: someone has not paid and the deadline has not passed.
    NotDue = 18,
    /// The member has been removed from the circle.
    MemberRemoved = 19,
    /// Nothing to claim.
    NothingToClaim = 20,
    /// An internal accounting rule was broken. This must never happen; tests check it cannot.
    InvariantBroken = 21,
    /// Collateral can only be added while forming or active.
    CircleClosed = 22,
}
