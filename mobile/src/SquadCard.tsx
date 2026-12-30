import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { APP_API } from "@shared/app-contract";
import { SQUAD_FAILED, SQUAD_SEND, SQUAD_START, countdownLine, runningLine, squadClockLine, type Squad } from "@shared/squad-pass";
import { api } from "@/api/client";
import { keys } from "@/api/queries";
import { freeKeys } from "@/api/free";
import { queryClient } from "@/api/queryClient";
import { Body, Button, Card, Disc, Head, Icon, Label } from "@/ui";
import { color, font } from "@/theme";

// Bring your squad (lib/elite/squad-pass.ts): the places toward months of
// Strive Elite, where "Send my link" has always been. A place turns gold
// when that friend has joined with a photo (gold is for what was earned).
// Level 1 is five places; levels 2 and 3 (10 and 20 friends) are a gold
// bar with "3 of 10". An earned month is started from here, with no card;
// the app then reads who this is again and moves to the member's side.
// The 24 hours of a running round, counting down live (Coach Yinka Dec 5
// 2026: "24 hours to invite 5 friends to sign up"). It ticks every 15
// seconds; when the time is up the card is read again from the server,
// which says the round ran out.
export function useSquadClock(endsAt: string | null | undefined): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!endsAt) return;
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [endsAt]);
  const line = squadClockLine(endsAt, now);
  const over = Boolean(endsAt) && line === null;
  useEffect(() => {
    if (over) void queryClient.invalidateQueries({ queryKey: freeKeys.feed });
  }, [over]);
  return line;
}

export function SquadCard({ squad, onSend }: { squad: Squad; onSend: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clock = useSquadClock(squad.endsAt);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await api<{ ok: boolean }>(APP_API.freePass, { method: "POST" });
      await queryClient.invalidateQueries({ queryKey: keys.me });
      // the card itself changes too (the month is used, the line appears)
      await queryClient.invalidateQueries({ queryKey: freeKeys.feed });
    } catch (e) {
      setError((e as { message?: string })?.message || SQUAD_FAILED);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.card}>
      <Head size={24}>{squad.title}</Head>
      {clock ? (
        <View style={styles.clock} accessible accessibilityLabel={`${clock} to get ${squad.slots.filter((x) => x.state !== "trained").length} more friends`}>
          <Icon name="timer" size={15} stroke={color.gold} />
          <Label size={15} style={{ color: color.gold }}>
            {clock}
          </Label>
        </View>
      ) : null}
      <Body dim size={14} style={{ marginTop: 8 }}>
        {squad.body}
      </Body>

      {squad.ready === 0 && squad.canEarnMore && squad.need && squad.need > squad.slots.length ? (
        <>
          {/* a level bigger than five places: one bar, the count beside it */}
          <View style={styles.barRow} accessible accessibilityLabel={`${squad.got ?? 0} of ${squad.need} friends joined`}>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${Math.min(100, Math.round(((squad.got ?? 0) / squad.need) * 100))}%` }]} />
            </View>
            <Label size={15} style={{ color: color.gold }}>
              {`${squad.got ?? 0} of ${squad.need}`}
            </Label>
          </View>
          {squad.waiting ? (
            <Body dim size={13} style={{ marginTop: 12 }}>
              {squad.waiting}
            </Body>
          ) : null}
        </>
      ) : squad.ready === 0 && squad.canEarnMore ? (
        <>
          <View style={styles.slots}>
            {squad.slots.map((s, i) => (
              <View
                key={i}
                style={[styles.slot, s.state === "trained" ? styles.trained : null]}
                accessible
                accessibilityLabel={s.state === "trained" ? `${s.name} trained` : s.state === "joined" ? `${s.name} joined, no profile photo yet` : "Open place"}
              >
                {s.state === "trained" ? (
                  <Disc size={22} earned>
                    <Icon name="check" size={11} stroke="#1a1408" />
                  </Disc>
                ) : null}
                {/* a name shrinks a little to fit five across a phone, never cut short */}
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={{ fontFamily: font.label, fontSize: 13, color: s.state === "open" ? color.faint : color.bone, marginTop: s.state === "trained" ? 5 : 0 }}
                >
                  {s.state === "open" ? "Open" : s.name}
                </Text>
                {s.state === "joined" ? (
                  <Body dim size={11}>
                    joined
                  </Body>
                ) : null}
              </View>
            ))}
          </View>
          {squad.waiting ? (
            <Body dim size={13} style={{ marginTop: 12 }}>
              {squad.waiting}
            </Body>
          ) : null}
        </>
      ) : null}

      {squad.runningUntil ? (
        <Body dim size={13} style={{ marginTop: 12 }}>
          {squad.daysLeft ? `${countdownLine(squad.daysLeft)}. ` : ""}
          {runningLine(squad.runningUntil)}
        </Body>
      ) : null}
      {/* a player who pays: their next month is free (squad-pass.ts) */}
      {squad.note ? (
        <Body size={13} style={{ marginTop: 12 }}>
          {squad.note}
        </Body>
      ) : null}
      {error ? (
        <Body size={13} style={{ marginTop: 12 }}>
          {error}
        </Body>
      ) : null}

      <View style={{ gap: 10, marginTop: 16 }}>
        {squad.ready > 0 ? <Button label={squad.start ?? SQUAD_START} onPress={start} busy={busy} /> : null}
        {squad.canEarnMore ? <Button quiet={squad.ready > 0} label={SQUAD_SEND} onPress={onSend} /> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 14, marginTop: 18, padding: 20 },
  clock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    alignSelf: "flex-start",
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(200,168,88,0.45)",
    backgroundColor: "rgba(200,168,88,0.08)",
  },
  barRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 16 },
  barTrack: { flex: 1, height: 10, borderRadius: 999, backgroundColor: "rgba(242,239,232,0.12)", overflow: "hidden" },
  barFill: { height: 10, borderRadius: 999, backgroundColor: color.gold },
  // five places across a phone (Dec 1 2026): a tighter gap so a name fits
  slots: { flexDirection: "row", gap: 6, marginTop: 16 },
  slot: {
    flex: 1,
    height: 72,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(242,239,232,0.22)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  trained: { borderStyle: "solid", borderColor: "rgba(200,168,88,0.6)", backgroundColor: "rgba(200,168,88,0.1)" },
});
