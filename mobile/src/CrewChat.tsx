import { useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useRouter, type Href } from "expo-router";
import { CREW_REPORT_REASONS, type CrewChatItem, type CrewFace } from "@shared/crew-chat";
import { CREW_WORDS } from "@shared/crew-chat-words";
import { commentButtonLabel } from "@shared/comments";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { deleteCrewMessage, propsCrewMessage, refreshCrew, reportCrewMessage } from "@/api/crew";
import { toggleProps } from "@/api/free";
import { Avatar, MyAvatar } from "@/Avatar";
import { PlayerLink } from "@/ProfileParts";
import { tick } from "@/feel";
import { sheet } from "@/sheet";
import { Body, Icon, Label, Press } from "@/ui";
import { color, radius } from "@/theme";

// THE CREW CHAT, the stream (121): one component for the crew home and the
// chat screen. Oldest first, the newest at the bottom by the box. Five
// kinds of item, each drawn its own way:
//   message    a member's words: face, name, the words, props
//   training   a member's post, read from the post itself: the photo,
//              "Kai trained 45m", their line, props and replies
//   roll_call  "Kai asked: who's training today?" and every face, gold the
//              moment that player has timed training that day
//   ball       Pass the ball, when it reaches the crew
//   live       Strive's own line when the week changes (who took 1st, who
//              passed who, the race, the goal, champs of the week)
// A long press on a message opens the iPhone's sheet: Props, then Delete on
// your own or Report on anyone else's. Every rule is the server's.
export function CrewChatItems({ clubId, items, onError }: { clubId: string; items: CrewChatItem[]; onError?: (line: string) => void }) {
  return (
    <View style={{ gap: 14 }}>
      {items.map((it) => {
        switch (it.type) {
          case "message":
            return <MessageRow key={it.id} clubId={clubId} m={it} onError={onError} />;
          case "training":
            return <TrainingCard key={it.id} clubId={clubId} t={it} onError={onError} />;
          case "roll_call":
            return <RollCallCard key={it.id} r={it} />;
          case "ball":
            return <BallCard key={it.id} b={it} />;
          case "live":
            return <LiveLine key={it.id} l={it} />;
        }
      })}
    </View>
  );
}

function errorOf(e: unknown): string {
  return e instanceof ApiError ? e.message : OFFLINE_MESSAGE;
}

type Message = Extract<CrewChatItem, { type: "message" }>;

