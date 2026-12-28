// COMMENTS ON POSTS (105), the server half. NOT a server action: the
// signed-in viewer is resolved by the caller (comments-actions.ts, the app's
// routes), who is acting never comes from the browser, and only then is the
// service client used here.
//
// FAILS SOFT until 105 is applied: a missing table reads as no comments and
// a count of 0, and writing one says comments are not ready yet.
import { COMMENT_POST_COLUMNS, commentBlockedAmong, commentTargetFor, commentsReportedBy, namesOf, avatarsOf, type Admin } from "./tracker-server";
export { commentCountsFor } from "./tracker-server";
import { initialsOf, type PostRow } from "./tracker";
import { isOffensive, OFFENSIVE_MESSAGE } from "./text-filter";
import { mentionLinksFor } from "./social-batch-server";
import { mentionHandles } from "./social-batch";
import {
  COMMENTS_PER_DAY,
  COMMENTS_SHOWN_MAX,
  COMMENT_WORDS,
  cleanComment,
  commentAgo,
  mayDeleteComment,
  mayReportComment,
  visibleComments,
  type CommentRow,
  type CommentsView,
  type CommentReportReason,
} from "./comments";

type Fail = { ok: false; error: string };
const fail = (error: string): Fail => ({ ok: false, error });
const COLUMNS = "id, log_id, profile_id, body, created_at, removed_at";

// The post a comment is for, by its id; whether this viewer may see it is
// decided in tracker-server.ts commentTargetFor (never across a block).
async function postById(admin: Admin, logId: string): Promise<PostRow | null> {
  const { data } = await admin.from("elite_training_logs").select(COMMENT_POST_COLUMNS).eq("id", logId).maybeSingle();
  return (data as PostRow | null) ?? null;
}

// The comment tables are not there yet (105 not applied).
export function missingCommentTables(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return ["42P01", "PGRST205", "PGRST200"].includes(error.code ?? "") || /elite_(log_comments|comment_reports)/i.test(error.message ?? "");
}

// A post's comments, oldest first, for one viewer who may see the post.
export async function commentsOf(admin: Admin, profileId: string, logId: string, today: string): Promise<CommentsView | null | "missing"> {
  const target = await commentTargetFor(admin, profileId, await postById(admin, logId), today);
  if (!target) return null;
  const { data, error } = await admin
    .from("elite_log_comments")
    .select(COLUMNS)
    .eq("log_id", logId)
    .is("removed_at", null)
    .order("created_at", { ascending: false })
    .limit(COMMENTS_SHOWN_MAX);
  if (error) return missingCommentTables(error) ? "missing" : null;
  const rows = (data as CommentRow[] | null) ?? [];
  const ownerId = target.post.profile_id;
  const [blockedIds, reportedIds] = await Promise.all([
    commentBlockedAmong(admin, profileId, rows.map((r) => r.profile_id)),
    commentsReportedBy(admin, profileId),
  ]);
  const shown = visibleComments(rows, { blockedIds, reportedIds });
  const authors = [...new Set(shown.map((r) => r.profile_id))];
  const [names, photos, links] = await Promise.all([
    namesOf(admin, authors),
    avatarsOf(admin, authors),
    // @mentions (122): which handles are real players this viewer may see
    mentionLinksFor(admin, profileId, shown.map((r) => r.body)),
  ]);
  const nowMs = Date.now();
  return {
    postId: logId,
    postOwnerId: ownerId,
    yourPost: ownerId === profileId,
    comments: shown.map((r) => {
      const name = names.get(r.profile_id) ?? "A teammate";
      return {
        id: r.id,
        authorId: r.profile_id,
        name,
        initials: initialsOf(name),
        photo: photos.get(r.profile_id) ?? null,
        body: r.body,
        ago: commentAgo(r.created_at, nowMs),
        mine: r.profile_id === profileId,
        canDelete: mayDeleteComment({ viewerId: profileId, authorId: r.profile_id, postOwnerId: ownerId }),
        canReport: mayReportComment({ viewerId: profileId, authorId: r.profile_id }),
        mentions: Object.fromEntries(mentionHandles(r.body).flatMap((h) => (links[h] ? [[h, links[h]] as const] : []))),
      };
    }),
  };
}

// Write a comment. The body is cleaned and filtered first; 30 a day.
export async function addCommentAs(
  admin: Admin,
  profileId: string,
  logId: string,
  raw: unknown,
  today: string
): Promise<{ ok: true; id: string; ownerId: string } | Fail> {
  const cleaned = cleanComment(raw);
  if (!cleaned.ok) return fail(cleaned.error);
  if (isOffensive(cleaned.body)) return fail(OFFENSIVE_MESSAGE);
  const target = await commentTargetFor(admin, profileId, await postById(admin, logId), today);
  if (!target) return fail(COMMENT_WORDS.notThere);
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await admin
    .from("elite_log_comments")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", profileId)
    .gte("created_at", since);
  if (countError) return fail(missingCommentTables(countError) ? COMMENT_WORDS.notReady : COMMENT_WORDS.offline);
  if ((count ?? 0) >= COMMENTS_PER_DAY) return fail(COMMENT_WORDS.dayCap);
  const { data, error } = await admin
    .from("elite_log_comments")
    .insert({ log_id: logId, profile_id: profileId, body: cleaned.body })
    .select("id")
    .single();
  if (error || !data) return fail(missingCommentTables(error) ? COMMENT_WORDS.notReady : COMMENT_WORDS.offline);
  return { ok: true, id: (data as { id: string }).id, ownerId: target.post.profile_id };
}

