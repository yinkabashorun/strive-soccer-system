import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CREW_INVITE_BODY,
  CREW_INVITE_WORDS,
  CREW_JOIN_WORDS,
  crewInviteTitle,
  crewStatLine,
  inviteJoinState,
  inviteRefusal,
  inviteRefusedLine,
  inviteRows,
} from "@/lib/elite/crew-invite";
import { KIND_TOPIC, NEVER_QUIET, crewInviteNotice, interruptionFor, noticeProblems } from "@/lib/elite/notices";
import { pushOf } from "@/lib/elite/notify";
import { KID_ROUTES } from "@/lib/elite/kid-mode";

// CREW INVITES (120, Coach Yinka Dec 28 2026): any member invites their
// accepted friends, an invited friend joins with one tap, strangers still
// ask the captain, crews only, one push at any hour ("who gaf").
const root = join(__dirname, "..");
const read = (f: string) => readFileSync(join(root, f), "utf8");
const code = (f: string) =>
  read(f)
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");

const ok = {
  crew: true,
  ended: false,
  inviterMember: true,
  friends: true,
  blocked: false,
  kid: false,
  inviteeMember: false,
  join: "ok" as const,
};

describe("who may invite whom", () => {
  it("a member invites an accepted friend into a crew", () => {
    expect(inviteRefusal(ok)).toBeNull();
  });
  it("only a member, only a friend, only a crew", () => {
    expect(inviteRefusal({ ...ok, inviterMember: false })).toBe("not_member");
    expect(inviteRefusal({ ...ok, friends: false })).toBe("not_friend");
    expect(inviteRefusal({ ...ok, crew: false })).toBe("not_a_crew");
  });
  it("never a kid, never across a block, never past a cap or a removal", () => {
    expect(inviteRefusal({ ...ok, kid: true })).toBe("kid");
    expect(inviteRefusal({ ...ok, blocked: true })).toBe("blocked");
    expect(inviteRefusal({ ...ok, join: "too_many" })).toBe("too_many");
    expect(inviteRefusal({ ...ok, join: "full" })).toBe("full");
    expect(inviteRefusal({ ...ok, join: "removed" })).toBe("removed");
    expect(inviteRefusal({ ...ok, join: "archived" })).toBe("ended");
    expect(inviteRefusal({ ...ok, inviteeMember: true })).toBe("in_crew");
  });
  it("a block is never explained, and the friend is named", () => {
    expect(inviteRefusedLine("blocked", "Kai")).toBe("You can't invite Kai to this crew.");
    expect(inviteRefusedLine("too_many", "Kai")).toBe("Kai is in 3 crews already.");
  });
  it("lists who can be invited first", () => {
    const rows = inviteRows([{ id: "a", name: "B", initials: "B", photo: null }, { id: "b", name: "A", initials: "A", photo: null }], new Set(["a"]), new Set());
    expect(rows.map((r) => r.state)).toEqual(["invite", "in"]);
  });
});

