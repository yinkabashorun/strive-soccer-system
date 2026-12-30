// "Manage Strive Elite" (Dec 3 2026, Coach Yinka: a player must be able to
// cancel from the iPhone app, not only on thestriveapp.com/account). Pure:
// the shape the server sends and every word the app and the website show.
// No imports, so the phone shares it as it is.
//
// Three states of the card subscription:
//   "on"      it charges again on `date`
//   "ending"  cancelled: no more charges, Strive Elite stays on until `date`
//   "none"    no card payment is running (an earned month, lifetime
//             access, or nothing): nothing to cancel here

export type ProManageState = "on" | "ending" | "none";

export type ProManage = {
  state: ProManageState;
  // ISO time: the next charge ("on") or the day Strive Elite stops ("ending")
  date: string | null;
  // "$49 a month" ($29 for a member from before Dec 22 2026), or "$44.10 a month" with an affiliate's code
  price: string;
  // in the 3 free days (Dec 12 2026): `date` is when they end, and nothing
  // has been charged yet. Older servers never send it.
  trial?: boolean;
};

export const PRO_MANAGE_ROW = "Manage Strive Elite";

// "January 3", in New York time, the way every date in the app reads
export function manageDay(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/New_York" });
}

// The line under the price.
export function manageLine(m: ProManage): string {
  const day = manageDay(m.date);
  if (m.state === "on" && m.trial) {
    return day ? `Your free days end ${day}. Your first payment is that day.` : "You're in your free days.";
  }
  if (m.state === "ending" && m.trial) {
    return day ? `Cancelled. You won't be charged. Strive Elite stays on until ${day}.` : "Cancelled. You won't be charged.";
  }
  if (m.state === "on") return day ? `Your next payment is ${day}.` : "Your membership is on.";
  if (m.state === "ending") {
    return day
      ? `Cancelled. You won't be charged again. Strive Elite stays on until ${day}.`
      : "Cancelled. You won't be charged again. Strive Elite stays on until the end of the month you paid for.";
  }
  return "No card payment is running on this account, so there is nothing to cancel.";
}

// The one question before cancelling.
export function cancelAsk(m: ProManage): string {
  const day = manageDay(m.date);
  if (m.trial) {
    return `You won't be charged, and Strive Elite stays on ${day ? `until ${day}` : "until your free days end"}. Your training, your friends and your clubs all stay.`;
  }
  const until = day ? `until ${day}` : "until the end of the month you paid for";
  return `You won't be charged again, and Strive Elite stays on ${until}. Your training, your friends and your clubs all stay.`;
}

export const CANCEL_BUTTON = "Cancel Strive Elite";
export const CANCEL_CONFIRM = "Cancel it";
export const CANCEL_KEEP = "Keep it";
export const RESUME_BUTTON = "Keep Strive Elite";
export const CANCEL_FAILED =
  "We couldn't cancel it from here. Email us and we will cancel it the same day.";
export const RESUME_FAILED = "That didn't go through. Try again, or email us.";
