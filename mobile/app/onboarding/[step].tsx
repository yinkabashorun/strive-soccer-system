import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  QUIZ_QUESTIONS,
  QUIZ_STEPS,
  TEAM_TRAINING,
  lowestAttributes,
  stepReady,
  stillToRate,
  type QuizStepId,
  canSkip,
} from "@shared/quiz";
import { FREE_QUESTIONS, FREE_STEPS, freeStepReady, type FreeAnswers, type FreeStepId } from "@shared/free-intake";
import { weakSpotPhrase } from "@shared/experience";
import { sessionsFor, sessionsWord } from "@shared/training";
import type { AppBootstrap } from "@shared/app-contract";
import { keys, useMe, useSubmitQuiz } from "@/api/queries";
import { queryClient } from "@/api/queryClient";
import { quizWasLater } from "@/door";
import { refreshFree, rereadMe, saveIntake } from "@/api/free";
import { ApiError } from "@/api/client";
import { FormScreen } from "@/FormScreen";
import { tick } from "@/feel";
import { useDraft } from "@/quiz-draft";
import { PICK_WAIT } from "@/film-motion";
import { QuizSegments } from "@/PhotoTiles";
import { QuizAnswer } from "@/QuizAnswer";
import { isStep, nextStepId, quizStepIds, stepPosition } from "@/quiz-steps";
import { Body, Button, Eyebrow, Head, Icon, Press } from "@/ui";
import { color } from "@/theme";

