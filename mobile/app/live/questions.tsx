import { useState } from "react";
import { Alert, StyleSheet, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { LIVE_QUESTION_MAX, LIVE_QUESTIONS_PER_CALL, LIVE_QUESTION_WORDS as W, cleanQuestion, type LiveQuestionView } from "@shared/live-questions";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { askLiveQuestion, deleteLiveQuestion, refreshLiveQuestions, reportLiveQuestion, useLiveQuestions, voteLiveQuestion } from "@/api/queries";
import { FormScreen, useRevealOnFocus } from "@/FormScreen";
import { tick } from "@/feel";
import { sheet } from "@/sheet";
import { Body, Button, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, font } from "@/theme";

// QUESTIONS FOR THE SUNDAY LIVE CALL (108; Coach Yinka, Dec 22 2026: "they
// submit questions in the app and i ask the guest the questions on the
// call"). Opened from the "Ask a question" row on the live call card. The
// questions most members want to know go first; "I want to know too" adds
// your vote and a second tap takes it back. Up to 3 questions of your own a
// call, 200 characters each. A long press (or the three dots) opens the
// iPhone's own sheet: Delete on your own until it is asked, Report on
// anyone else's. Every rule and word is the server's
// (lib/elite/live-questions.ts); the box rides on the keyboard.
export default function LiveQuestions() {
  const router = useRouter();
  const q = useLiveQuestions();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const reveal = useRevealOnFocus();
  const view = q.data;
  const rows = view?.questions;
  const canAsk = Boolean(view?.open && view.mine < LIVE_QUESTIONS_PER_CALL);

  async function run(work: () => Promise<{ ok: boolean; error?: string }>): Promise<boolean> {
    setError(null);
    try {
      const res = await work();
      if (!res.ok) {
        setError(res.error ?? "That didn't go through. Try again.");
        return false;
      }
      await refreshLiveQuestions();
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
      return false;
    }
  }

  async function send() {
    const cleaned = cleanQuestion(text);
    if (!cleaned.ok) return setError(cleaned.error);
    tick();
    setBusy(true);
    setNote(null);
    if (await run(() => askLiveQuestion(cleaned.body))) setText("");
    setBusy(false);
  }

  function vote(x: LiveQuestionView) {
    tick();
    void run(() => voteLiveQuestion(x.id, !x.voted));
  }

  function askDelete(x: LiveQuestionView) {
    Alert.alert(W.deleteAsk, W.deleteBody, [
      { text: W.cancel, style: "cancel" },
      { text: W.delete, style: "destructive", onPress: () => void run(() => deleteLiveQuestion(x.id)) },
    ]);
  }

  function askReport(x: LiveQuestionView) {
    Alert.alert(W.reportAsk, W.reportBody, [
      { text: W.cancel, style: "cancel" },
      { text: W.report, style: "destructive", onPress: () => void run(() => reportLiveQuestion(x.id)).then((ok) => (ok ? setNote(W.reported) : undefined)) },
    ]);
  }

  function more(x: LiveQuestionView) {
    const options: string[] = [];
    const acts: (() => void)[] = [];
    if (x.canDelete) {
      options.push(W.delete);
      acts.push(() => askDelete(x));
    }
    if (x.canReport) {
      options.push(W.report);
      acts.push(() => askReport(x));
    }
    if (options.length === 0) return;
    tick();
    sheet({ options: [...options, W.cancel], destructiveButtonIndex: 0, cancelButtonIndex: options.length }, (i) => acts[i]?.());
  }

  const left = LIVE_QUESTION_MAX - [...text].length;
  const footer = view?.open ? (
    <View style={styles.footer}>
      {error ? (
        <Body size={13.5} style={{ color: color.danger, marginBottom: 8 }}>
          {error}
        </Body>
      ) : null}
      {canAsk ? (
        <View style={styles.boxRow}>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={(t) => {
              setText(t);
              if (error) setError(null);
            }}
            onFocus={reveal}
            placeholder={W.placeholder}
            placeholderTextColor={color.faint}
            maxLength={LIVE_QUESTION_MAX}
            multiline
            accessibilityLabel={W.placeholder}
          />
          <Button label={W.send} busy={busy} disabled={!text.trim() || busy} onPress={() => void send()} style={{ minWidth: 76 }} />
        </View>
      ) : null}
      <Label dim size={12} style={{ marginTop: canAsk ? 6 : 0 }}>
        {canAsk && left <= 40 ? `${left} characters left` : view.left}
      </Label>
    </View>
  ) : null;

  return (
    <FormScreen safeTop footer={footer ?? undefined} contentStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}>
      <Press onPress={() => router.back()} style={{ width: 44, height: 44, justifyContent: "center" }} accessibilityLabel="Back">
        <Icon name="back" />
      </Press>
      <Head size={32} style={{ marginTop: 4 }}>
        {view?.title ?? "Questions"}
      </Head>
      {view ? (
        <Body dim size={14} style={{ marginTop: 8 }}>
          {view.line}
        </Body>
      ) : null}
      {note ? (
        <Body dim size={13.5} style={{ marginTop: 8 }}>
          {note}
        </Body>
      ) : null}
      {!view ? (
        q.isError || q.isPaused ? (
          <View style={{ marginTop: 20 }}>
            <Body dim>{q.error instanceof ApiError ? q.error.message : OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={q.isFetching} onPress={() => void q.refetch()} />
          </View>
        ) : (
          <Skeleton height={140} style={{ marginTop: 20 }} />
        )
      ) : !view.open ? null : rows && rows.length === 0 ? (
        <Body dim style={{ marginTop: 28 }}>
          {W.empty}
        </Body>
      ) : (
        <View style={{ marginTop: 16, gap: 10 }}>
          {(rows ?? []).map((x) => (
            <Press key={x.id} onLongPress={() => more(x)} style={styles.card} accessibilityLabel={`${x.mine ? W.yours : x.name}. ${x.body}. ${x.votes === 1 ? "1 vote" : `${x.votes} votes`}.`}>
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Label size={13}>{x.mine ? W.yours : x.name}</Label>
                    {x.asked ? (
                      <Label size={12} style={{ color: color.gold }}>
                        {W.asked}
                      </Label>
                    ) : null}
                  </View>
                  <Body size={15.5} selectable style={{ marginTop: 4 }}>
                    {x.body}
                  </Body>
                </View>
                {x.canDelete || x.canReport ? (
                  <Press onPress={() => more(x)} style={styles.dots} accessibilityRole="button" accessibilityLabel={x.canDelete ? W.delete : W.report}>
                    <Label dim size={18}>
                      ···
                    </Label>
                  </Press>
                ) : null}
              </View>
              <View style={styles.voteRow}>
                {x.canVote ? (
                  <Press
                    onPress={() => vote(x)}
                    style={[styles.vote, x.voted ? styles.voteOn : null]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: x.voted }}
                    accessibilityLabel={x.voted ? W.voted : W.vote}
                  >
                    <Label size={13} style={x.voted ? { color: color.black } : undefined}>
                      {x.voted ? W.voted : W.vote}
                    </Label>
                  </Press>
                ) : null}
                <Label dim size={12.5}>
                  {x.votes === 1 ? "1 vote" : `${x.votes} votes`}
                </Label>
              </View>
            </Press>
          ))}
        </View>
      )}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, borderRadius: 16, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line },
  dots: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginTop: -10, marginRight: -8 },
  voteRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10 },
  vote: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: "center", borderWidth: 1, borderColor: color.line },
  voteOn: { backgroundColor: color.gold, borderColor: color.gold },
  footer: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, backgroundColor: color.black, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.14)" },
  boxRow: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, backgroundColor: "rgba(255,255,255,0.08)", color: color.bone, fontFamily: font.body, fontSize: 16 },
});
