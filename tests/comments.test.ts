import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  COMMENT_MAX,
  COMMENT_REPORT_REASONS,
  COMMENT_WORDS,
  COMMENTS_PER_DAY,
  cleanComment,
  cleanCommentReason,
  commentAgo,
  commentButtonLabel,
  mayDeleteComment,
  mayReportComment,
  visibleComments,
  type CommentRow,
} from "@/lib/elite/comments";
import { mayViewPhoto, mayViewProfilePhoto, type PhotoViewer, type PostRow } from "@/lib/elite/tracker";

// COMMENTS ON POSTS (Coach Yinka, Dec 10 2026: "And allow comments").
const root = join(__dirname, "..");
const code = (p: string) => readFileSync(join(root, p), "utf8");
const today = "2026-12-10";

function post(owner: string, extra: Partial<PostRow> = {}): PostRow {
  return {
    id: `${owner}-post`,
    profile_id: owner,
    trained_on: today,
    minutes: 45,
    kind: "training",
    created_at: `${today}T15:00:00Z`,
    photo_path: `${owner}/a.jpg`,
    caption: null,
    removed_at: null,
    audience: "all",
    ...extra,
  } as PostRow;
}
function viewer(extra: Partial<PhotoViewer> = {}): PhotoViewer {
  return { id: "me", staff: false, friendIds: new Set(), clubmateIds: new Set(), unlocked: true, reported: new Set(), ...extra };
}
const mayComment = (p: PostRow, v: PhotoViewer) => mayViewProfilePhoto(p, v, today) || mayViewPhoto(p, v, today);

