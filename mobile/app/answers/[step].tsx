import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MY_ANSWERS_WORDS, isAnswerStep, questionOf, sectionOf, stepSavable, withStep } from "@shared/my-answers";
import { stillToRate, type QuizStepId } from "@shared/quiz";
import type { FreeAnswers, FreeStepId } from "@shared/free-intake";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { useMyAnswers, useSaveAnswer } from "@/api/queries";
import { tick } from "@/feel";
import { FormScreen } from "@/FormScreen";
import { QuizAnswer } from "@/QuizAnswer";
import { Body, Button, Eyebrow, Head, Icon, Press, Skeleton } from "@/ui";
import { color } from "@/theme";

// One answer from the quiz, changed (app/answers/index.tsx). The same
// question, the same choices as the quiz itself (src/QuizAnswer.tsx), with
// the player's own answer already picked. A tap picks; nothing moves on by
// itself and nothing saves until Save. Save changes this answer only.
export default function ChangeAnswer() {
  const { step } = useLocalSearchParams<{ step: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const q = useMyAnswers();
  const save = useSaveAnswer();
  const d = q.data;
  const [a, setA] = useState<FreeAnswers | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (d?.answers && !a) setA(d.answers);
  }, [d, a]);

  const back = (
    <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
      <Press onPress={() => router.back()} style={styles.back} accessibilityLabel="Back">
        <Icon name="back" />
      </Press>
    </View>
  );

  if (!d || !a) {
    return (
      <FormScreen header={back} contentStyle={{ paddingHorizontal: 24 }}>
        {q.isError || q.isPaused ? (
          <View style={{ marginTop: 20 }}>
            <Body dim>{OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={q.isFetching} onPress={() => void q.refetch()} />
          </View>
        ) : (
          <Skeleton height={260} style={{ marginTop: 20 }} />
        )}
      </FormScreen>
    );
  }
  if (!isAnswerStep(d.kind, step)) return null;
  const id = step;
  const question = questionOf(d.kind, id);
  const ready = stepSavable(d.kind, id, withStep(d.answers ?? a, a, id));
  const toRate = id === "onBall" || id === "offBall" ? stillToRate(id === "onBall" ? "on" : "off", a.attrs) : null;

  const set = (p: Partial<FreeAnswers>) =>
    setA((now) => (now ? { ...now, ...p, attrs: p.attrs ? { ...now.attrs, ...p.attrs } : now.attrs } : now));

  async function onSave() {
    if (!a) return;
    setError(null);
    try {
      await save.mutateAsync({ step: id, answers: a });
      tick();
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    }
  }

  return (
    <FormScreen
      header={back}
      contentStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
      footer={
        <View style={[styles.cta, { paddingBottom: insets.bottom + 16 }]}>
          {toRate ? (
            <Body dim size={13} style={styles.note}>
              {toRate}
            </Body>
          ) : error ? (
            <Body size={14} style={[styles.note, { color: color.danger }]}>
              {error}
            </Body>
          ) : null}
          <Button label={MY_ANSWERS_WORDS.save} busy={save.isPending} disabled={!ready} onPress={() => void onSave()} />
        </View>
      }
    >
      <Eyebrow style={{ marginTop: 8 }}>{sectionOf(d.kind, id)}</Eyebrow>
      <Head size={34} style={{ marginTop: 10 }}>
        {question?.title}
      </Head>
      {question?.sub ? (
        <Body dim style={{ marginTop: 10 }}>
          {question.sub}
        </Body>
      ) : null}
      <View style={{ marginTop: 24 }}>
        <QuizAnswer id={id as QuizStepId | FreeStepId} a={a} pick={(p) => set(p)} set={set} />
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", paddingHorizontal: 14 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  // in the page's own flow so it rides on the keyboard (FormScreen)
  cta: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: color.black },
  note: { textAlign: "center", marginBottom: 10 },
});
