import type { Href } from "expo-router";
import { useRouter } from "expo-router";
import { commentButtonLabel } from "@shared/comments";
import { tick } from "./feel";
import { Icon, Label, Press } from "./ui";
import { color } from "./theme";

// COMMENTS (105): the button under a post, on the feed and on a photo
// opened from a profile. "Comment" with none, "2 comments" with some; a tap
// opens the post's comments (app/comments/[id].tsx).
export function commentsHref(postId: string): Href {
  return `/comments/${encodeURIComponent(postId)}` as Href;
}

export function CommentButton({ postId, count, onOpen }: { postId: string; count: number | undefined; onOpen?: () => void }) {
  const router = useRouter();
  const label = commentButtonLabel(count ?? 0);
  return (
    <Press
      onPress={() => {
        tick();
        onOpen?.();
        router.push(commentsHref(postId));
      }}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 6 }}
      accessibilityRole="button"
      accessibilityLabel={`${label}. Open the comments.`}
    >
      <Icon name="comment" size={18} stroke={color.bone} />
      <Label size={14}>{label}</Label>
    </Press>
  );
}