function MessageRow({ clubId, m, onError }: { clubId: string; m: Message; onError?: (line: string) => void }) {
  const [propped, setPropped] = useState(m.propped);
  const count = m.props - (m.propped ? 1 : 0) + (propped ? 1 : 0);

  async function run(work: () => Promise<{ ok: boolean; error?: string }>) {
    try {
      const res = await work();
      if (!res.ok) onError?.(res.error ?? "That didn't go through. Try again.");
      await refreshCrew(clubId);
    } catch (e) {
      onError?.(errorOf(e));
    }
  }

  function props() {
    tick();
    const on = !propped;
    setPropped(on);
    void run(() => propsCrewMessage(clubId, m.id, on)).catch(() => setPropped(!on));
  }

  function more() {
    const options: string[] = [propped ? "Take props back" : CREW_WORDS.props];
    const acts: (() => void)[] = [props];
    if (m.canDelete) {
      options.push(CREW_WORDS.delete);
      acts.push(() =>
        Alert.alert(CREW_WORDS.deleteAsk, CREW_WORDS.deleteBody, [
          { text: CREW_WORDS.cancel, style: "cancel" },
          { text: CREW_WORDS.delete, style: "destructive", onPress: () => void run(() => deleteCrewMessage(clubId, m.id)) },
        ])
      );
    }
    if (m.canReport) {
      options.push(CREW_WORDS.report);
      acts.push(() => {
        const labels = CREW_REPORT_REASONS.map((r) => r.label);
        sheet({ title: CREW_WORDS.reportAsk, message: `${m.name} isn't told who reported it.`, options: [...labels, CREW_WORDS.cancel], cancelButtonIndex: labels.length }, (i) => {
          const reason = CREW_REPORT_REASONS[i];
          if (reason) void run(() => reportCrewMessage(clubId, m.id, reason.id)).then(() => onError?.(CREW_WORDS.reported));
        });
      });
    }
    tick();
    sheet({ options: [...options, CREW_WORDS.cancel], destructiveButtonIndex: m.canDelete ? 1 : undefined, cancelButtonIndex: options.length }, (i) => acts[i]?.());
  }

  return (
    <Press onLongPress={more} style={[styles.msg, m.mine ? styles.msgMine : null]} accessibilityLabel={`${m.name}. ${m.body}${count ? `. ${count} props` : ""}`}>
      {m.mine ? null : (
        <PlayerLink id={m.authorId} you={false} first={m.name} said={m.name} style={{ marginTop: 20 }}>
          <Avatar uri={m.photo} initials={m.initials} size={34} />
        </PlayerLink>
      )}
      <View style={{ flexShrink: 1, maxWidth: "82%", alignItems: m.mine ? "flex-end" : "flex-start" }}>
        {m.mine ? null : (
          <Label dim size={12.5} style={{ marginBottom: 3 }}>
            {m.name}
          </Label>
        )}
        <View style={[styles.bubble, m.mine ? styles.bubbleMine : null]}>
          <Body size={15} selectable style={m.mine ? { color: color.black } : undefined}>
            {m.body}
          </Body>
        </View>
        <Press onPress={props} style={styles.propsPill} accessibilityRole="button" accessibilityLabel={propped ? "Take props back" : CREW_WORDS.props}>
          <Icon name="bolt" size={13} stroke={propped ? color.gold : color.faint} fill={propped ? color.gold : undefined} />
          {count ? (
            <Label size={12} style={{ color: propped ? color.gold : color.dim }}>
              {count}
            </Label>
          ) : null}
        </Press>
      </View>
    </Press>
  );
}

type Training = Extract<CrewChatItem, { type: "training" }>;

function TrainingCard({ clubId, t, onError }: { clubId: string; t: Training; onError?: (line: string) => void }) {
  const router = useRouter();
  const [propped, setPropped] = useState(t.propped);
  const count = t.props - (t.propped ? 1 : 0) + (propped ? 1 : 0);
  async function props() {
    if (t.mine) return;
    tick();
    const on = !propped;
    setPropped(on);
    try {
      await toggleProps(t.postId, on);
      await refreshCrew(clubId);
    } catch (e) {
      setPropped(!on);
      onError?.(errorOf(e));
    }
  }
  return (
    <View style={styles.training} accessible={false}>
      <View style={styles.trainingHead}>
        <PlayerLink id={t.authorId} you={t.mine} first={t.name} said={t.name}>
          {t.mine ? <MyAvatar uri={t.photo} initials={t.initials} size={30} /> : <Avatar uri={t.photo} initials={t.initials} size={30} />}
        </PlayerLink>
        <Label size={14.5} style={{ flex: 1 }} numberOfLines={1}>
          {t.title}
        </Label>
      </View>
      <Image source={{ uri: t.photoUrl }} style={styles.trainingPhoto} contentFit="cover" transition={150} cachePolicy="disk" accessibilityLabel={t.title} />
      {t.line ? (
        <Body size={14.5} style={{ paddingHorizontal: 14, paddingTop: 10 }}>
          {t.line}
        </Body>
      ) : null}
      <View style={styles.trainingActions}>
        {t.mine ? (
          <Label dim size={13}>
            {count ? `Props from ${count}` : "Your crew sees it"}
          </Label>
        ) : (
          <Press onPress={() => void props()} style={styles.action} accessibilityRole="button" accessibilityLabel={propped ? "Take props back" : `Give ${t.name} props`}>
            <Icon name="bolt" size={16} stroke={propped ? color.gold : color.bone} fill={propped ? color.gold : undefined} />
            <Label size={13.5} style={{ color: propped ? color.gold : color.bone }}>
              {count ? `${CREW_WORDS.props} ${count}` : CREW_WORDS.props}
            </Label>
          </Press>
        )}
        <Press onPress={() => router.push(`/comments/${t.postId}` as Href)} style={styles.action} accessibilityRole="button" accessibilityLabel={commentButtonLabel(t.comments)}>
          <Icon name="comment" size={16} />
          <Label size={13.5}>{t.comments ? commentButtonLabel(t.comments) : CREW_WORDS.replies}</Label>
        </Press>
      </View>
    </View>
  );
}