describe("who may comment: anyone who may see the post", () => {
  it("a friend, a clubmate, anyone on an open profile, and the owner", () => {
    expect(mayComment(post("t"), viewer({ friendIds: new Set(["t"]) }))).toBe(true);
    expect(mayComment(post("t"), viewer({ clubmateIds: new Set(["t"]) }))).toBe(true);
    expect(mayComment(post("t"), viewer({ openOwnerIds: new Set(["t"]) }))).toBe(true);
    expect(mayComment(post("me"), viewer())).toBe(true);
    // a stranger whose account is private (not in openOwnerIds): no
    expect(mayComment(post("t"), viewer())).toBe(false);
    // a removed post or one the viewer reported: no
    expect(mayComment(post("t", { removed_at: "2026-12-09T00:00:00Z" }), viewer({ friendIds: new Set(["t"]) }))).toBe(false);
    expect(mayComment(post("t"), viewer({ friendIds: new Set(["t"]), reported: new Set(["t-post"]) }))).toBe(false);
  });

  it("the server reads the post by id and judges it in one place, never across a block", () => {
    const server = code("lib/elite/tracker-server.ts");
    const fn = server.slice(server.indexOf("export async function commentTargetFor("), server.indexOf("// One entry in a player's own week"));
    expect(fn).toContain("if (blockedEitherWay(blocks, profileId, ownerId)) return null;");
    expect(fn).toContain("openPostsAmong(admin, [ownerId])");
    expect(fn).toContain("if (!mayViewProfilePhoto(post, viewer, today) && !mayViewPhoto(post, viewer, today)) return null;");
    const comments = code("lib/elite/comments-server.ts");
    // every write and every report checks the post first
    expect(comments.match(/commentTargetFor\(admin, profileId, await postById\(/g)).toHaveLength(3);
  });
});

describe("a comment", () => {
  it("is 1 to 300 characters, trimmed, spaces folded", () => {
    expect(cleanComment("  Clean  \n touch ")).toEqual({ ok: true, body: "Clean touch" });
    expect(cleanComment("   ")).toEqual({ ok: false, error: COMMENT_WORDS.empty_body });
    expect(cleanComment(5)).toEqual({ ok: false, error: COMMENT_WORDS.empty_body });
    expect(cleanComment("a".repeat(COMMENT_MAX)).ok).toBe(true);
    expect(cleanComment("a".repeat(COMMENT_MAX + 1))).toEqual({ ok: false, error: COMMENT_WORDS.tooLong });
  });

  it("goes through the word filter and the daily limit on the server", () => {
    const s = code("lib/elite/comments-server.ts");
    expect(s).toContain("if (isOffensive(cleaned.body)) return fail(OFFENSIVE_MESSAGE);");
    expect(s).toContain("if ((count ?? 0) >= COMMENTS_PER_DAY) return fail(COMMENT_WORDS.dayCap);");
    expect(COMMENTS_PER_DAY).toBe(30);
  });

  it("the button says how many", () => {
    expect(commentButtonLabel(0)).toBe("Comment");
    expect(commentButtonLabel(1)).toBe("1 comment");
    expect(commentButtonLabel(12)).toBe("12 comments");
  });

  it("says how long ago", () => {
    const now = Date.parse("2026-12-10T15:00:00Z");
    expect(commentAgo("2026-12-10T14:59:40Z", now)).toBe("Just now");
    expect(commentAgo("2026-12-10T14:55:00Z", now)).toBe("5m");
    expect(commentAgo("2026-12-10T12:00:00Z", now)).toBe("3h");
    expect(commentAgo("2026-12-08T15:00:00Z", now)).toBe("2d");
    expect(commentAgo("2026-11-19T15:00:00Z", now)).toBe("3w");
  });
});

describe("what a viewer sees", () => {
  const row = (id: string, who: string, at: string, removed: string | null = null): CommentRow => ({
    id,
    log_id: "p",
    profile_id: who,
    body: "x",
    created_at: at,
    removed_at: removed,
  });
  it("oldest first, never removed, never across a block, never one the viewer reported", () => {
    const rows = [
      row("c3", "a", "2026-12-10T03:00:00Z"),
      row("c1", "a", "2026-12-10T01:00:00Z"),
      row("c2", "blocked", "2026-12-10T02:00:00Z"),
      row("c4", "a", "2026-12-10T04:00:00Z", "2026-12-10T05:00:00Z"),
      row("c5", "a", "2026-12-10T05:00:00Z"),
    ];
    const shown = visibleComments(rows, { blockedIds: new Set(["blocked"]), reportedIds: new Set(["c5"]) });
    expect(shown.map((r) => r.id)).toEqual(["c1", "c3"]);
  });
});

describe("delete and report", () => {
  it("the writer or the post's owner deletes; nobody reports their own", () => {
    expect(mayDeleteComment({ viewerId: "a", authorId: "a", postOwnerId: "o" })).toBe(true);
    expect(mayDeleteComment({ viewerId: "o", authorId: "a", postOwnerId: "o" })).toBe(true);
    expect(mayDeleteComment({ viewerId: "x", authorId: "a", postOwnerId: "o" })).toBe(false);
    expect(mayReportComment({ viewerId: "a", authorId: "a" })).toBe(false);
    expect(mayReportComment({ viewerId: "x", authorId: "a" })).toBe(true);
  });

  it("reasons are the four on the sheet", () => {
    expect(COMMENT_REPORT_REASONS.map((r) => r.id)).toEqual(["inappropriate", "bullying", "spam", "other"]);
    expect(cleanCommentReason("spam")).toBe("spam");
    expect(cleanCommentReason("not_training")).toBeNull();
  });

  it("a report texts the coaches once and the coach queue shows it", () => {
    const actions = code("lib/elite/comments-actions.ts");
    expect(actions).toContain("if (res.first) {");
    expect(actions).toContain("textCoaches(commentReportText(");
    expect(code("app/(coach)/coach/free/page.tsx")).toContain("<CommentReports reports={commentReports} />");
    const queue = code("components/elite/CommentReports.tsx");
    expect(queue).toContain("Reported comments");
    expect(queue).toContain("Remove the comment");
    expect(queue).toContain("No action");
  });
});

describe("no notification for a comment", () => {
  it("nothing in the comment files sends a push, a bell row or a text to a player", () => {
    for (const f of ["lib/elite/comments.ts", "lib/elite/comments-server.ts", "lib/elite/comments-actions.ts"]) {
      const s = code(f);
      expect(s, f).not.toMatch(/sendPush|notify\(|elite_notifications|sendSms|noticeProps/);
    }
  });
});

describe("migration 105", () => {
  const sql = code("supabase/migrations/105_post_comments.sql");
  it("two tables, row security, a coach-read policy each, no player policy, no drop", () => {
    expect(sql).toContain("create table if not exists public.elite_log_comments");
    expect(sql).toContain("create table if not exists public.elite_comment_reports");
    expect(sql).toContain("references public.elite_training_logs(id) on delete cascade");
    expect(sql).toContain("references public.elite_profiles(id) on delete cascade");
    expect(sql).toContain("check (char_length(body) between 1 and 300)");
    expect(sql).toContain("unique (comment_id, reporter_id)");
    expect((sql.match(/enable row level security/g) ?? []).length).toBe(2);
    expect((sql.match(/create policy/g) ?? []).length).toBe(2);
    expect((sql.match(/using \(public\.elite_is_coach\(\)\)/g) ?? []).length).toBe(2);
    expect(sql).not.toMatch(/\bdrop\s+(table|policy|column|index|constraint|trigger)/i);
  });

  it("the code fails soft until it is applied", () => {
    const s = code("lib/elite/comments-server.ts");
    expect(s).toContain('["42P01", "PGRST205", "PGRST200"]');
    expect(s).toContain("COMMENT_WORDS.notReady");
    const t = code("lib/elite/tracker-server.ts");
    const counts = t.slice(t.indexOf("export async function commentCountsFor("), t.indexOf("// The post a comment is for"));
    expect(counts).toContain("if (error) return out;");
  });
});

describe("the iPhone app", () => {
  it("the comment button is under every feed post and on a profile photo", () => {
    const feed = code("mobile/src/FeedCards.tsx");
    expect(feed.match(/<CommentButton postId=\{card\.id\} count=\{card\.comments\} \/>/g)).toHaveLength(2);
    expect(code("mobile/src/ProfileParts.tsx")).toContain("comments={open ? { postId: open.post.id, count: open.post.comments } : undefined}");
    expect(code("mobile/src/PhotoViewer.tsx")).toContain("<CommentButton postId={comments.postId} count={comments.count} onOpen={close} />");
  });

  it("the screen is in the free app's area, its box rides on the keyboard, and its words are shared", () => {
    expect(code("mobile/src/navigation.ts")).toMatch(/FREE_ROUTES = new Set\(\[[^\]]*"comments"/);
    const screen = code("mobile/app/comments/[id].tsx");
    expect(screen).toContain("<FormScreen safeTop footer={footer}");
    expect(screen).toContain("onFocus={reveal}");
    expect(screen).toContain("{COMMENT_WORDS.empty}");
    expect(screen).toContain("placeholder={COMMENT_WORDS.placeholder}");
    expect(COMMENT_WORDS.empty).toBe("No comments yet. Be the first.");
  });

  it("the words name the person and carry no long dash", () => {
    const words = Object.values(COMMENT_WORDS).join(" ");
    expect(words).not.toMatch(/\b(they|them|their)\b/i);
    expect(words).not.toContain("—");
  });
});