describe("the one tap is a join only for a standing invite", () => {
  const standing = { exists: true, accepted: false, ended: false, inviterStillIn: true, blocked: false };
  it("joins when the invite stands", () => {
    expect(inviteJoinState(standing)).toBe("join");
  });
  it("no invite, an ended crew, a friend who left or a block: no instant join", () => {
    expect(inviteJoinState({ ...standing, exists: false })).toBe("gone");
    expect(inviteJoinState({ ...standing, ended: true })).toBe("gone");
    expect(inviteJoinState({ ...standing, inviterStillIn: false })).toBe("gone");
    expect(inviteJoinState({ ...standing, blocked: true })).toBe("gone");
    expect(inviteJoinState({ ...standing, accepted: true })).toBe("joined");
  });
  it("the join goes through joinClub (caps, removals, the kid guard) and never writes a member row itself", () => {
    const server = code("lib/elite/crew-invite-server.ts");
    const answer = server.slice(server.indexOf("export async function answerCrewInvite"), server.indexOf("// ---- The invites waiting"));
    expect(answer).toContain("const joined = await joinClub(me, crew);");
    expect(answer.indexOf('if (state !== "join")')).toBeLessThan(answer.indexOf("joinClub(me, crew)"));
    expect(server).not.toMatch(/elite_tracker_club_members"\)\.insert/);
  });
  it("a stranger's code still asks the captain: the door's route is untouched", () => {
    const tracker = code("lib/elite/tracker-server.ts");
    const request = tracker.slice(tracker.indexOf("export async function requestClub"), tracker.indexOf("export async function requestClubByCode"));
    expect(request).toContain("elite_tracker_club_requests");
    expect(request).not.toContain("elite_club_invites");
  });
  it("crews only: a team (103) takes no invite", () => {
    const server = code("lib/elite/crew-invite-server.ts");
    expect(server).toContain("return teams.byId.has(club.id) ? null : club;");
  });
});

describe("the push", () => {
  const n = crewInviteNotice({ first: "Diego", crew: "Renegados FC", clubId: "33333333-3333-4333-8333-333333333333", inviteId: "44444444-4444-4444-8444-444444444444" });
  it("in his words, under the Crews switch, once per invite", () => {
    expect(n.title).toBe("Diego added you to Renegados FC");
    expect(n.title).toBe(crewInviteTitle("Diego", "Renegados FC"));
    expect(n.body).toBe(CREW_INVITE_BODY);
    expect(n.topic).toBe("clubs");
    expect(KIND_TOPIC.crew_invite).toBe("clubs");
    expect(n.key).toBe("crew_invite:44444444-4444-4444-8444-444444444444");
    expect(n.push).toBe(true);
    expect(noticeProblems(n)).toEqual([]);
  });
  it("is NOT held back or made quiet at night: the crew kinds only, by his word", () => {
    // crew_invite (Dec 28 2026: "who gaf"), and the crew chat's push that
    // follows it ("No quiet hours for crew pushes", the crew home)
    expect([...NEVER_QUIET]).toEqual(["crew_invite", "crew_chat"]);
    expect(interruptionFor("crew_invite", { hour: 23, minute: 30 })).toBe("active");
    expect(interruptionFor("crew_invite", { hour: 3, minute: 0 })).toBe("active");
    expect(pushOf(n, new Date("2026-12-28T08:00:00Z")).quiet).toBe(false); // 3 AM New York
    // every other kind still arrives quietly at night
    expect(interruptionFor("friend_post", { hour: 23, minute: 30 })).toBe("passive");
  });
  it("is sent once: the invite's own row is the claim, and a repeat sends nothing", () => {
    const server = code("lib/elite/crew-invite-server.ts");
    const send = server.slice(server.indexOf("export async function sendCrewInvite"), server.indexOf("// ---- The invited friend"));
    expect(send.indexOf(".insert(")).toBeLessThan(send.indexOf("notifyProfile("));
    expect(send).toContain('if (error.code === "23505") return { ok: true, state: "invited" };');
    expect(send.match(/notifyProfile\(/g)).toHaveLength(1);
    // the free-app sender's night drop is never on this path
    expect(send).not.toMatch(/isQuietTime/);
  });
  it("opens the invite screen", () => {
    expect(n.path).toBe("/log/clubs?invite=33333333-3333-4333-8333-333333333333");
  });
});

describe("the routes", () => {
  it("are free-app routes a kid account never reaches", () => {
    for (const f of ["app/api/app/free/clubs/[id]/invite/route.ts", "app/api/app/free/clubs/[id]/invited/route.ts"]) {
      const src = code(f);
      expect(src).toMatch(/access: "free_app"/);
      expect(src).not.toMatch(/createServiceClient|\.from\(/);
    }
    expect(KID_ROUTES.has("free-club-invite")).toBe(false);
    expect(KID_ROUTES.has("free-club-invited")).toBe(false);
  });
  it("fail closed and quietly until 120 is applied", () => {
    const server = code("lib/elite/crew-invite-server.ts");
    expect(server).toContain('["42P01", "PGRST205", "PGRST200"]');
    expect(server).toContain("available: false");
  });
});

describe("migration 120", () => {
  const sql = read("supabase/migrations/120_crew_invites.sql")
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .toLowerCase();
  it("is additive and idempotent", () => {
    expect(sql).not.toMatch(/\bdrop\b|\bdelete from\b|\btruncate\b|\bupdate public\.|alter policy/);
    expect(sql).toContain("create table if not exists public.elite_club_invites");
    expect(sql).toContain("unique (club_id, invitee)");
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("using (public.elite_is_coach())");
    expect(sql).not.toMatch(/for (insert|update|delete|all)/);
  });
});

describe("the words", () => {
  it("never 'they', no long dashes, no exclamation marks", () => {
    const all = [...Object.values(CREW_INVITE_WORDS), CREW_JOIN_WORDS.eyebrow, CREW_JOIN_WORDS.notNow, CREW_JOIN_WORDS.gone, CREW_JOIN_WORDS.invitedBy("Diego"), CREW_JOIN_WORDS.join("X"), crewStatLine(3, 45)];
    for (const w of all) {
      expect(w).not.toMatch(/\b(they|them|their)\b/i);
      expect(w).not.toMatch(/[—–!]/);
    }
  });
});

describe("the story card carries the crew code, not a QR (Dec 28 2026)", () => {
  it("shows the code big and how to use it, and no QR code", async () => {
    const { readFileSync } = await import("node:fs");
    const card = readFileSync("mobile/src/CrewInviteCard.tsx", "utf8");
    expect(card).not.toMatch(/QrCode/);
    // no faces on a public story (his yes, Dec 28 2026)
    expect(card).not.toMatch(/\bfaces[:=,]|<Image|\.map\(\(f/);
    expect(card).toContain('CREW_CODE_EYEBROW = "Crew code"');
    expect(card).toContain('CREW_CODE_HOW = "Get Strive Soccer and type it in Crews"');
    expect(readFileSync("mobile/app/club/[id]/invite.tsx", "utf8")).toContain("code={c.share?.code");
  });
});
