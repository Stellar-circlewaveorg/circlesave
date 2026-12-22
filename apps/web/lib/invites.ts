import { CONTRACT_ID } from "./config";

// Invite secrets stay in the organiser's browser. They are never sent to a server.
const key = (id: bigint) => `circlesave.invite.${CONTRACT_ID}.${id}`;

export function saveInvite(id: bigint, link: string) {
  localStorage.setItem(key(id), link);
}

export function loadInvite(id: bigint): string | null {
  return typeof localStorage === "undefined" ? null : localStorage.getItem(key(id));
}
