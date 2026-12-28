"use server";

import { revalidatePath } from "next/cache";
import { createServiceClient } from "./supabase/server";
import { getViewer } from "./session";
import { nyToday } from "./time";
import { APP_URL } from "./app-url";
import { textCoaches } from "./coach-alerts";
import { getTracker, namesOf, type Admin } from "./tracker-server";
import { FREE_HOME } from "./tracker";
import { COMMENT_WORDS, cleanCommentReason, commentReportText, type CommentsView } from "./comments";
import { noticeComment, noticeMentions } from "./free-notices-server";
import { addCommentAs, commentsOf, deleteCommentAs, reportCommentAs, resolveCommentReportsAs } from "./comments-server";

// COMMENTS ON POSTS (105): what a player does to a comment, and what a
// coach does from the queue. The same shape as tracker-actions.ts: the
// signed-in viewer is resolved first, who is acting comes from the session
// and never from the browser, and only then is the service client used.
// The example account answers ok and saves nothing. No notification is sent
// to anyone for a comment; the one text goes to the coaches, the first time
// a comment is reported.

type Fail = { ok: false; error: string };
type Ok = { ok: true };
const fail = (error: string): Fail => ({ ok: false, error });
const ONLY_COACH = "Only a coach can do this.";

type Player = { kind: "no"; error: string } | { kind: "demo"; profileId: string } | { kind: "ok"; admin: Admin; profileId: string };

async function player(): Promise<Player> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "player") return { kind: "no", error: "Sign in first." };
  if (viewer.demo) return { kind: "demo", profileId: viewer.profile.id };
  const admin = createServiceClient();
  if (!admin) return { kind: "demo", profileId: viewer.profile.id };
  if (!(await getTracker(viewer.profile.id))) return { kind: "no", error: "Sign in first." };
  return { kind: "ok", admin, profileId: viewer.profile.id };
}

const isId = (x: unknown): x is string => typeof x === "string" && x.length > 0 && x.length <= 64;

export async function loadComments(logId: string): Promise<({ ok: true } & CommentsView) | Fail> {
  if (!isId(logId)) return fail(COMMENT_WORDS.notThere);
  const p = await player();
  if (p.kind === "no") return fail(p.error);
  if (p.kind === "demo") return { ok: true, postId: logId, postOwnerId: "", yourPost: false, comments: [] };
  const view = await commentsOf(p.admin, p.profileId, logId, nyToday());
  if (view === "missing") return { ok: true, postId: logId, postOwnerId: "", yourPost: false, comments: [] };
  if (!view) return fail(COMMENT_WORDS.notThere);
  return { ok: true, ...view };
}

export async function addComment(logId: string, body: string): Promise<{ ok: true; id: string } | Fail> {
  if (!isId(logId)) return fail(COMMENT_WORDS.notThere);
  const p = await player();
  if (p.kind === "no") return fail(p.error);
  if (p.kind === "demo") return { ok: true, id: "demo-comment" };
  const today = nyToday();
  const res = await addCommentAs(p.admin, p.profileId, logId, body, today);
  if (res.ok) {
    revalidatePath(FREE_HOME);
    // the post's owner hears once per post per day; never holds up the comment
    await noticeComment({ commenterId: p.profileId, ownerId: res.ownerId, postId: logId, body: String(body ?? ""), today }).catch(() => false);
    // @mentions (122): each player mentioned hears once for this comment
    await noticeMentions({ authorId: p.profileId, postId: logId, commentId: res.id, body: String(body ?? ""), today }).catch(() => []);
    return { ok: true, id: res.id };
  }
  return res;
}

export async function deleteComment(commentId: string): Promise<Ok | Fail> {
  if (!isId(commentId)) return fail(COMMENT_WORDS.goneComment);
  const p = await player();
  if (p.kind === "no") return fail(p.error);
  if (p.kind === "demo") return { ok: true };
  const res = await deleteCommentAs(p.admin, p.profileId, commentId);
  if (res.ok) revalidatePath(FREE_HOME);
  return res;
}

export async function reportComment(commentId: string, reasonInput: string): Promise<Ok | Fail> {
  const reason = cleanCommentReason(reasonInput);
  if (!isId(commentId) || !reason) return fail("Pick what is wrong with it.");
  const p = await player();
  if (p.kind === "no") return fail(p.error);
  if (p.kind === "demo") return { ok: true };
  const res = await reportCommentAs(p.admin, p.profileId, commentId, reason, nyToday());
  if (!res.ok) return res;
  if (res.first) {
    const names = await namesOf(p.admin, [res.authorId]);
    await textCoaches(commentReportText(names.get(res.authorId) ?? "A player", `${APP_URL}/coach/free`)).catch(() => 0);
  }
  revalidatePath(FREE_HOME);
  return { ok: true };
}

// ---- The coaches' queue -----------------------------------------------

async function coach(): Promise<{ kind: "no" } | { kind: "demo" } | { kind: "ok"; admin: Admin; profileId: string }> {
  const viewer = await getViewer();
  if (!viewer || viewer.role === "player") return { kind: "no" };
  if (viewer.demo) return { kind: "demo" };
  const admin = createServiceClient();
  if (!admin) return { kind: "demo" };
  return { kind: "ok", admin, profileId: viewer.profile.id };
}

// "Remove the comment" or "No action" on a reported comment.
export async function resolveCommentReport(commentId: string, remove: boolean): Promise<Ok | Fail> {
  const c = await coach();
  if (c.kind === "no") return fail(ONLY_COACH);
  if (c.kind === "demo") return { ok: true };
  if (!isId(commentId)) return fail(COMMENT_WORDS.goneComment);
  if (!(await resolveCommentReportsAs(c.admin, c.profileId, commentId, remove === true))) return fail(COMMENT_WORDS.offline);
  revalidatePath("/coach/free");
  return { ok: true };
}
