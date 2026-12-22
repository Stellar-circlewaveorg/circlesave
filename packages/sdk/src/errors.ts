/** Contract error codes, as defined in contracts/circle/src/error.rs. */
export const ERROR_NAMES = {
  1: "InvalidSize",
  2: "InvalidRoundLength",
  3: "InvalidAmount",
  4: "CircleNotFound",
  5: "NotForming",
  6: "NotActive",
  7: "CircleFull",
  8: "WrongSecret",
  9: "AlreadyMember",
  10: "NotMember",
  11: "OrganizerCannotLeave",
  12: "BadOrder",
  13: "NotFull",
  14: "TermsMismatch",
  15: "NotAllConfirmed",
  16: "AlreadyPaid",
  17: "DeadlinePassed",
  18: "NotDue",
  19: "MemberRemoved",
  20: "NothingToClaim",
  21: "InvariantBroken",
  22: "CircleClosed",
} as const;

export type ErrorName = (typeof ERROR_NAMES)[keyof typeof ERROR_NAMES];

/** Plain-language English messages. The web app translates by `name`. */
export const ERROR_MESSAGES: Record<ErrorName, string> = {
  InvalidSize: "A circle needs 2 to 20 people.",
  InvalidRoundLength: "A round must last between 1 hour and 92 days.",
  InvalidAmount: "That amount is not allowed.",
  CircleNotFound: "This circle does not exist.",
  NotForming: "This can only be done before the circle starts.",
  NotActive: "This circle is not running.",
  CircleFull: "This circle is already full.",
  WrongSecret: "This invite link is not valid for this circle.",
  AlreadyMember: "You are already in this circle.",
  NotMember: "You are not a member of this circle.",
  OrganizerCannotLeave: "The organiser cannot leave. Cancel the circle instead.",
  BadOrder: "The order must list every member exactly once.",
  NotFull: "Wait until the circle is full.",
  TermsMismatch: "The terms changed. Review them again.",
  NotAllConfirmed: "Everyone must agree to the terms first.",
  AlreadyPaid: "You have already paid this round.",
  DeadlinePassed: "The deadline for this round has passed.",
  NotDue: "This round cannot be settled yet.",
  MemberRemoved: "This member was removed from the circle.",
  NothingToClaim: "There is nothing to collect.",
  InvariantBroken: "Internal accounting error. Please report this.",
  CircleClosed: "This circle has ended.",
};

export class CircleError extends Error {
  readonly code: number;
  readonly errorName: ErrorName;
  constructor(code: number) {
    const name = ERROR_NAMES[code as keyof typeof ERROR_NAMES] ?? "InvariantBroken";
    super(ERROR_MESSAGES[name]);
    this.code = code;
    this.errorName = name;
    this.name = "CircleError";
  }
}

/** Find a contract error code in a simulation or transaction error string. */
export function parseContractError(message: string): CircleError | null {
  const m = /Error\(Contract, #(\d+)\)/.exec(message);
  return m ? new CircleError(Number(m[1])) : null;
}
