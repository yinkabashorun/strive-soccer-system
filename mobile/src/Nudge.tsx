import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { NUDGE_WORDS } from "@shared/nudge";
import { firstNameOf, initialsOf } from "@shared/tracker";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { nudgeKey, sendNudge, useNudges } from "@/api/free";
import { queryClient } from "@/api/queryClient";
import { tick } from "@/feel";
import { Avatar } from "@/Avatar";
import { PlayerLink } from "@/ProfileParts";
import { Body, Card, Hairline, Label, Press } from "@/ui";
import { color } from "@/theme";

// NUDGE A FRIEND (Coach Yinka, Dec 27 2026: "players need to be able to
// nudge other ppl who arent training"). A tap shows Nudged at once; a
// refusal puts the button back and says why (lib/elite/nudge.ts).

function useNudgeTap() {
  const [mine, setMine] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState<string | null>(null);
  async function nudge(id: string) {
    tick();
    setNote(null);
    setMine((m) => ({ ...m, [id]: true }));
    try {
      const res = await sendNudge(id);
      if (!res.ok) {
        setMine((m) => ({ ...m, [id]: false }));
        setNote(res.error ?? NUDGE_WORDS.failed);
      } else void queryClient.invalidateQueries({ queryKey: nudgeKey });
    } catch (e) {
      setMine((m) => ({ ...m, [id]: false }));
      setNote(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }
  return { mine, note, nudge };
}

function NudgePill({ on, first, onPress, wide = false }: { on: boolean; first: string; onPress: () => void; wide?: boolean }) {
  return (
    <Press
      disabled={on}
      onPress={onPress}
      style={[styles.pill, wide ? styles.wide : null, on ? null : styles.pillOn]}
      accessibilityRole="button"
      accessibilityLabel={on ? `${first}: ${NUDGE_WORDS.sent}` : `Nudge ${first}`}
    >
      <Label size={wide ? 15.5 : 13.5} style={{ color: on ? color.dim : color.black }}>
        {on ? NUDGE_WORDS.sent : NUDGE_WORDS.button}
      </Label>
    </Press>
  );
}

// The card on the Week tab: every friend with no training today.
export function NudgeCard() {
  const q = useNudges();
  const { mine, note, nudge } = useNudgeTap();
  const friends = q.data?.friends ?? [];
  if (friends.length === 0) return null;
  return (
    <View style={{ marginHorizontal: 20, marginTop: 26 }}>
      <Label size={17}>{NUDGE_WORDS.title}</Label>
      <Body dim size={13.5} style={{ marginTop: 4 }}>
        {NUDGE_WORDS.line}
      </Body>
      <Card style={{ marginTop: 10, padding: 0 }}>
        {friends.map((f, i) => {
          const first = firstNameOf(f.name);
          return (
            <View key={f.id}>
              {i > 0 ? <Hairline /> : null}
              <View style={styles.row}>
                <PlayerLink id={f.id} you={false} first={first} said={f.name} style={styles.who}>
                  <Avatar uri={f.photo} initials={initialsOf(f.name)} size={40} />
                  <Label style={{ marginLeft: 12, flex: 1 }} numberOfLines={1}>
                    {f.name}
                  </Label>
                </PlayerLink>
                <NudgePill on={mine[f.id] ?? f.nudged} first={first} onPress={() => void nudge(f.id)} />
              </View>
            </View>
          );
        })}
      </Card>
      {note ? (
        <Body dim size={13.5} style={{ marginTop: 8 }}>
          {note}
        </Body>
      ) : null}
    </View>
  );
}

// On a friend's profile, under the name: only while that friend can be
// nudged today.
export function NudgeButton({ id, first }: { id: string; first: string }) {
  const q = useNudges();
  const { mine, note, nudge } = useNudgeTap();
  const f = q.data?.friends.find((x) => x.id === id);
  if (!f) return null;
  return (
    <View style={{ marginTop: 12 }}>
      <NudgePill wide on={mine[id] ?? f.nudged} first={first} onPress={() => void nudge(id)} />
      {note ? (
        <Body dim size={13.5} style={{ marginTop: 8, textAlign: "center" }}>
          {note}
        </Body>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 10, paddingLeft: 14 },
  who: { flex: 1, flexDirection: "row", alignItems: "center", minHeight: 44 },
  pill: {
    minHeight: 44,
    minWidth: 92,
    paddingHorizontal: 14,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: color.line,
    marginRight: 14,
    marginLeft: 10,
  },
  wide: { alignSelf: "stretch", marginRight: 0, marginLeft: 0, minHeight: 50, borderRadius: 25 },
  pillOn: { backgroundColor: color.bone, borderColor: color.bone },
});