async function commentById(admin: Admin, commentId: string): Promise<(CommentRow & { ownerId: string }) | "missing" | null> {
  const { data, error } = await admin.from("elite_log_comments").select(COLUMNS).eq("id", commentId).maybeSingle();
  if (error) return missingCommentTables(error) ? "missing" : null;
  const row = data as CommentRow | null;
  if (!row || row.removed_at) return null;
  const { data: post } = await admin.from("elite_training_logs").select("profile_id").eq("id", row.log_id).maybeSingle();
  if (!post) return null;
  return { ...row, ownerId: (post as { profile_id: string }).profile_id };
}

// Delete a comment: the one who wrote it, or the post's owner.
export async function deleteCommentAs(admin: Admin, profileId: string, commentId: string): Promise<{ ok: true } | Fail> {
  const row = await commentById(admin, commentId);
  if (row === "missing") return fail(COMMENT_WORDS.notReady);
  if (!row) return fail(COMMENT_WORDS.goneComment);
  if (!mayDeleteComment({ viewerId: profileId, authorId: row.profile_id, postOwnerId: row.ownerId })) return fail(COMMENT_WORDS.notYours);
  const { error } = await admin
    .from("elite_log_comments")
    .update({ removed_at: new Date().toISOString(), removed_by: profileId })
    .eq("id", commentId)
    .is("removed_at", null);
  if (error) return fail(COMMENT_WORDS.offline);
  return { ok: true };
}

// Report a comment: hidden from the reporter at once; first: true the
// first time this comment is reported (the coaches are texted once).
export async function reportCommentAs(
  admin: Admin,
  profileId: string,
  commentId: string,
  reason: CommentReportReason,
  today: string
): Promise<{ ok: true; first: boolean; authorId: string } | Fail> {
  const row = await commentById(admin, commentId);
  if (row === "missing") return fail(COMMENT_WORDS.notReady);
  if (!row) return fail(COMMENT_WORDS.goneComment);
  if (!mayReportComment({ viewerId: profileId, authorId: row.profile_id })) return fail(COMMENT_WORDS.goneComment);
  if (!(await commentTargetFor(admin, profileId, await postById(admin, row.log_id), today))) return fail(COMMENT_WORDS.goneComment);
  const { count } = await admin
    .from("elite_comment_reports")
    .select("id", { count: "exact", head: true })
    .eq("comment_id", commentId);
  const { error } = await admin
    .from("elite_comment_reports")
    .upsert({ comment_id: commentId, reporter_id: profileId, reason }, { onConflict: "comment_id,reporter_id", ignoreDuplicates: true });
  if (error) return fail(COMMENT_WORDS.offline);
  return { ok: true, first: !count, authorId: row.profile_id };
}

// ---- The coaches' queue (/coach/free) ---------------------------------

type ReportRow = { id: string; comment_id: string; reporter_id: string; reason: string; created_at: string };

// Open reports, one card a comment while it is still up, oldest first.
export async function reportedCommentsForCoach(admin: Admin): Promise<import("./comments").ReportedComment[]> {
  const { data, error } = await admin
    .from("elite_comment_reports")
    .select("id, comment_id, reporter_id, reason, created_at")
    .is("resolved_at", null)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) return [];
  const reports = (data as ReportRow[] | null) ?? [];
  const commentIds = [...new Set(reports.map((r) => r.comment_id))];
  if (commentIds.length === 0) return [];
  const comments: CommentRow[] = [];
  for (let i = 0; i < commentIds.length; i += 200) {
    const { data: rows } = await admin.from("elite_log_comments").select(COLUMNS).in("id", commentIds.slice(i, i + 200)).is("removed_at", null);
    comments.push(...((rows as CommentRow[] | null) ?? []));
  }
  const logIds = [...new Set(comments.map((c) => c.log_id))];
  const owners = new Map<string, string>();
  for (let i = 0; i < logIds.length; i += 200) {
    const { data: rows } = await admin.from("elite_training_logs").select("id, profile_id").in("id", logIds.slice(i, i + 200));
    for (const p of (rows as { id: string; profile_id: string }[] | null) ?? []) owners.set(p.id, p.profile_id);
  }
  const people = [...new Set([...comments.map((c) => c.profile_id), ...reports.map((r) => r.reporter_id), ...owners.values()])];
  const names = await namesOf(admin, people);
  const name = (id: string | undefined) => (id ? names.get(id) ?? "A player" : "A player");
  return comments.map((c) => ({
    id: c.id,
    author: name(c.profile_id),
    body: c.body,
    postOwner: name(owners.get(c.log_id)),
    at: c.created_at,
    reports: reports
      .filter((r) => r.comment_id === c.id)
      .map((r) => ({ reporter: name(r.reporter_id), reason: r.reason, at: r.created_at })),
  }));
}

// A coach takes a comment down, or closes its reports with no action.
export async function resolveCommentReportsAs(
  admin: Admin,
  coachId: string,
  commentId: string,
  remove: boolean
): Promise<boolean> {
  const now = new Date().toISOString();
  if (remove) {
    const { error } = await admin.from("elite_log_comments").update({ removed_at: now, removed_by: coachId }).eq("id", commentId);
    if (error) return false;
  }
  const { error } = await admin
    .from("elite_comment_reports")
    .update({ resolved_at: now, resolved_by: coachId, action: remove ? "removed" : "none" })
    .eq("comment_id", commentId)
    .is("resolved_at", null);
  return !error;
}
