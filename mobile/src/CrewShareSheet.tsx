import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CREW_SHARE_WORDS } from "@shared/social-batch";
import { ApiError, OFFLINE_MESSAGE } from "./api/client";
import { shareToCrew, useCrewChoices } from "./api/social";
import { Crest } from "./Crest";
import { feel } from "./feel";
import { Body, Button, Head, Hairline, Label, Press } from "./ui";
import { color } from "./theme";

// SHARE A POST TO YOUR CREW (122): from a post's menu. One sheet: the crews
// the player is in (one is picked for them when there is only one), then
// "Share this post to Renegados FC?" with Share. Everyone in the crew sees it
// in the crew chat (lib/elite/social-batch-server.ts crewSharedPostsFor).
export function CrewShareSheet({ postId, open, onClose }: { postId: string; open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const crews = useCrewChoices(open);
  const list = crews.data?.crews ?? [];
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setPicked(null);
      setLine(null);
      setError(null);
    }
  }, [open]);
  useEffect(() => {
    if (open && list.length === 1 && !picked) setPicked(list[0].id);
  }, [open, list, picked]);

  const crew = list.find((c) => c.id === picked) ?? null;

  async function share() {
    if (!crew || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await shareToCrew(postId, crew.id);
      if (res.ok) {
        feel("drill");
        setLine(res.line);
      } else setError(res.error);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.dim} onPress={onClose} accessibilityLabel={CREW_SHARE_WORDS.cancel} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.handle} />
        {line ? (
          <>
            <Head size={28} style={{ textAlign: "center", marginTop: 8 }}>
              {line}
            </Head>
            <Body dim style={{ textAlign: "center", marginTop: 8 }}>
              {CREW_SHARE_WORDS.askBody}
            </Body>
            <Button style={{ marginTop: 22 }} label="Done" onPress={onClose} />
          </>
        ) : crews.isLoading ? (
          <Body dim style={{ textAlign: "center", marginVertical: 30 }}>
            {CREW_SHARE_WORDS.pick}
          </Body>
        ) : list.length === 0 ? (
          <>
            <Head size={26} style={{ textAlign: "center", marginTop: 8 }}>
              {CREW_SHARE_WORDS.menu}
            </Head>
            <Body dim style={{ textAlign: "center", marginTop: 8 }}>
              {CREW_SHARE_WORDS.noCrew}
            </Body>
            <Button quiet style={{ marginTop: 22 }} label="Got it" onPress={onClose} />
          </>
        ) : (
          <>
            <Head size={26} style={{ marginTop: 6 }}>
              {crew ? CREW_SHARE_WORDS.ask(crew.name) : CREW_SHARE_WORDS.pick}
            </Head>
            <Body dim style={{ marginTop: 6 }}>
              {CREW_SHARE_WORDS.askBody}
            </Body>
            {list.length > 1 ? (
              <View style={styles.list}>
                {list.map((c, i) => (
                  <View key={c.id}>
                    {i > 0 ? <Hairline /> : null}
                    <Press
                      onPress={() => setPicked(c.id)}
                      style={styles.row}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: picked === c.id }}
                      accessibilityLabel={c.name}
                    >
                      <Crest club={c} size={36} />
                      <Label style={{ flex: 1 }} numberOfLines={1}>
                        {c.name}
                      </Label>
                      <View style={[styles.radio, picked === c.id ? styles.radioOn : null]} />
                    </Press>
                  </View>
                ))}
              </View>
            ) : null}
            {error ? <Body style={{ color: color.danger, marginTop: 12 }}>{error}</Body> : null}
            <Button style={{ marginTop: 20 }} label={CREW_SHARE_WORDS.share} busy={busy} disabled={!crew} onPress={() => void share()} />
            <Button quiet style={{ marginTop: 10 }} label={CREW_SHARE_WORDS.cancel} onPress={onClose} />
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  dim: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: { backgroundColor: color.fill, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 22, paddingTop: 10 },
  handle: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: color.line, marginBottom: 14 },
  list: { marginTop: 16, borderRadius: 16, backgroundColor: color.fill2, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, minHeight: 56 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: color.dim },
  radioOn: { borderColor: color.gold, backgroundColor: color.gold },
});
