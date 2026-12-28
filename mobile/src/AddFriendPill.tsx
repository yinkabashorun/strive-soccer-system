import { useState } from "react";
import { Alert, StyleSheet } from "react-native";
import { relationLabel, type Relation } from "@shared/discovery";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { refreshFree, requestFriendById } from "@/api/free";
import { tick } from "@/feel";
import { noteFriendAnswer, seenRelation, useRequested } from "@/requested";
import { Label, Press } from "@/ui";
import { color } from "@/theme";

// The Add beside a player who is not your friend yet (a club's member list,
// Dec 9 2026): white while there is something to do, then Requested. A tap
// changes it at once and the server's answer stands after; a refusal puts it
// back and says why in a box on screen (Dec 28 2026: a line at the top of a
// scrolled list was never seen, and Add looked like it did nothing).
// Friends, you and a coach looking show nothing.
export const ADD_FAILED_TITLE = "Request not sent";
export function AddFriendPill({
  id,
  first,
  relation,
  wide = false,
  fetchedAt = 0,
}: {
  id: string;
  first: string;
  relation?: Relation;
  // the full width of a suggestion's card ("Suggested for you")
  wide?: boolean;
  // when the list holding this relation was read (React Query's
  // dataUpdatedAt): a list read after the ask is believed, so a declined
  // request reads Add again
  fetchedAt?: number;
}) {
  const [now, setNow] = useState<Relation | null>(null);
  useRequested(id);
  const r = now ?? (relation ? seenRelation(id, relation, fetchedAt) : relation);
  if (r !== "add" && r !== "requested") return null;
  async function add() {
    tick();
    setNow("requested");
    try {
      const res = await requestFriendById(id);
      if (res.ok) {
        setNow(res.relation);
        noteFriendAnswer(id, res.relation);
        void refreshFree();
      } else {
        setNow(null);
        Alert.alert(ADD_FAILED_TITLE, res.error);
      }
    } catch (e) {
      setNow(null);
      Alert.alert(ADD_FAILED_TITLE, e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }
  return (
    <Press
      disabled={r !== "add"}
      onPress={() => void add()}
      style={[styles.add, wide ? styles.wide : null, r === "add" ? styles.addOn : null]}
      accessibilityRole="button"
      accessibilityLabel={
        r === "add"
          ? `Add ${first} as a friend`
          : `${first}: ${relationLabel(r)}`
      }
    >
      <Label
        size={13.5}
        style={r === "add" ? { color: color.black } : { color: color.dim }}
      >
        {relationLabel(r)}
      </Label>
    </Press>
  );
}

const styles = StyleSheet.create({
  add: {
    minHeight: 44,
    minWidth: 82,
    paddingHorizontal: 12,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: color.line,
    marginRight: 14,
  },
  wide: { alignSelf: "stretch", marginRight: 0, minWidth: 0 },
  addOn: { backgroundColor: color.bone, borderColor: color.bone },
});
