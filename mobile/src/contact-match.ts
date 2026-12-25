import * as Contacts from "expo-contacts/legacy";
import { contactHashes } from "@shared/suggestions";
import { FIXTURES } from "@/config";
import { fixtureContacts } from "@/api/fixtures";
import { setPref } from "@/prefs";

// CONTACTS ALREADY ON THE APP (111). The player's contacts are read here, on
// the phone. Each number (as 10 digits) and email (lower case) is scrambled
// with SHA-256 (lib/elite/suggestions.ts contactHashes), and ONLY those
// scrambled strings go to the server, in one request, which answers with the
// players who match and keeps nothing. No name, no number, no email leaves
// the phone as written.
//
// Never asks by itself: reading happens only when contacts are already
// allowed (the iPhone's own permission, same sentence as Invite from my
// contacts). askAndMatch is the one tap that asks.

export async function contactsAllowed(): Promise<boolean> {
  if (FIXTURES) return true;
  try {
    return (await Contacts.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

// The scrambled list, or null when contacts are not allowed.
export async function readContactHashes(): Promise<string[] | null> {
  if (FIXTURES) return contactHashes(fixtureContacts());
  if (!(await contactsAllowed())) return null;
  try {
    const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Emails] });
    return contactHashes(data);
  } catch {
    return null;
  }
}

// "Find friends from my contacts": asks once; yes, and the contacts are
// matched from now on. Answers whether contacts are allowed.
export async function askAndMatch(): Promise<boolean> {
  let granted = FIXTURES;
  if (!FIXTURES) {
    try {
      granted = (await Contacts.requestPermissionsAsync()).granted;
    } catch {
      granted = false;
    }
  }
  if (granted) await setPref("contactsMatched", true);
  return granted;
}
