import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useRouter, type Href } from "expo-router";
import type { AppClubCard } from "@shared/app-contract";
import { CREW_FACES_SHOWN, CREW_GOAL_CHOICES } from "@shared/crew-chat";
import { CREW_WORDS, goalChoiceLabel } from "@shared/crew-chat-words";
import { CHAMPS_MARK } from "@shared/club-matchup-words";
import { clubBackdrop, clubCrestPhoto } from "@shared/club-photo";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { refreshCrew, rollCall, setCrewGoal, useCrewHome } from "@/api/crew";
import { Avatar, MyAvatar } from "@/Avatar";
import { CrewChatItems } from "@/CrewChat";
import { Crest } from "@/Crest";
import { HERO_SHADE, Shade } from "@/Shade";
import { crestRing } from "@/club-view";
import { tick } from "@/feel";
import { sheet } from "@/sheet";
import { Body, Button, Eyebrow, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, radius } from "@/theme";

// THE CREW HOME (Coach Yinka, Dec 28 2026: the Crews tab "should be like a
// home / sanctuary", the emphasis on YOUR crew). Top to bottom:
//   the backdrop full width (black when the captain set none), the logo big,
//   the name, "Strive champs of the week" when earned, Invite and (the
//   captain) Edit
//   the crew goal: a gold bar filling with the crew's timed training
//   YOUR PEOPLE: every face, gold around who trained today; one line
//   "Who's training today?" (the roll call, once a day)
//   the chat's newest, then the message box (it opens the chat screen
//   with the keyboard up, where the box rides on the keyboard)
//   the race, one line, opening the crew page's full board
// Nothing here names who did not train.
export function CrewHome({ club }: { club: AppClubCard }) {
  const router = useRouter();
  const q = useCrewHome(club.id);
  const h = q.data;
  const [note, setNote] = useState<string | null>(null);
  const backdrop = clubBackdrop(club.clubBackdrop);
  const openPage = () => router.push(`/club/${club.id}` as Href);
  const openChat = () => router.push(`/club/${club.id}/chat` as Href);

  async function run(work: () => Promise<{ ok: boolean; error?: string }>) {
    setNote(null);
    try {
      const res = await work();
      if (!res.ok) setNote(res.error ?? "That didn't go through. Try again.");
      await refreshCrew(club.id);
    } catch (e) {
      setNote(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  function pickGoal() {
    const labels = CREW_GOAL_CHOICES.map(goalChoiceLabel);
    const options = [...labels, ...(h?.goal.minutes ? [CREW_WORDS.noGoal] : []), CREW_WORDS.cancel];
    sheet({ title: CREW_WORDS.goalAsk, message: CREW_WORDS.goalBody, options, cancelButtonIndex: options.length - 1 }, (i) => {
      if (i < labels.length) void run(() => setCrewGoal(club.id, CREW_GOAL_CHOICES[i]));
      else if (i === labels.length && h?.goal.minutes) void run(() => setCrewGoal(club.id, null));
    });
  }

  return (
    <View>
      {/* the top: the backdrop, the logo big, the name */}
      <View style={[styles.top, { height: backdrop ? 170 : 78 }]}>
        {backdrop ? (
          <>
            <Image source={{ uri: backdrop }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} cachePolicy="disk" />
            <Shade id={`crew-home-${club.id}`} stops={HERO_SHADE} />
          </>
        ) : null}
      </View>
      <View style={styles.head}>
        <Press onPress={openPage} accessibilityRole="button" accessibilityLabel={`${club.name}. Opens the crew page.`}>
          <Crest club={club} size={108} ring={crestRing(club.byCoach)} photo={clubCrestPhoto(club.clubPhoto)} />
        </Press>
        <Head size={club.name.length > 16 ? 30 : 38} numberOfLines={2} style={{ textAlign: "center", marginTop: 12 }}>
          {club.name}
        </Head>
        {club.champs ? <Eyebrow style={{ marginTop: 6 }}>{CHAMPS_MARK}</Eyebrow> : null}
        <View style={styles.headButtons}>
          {club.ended ? null : <Button quiet label={CREW_WORDS.invite} style={styles.smallButton} onPress={() => router.push(`/club/${club.id}/invite` as Href)} />}
          {club.captain && !club.ended ? <Button quiet label={CREW_WORDS.edit} style={styles.smallButton} onPress={() => router.push(`/club/${club.id}/edit` as Href)} /> : null}
        </View>
      </View>

      {!h ? (
        q.isError || q.isPaused ? (
          <View style={{ margin: 20 }}>
            <Body dim>{OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={q.isFetching} onPress={() => void q.refetch()} />
          </View>
        ) : (
          <View style={{ margin: 14, gap: 14 }}>
            <Skeleton height={60} r={radius.tile} />
            <Skeleton height={160} r={radius.tile} />
          </View>
        )
      ) : (
        <>
          {/* the message box first, so nobody scrolls to talk (his word,
              Dec 29 2026: "Why tf do I have to scroll all the way down just
              to message") */}
          {h.available ? (
            h.canSend ? (
              <Press onPress={openChat} style={styles.box} accessibilityRole="button" accessibilityLabel={CREW_WORDS.placeholder}>
                <Label dim size={15} style={{ flex: 1 }}>
                  {CREW_WORDS.placeholder}
                </Label>
                <Icon name="comment" size={18} stroke={color.dim} />
              </Press>
            ) : (
              <Body dim size={13.5} style={{ textAlign: "center", marginTop: 14 }}>
                {CREW_WORDS.ended}
              </Body>
            )
          ) : null}

          {/* the crew goal */}
          <View style={styles.goal}>
            <View style={styles.goalTrack} accessible accessibilityLabel={h.goal.line}>
              <View style={[styles.goalFill, { width: `${Math.round((h.goal.minutes ? h.goal.share : 0) * 100)}%` }]} />
            </View>
            <View style={styles.goalRow}>
              <Body size={13.5} style={{ flex: 1, color: h.goal.hit ? color.gold : color.bone }}>
                {h.goal.line}
              </Body>
              {h.goal.canSet ? (
                <Press onPress={pickGoal} style={styles.goalSet} accessibilityRole="button" accessibilityLabel={h.goal.minutes ? CREW_WORDS.changeGoal : CREW_WORDS.setGoal}>
                  <Label size={13} style={{ color: color.gold }}>
                    {h.goal.minutes ? CREW_WORDS.changeGoal : CREW_WORDS.setGoal}
                  </Label>
                </Press>
              ) : null}
            </View>
          </View>

          {/* your people */}
          <Eyebrow style={{ marginHorizontal: 20, marginTop: 22 }}>Your people</Eyebrow>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.people}>
            {h.people.slice(0, CREW_FACES_SHOWN).map((p) => (
              <Press
                key={p.id}
                onPress={() => router.push((p.you ? "/(free)/me" : `/player/${p.id}`) as Href)}
                style={styles.person}
                accessibilityRole="button"
                accessibilityLabel={`${p.name}${p.trainedToday ? ", trained today" : ""}. Opens the profile.`}
              >
                <View style={[styles.personRing, { borderColor: p.trainedToday ? color.gold : "transparent" }]}>
                  {p.you ? <MyAvatar uri={p.photo} initials={p.initials} size={58} /> : <Avatar uri={p.photo} initials={p.initials} size={58} />}
                </View>
                <Label size={12} dim={!p.trainedToday} numberOfLines={1} style={{ maxWidth: 70, marginTop: 6, color: p.trainedToday ? color.gold : undefined }}>
                  {p.you ? "You" : p.name.split(" ")[0]}
                </Label>
              </Press>
            ))}
            {h.people.length > CREW_FACES_SHOWN ? (
              <Press onPress={openPage} style={styles.more} accessibilityLabel={`and ${h.people.length - CREW_FACES_SHOWN} more`}>
                <Label dim size={13}>{`+${h.people.length - CREW_FACES_SHOWN}`}</Label>
              </Press>
            ) : null}
          </ScrollView>
          <Body size={14} style={{ marginHorizontal: 20, marginTop: 4 }}>
            {h.todayLine}
          </Body>
          {h.canRollCall && h.available ? (
            <Button
              quiet
              label={CREW_WORDS.rollCall}
              style={{ marginHorizontal: 14, marginTop: 14 }}
              onPress={() => {
                tick();
                void run(() => rollCall(club.id));
              }}
            />
          ) : null}

          {/* the chat */}
          <View style={styles.chat}>
            {!h.available ? (
              <Body dim style={{ textAlign: "center" }}>
                {CREW_WORDS.notReady}
              </Body>
            ) : h.items.length === 0 ? (
              <Body dim style={{ textAlign: "center" }}>
                {CREW_WORDS.empty}
              </Body>
            ) : (
              <CrewChatItems clubId={club.id} items={h.items} onError={setNote} />
            )}
          </View>
          {note ? (
            <Body dim size={13.5} style={{ marginHorizontal: 20, marginTop: 10 }}>
              {note}
            </Body>
          ) : null}
          {/* the race, one line */}
          {h.raceLine ? (
            <Press onPress={openPage} style={styles.race} accessibilityRole="button" accessibilityLabel={h.raceLine}>
              <Icon name="grid" size={18} stroke={color.gold} />
              <Label size={14} style={{ flex: 1 }}>
                {h.raceLine}
              </Label>
              <Icon name="chevron" size={16} stroke={color.faint} />
            </Press>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { backgroundColor: color.black, overflow: "hidden" },
  head: { alignItems: "center", marginTop: -64, paddingHorizontal: 20 },
  headButtons: { flexDirection: "row", gap: 10, marginTop: 14 },
  smallButton: { minHeight: 40, paddingHorizontal: 22, borderRadius: 12, borderWidth: 1, borderColor: "rgba(255,255,255,0.22)" },
  goal: { marginHorizontal: 20, marginTop: 22 },
  goalTrack: { height: 10, borderRadius: 5, backgroundColor: color.fill2, overflow: "hidden", borderWidth: 1, borderColor: color.line },
  goalFill: { height: "100%", borderRadius: 5, backgroundColor: color.gold },
  goalRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 },
  goalSet: { minHeight: 44, justifyContent: "center", paddingLeft: 8 },
  people: { paddingHorizontal: 16, paddingTop: 10, gap: 12 },
  person: { alignItems: "center", minWidth: 64 },
  personRing: { borderWidth: 2.5, borderRadius: 40, padding: 2 },
  more: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", backgroundColor: color.fill },
  chat: { marginHorizontal: 14, marginTop: 24, paddingTop: 18, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.14)" },
  box: { marginHorizontal: 14, marginTop: 16, minHeight: 50, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 18, borderRadius: 25, backgroundColor: "rgba(255,255,255,0.08)" },
  race: { marginHorizontal: 14, marginTop: 16, minHeight: 50, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, borderRadius: radius.tile, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
});
