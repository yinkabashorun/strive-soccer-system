import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { COMMENT_NOTICE_PREVIEW, KIND_TOPIC, commentNotice } from "../lib/elite/notices";

describe("a comment on your post (Dec 11 2026)", () => {
  it("names who commented and carries the comment, cut to fit", () => {
    const n = commentNotice({ first: "Diego", postId: "p1", body: "  That   first touch was clean  " });
    expect(n.title).toBe("Diego commented on your post");
    expect(n.body).toBe("That first touch was clean");
    expect(n.path).toBe("/log");
    const long = commentNotice({ first: "Kai", postId: "p2", body: "a".repeat(300) });
    expect(long.body.length).toBeLessThanOrEqual(COMMENT_NOTICE_PREVIEW);
    expect(long.body.endsWith("...")).toBe(true);
  });
  it("is under the Friends switch", () => {
    expect(KIND_TOPIC.comment).toBe("friends");
  });
  it("is sent once per post per day, never to the commenter, after the comment is saved", () => {
    const server = readFileSync("lib/elite/free-notices-server.ts", "utf8");
    expect(server).toMatch(/input\.commenterId === input\.ownerId\) return false/);
    expect(server).toMatch(/ny_date: input\.today, ref: `\$\{COMMENT_REF_PREFIX\}\$\{input\.postId\}`/);
    const actions = readFileSync("lib/elite/comments-actions.ts", "utf8");
    expect(actions.indexOf("addCommentAs(")).toBeLessThan(actions.indexOf("noticeComment("));
  });
});
