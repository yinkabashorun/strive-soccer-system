import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { QUOTE_LINE, quoteBoxH, quoteSize, cleanQuoteLook } from "@/lib/elite/card-look";
import { CARD_POINT } from "@/lib/elite/session-card";
import { ADD_ALL_MAX } from "@/lib/elite/suggestions";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

// THE DEEP DIVE (Coach Yinka, Dec 26 2026: "do a deep dive in the
// functionality to look for any wholes in the app in depth"): each hole the
// review found, held so it cannot open again.
describe("safety", () => {
  it("any real player can be blocked, and a waiting request goes with the block", () => {
    const acts = read("lib/elite/tracker-actions.ts");
    const fn = acts.slice(acts.indexOf("export async function blockPlayer("), acts.indexOf("export async function unblockPlayer("));
    expect(fn).not.toMatch(/shareAClub|elite_tracker_friends"\)\s*\.select/);
    expect(fn).toContain('.from("elite_tracker_friend_requests").delete().eq("requester", o.profileId).eq("recipient", friendId)');
  });
  it("a post on an open profile can be reported from the photo", () => {
    const acts = read("lib/elite/tracker-actions.ts");
    const fn = acts.slice(acts.indexOf("export async function reportPost("), acts.indexOf("// ---- Clubs"));
    expect(fn).toContain("commentTargetFor(");
    const grid = read("mobile/src/ProfileParts.tsx");
    // a friend's post, or a post you were tagged on (122) that someone else made
    expect(grid).toContain("onReport={\n          (!mine || open?.tag) && open && !open.tag?.youTagged");
    expect(read("mobile/src/PhotoViewer.tsx")).toContain("REPORT_REASONS");
  });
  it("contact matching has a ceiling a day", () => {
    const route = read("app/api/app/free/suggestions/contacts/route.ts");
    expect(route).toContain("rateLimit(`contacts-day:${viewer.profile.id}`, CONTACT_READS_A_DAY, 24 * 60 * 60_000)");
  });
});

describe("money", () => {
  it("an account is never deleted while its card could still be charged", () => {
    const del = read("lib/elite/account-delete.ts");
    const stop = del.indexOf('cancelSubscriptions(user.id, "now")');
    expect(stop).toBeGreaterThan(0);
    expect(del.indexOf("if (!stop.ok)")).toBeGreaterThan(stop);
    expect(del.indexOf("if (!stop.ok)")).toBeLessThan(del.indexOf("await removePlayerFiles"));
  });
  it("a second paid Strive Elite subscription on one account is stopped", () => {
    const pro = read("lib/elite/pro-server.ts");
    expect(pro).toContain("await stopDuplicate(hit.profileId, subscription, customer, s.id)");
    expect(pro).toMatch(/async function stopDuplicate[\s\S]*subscriptions\.cancel\(subscriptionId\)/);
  });
  it("the webhook writes one row per subscription, never a copy on a retry", () => {
    const hook = read("app/api/elite/stripe/webhook/route.ts");
    expect(hook).toContain('.eq("stripe_subscription_id", patch.stripe_subscription_id)');
  });
  it("a player's friends are read past 1,000", () => {
    const server = read("lib/elite/tracker-server.ts");
    const fn = server.slice(server.indexOf("export async function friendIdsOf("), server.indexOf("export async function friendIdsOf(") + 900);
    expect(fn).toContain("everyRow");
  });
});

describe("the card", () => {
  it("the phone and the server measure the quote's box the same way", () => {
    const theme = read("mobile/src/theme.ts");
    expect(theme).toContain(`export const HEAD_LINE = ${QUOTE_LINE};`);
    const text = "Doubt is only removed by action.";
    expect(quoteBoxH(text)).toBeCloseTo((quoteSize(text) * QUOTE_LINE * Math.ceil(text.length / 26)) / CARD_POINT);
    expect(read("mobile/src/SessionCard.tsx")).toContain("const boxH = quoteBoxH(text);");
    // a quote saved low on the card stays where it was put
    const look = cleanQuoteLook("mcgregor-see", JSON.stringify({ x: 20, y: 600, size: 1, font: "bold", color: "white" }));
    if (look.quoteStyle) expect(look.quoteStyle.y).toBeLessThanOrEqual(640);
  });
  it("a drag and a pinch at once never undo each other, and the page holds still", () => {
    const card = read("mobile/src/SessionCard.tsx");
    expect(card).toContain("lastPan.current");
    expect(card).toContain("lastScale.current");
    expect(card).not.toContain("start.current = at.current");
    expect(card).toContain("maxDistance: 8");
    expect(read("mobile/src/FormScreen.tsx")).toContain("scrollEnabled={!cardDragging}");
  });
  it("Make my card keeps the post's quote", () => {
    const src = read("mobile/src/card-source.ts");
    expect(src).toContain("quoteId: card.quoteId ?? null");
    expect(read("mobile/app/card.tsx")).toContain("useState<string | null>(() => src?.quoteId ?? null)");
  });
  it("a session's photo is the card before the post, and the quote is still while it sends", () => {
    const post = read("mobile/app/post.tsx");
    expect(post).toContain("{made || minutes > 0 ? (");
    expect(post).toContain("onQuoteStyle={busy ? undefined : setQuoteStyle}");
    expect(read("mobile/app/session/[n].tsx")).toContain("&min=${finish.added}");
  });
});

describe("friends", () => {
  it("Add all stays under the request route's own limit", () => {
    const route = read("app/api/app/free/friend/request/route.ts");
    const limit = Number(route.match(/limit: (\d+)/)?.[1]);
    expect(ADD_ALL_MAX).toBeLessThan(limit);
  });
  it("signing out forgets who this phone asked", () => {
    const acct = read("mobile/src/account.ts");
    expect(acct.match(/clearRequested\(\);/g)?.length).toBe(2);
  });
});
