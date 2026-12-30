// The pure rules of the notifications ask (src/notify-ask.ts).
export const NOT_NOW_DAYS = 3;
export const SAID_NO_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

export type NotifyAskState = "on" | "ask" | "settings";

// Pure: is the ask due, from the phone's answer and the stored next date.
export function notifyAskDue(state: NotifyAskState, nextAsk: string, now: number): boolean {
  if (state === "on") return false;
  if (!nextAsk) return true;
  const next = Date.parse(nextAsk);
  return !Number.isFinite(next) || next <= now;
}

export function nextAskAfter(state: NotifyAskState, now: number): string {
  return new Date(now + (state === "settings" ? SAID_NO_DAYS : NOT_NOW_DAYS) * DAY).toISOString();
}