// One question a screen (experience.md, moment 2). A question with one
// answer moves on by itself the moment it is tapped; a question with
// several (the ratings, what is near, the typed ones) has one Next button.
//
// The same screens serve a member and a free account (src/quiz-steps.ts
// says which ones each is shown). A member's answers go to the intake and
// their week is built; a free account's are stored whole, and the offer
// that follows is named from them. The photo and the @username are their
// own screen (app/profile-setup.tsx), never part of this.
export default function QuizStep() {
  const { step } = useLocalSearchParams<{ step: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const free = me.data?.state.kind === "free";
  // Fixed for the whole quiz: the list does not change under the player.
  const [order] = useState<string[]>(() => quizStepIds(me.data));
  const { answers: a, set, clear } = useDraft();
  const submit = useSubmitQuiz();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isStep(step, order)) return null;
  const id = step;
  const quiz = free ? FREE_STEPS.find((s) => s.id === id) : QUIZ_STEPS.find((s) => s.id === id);
  if (!quiz) return null;
  const question = free ? FREE_QUESTIONS[quiz.id as FreeStepId] : QUIZ_QUESTIONS[quiz.id as QuizStepId];
  const { index, total } = stepPosition(id, order);
  const readyOf = (s: string, of: FreeAnswers) => (free ? freeStepReady(s as FreeStepId, of) : stepReady(s as QuizStepId, of));
  const readyAt = (s: string) => readyOf(s, a);

  // `now` is the answers INCLUDING what the last tap just answered. The
  // draft is saved a moment after a tap, so reading it here would miss the
  // last screen's own answer: on the free quiz, whose last screen is "What
  // is near where you train?", the first tap on Finish found that screen
  // still unanswered and opened it again, and only a second tap went on.
  async function finish(now: FreeAnswers) {
    // a screen skipped on the way is asked for, never saved blank
    const missing = order.find((s) => !readyOf(s, now));
    if (missing) {
      router.push(`/onboarding/${missing}`);
      return;
    }
    setError(null);
    if (free) {
      // Stored, then this account is read again: the gatekeeper takes it
      // on (the photo and @username if they are owed, then the offer).
      setSaving(true);
      try {
        await saveIntake(now);
        await clear();
        await rereadMe();
        // A player who came in by a code (lib/elite/free-door.ts) took the
        // quiz from the one card on Week: they are in the free app already,
        // so nothing moves them. The quiz closes and the offer it was for
        // opens over the free app; closing the offer is Week again.
        if (quizWasLater(queryClient.getQueryData<AppBootstrap>(keys.me)?.state)) {
          void refreshFree(); // the card on Week names their own area from now on
          if (router.canDismiss()) router.dismissAll();
          router.replace("/offer");
        }
      } catch (e) {
        setSaving(false);
        setError(e instanceof ApiError ? e.message : "That didn't save. Check your connection and try again.");
      }
      return;
    }
    try {
      await submit.mutateAsync(now);
      await clear();
      // The building screen names their own weak spot and their week.
      const load = TEAM_TRAINING.find((t) => t.id === now.team)?.load;
      router.replace({
        pathname: "/onboarding/building",
        params: { spot: weakSpotPhrase(lowestAttributes(now.attrs)) ?? "you", sessions: sessionsWord(sessionsFor(load)) },
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That didn't save. Check your connection and try again.");
    }
  }

  function next(patch?: Partial<FreeAnswers>) {
    if (patch) set(patch);
    const n = nextStepId(id, order);
    if (n) router.push(`/onboarding/${n}`);
    else void finish(patch ? { ...a, ...patch } : a);
  }

  // A tap is the answer: a light tick and the next question comes up.
  // On the last screen the tap only answers; Finish saves it. A photo
  // tile holds a moment longer, so the tick springing in is seen.
  function pick(patch: Partial<FreeAnswers>, wait: number = PICK_WAIT.plain) {
    tick();
    set(patch);
    if (!last) setTimeout(() => next(), wait);
  }

  const ready = readyAt(id);
  // A rating page says which row is still open, right above Next.
  const toRate = id === "onBall" || id === "offBall" ? stillToRate(id === "onBall" ? "on" : "off", a.attrs) : null;
  const last = nextStepId(id, order) === null;

  return (
    <FormScreen
      contentStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
      header={
          <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
            <Press onPress={() => router.back()} style={styles.back} accessibilityLabel="Back">
              <Icon name="back" />
            </Press>
            <View style={styles.progress} accessible accessibilityLabel={`Question ${index + 1} of ${total}`}>
              <QuizSegments index={index} total={total} />
            </View>
          </View>
      }
      footer={
          // a question a tap answers has no button, unless it is the last one
          !quiz.autoAdvance || last ? (
            <View style={[styles.cta, { paddingBottom: insets.bottom + 16 }]}>
              {toRate ? (
                <Body dim size={13} style={styles.toRate}>
                  {toRate}
                </Body>
              ) : null}
              <NextButton ready={ready || id === "nearby"} last={last} skip={canSkip(id, a)} busy={submit.isPending || saving} onNext={() => next(id === "nearby" ? { nearbyAnswered: true } : undefined)} />
            </View>
          ) : null
      }
    >
        <Animated.View entering={FadeInDown.duration(320)}>
          <Eyebrow style={{ marginTop: 18 }}>{quiz.section}</Eyebrow>
          <Head size={36} style={{ marginTop: 10 }}>
            {question.title}
          </Head>
          {question.sub ? (
            <Body dim style={{ marginTop: 10 }}>
              {question.sub}
            </Body>
          ) : null}
        </Animated.View>
        <View style={{ marginTop: 24 }}>
          <QuizAnswer id={quiz.id} a={a} pick={pick} set={set} />
        </View>
        {error ? (
          <Body size={14} style={{ color: color.danger, marginTop: 14 }}>
            {error}
          </Body>
        ) : null}
    </FormScreen>
  );
}

// "Skip" while a question that may be left empty is empty (lib/elite/quiz.ts
// canSkip): a player with no team is never left wondering what to type.
function NextButton({ ready, last, skip, busy, onNext }: { ready: boolean; last: boolean; skip: boolean; busy: boolean; onNext: () => void }) {
  return <Button label={last ? "Finish" : skip ? "Skip" : "Next"} busy={busy} disabled={!ready} onPress={onNext} />;
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: color.black },
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  // the progress in segments, one per question (src/PhotoTiles.tsx QuizSegments)
  progress: { flex: 1, flexDirection: "row", minHeight: 44, alignItems: "center" },
  // In the page's own flow, never pinned with position absolute: a pinned
  // button ignores the room the page makes for the keyboard and sits BEHIND
  // it (the simulator, Nov 24 2026: "What team do you play for?" with the
  // keyboard up and no Next to tap). In the flow it rides on the keyboard.
  cta: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: color.black },
  toRate: { textAlign: "center", marginBottom: 10 },
});
