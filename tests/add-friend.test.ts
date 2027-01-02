import { beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  ADD_BY_LINK,
  ADD_MY_CODE,
  SEND_LINK_DETAIL,
  SEND_LINK_ROW,
  ADD_MY_CODE_DETAIL,
  ADD_OFFLINE,
  MY_CODE_BODY,
  MY_CODE_SAID,
  MY_CODE_SEND,
  MY_CODE_TITLE,
  myCodeLine,
} from "@/lib/elite/friend-add";
import {
  INVITE_NOT_NOW,
  INVITE_NOT_ONE,
  INVITE_ROUTE,
  inviteAsTyped,
  inviteClubButton,
  inviteFriendButton,
  inviteFriendTitle,
  inviteFromLink,
  inviteFromParams,
  inviteRoute,
  routeForLink,
} from "@/lib/elite/friend-link";
import { APP_DOMAIN, APP_LINK_PATHS, APP_SCHEME, IOS_APP_ID } from "@/lib/elite/app-identity";
import { orgCoachLink } from "@/lib/elite/official-teams";
import { DOOR_OWN_CODE, doorCodeFrom, friendShareText } from "@/lib/elite/free-door";
import { clubLink, joinLink } from "@/lib/elite/tracker";

// ADD A FRIEND (Nov 26 2026), in the iPhone app: by showing your own QR
// code, and an invite link that opens the app. NEW PEOPLE COME IN BY LINK
// ONLY (Coach Yinka, Nov 30 2026): the typed @username screen is gone, and
// the route it called refuses every call and looks nobody up. What is held
// here is that none of it loosens who can become a friend:
//   - nobody is looked up by name: no screen to type one, no route that
//     answers one
//   - the QR code holds the invite link and nothing else
//   - the site hands the app the invite page only, to the same app the
//     phone's build names
//   - a link is read by one pure rule, moves nobody past a gate, and never
//     sends a request without a tap

const root = join(__dirname, "..");
const read = (p: string) => readFileSync(join(root, p), "utf8");
// code only: a rule explained in a comment is not a use of the thing
const code = (p: string) =>
  read(p)
    .split("\n")
    .filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("{/*"))
    .join("\n");
const APP = "https://thestriveapp.com";

// ---- the server, with its lookups stood in for ----------------------------

const s = {
  clubs: {} as Record<string, { id: string; name: string; kind: string; archived_at: string | null }>,
  codes: {} as Record<string, { first: string; initials: string }>,
};

vi.mock("@/lib/elite/supabase/server", () => ({ createServiceClient: () => ({}), isSupabaseConfigured: () => true }));
vi.mock("@/lib/elite/tracker-server", () => ({
  clubByCode: async (_admin: unknown, c: string) => s.clubs[c] ?? null,
  inviteLandingFor: async (ref: string | null) => (ref && s.codes[ref] ? { kind: "friend", ...s.codes[ref] } : null),
}));

const me = (username: string | null = "marcus.b") =>
  ({
    profile: { id: "me", role: "player", full_name: "Marcus Bryant", email: "m@example.com", avatar_color: "#000" },
    role: "player",
    playerId: null,
    demo: false,
    setup: { available: true, username, hasPhoto: true, photoKey: "k" },
  }) as never;

beforeEach(() => {
  s.clubs = { WXYZ6789: { id: "c1", name: "Sunday Pickup", kind: "player", archived_at: null } };
  s.codes = { ABCD2345: { first: "Kai", initials: "KM" } };
});

