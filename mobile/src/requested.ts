import { useSyncExternalStore } from "react";
import type { Relation } from "@shared/discovery";
import { markSuggestionRequested } from "@/api/suggestions";

// WHO THIS PHONE ASKED (Coach Yinka, Dec 26 2026: "after i click add it shows
// i request but if i click off and then go back it says add again like
// nothing ever happend"). The Add on a suggestion kept "Requested" in the
// button itself, so leaving the screen threw it away and the list, read
// before the tap, said Add again. Every Add that the server took is kept
// here for as long as the app is open, and every Add button reads it: the
// row on Friends, See all, a club's members, a profile. The server leaves a
// player with a request waiting out of the next list it sends.
// id -> when this phone asked. A list read more than ASK_TRUST_MS after the
// ask is the server's word again (a request declined, a friend removed).
const asked = new Map<string, number>();
const ASK_TRUST_MS = 15_000;
const listeners = new Set<() => void>();
let version = 0;

export function markRequested(id: string): void {
  if (asked.has(id)) return;
  asked.set(id, Date.now());
  version++;
  for (const l of listeners) l();
}

export function wasRequested(id: string): boolean {
  return asked.has(id);
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useRequested(id: string): boolean {
  useSyncExternalStore(subscribe, () => version);
  return asked.has(id);
}

// The ONE place an answer to "Add" is noted, from every Add in the app (a
// suggestion, Add all, search, a profile): this phone remembers it, and the
// suggestion lists already loaded say Requested (or drop to Friends).
export function noteFriendAnswer(id: string, relation: Relation): void {
  if (relation === "requested") markRequested(id);
  if (relation === "requested" || relation === "friends") markSuggestionRequested(id, relation);
}

// A relation as this phone knows it: "add" from a list read before the tap
// reads "requested" once the request went. fetchedAt: when that list was
// read; a list read well after the ask is believed (a declined request reads
// Add again), and one with no time is treated as read before.
export function seenRelation(id: string, relation: Relation, fetchedAt = 0): Relation {
  const at = asked.get(id);
  if (relation !== "add" || at === undefined) return relation;
  return fetchedAt > at + ASK_TRUST_MS ? relation : "requested";
}

// Signing out (src/account.ts): the next account starts with nothing asked.
export function clearRequested(): void {
  if (asked.size === 0) return;
  asked.clear();
  version++;
  for (const l of listeners) l();
}

// Any screen showing many Add buttons re-reads when an Add happens elsewhere.
export function useRequestedVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}
