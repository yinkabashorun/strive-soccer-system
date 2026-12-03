import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CONTACTS_ASK_BODY,
  CONTACTS_BODY,
  CONTACTS_OFF,
  CONTACTS_PERMISSION,
  CONTACTS_PRIVATE,
  CONTACTS_ROW,
  contactRows,
  searchContacts,
  textableNumber,
} from "@/lib/elite/contact-invite";

// INVITE FROM CONTACTS (Dec 3 2026, Coach Yinka: "allow them to have access
// to contacts and inv contacts"). What is held here: the list is one row
// per person with a number (mobile first), the search, the words, and that
// NOTHING ABOUT A CONTACT EVER LEAVES THE PHONE: the screen calls no route
// of ours with them, and the text goes out only when the player sends it.

const read = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

describe("the list", () => {
  it("one row per named person with a number, mobile first, sorted", () => {
    const rows = contactRows([
      { id: "a", name: "zed", phoneNumbers: [{ number: "571 555 0100", label: "home" }, { number: "(703) 555-0101", label: "mobile" }] },
      { id: "b", firstName: "Amy", lastName: "B", phoneNumbers: [{ number: "+1 (202) 555-0102", label: "iPhone" }] },
      { id: "c", name: "No number", phoneNumbers: [] },
      { id: "d", name: "", phoneNumbers: [{ number: "5715550103" }] },
      { id: "e", name: "Amy B", phoneNumbers: [{ number: "202-555-0102" }] },
      { id: "f", name: "Short", phoneNumbers: [{ number: "911" }] },
    ]);
    expect(rows).toEqual([
      { id: "b", name: "Amy B", phone: "+12025550102" },
      { id: "a", name: "zed", phone: "7035550101" },
    ]);
  });
  it("numbers a text can go to", () => {
    expect(textableNumber("(571) 555-0142")).toBe("5715550142");
    expect(textableNumber("+44 20 7946 0958")).toBe("+442079460958");
    expect(textableNumber("911")).toBeNull();
    expect(textableNumber(null)).toBeNull();
  });
  it("search by any part of a name or 3+ digits", () => {
    const rows = contactRows([
      { id: "1", name: "Diego Ramos", phoneNumbers: [{ number: "5715550142" }] },
      { id: "2", name: "Kai T", phoneNumbers: [{ number: "7035550188" }] },
    ]);
    expect(searchContacts(rows, "ram").map((r) => r.id)).toEqual(["1"]);
    expect(searchContacts(rows, "703").map((r) => r.id)).toEqual(["2"]);
    expect(searchContacts(rows, "  ")).toHaveLength(2);
  });
});

describe("the words", () => {
  it("say the contacts stay on the phone, with no em dash", () => {
    for (const w of [CONTACTS_PRIVATE, CONTACTS_ASK_BODY, CONTACTS_PERMISSION]) expect(w).toMatch(/stay on your phone/);
    for (const w of [CONTACTS_ROW, CONTACTS_BODY, CONTACTS_OFF, CONTACTS_ASK_BODY, CONTACTS_PERMISSION]) {
      expect(w).not.toMatch(/—|\b(they|their)\b/i);
    }
  });
  it("iOS asks with exactly that sentence", () => {
    const app = JSON.parse(read("mobile/app.json")).expo;
    expect(app.ios.infoPlist.NSContactsUsageDescription).toBe(CONTACTS_PERMISSION);
    // the contacts library's own plugin is not used, so its default words can never ship
    expect(JSON.stringify(app.plugins)).not.toContain("expo-contacts");
  });
});

describe("on the phone", () => {
  const screen = read("mobile/app/friend/contacts.tsx");
  it("sends no contact to our server: no route call, no fetch", () => {
    expect(screen).not.toMatch(/fetch\(|api\(|APP_API|@\/api\/client|from "@\/api\/queries"/);
    // the only server read is the player's own invite text, already on Friends
    expect(screen).toMatch(/useFeed\(\)/);
  });
  it("opens Messages to one person with the player's own invite, the player sends it", () => {
    expect(screen).toMatch(/SMS\.sendSMSAsync\(\[c\.phone\], text\)/);
    expect(screen).toMatch(/f\.inviteText \?\? f\.invite/);
  });
  it("still works with contacts off: the iPhone's own picker, one at a time", () => {
    expect(screen).toMatch(/presentContactPickerAsync\(\)/);
    expect(screen).toMatch(/Linking\.openSettings\(\)/);
  });
  it("is on the Friends tab: the add-friend sheet and the empty card", () => {
    const friends = read("mobile/app/(free)/friends.tsx");
    expect(friends).toMatch(/router\.push\("\/friend\/contacts"\)/);
    expect(friends).toMatch(/label=\{CONTACTS_ROW\} onPress=\{showContacts\}/);
  });
});
