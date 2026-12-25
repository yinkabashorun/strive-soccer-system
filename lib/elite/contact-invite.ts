// INVITE FROM CONTACTS (Dec 3 2026, Coach Yinka: "allow them to have
// access to contacts and inv contacts"). The player's contacts are read on
// the phone and shown as a list; tapping Invite opens Messages with the
// player's own invite text (their link and code) to that one person, and
// the player sends it themselves. NOTHING ABOUT A CONTACT IS EVER SENT TO
// US: no name, no number, no list. Pure, no imports, shared with the app.

export type RawContact = {
  id?: string | null;
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  phoneNumbers?: { number?: string | null; label?: string | null }[] | null;
};

export type InviteContact = { id: string; name: string; phone: string };

// A number a text can go to: at least 7 digits once the spaces, dashes and
// brackets are gone (a leading + kept).
export function textableNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const plus = raw.trim().startsWith("+");
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  return plus ? `+${digits}` : digits;
}

const MOBILE = /mobile|iphone|cell/i;

// One row per person who has a number: their mobile number first, else the
// first one. Sorted by name; no name, no row (an unnamed number is not a
// friend anyone can pick).
export function contactRows(raw: RawContact[]): InviteContact[] {
  const out: InviteContact[] = [];
  const seen = new Set<string>();
  for (const c of raw) {
    const name = (c.name ?? [c.firstName, c.lastName].filter(Boolean).join(" ")).trim();
    if (!name) continue;
    const numbers = c.phoneNumbers ?? [];
    const pick = numbers.find((p) => p.label && MOBILE.test(p.label) && textableNumber(p.number)) ?? numbers.find((p) => textableNumber(p.number));
    const phone = textableNumber(pick?.number);
    if (!phone) continue;
    const key = `${name.toLowerCase()}|${phone.replace(/^\+?1(?=\d{10}$)/, "")}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: c.id || key, name, phone });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

// The search box: any part of a name, or the digits of a number.
export function searchContacts(rows: InviteContact[], q: string): InviteContact[] {
  const t = q.trim().toLowerCase();
  if (!t) return rows;
  const digits = t.replace(/\D/g, "");
  return rows.filter((r) => r.name.toLowerCase().includes(t) || (digits.length >= 3 && r.phone.includes(digits)));
}

export const CONTACTS_ROW = "Invite from my contacts";
export const CONTACTS_TITLE = "Invite your friends";
// the first-run page (after "Who invited you?"): Skip, then Done once a friend is invited
export const CONTACTS_SKIP = "Skip";
export const CONTACTS_DONE = "Done";
export const CONTACTS_BODY = "Tap Invite and your link goes to your friend in a text. You send it.";
export const CONTACTS_PRIVATE = "Your contacts stay on your phone. Only scrambled numbers and emails are checked, and nothing is saved.";
export const CONTACTS_ASK_TITLE = "Find your friends in your contacts";
export const CONTACTS_ASK_BODY =
  "Strive Soccer shows your contacts here so you can text your friends your link and find the ones already here. Your contacts stay on your phone. Only scrambled numbers and emails are checked, and nothing is saved.";
export const CONTACTS_ALLOW = "Show my contacts";
export const CONTACTS_PICK_ONE = "Pick one contact";
export const CONTACTS_OFF =
  "Contacts are turned off for Strive Soccer. Turn them on in Settings, or pick one contact at a time.";
export const CONTACTS_SEARCH = "Search your contacts";
export const CONTACTS_SEARCH_MORE = "Search to find everyone else.";
export const CONTACTS_NONE = "No contacts with a phone number.";
export const CONTACTS_INVITE = "Invite";
export const CONTACTS_INVITED = "Invited";
export const CONTACTS_MORE = "Choose more contacts";

// The usage sentence iOS shows when it asks (NSContactsUsageDescription).
export const CONTACTS_PERMISSION = "Strive Soccer shows your contacts so you can invite friends and find the ones already on Strive Soccer. Your contacts stay on your phone. Only scrambled numbers and emails are checked, and nothing is saved.";
