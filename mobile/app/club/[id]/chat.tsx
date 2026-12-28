import { useEffect, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CREW_MESSAGE_MAX, cleanCrewMessage } from "@shared/crew-chat";
import { CREW_WORDS, crewCleanError } from "@shared/crew-chat-words";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { markCrewRead, refreshCrew, sendCrewMessage, useCrewHome } from "@/api/crew";
import { CrewChatItems } from "@/CrewChat";
import { FormScreen, useRevealOnFocus } from "@/FormScreen";
import { tick } from "@/feel";
import { Body, Button, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, font } from "@/theme";

// THE CREW CHAT (121), the whole stream: opened from the message box on the
// crew home, with the keyboard up. The box is the page's footer and rides
// on the keyboard (FormScreen), the newest at the bottom by it. Opening it
// takes the dot off the Crews tab. Members only; every rule is the server's.
export default function CrewChat() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const clubId = typeof id === "string" ? id : "";
  const q = useCrewHome(clubId, true);
  const h = q.data;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reveal = useRevealOnFocus();

  useEffect(() => {
    if (!clubId) return;
    void markCrewRead(clubId)
      .then(() => refreshCrew(clubId))
      .catch(() => undefined);
  }, [clubId, h?.items.length]);

  async function send() {
    const cleaned = cleanCrewMessage(text);
    if (!cleaned.ok) return setError(crewCleanError(cleaned.why));
    tick();
    setBusy(true);
    setError(null);
    try {
      const res = await sendCrewMessage(clubId, cleaned.body);
      if (!res.ok) setError(res.error ?? "That didn't go through. Try again.");
      else setText("");
      await refreshCrew(clubId);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
    setBusy(false);
  }

  const left = CREW_MESSAGE_MAX - [...text].length;
  const footer =
    h && h.available && h.canSend ? (
      <View style={styles.footer}>
        {error ? (
          <Body size={13.5} style={{ color: color.danger, marginBottom: 8 }}>
            {error}
          </Body>
        ) : null}
        <View style={styles.boxRow}>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={(t) => {
              setText(t);
              if (error) setError(null);
            }}
            onFocus={reveal}
            autoFocus
            placeholder={CREW_WORDS.placeholder}
            placeholderTextColor={color.faint}
            maxLength={CREW_MESSAGE_MAX}
            multiline
            accessibilityLabel={CREW_WORDS.placeholder}
          />
          <Button label={CREW_WORDS.send} busy={busy} disabled={!text.trim() || busy} onPress={() => void send()} style={{ minWidth: 76 }} />
        </View>
        {left <= 40 ? (
          <Label dim size={12} style={{ marginTop: 6 }}>
            {left} left
          </Label>
        ) : null}
      </View>
    ) : undefined;

  return (
    <FormScreen safeTop endFirst footer={footer} contentStyle={{ paddingHorizontal: 14, paddingBottom: 24 }}>
      <View style={styles.bar}>
        <Press onPress={() => router.back()} style={{ width: 44, height: 44, justifyContent: "center" }} accessibilityLabel="Back">
          <Icon name="back" />
        </Press>
        <Head size={26} numberOfLines={1} style={{ flex: 1 }}>
          {h?.name ?? ""}
        </Head>
      </View>
      {h ? (
        <Body dim size={13.5} style={{ marginBottom: 14 }}>
          {h.todayLine}
        </Body>
      ) : null}
      {!h ? (
        q.isError || q.isPaused ? (
          <View style={{ marginTop: 20 }}>
            <Body dim>{q.error instanceof ApiError && q.error.status === 404 ? CREW_WORDS.notMember : OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={q.isFetching} onPress={() => void q.refetch()} />
          </View>
        ) : (
          <Skeleton height={200} style={{ marginTop: 20 }} />
        )
      ) : !h.available ? (
        <Body dim style={{ marginTop: 28 }}>
          {CREW_WORDS.notReady}
        </Body>
      ) : h.items.length === 0 ? (
        <Body dim style={{ marginTop: 28 }}>
          {CREW_WORDS.empty}
        </Body>
      ) : (
        <CrewChatItems clubId={clubId} items={h.items} onError={setError} />
      )}
      {h && h.available && !h.canSend ? (
        <Body dim size={13.5} style={{ marginTop: 18, textAlign: "center" }}>
          {CREW_WORDS.ended}
        </Body>
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  footer: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, backgroundColor: color.black, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.14)" },
  boxRow: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, backgroundColor: "rgba(255,255,255,0.08)", color: color.bone, fontFamily: font.body, fontSize: 16 },
});