function Faces({ faces, size = 34 }: { faces: CrewFace[]; size?: number }) {
  return (
    <View style={styles.faces}>
      {faces.map((f) => (
        <View key={f.id} style={[styles.faceRing, { borderColor: f.trainedToday ? color.gold : "transparent" }]}>
          {f.you ? <MyAvatar uri={f.photo} initials={f.initials} size={size} /> : <Avatar uri={f.photo} initials={f.initials} size={size} />}
        </View>
      ))}
    </View>
  );
}

function RollCallCard({ r }: { r: Extract<CrewChatItem, { type: "roll_call" }> }) {
  return (
    <View style={styles.roll} accessible accessibilityLabel={`${r.title} ${r.line}`}>
      <Label size={15}>{r.title}</Label>
      <Faces faces={r.faces} />
      <Body dim size={13.5}>
        {r.line}
      </Body>
    </View>
  );
}

function BallCard({ b }: { b: Extract<CrewChatItem, { type: "ball" }> }) {
  return (
    <View style={styles.ball} accessible accessibilityLabel={b.line}>
      <View style={styles.ballDot} />
      <Faces faces={b.faces} size={26} />
      <Body size={13.5} style={{ flex: 1 }}>
        {b.line}
      </Body>
    </View>
  );
}

function LiveLine({ l }: { l: Extract<CrewChatItem, { type: "live" }> }) {
  return (
    <View style={[styles.live, l.gold ? styles.liveGold : null]} accessible accessibilityLabel={`${CREW_WORDS.strive}. ${l.line}`}>
      <Label size={11} style={{ color: color.gold, letterSpacing: 2.2, textTransform: "uppercase" }}>
        {CREW_WORDS.strive}
      </Label>
      <Body size={14} style={{ textAlign: "center", color: l.gold ? color.gold : color.bone }}>
        {l.line}
      </Body>
    </View>
  );
}

const styles = StyleSheet.create({
  msg: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  msgMine: { justifyContent: "flex-end" },
  bubble: { backgroundColor: color.fill2, borderRadius: 20, borderBottomLeftRadius: 6, paddingHorizontal: 14, paddingVertical: 9, borderWidth: 1, borderColor: color.line },
  bubbleMine: { backgroundColor: color.bone, borderBottomLeftRadius: 20, borderBottomRightRadius: 6, borderColor: color.bone },
  propsPill: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 28, minWidth: 44, paddingHorizontal: 6, marginTop: 2 },
  training: { borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, overflow: "hidden" },
  trainingHead: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12 },
  trainingPhoto: { width: "100%", aspectRatio: 1, backgroundColor: color.fill2 },
  trainingActions: { flexDirection: "row", alignItems: "center", gap: 18, paddingHorizontal: 14, paddingVertical: 8 },
  action: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 },
  roll: { borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: "rgba(200,168,88,0.35)", padding: 16, gap: 12 },
  faces: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  faceRing: { borderWidth: 2, borderRadius: 40, padding: 1 },
  ball: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: radius.chip, backgroundColor: color.fill },
  ballDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.bone },
  live: { alignSelf: "center", alignItems: "center", gap: 4, maxWidth: "88%", paddingVertical: 10, paddingHorizontal: 16, borderRadius: radius.chip, borderWidth: 1, borderColor: color.line },
  liveGold: { borderColor: "rgba(200,168,88,0.55)", backgroundColor: "rgba(200,168,88,0.08)" },
});
