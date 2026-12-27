import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AppBankDrill } from "@shared/app-contract";
import { ALL_AREAS, areaChips, filterBank } from "@shared/drill-bank-view";
import { TEAM_DRILLS_MAX, TEAM_DRILLS_WORDS } from "@shared/team-drills";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { saveTeamDrills, useTeamDrillsBank, useTeamDrillsCoach } from "@/api/team-drills";
import { Avatar } from "@/Avatar";
import { FormScreen } from "@/FormScreen";
import { BackButton } from "@/OfficialParts";
import { tick } from "@/feel";
import { Body, Button, Eyebrow, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, font, radius } from "@/theme";

// THE COACH PICKS THIS WEEK'S DRILLS (117): for a team's coach or its club
// director. This week's drills in order (move one up or take it off), each
// with how many players finished it; "Add drills" opens the drill bank right
// here (search and area chips, tap to add, up to 8); Save. Under it, every
// player and how many of the drills each one did. Training time and completion
// only: never a photo or a post (the 102 rule).
type Picked = { id: string; title: string; poster: string | null; minutes: number; finished: number };

export default function TeamDrillsCoach() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useTeamDrillsCoach(id);
  const v = q.data;
  const [picking, setPicking] = useState(false);
  const bank = useTeamDrillsBank(id, picking);
  const [picked, setPicked] = useState<Picked[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [area, setArea] = useState(ALL_AREAS);

  // the server's list is the starting point; edits stay here until Save
  useEffect(() => {
    if (v && picked === null) setPicked(v.drills.map((d) => ({ id: d.drillId, title: d.title, poster: d.poster, minutes: d.minutes, finished: d.finished })));
  }, [v, picked]);

  const groups = useMemo(() => bank.data?.groups ?? [], [bank.data]);
  const chips = useMemo(() => areaChips(groups), [groups]);
  const shown = useMemo(() => filterBank(groups, { query, area, onlyFits: false }), [groups, query, area]);
  const list = picked ?? [];
  const changed = Boolean(v && picked && JSON.stringify(picked.map((p) => p.id)) !== JSON.stringify(v.drills.map((d) => d.drillId)));

  function toggle(d: AppBankDrill) {
    tick();
    setNote(null);
    setError(null);
    if (list.some((p) => p.id === d.id)) return setPicked(list.filter((p) => p.id !== d.id));
    if (list.length >= TEAM_DRILLS_MAX) return setError(TEAM_DRILLS_WORDS.tooMany);
    setPicked([...list, { id: d.id, title: d.title, poster: d.poster, minutes: d.minutes, finished: 0 }]);
  }
  function move(i: number) {
    if (i <= 0) return;
    const next = [...list];
    [next[i - 1], next[i]] = [next[i], next[i - 1]];
    setPicked(next);
  }
  async function save() {
    if (!id) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const res = await saveTeamDrills(id, list.map((p) => p.id));
      if (!res.ok) setError(res.error ?? OFFLINE_MESSAGE);
      else {
        setNote(res.line ?? TEAM_DRILLS_WORDS.saved);
        setPicking(false);
        setPicked(null);
        await q.refetch();
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  const pad = { paddingTop: 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 40 };
  if (!v) {
    return (
      <FormScreen safeTop contentStyle={pad}>
        <BackButton onPress={() => router.back()} />
        {q.isError ? (
          <View style={{ marginTop: 20 }}>
            <Body dim>{q.error instanceof ApiError && q.error.status === 404 ? TEAM_DRILLS_WORDS.notReady : q.error instanceof ApiError && q.error.status === 403 ? TEAM_DRILLS_WORDS.notCoach : OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" onPress={() => void q.refetch()} />
          </View>
        ) : (
          <Skeleton height={260} style={{ marginTop: 20 }} />
        )}
      </FormScreen>
    );
  }

  return (
    <FormScreen safeTop contentStyle={pad}>
      <BackButton onPress={() => router.back()} />
      <Eyebrow style={{ marginTop: 8 }}>{v.teamName}</Eyebrow>
      <Head size={34} style={{ marginTop: 6 }}>
        {TEAM_DRILLS_WORDS.title}
      </Head>
      <Body dim size={14} style={{ marginTop: 6 }}>
        {list.length ? TEAM_DRILLS_WORDS.coachLine : TEAM_DRILLS_WORDS.coachNone}
      </Body>

      <View style={{ marginTop: 18, gap: 8 }}>
        {list.map((p, i) => (
          <View key={p.id} style={styles.row}>
            <View style={styles.still}>{p.poster ? <Image source={{ uri: p.poster }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}</View>
            <View style={{ flex: 1, gap: 3 }}>
              <Label numberOfLines={2}>{`${i + 1}. ${p.title}`}</Label>
              <Body dim size={12.5}>
                {`${p.minutes} min · ${TEAM_DRILLS_WORDS.finished(p.finished, v.players)}`}
              </Body>
            </View>
            {i > 0 ? (
              <Press onPress={() => move(i)} style={styles.small} accessibilityLabel={`Move ${p.title} up`}>
                <View style={{ transform: [{ rotate: "90deg" }] }}>
                  <Icon name="back" size={18} />
                </View>
              </Press>
            ) : null}
            <Press onPress={() => setPicked(list.filter((x) => x.id !== p.id))} style={styles.small} accessibilityLabel={`${TEAM_DRILLS_WORDS.remove} ${p.title}`}>
              <Icon name="close" size={18} stroke={color.dim} />
            </Press>
          </View>
        ))}
      </View>

      <Button quiet style={{ marginTop: 14 }} label={picking ? "Done adding" : TEAM_DRILLS_WORDS.add} onPress={() => setPicking(!picking)} />

      {picking ? (
        <View style={{ marginTop: 14 }}>
          <Head size={22}>{TEAM_DRILLS_WORDS.pickTitle}</Head>
          <Body dim size={13} style={{ marginTop: 4 }}>{`${list.length} of ${TEAM_DRILLS_MAX} picked`}</Body>
          <View style={styles.search}>
            <Icon name="search" size={18} stroke={color.dim} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={TEAM_DRILLS_WORDS.pickSearch}
              placeholderTextColor={color.faint}
              style={styles.searchBox}
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              clearButtonMode="while-editing"
              accessibilityLabel={TEAM_DRILLS_WORDS.pickSearch}
            />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chips}>
            {chips.map((c) => {
              const on = c.key === area;
              return (
                <Press key={c.key} onPress={() => setArea(c.key)} style={[styles.chip, on ? styles.chipOn : null]} accessibilityState={{ selected: on }} accessibilityLabel={c.label}>
                  <Label size={14} style={{ color: on ? color.black : color.dim }}>
                    {c.label}
                  </Label>
                </Press>
              );
            })}
          </ScrollView>
          {!bank.data ? (
            <Skeleton height={200} style={{ marginTop: 12 }} />
          ) : (
            shown.map((g) => (
              <View key={g.key} style={{ marginTop: 16 }}>
                <Label dim size={13}>
                  {g.label}
                </Label>
                {g.drills.map((d) => {
                  const on = list.some((p) => p.id === d.id);
                  return (
                    <Press key={d.id} onPress={() => toggle(d)} style={[styles.row, { marginTop: 8 }, on ? styles.rowOn : null]} accessibilityState={{ selected: on }} accessibilityLabel={`${d.title}${on ? ", picked" : ""}`}>
                      <View style={styles.still}>{d.poster ? <Image source={{ uri: d.poster }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}</View>
                      <View style={{ flex: 1, gap: 3 }}>
                        <Label numberOfLines={2}>{d.title}</Label>
                        <Body dim size={12.5}>{`${d.minutes} min`}</Body>
                      </View>
                      <Icon name={on ? "check" : "plus"} size={18} stroke={on ? color.gold : color.bone} />
                    </Press>
                  );
                })}
              </View>
            ))
          )}
        </View>
      ) : null}

      {error ? (
        <Body size={13.5} style={{ color: color.danger, marginTop: 12 }}>
          {error}
        </Body>
      ) : null}
      {note ? (
        <Body size={13.5} style={{ color: color.gold, marginTop: 12 }}>
          {note}
        </Body>
      ) : null}
      {changed ? <Button style={{ marginTop: 16 }} label={TEAM_DRILLS_WORDS.save} busy={busy} onPress={() => void save()} /> : null}

      {v.drills.length ? (
        <View style={{ marginTop: 28 }}>
          <Eyebrow>Who did the drills</Eyebrow>
          <Body size={14} style={{ marginTop: 6 }}>
            {v.line}
          </Body>
          {v.rows.map((r) => (
            <View key={r.id} style={styles.person}>
              <Avatar uri={r.photo} initials={r.name.slice(0, 1)} size={40} />
              <Label style={{ flex: 1 }} numberOfLines={1}>
                {r.name}
              </Label>
              <Label size={14} style={{ color: r.all ? color.gold : color.dim }}>
                {r.line}
              </Label>
            </View>
          ))}
        </View>
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 72, padding: 10, borderRadius: 18, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  rowOn: { borderColor: "rgba(200,168,88,0.6)" },
  still: { width: 52, height: 52, borderRadius: 12, overflow: "hidden", backgroundColor: color.fill2 },
  small: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  search: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12, paddingHorizontal: 14, minHeight: 46, borderRadius: radius.chip, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  searchBox: { flex: 1, minHeight: 44, color: color.bone, fontFamily: font.body, fontSize: 16 },
  chips: { gap: 8, paddingTop: 12 },
  chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  chipOn: { backgroundColor: color.bone, borderColor: color.bone },
  person: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
});