describe("new people come in by link only", () => {
  it("nobody is looked up by a typed @username: no screen, and the old route refuses every call", async () => {
    expect(existsSync(join(root, "mobile/app/friend/add.tsx"))).toBe(false);
    const route = code("app/api/app/free/friend/ask/route.ts");
    expect(route).toContain("appJson({ ok: false, error: ADD_BY_LINK }, 410)");
    expect(route).not.toMatch(/askFriendByUsername|accountByUsername|requestFriend|createServiceClient|\.from\(|readJson/);
    const server = code("lib/elite/friend-add-server.ts");
    expect(server).not.toMatch(/askFriendByUsername|accountByUsername|requestFriend/);
    // an older build's screen shows the line, which says how a friend is added now
    expect(ADD_BY_LINK).toBe("Add a friend with your link. Send it, or show your QR code, from the Friends tab.");
    const api = code("mobile/src/api/free.ts");
    expect(api).not.toMatch(/askFriend|freeFriendAsk/);
  });

  it("the only reader of the invite lookups is the code route", () => {
    const walk = (dir: string): string[] =>
      readdirSync(join(root, dir)).flatMap((n) => {
        const p = `${dir}/${n}`;
        return statSync(join(root, p)).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
      });
    const users = ["app", "lib", "components"].flatMap(walk).filter((f) => /from ["'][^"']*friend-add-server["']/.test(read(f)));
    expect(users.sort()).toEqual(["app/api/app/free/code/route.ts"]);
  });

  it("the words are short, plain, and say the whole thing", () => {
    for (const l of [ADD_BY_LINK, ADD_MY_CODE, ADD_MY_CODE_DETAIL, MY_CODE_BODY, MY_CODE_SEND, MY_CODE_TITLE, SEND_LINK_ROW, SEND_LINK_DETAIL, ADD_OFFLINE]) {
      expect(l, l).not.toMatch(/—|\bthey\b|\bthem\b|\btheir\b/i);
    }
  });
});

describe("my code", () => {
  const screen = code("mobile/app/friend/code.tsx");

  it("the QR code holds the player's own invite link, the one Send my link shares", () => {
    expect(screen).toContain("<QrCode text={y.invite} size={side} said={MY_CODE_SAID} />");
    // what the server sends as `invite` is the join link with their own code
    const server = code("lib/elite/free-app-server.ts");
    const you = server.slice(server.indexOf("export async function freeYouFor("), server.indexOf("export async function appProfileFor("));
    expect(you).toContain("invite: joinLink(APP_URL, tracker.referral_code)");
    // and that link, read back by a camera, is the same code as a teammate's
    const link = joinLink(APP, "ABCD2345");
    expect(link).toBe("https://thestriveapp.com/join?ref=ABCD2345");
    expect(inviteFromLink(link)).toEqual({ code: "ABCD2345", kind: "friend" });
    // the letters under the picture are read out of the same link
    expect(screen).toContain("doorCodeFrom(y.invite)?.code");
    expect(doorCodeFrom(link)?.code).toBe("ABCD2345");
    expect(myCodeLine("ABCD2345")).toBe("My code: ABCD2345");
    expect(friendShareText({ code: "ABCD2345", link })).toContain(link);
  });

  it("is drawn dark on white with its margin, on the phone, and nothing else is in it", () => {
    const qr = code("mobile/src/QrCode.tsx");
    expect(qr).toContain('<Rect x={0} y={0} width={grid} height={grid} fill="#ffffff" />');
    expect(qr).toContain('<Path d={d} fill="#000000" />');
    expect(qr).toContain("accessibilityLabel={said}");
    expect(qr).not.toMatch(/gold|<Image|uri:/);
    const maker = code("mobile/src/qr.ts");
    expect(maker).toContain('import qrcode from "qrcode-generator";');
    expect(maker).toContain("export const QUIET_ZONE = 4;");
    // made on the phone: no picture is fetched and the link is sent nowhere
    for (const f of ["mobile/src/qr.ts", "mobile/src/QrCode.tsx"]) expect(code(f), f).not.toMatch(/fetch\(|@\/api\/|https?:\/\//);
    // one plain-JavaScript package, pinned, and the app has no scanner. The
    // one camera library (expo-camera, the app's own camera for photos,
    // Dec 2 2026) never reads a code: no barcode prop anywhere in the app
    const pkg = JSON.parse(read("mobile/package.json")) as { dependencies: Record<string, string> };
    expect(pkg.dependencies["qrcode-generator"]).toBe("2.0.4");
    // expo-contacts (Dec 3 2026) only lists the player's own contacts on the
    // phone for a text invite (tests/contact-invite.test.ts); no location
    expect(Object.keys(pkg.dependencies).filter((n) => /camera|barcode|scanner|contacts|location/i.test(n))).toEqual(["expo-camera", "expo-contacts"]);
    expect(code("mobile/app/camera.tsx")).not.toMatch(/barcode|onBarcodeScanned/i);
  });

  it("shows whose it is and has the one button, with no way to look anyone up", () => {
    expect(screen).toContain("@{username}");
    expect(screen).toContain("myCodeLine(code)");
    expect(screen).toContain("Share.share(inviteShare(y))");
    expect(screen.match(/<Button\b/g)?.length).toBe(2); // Send my link, and Try again when it cannot be read
    expect(screen).not.toMatch(/<TextInput|askFriend|useInvite/);
  });
});

describe("the site hands the app the invite page, and nothing else", () => {
  const app = JSON.parse(read("mobile/app.json")).expo as { scheme: string; ios: { bundleIdentifier: string; associatedDomains: string[] } };

  it("applinks for /join and the coach link /team only, to the same app the phone's build names", async () => {
    const { GET } = await import("@/app/.well-known/apple-app-site-association/route");
    const file = (await GET().json()) as {
      applinks: { details: { appIDs: string[]; components: Record<string, unknown>[] }[] };
      webcredentials: { apps: string[] };
    };
    expect(file.applinks.details).toHaveLength(1);
    expect(file.applinks.details[0].appIDs).toEqual(["LPZWVS6D54.com.strivesoccer.elite"]);
    expect(file.applinks.details[0].appIDs).toEqual([IOS_APP_ID]);
    expect(file.applinks.details[0].components).toEqual([{ "/": "/join" }, { "/": "/join/*" }, { "/": "/team" }]);
    expect([...APP_LINK_PATHS]).toEqual(["/join", "/join/*", "/team"]);
    // saved passwords are as they were
    expect(file.webcredentials).toEqual({ apps: [IOS_APP_ID] });
    expect(Object.keys(file).sort()).toEqual(["applinks", "webcredentials"]);
    // the phone's half
    expect(IOS_APP_ID.endsWith(`.${app.ios.bundleIdentifier}`)).toBe(true);
    expect(app.ios.associatedDomains).toEqual([`webcredentials:${APP_DOMAIN}`, `applinks:${APP_DOMAIN}`]);
    expect(app.scheme).toBe(APP_SCHEME);
  });

  it("the page the link opens with no app installed is still the website's own", () => {
    expect(existsSync(join(root, "app/(join)/join/page.tsx"))).toBe(true);
    // and the website's page reads the same two codes
    const page = code("app/(join)/join/page.tsx");
    expect(page).toContain("cleanReferralCode(searchParams?.ref)");
    expect(page).toContain("cleanClubCode(searchParams?.club)");
  });
});

describe("what a link is, to the app", () => {
  it("a teammate's link and a club's link become the one screen that asks", () => {
    expect(inviteFromLink(joinLink(APP, "ABCD2345"))).toEqual({ code: "ABCD2345", kind: "friend" });
    expect(inviteFromLink(clubLink(APP, "WXYZ6789"))).toEqual({ code: "WXYZ6789", kind: "club" });
    expect(routeForLink(joinLink(APP, "ABCD2345"))).toBe("/friend/link?code=ABCD2345&kind=friend");
    expect(routeForLink(clubLink(APP, "WXYZ6789"))).toBe("/friend/link?code=WXYZ6789&kind=club");
    // a club's coach link (103) opens Start a team with the club code in it
    expect(inviteFromLink(orgCoachLink(APP, "CEDAR234"))).toEqual({ code: "CEDAR234", kind: "team" });
    expect(routeForLink(orgCoachLink(APP, "CEDAR234"))).toBe("/club/team-start?org=CEDAR234");
    expect(inviteFromLink("https://thestriveapp.com/team?ref=ABCD2345")).toBeNull();
    expect(inviteFromLink("https://thestriveapp.com/team?org=ABCD-234")).toBeNull();
    expect(inviteFromLink("https://evil.example/team?org=CEDAR234")).toBeNull();
    expect(inviteRoute({ code: "ABCD2345", kind: "friend" }).startsWith(INVITE_ROUTE)).toBe(true);
  });

  it("however the phone hands it over", () => {
    const friend = { code: "ABCD2345", kind: "friend" };
    for (const link of [
      "https://thestriveapp.com/join?ref=ABCD2345",
      "https://www.thestriveapp.com/join?ref=abcd2345",
      "HTTPS://THESTRIVEAPP.COM/join?ref=ABCD2345",
      "https://thestriveapp.com/join/?ref=ABCD2345",
      "https://thestriveapp.com/join?src=share&ref=ABCD2345#top",
      "https://thestriveapp.com/join?web=1&ref=ABCD2345",
      "/join?ref=ABCD2345",
      "join?ref=ABCD2345",
      "striveelite://join?ref=ABCD2345",
      "striveelite:///join?ref=ABCD2345",
      "  https://thestriveapp.com/join?ref=ABCD2345  ",
    ]) {
      expect(inviteFromLink(link), link).toEqual(friend);
    }
    // a link with both is the club's, as at the door
    expect(inviteFromLink("https://thestriveapp.com/join?ref=ABCD2345&club=WXYZ6789")).toEqual({ code: "WXYZ6789", kind: "club" });
  });

  it("anything else is not an invite, and opens home", () => {
    for (const link of [
      "garbage",
      "",
      "   ",
      "striveelite:///",
      "striveelite://settings",
      "/",
      "https://thestriveapp.com/",
      "https://thestriveapp.com/join",
      "https://thestriveapp.com/join?w=ABCD2345",
      "https://thestriveapp.com/join/extra?ref=ABCD2345",
      "https://thestriveapp.com/log?friend=ABCD2345",
      "https://thestriveapp.com/pro?ref=ABCD2345",
      "https://thestriveapp.com/settings",
      // a code that is not 8 letters and digits
      "https://thestriveapp.com/join?ref=ABCD234",
      "https://thestriveapp.com/join?ref=ABCD23456",
      "https://thestriveapp.com/join?ref=ABCD-234",
      "https://thestriveapp.com/join?ref=O0I1O0I1",
      "https://thestriveapp.com/join?club=",
      "https://thestriveapp.com/join?ref=%E0%A4%A",
      // somebody else's site, however it is dressed
      "https://evil.example/join?ref=ABCD2345",
      "https://thestriveapp.com.evil.example/join?ref=ABCD2345",
      "https://thestriveapp.com@evil.example/join?ref=ABCD2345",
      "https://evil.example/?https://thestriveapp.com/join?ref=ABCD2345",
      "//evil.example/join?ref=ABCD2345",
      "otherapp://join?ref=ABCD2345",
      "javascript:alert(1)//join?ref=ABCD2345",
      "https://thestriveapp.com/join?ref=ABCD2345".padEnd(601, "x"),
    ]) {
      expect(inviteFromLink(link), link).toBeNull();
      expect(routeForLink(link), link).toBe("/");
    }
    for (const raw of [null, undefined, 12, {}, ["https://thestriveapp.com/join?ref=ABCD2345"]]) {
      expect(inviteFromLink(raw)).toBeNull();
      expect(routeForLink(raw)).toBe("/");
    }
  });

  it("the screen reads its own address the same strict way", () => {
    expect(inviteFromParams({ code: "abcd2345", kind: "friend" })).toEqual({ code: "ABCD2345", kind: "friend" });
    expect(inviteFromParams({ code: "WXYZ6789", kind: "club" })).toEqual({ code: "WXYZ6789", kind: "club" });
    expect(inviteFromParams({ code: ["ABCD2345"], kind: ["club"] })).toEqual({ code: "ABCD2345", kind: "club" });
    // no word of whose it is: the server tries a club's, then a teammate's
    expect(inviteFromParams({ code: "ABCD2345" })).toEqual({ code: "ABCD2345", kind: null });
    expect(inviteFromParams({ code: "ABCD2345", kind: "admin" })).toEqual({ code: "ABCD2345", kind: null });
    for (const bad of [{}, { code: "" }, { code: "ABCD234" }, { code: 12345678 }, { code: "../../x" }, { kind: "friend" }]) {
      expect(inviteFromParams(bad)).toBeNull();
    }
  });

  it("the button hands the door the invite as the door already reads one", () => {
    expect(doorCodeFrom(inviteAsTyped({ code: "ABCD2345", kind: "friend" }))).toEqual({ code: "ABCD2345", kind: "friend" });
    expect(doorCodeFrom(inviteAsTyped({ code: "WXYZ6789", kind: "club" }))).toEqual({ code: "WXYZ6789", kind: "club" });
    expect(doorCodeFrom(inviteAsTyped({ code: "ABCD2345", kind: null }))).toEqual({ code: "ABCD2345", kind: null });
  });
});

describe("who an invite is from, before anything is sent", () => {
  const mine = { profile_id: "me", referral_code: "MYCD2345" } as never;
  const who = async (asked: { code: string; kind: "friend" | "club" | null }) => (await import("@/lib/elite/friend-add-server")).inviteFor(mine, asked);

  it("a teammate is a first name, initials and their own photo (Dec 5 2026), as the website shows a visitor, and nothing more", async () => {
    const res = await who({ code: "ABCD2345", kind: "friend" });
    expect(res).toMatchObject({ ok: true, kind: "friend", code: "ABCD2345", first: "Kai", initials: "KM", body: "When Kai accepts, you see each other's training and the photos you post." });
    expect(Object.keys(res).sort()).toEqual(["body", "code", "first", "initials", "kind", "ok", "photo"]);
    const server = code("lib/elite/friend-add-server.ts");
    const fn = server.slice(server.indexOf("export async function inviteFor("));
    expect(fn).toContain("inviteLandingFor(asked.code, null)");
    expect(fn).not.toMatch(/avatar|username|full_name|shortName/i);
  });

  it("a club is its name; a code with no word of whose it is tries the club first, as the door does", async () => {
    expect(await who({ code: "WXYZ6789", kind: "club" })).toMatchObject({
      ok: true,
      kind: "club",
      code: "WXYZ6789",
      id: "c1",
      name: "Sunday Pickup",
      body: "The crew's captain lets you in. Then you see the crew's training in your Crews feed, and the crew shows on your profile.",
    });
    expect((await who({ code: "WXYZ6789", kind: null })).ok && (await who({ code: "WXYZ6789", kind: null }))).toMatchObject({ kind: "club" });
    expect(await who({ code: "ABCD2345", kind: null })).toMatchObject({ ok: true, kind: "friend", first: "Kai" });
  });

  it("your own code, a club that ended and a code nobody has are said plainly", async () => {
    expect(await who({ code: "MYCD2345", kind: "friend" })).toEqual({ ok: false, error: DOOR_OWN_CODE });
    s.clubs.WXYZ6789.archived_at = "2026-11-01T00:00:00Z";
    expect(await who({ code: "WXYZ6789", kind: "club" })).toMatchObject({ ok: false, error: INVITE_NOT_ONE });
    expect(await who({ code: "ZZZZ9999", kind: null })).toEqual({ ok: false, error: INVITE_NOT_ONE });
    // a teammate's code asked for as a club's is not looked up as a teammate's
    expect(await who({ code: "ABCD2345", kind: "club" })).toEqual({ ok: false, error: INVITE_NOT_ONE });
  });

  it("the route only reads; the request is the door's own route, on the tap", () => {
    const route = code("app/api/app/free/code/route.ts");
    const get = route.slice(route.indexOf("export const GET"), route.indexOf("export const POST"));
    expect(get).toMatch(/appRoute\(\{ name: "free-code-who", access: "free_app", limit: 30 \}/);
    expect(get).toContain("inviteFor(tracker, asked)");
    expect(get).not.toMatch(/enterDoorCode|confirmFriend|requestFriend|askToJoin/);
  });
});

describe("a link never sends a request, and never moves anyone past a gate", () => {
  const intent = code("mobile/app/+native-intent.ts");
  const opener = code("mobile/src/InviteOpener.tsx");
  const store = code("mobile/src/invite.ts");
  const screen = code("mobile/app/friend/link.tsx");

  it("the link is read by the one shared rule, kept, and the app opens where it always does", () => {
    expect(intent).toContain('import { inviteFromLink } from "@shared/friend-link";');
    expect(intent).toContain("const invite = inviteFromLink(path);");
    expect(intent).toContain("if (invite) holdInvite(invite);");
    // home when the link started the app, nothing moves when it was open: never the invite's screen itself
    expect(intent.match(/return [^;]+;/g)).toEqual(['return initial ? "/" : null;']);
    // it cannot throw, and it calls nothing but the pure rule and the keeper
    expect(intent).toMatch(/try \{[\s\S]*\} catch \{/);
    expect(intent).not.toMatch(/@\/api\/|fetch\(|router\.|enterCode|sendInvite|askFriend/);
    expect(store).not.toMatch(/@\/api\/|fetch\(|AsyncStorage|SecureStore/);
  });

  it("the screen that asks is opened only for a player inside the free app", () => {
    // a kid account (kid mode, 116) never opens an invite
    expect(opener).toContain('const inside = area === "free" && me.data?.kid !== true && inArea(area, segments, hasTrain(state));');
    expect(opener).toContain("if (!held || !inside) return;");
    expect(opener).toContain("router.navigate(inviteRoute(invite) as Href)");
    // opening it sends nothing
    expect(opener).not.toMatch(/@\/api\/free|enterCode|sendInvite|askFriend|api</);
    // it is mounted once, beside the gatekeeper
    expect(code("mobile/app/_layout.tsx").match(/<InviteOpener \/>/g)).toHaveLength(1);
    // and the gatekeeper knows the screens it opens
    expect(code("mobile/src/navigation.ts")).toMatch(/const FREE_ROUTES = new Set\(\[[^\]]*"friend"[^\]]*\]\)/);
  });

  it("the request is made by the tap on the one button, and by nothing else", () => {
    // no effect on the screen at all: nothing runs because it opened
    expect(screen).not.toMatch(/useEffect|useLayoutEffect|useFocusEffect/);
    // the one send, inside the function the button calls
    expect(screen.match(/sendInvite\(/g)).toHaveLength(1);
    const send = screen.slice(screen.indexOf("async function send()"), screen.indexOf("// what the server said"));
    expect(send).toContain("await sendInvite(");
    expect(screen.match(/\bsend\(\)/g)).toEqual(["send()", "send()"]); // its definition, and the button's onPress
    expect(screen).toContain("onPress={() => void send()}");
    // what runs on opening is a read of who it is from
    expect(screen).toContain("const q = useInvite(asked);");
    const api = code("mobile/src/api/free.ts");
    const reader = api.slice(api.indexOf("export function useInvite("), api.indexOf("export const sendInvite"));
    expect(reader).toContain("api<AppInvite>(`${APP_API.freeCode}?code=");
    expect(reader).not.toMatch(/method: "POST"/);
    expect(api).toContain("export const sendInvite = (asked: AskedInvite) => enterCode(inviteAsTyped(asked));");
    // one way on and one way out; the club's or the friend's own photo
    // carries (Dec 5 2026), else the crest or the initials
    expect(screen).toContain("label={INVITE_NOT_NOW}");
    expect(screen).toContain("<Avatar uri={invite.photo} initials={invite.initials} size={88} />");
    expect(screen).toContain("photo={invite.photo} />");
  });

  it("a new player keeps the code: the door finds it already typed, and still has to tap", () => {
    const door = code("mobile/src/CodeDoor.tsx");
    expect(door).toContain('useState(() => doorInvite(heldInvite())?.code ?? "")');
    expect(door).toContain("if (own) setCode((typed) => (typed.trim() ? typed : own.code));");
    // a coach link's club code is never typed at the door
    expect(door).toContain('i && i.kind !== "team" ? i : null');
    // used or turned down, it is not brought up again
    expect(door.match(/dropInvite\(\);/g)).toHaveLength(2);
    // the door's effect types the code in; it does not send it
    const effect = door.slice(door.indexOf("useEffect("), door.indexOf("function noCode()"));
    expect(effect).not.toMatch(/enterCode|use\(\)/);
  });

  it("a player already in the free app who opens a teammate's link is adding a friend, not being brought in (after the first days)", () => {
    const door = code("lib/elite/free-door-server.ts");
    // after a new account's first days (Dec 1 2026: in those days a friend's
    // code still names who brought them in, the iPhone having dropped the link)
    expect(door).toContain("(!input.intake?.answers && !input.tracker.quiz_done_at && input.intake?.later !== true) ||");
    expect(door).toContain("referralOpen(input.tracker.created_at, Date.now());");
  });
});

describe("in the app", () => {
  it("Show my QR code is one quiet row under the invite on Friends, and My code is beside the invite on You", () => {
    const friends = code("mobile/app/(free)/friends.tsx");
    expect(friends).toContain('const showCode = () => router.push("/friend/code");');
    expect(friends).toContain("accessibilityLabel={ADD_MY_CODE}");
    // the typed @username screen is gone for good: new friends come by link
    // or QR code only. The add-friend button at the top (Nov 30 2026) offers
    // exactly those two.
    expect(friends).not.toMatch(/friend\/add/);
    // from Dec 26 2026 the button opens the Add friends screen: contacts,
    // the link, the QR code and a code are its four tiles
    expect(friends).toContain('const addFriendSheet = () => router.push("/friend/suggested");');
    const hub = code("mobile/app/friend/suggested.tsx");
    for (const t of ["TILE_CONTACTS", "TILE_LINK", "TILE_QR", "TILE_CODE"]) expect(hub).toContain(`label={${t}}`);
    // under the squad card and the invite, never above the feed; with no
    // friends yet it is the quiet second button in the one card (Nov 30 2026)
    expect(friends.indexOf("<Press onPress={showCode}")).toBeGreaterThan(friends.indexOf("<SquadCard"));
    expect(friends).toContain("label={ADD_MY_CODE} onPress={showCode} />");
    const you = code("mobile/app/(free)/me.tsx");
    expect(you).toContain('<SettingRow label={MY_CODE_TITLE} detail={ADD_MY_CODE_DETAIL} onPress={() => router.push("/friend/code")} />');
    // nothing in the app opens a screen to type a name into
    const walk = (dir: string): string[] =>
      readdirSync(join(root, dir)).flatMap((n) => {
        const p = `${dir}/${n}`;
        return statSync(join(root, p)).isDirectory() ? (n === "node_modules" ? [] : walk(p)) : /\.(ts|tsx)$/.test(n) ? [p] : [];
      });
    for (const f of [...walk("mobile/app"), ...walk("mobile/src")]) expect(code(f), f).not.toMatch(/["']\/friend\/add["']/);
  });

  it("the example data answers every call", () => {
    const fx = code("mobile/src/api/fixtures.ts");
    expect(fx).not.toContain('if (at === "friend/ask") {');
    expect(fx).toContain('if (at === "friends") return fixtureFriends();');
    expect(fx).toContain('if (at.startsWith("code?")) {');
    // an invite opened by a player already in the free app moves nothing on the example account
    expect(fx).toMatch(/if \(l\.stage === "ready"\) \{\s*return typed\.kind === "club"/);
  });

  it("the simulator pictures the search, the code and the invite, and taps through them", () => {
    const shots = read("mobile/sim/shots.sh");
    expect(shots).toContain("60-search-friends|locked|search|10");
    expect(shots).not.toContain("friend/add");
    expect(shots).toContain("61-my-code|locked|friend/code|11");
    expect(shots).toContain("62-invite-link|locked|friend/link?code=EXAMPLE2|11");
    expect(existsSync(join(root, "mobile/sim/flows/17-add-a-friend.yaml"))).toBe(false);
    const flow = read("mobile/sim/flows/17-find-friends.yaml");
    expect(flow).toContain('tapOn: "Search players"');
    expect(flow).toContain('visible: "No player by that name."');
    // find anyone (Dec 7 2026): a findable player found, added, and the public card
    expect(flow).toContain('tapOn: "Add Luca P. as a friend"');
    expect(flow).toContain("visible: \"Add Luca as a friend to see Luca's training photos.\"");
    expect(flow).toContain('tapOn: "Crews feed"');
    expect(flow).toContain(`visible: "${MY_CODE_SAID}"`);
  });

  it("what only two phones can show is on the phone checklist", () => {
    const list = read("docs/app-store/native-device-checklist.md");
    expect(list).toContain("Adding a friend in person");
    for (const line of ["another iPhone's Camera", "a link in Messages", "with the app not installed", "the request arrives on the other phone"]) {
      expect(list.toLowerCase(), line).toContain(line.toLowerCase());
    }
  });
});

describe("a refused Add says why, on screen (Dec 28 2026)", () => {
  it("the Add button shows the reason in a box, wherever it sits", () => {
    const pill = readFileSync("mobile/src/AddFriendPill.tsx", "utf8");
    expect(pill).toContain('ADD_FAILED_TITLE = "Request not sent"');
    expect((pill.match(/Alert\.alert\(ADD_FAILED_TITLE/g) ?? []).length).toBe(2);
    expect(pill).not.toMatch(/onNote/);
  });
});

describe("friends' faces are never dimmed (Dec 28 2026)", () => {
  it("the row of faces on Friends uses no lit={...} and a ring for trained today", () => {
    const friends = readFileSync("mobile/app/(free)/friends.tsx", "utf8");
    expect(friends).not.toMatch(/lit=\{/);
    expect(friends).toContain("ring={x.active}");
  });
});
