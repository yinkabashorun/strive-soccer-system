// COMMENTS ON POSTS (Coach Yinka, Dec 10 2026: "And allow comments", right
// after "Make all posts public"). The pure rules and every word the screens
// say, shared by the server, the website and the iPhone app (no imports, so
// the phone can read it as @shared/comments).
//
// WHO: anyone who may see a post may comment on it (the feed's rule, or an
// open profile), the post's owner included; never across a block either way
// (the server checks both). A comment from someone the viewer blocked, or
// who blocked the viewer, or one the viewer reported, is never shown to
// that viewer. A comment is 1 to 300 characters; 30 a day per player.
// DELETE: the commenter deletes their own; the post's owner deletes any on
// their post; a coach removes one from the queue at /coach/free.
// A comment on your post sends one push a post a day (Dec 11 2026), and an
// @mention sends the player mentioned one push per comment (122).

export const COMMENT_MAX = 300;
export const COMMENTS_PER_DAY = 30;
// the newest comments a post's list shows
export const COMMENTS_SHOWN_MAX = 200;

export const COMMENT_WORDS = {
  title: "Comments",
  empty: "No comments yet. Be the first.",
  placeholder: "Add a comment",
  post: "Post",
  delete: "Delete comment",
  deleteAsk: "Delete this comment?",
  deleteBody: "It's gone for everyone.",
  report: "Report comment",
  reportAsk: "What's wrong with this comment?",
  reported: "Thanks. A coach looks at every report within a day.",
  cancel: "Cancel",
  tooLong: `A comment can be ${COMMENT_MAX} characters at most.`,
  empty_body: "Write something first.",
  dayCap: "That's a lot of comments today. You can comment again tomorrow.",
  notReady: "Comments aren't ready yet. Try again later.",
  notThere: "That post is not there any more.",
  goneComment: "That comment is not there any more.",
  offline: "We couldn't reach Strive. Check your connection and try again.",
  notYours: "You can only delete your own comments, or comments on your own post.",
  blocked: "You can't comment on this post.",
} as const;

export const COMMENT_REPORT_REASONS = [
  { id: "inappropriate", label: "It is inappropriate" },
  { id: "bullying", label: "It is bullying" },
  { id: "spam", label: "It is spam" },
  { id: "other", label: "Something else" },
] as const;
export type CommentReportReason = (typeof COMMENT_REPORT_REASONS)[number]["id"];

export function cleanCommentReason(raw: unknown): CommentReportReason | null {
  return COMMENT_REPORT_REASONS.some((r) => r.id === raw) ? (raw as CommentReportReason) : null;
}

export function commentReasonLabel(id: string): string {
  return COMMENT_REPORT_REASONS.find((r) => r.id === id)?.label ?? "Something else";
}

// A comment as stored: trimmed, each run of spaces or line breaks one
// space. Empty or too long: the reason why.
export function cleanComment(raw: unknown): { ok: true; body: string } | { ok: false; error: string } {
  if (typeof raw !== "string") return { ok: false, error: COMMENT_WORDS.empty_body };
  const body = raw.replace(/\s+/g, " ").trim();
  if (!body) return { ok: false, error: COMMENT_WORDS.empty_body };
  if ([...body].length > COMMENT_MAX) return { ok: false, error: COMMENT_WORDS.tooLong };
  return { ok: true, body };
}

// Who may delete a comment: the one who wrote it, or the owner of the post
// it is on. Nobody else (a coach removes from the queue, not here).
export function mayDeleteComment(input: { viewerId: string; authorId: string; postOwnerId: string }): boolean {
  return input.viewerId === input.authorId || input.viewerId === input.postOwnerId;
}

// Report: never your own comment.
export function mayReportComment(input: { viewerId: string; authorId: string }): boolean {
  return input.viewerId !== input.authorId;
}

export type CommentRow = {
  id: string;
  log_id: string;
  profile_id: string;
  body: string;
  created_at: string;
  removed_at: string | null;
};

// What one viewer sees of a post's comments: never a removed one, never
// one by someone blocked either way, never one the viewer reported; oldest
// first, so the newest is at the bottom, by the box.
export function visibleComments<T extends CommentRow>(
  rows: readonly T[],
  viewer: { blockedIds: ReadonlySet<string>; reportedIds: ReadonlySet<string> }
): T[] {
  return rows
    .filter((r) => !r.removed_at && !viewer.blockedIds.has(r.profile_id) && !viewer.reportedIds.has(r.id))
    .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
    .slice(-COMMENTS_SHOWN_MAX);
}

// The button under a post: "Comment", "1 comment", "12 comments".
export function commentButtonLabel(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return "Comment";
  return count === 1 ? "1 comment" : `${count} comments`;
}

// "Just now", "5m", "3h", "2d", "3w": how long ago a comment was written.
export function commentAgo(createdAt: string, nowMs: number): string {
  const then = new Date(createdAt).getTime();
  if (!Number.isFinite(then)) return "";
  const mins = Math.max(0, Math.floor((nowMs - then) / 60_000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return `${Math.floor(days / 7)}w`;
}

// The coaches' one text, the first time a comment is reported.
export function commentReportText(author: string, url: string): string {
  return `A comment ${author} wrote in the free app was reported. Look at it here: ${url}`;
}

// One comment as the screens get it.
export type CommentView = {
  id: string;
  authorId: string;
  name: string; // first name and last initial
  initials: string;
  photo: string | null;
  body: string;
  ago: string;
  mine: boolean;
  canDelete: boolean;
  canReport: boolean;
  // @MENTIONS (122, social-batch.ts): the handles in the comment that are
  // real players this viewer may see, handle -> profile id. Only these are
  // drawn as links. Absent from a server before it.
  mentions?: Record<string, string>;
};

export type CommentsView = {
  postId: string;
  postOwnerId: string;
  yourPost: boolean;
  comments: CommentView[];
};

// One reported comment, waiting for a coach.
export type ReportedComment = {
  id: string;
  author: string;
  body: string;
  postOwner: string;
  at: string;
  reports: { reporter: string; reason: string; at: string }[];
};
