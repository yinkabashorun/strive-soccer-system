import { ScrollView, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MY_ANSWERS_WORDS } from "@shared/my-answers";
import { OFFLINE_MESSAGE } from "@/api/client";
import { useMyAnswers } from "@/api/queries";
import { useBelowClock } from "@/Screen";
import { tick } from "@/feel";
import { Body, Button, Card, Eyebrow, Hairline, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color } from "@/theme";

// YOUR GOALS AND ANSWERS (Coach Yinka, Nov 30 2026: "you should be able to
// adjust your goals and everything you put in the intake form easily").
// Every answer from the quiz, one row each, grouped as the quiz asked them.
// A tap opens that one question (app/answers/[step].tsx) and Save changes
// that answer and nothing else. Opened from Settings and from You.
export default function MyAnswers() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const q = useMyAnswers();
  const d = q.data;

  return (
    <ScrollView
      style={[{ flex: 1, backgroundColor: color.black }, belowClock]}
      contentContainerStyle={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
    >
      <Press onPress={() => router.back()} style={{ width: 44, height: 44, justifyContent: "center" }} accessibilityLabel="Back">
        <Icon name="back" />
      </Press>
      <Head size={40} style={{ marginTop: 8 }}>
        {MY_ANSWERS_WORDS.title}
      </Head>
      {d && !d.quiz ? (
        <Body dim size={14} style={{ marginTop: 6 }}>
          {d.kind === "member" ? MY_ANSWERS_WORDS.member : MY_ANSWERS_WORDS.free}
        </Body>
      ) : null}
      {!d ? (
        q.isError || q.isPaused ? (
          <View style={{ marginTop: 20 }}>
            <Body dim>{OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={q.isFetching} onPress={() => void q.refetch()} />
          </View>
        ) : (
          <View style={{ gap: 12, marginTop: 20 }}>
            <Skeleton height={180} />
            <Skeleton height={140} />
          </View>
        )
      ) : d.quiz ? (
        <View style={{ marginTop: 24 }}>
          <Body dim>{MY_ANSWERS_WORDS.noQuiz}</Body>
          <Button style={{ marginTop: 16 }} label={MY_ANSWERS_WORDS.takeQuiz} onPress={() => router.push("/onboarding" as Href)} />
        </View>
      ) : (
        d.sections.map((s) => (
          <View key={s.title} style={{ marginTop: 26 }}>
            <Eyebrow gold={false} style={{ marginBottom: 10 }}>
              {s.title}
            </Eyebrow>
            <Card style={{ padding: 0 }}>
              {s.rows.map((r, i) => (
                <View key={r.id}>
                  {i > 0 ? <Hairline /> : null}
                  <Press
                    onPress={() => {
                      tick();
                      router.push(`/answers/${r.id}` as Href);
                    }}
                    style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingVertical: 12, minHeight: 64 }}
                    accessibilityRole="button"
                    accessibilityLabel={`${r.label}. ${r.value || "Not answered"}. Change it.`}
                  >
                    <View style={{ flex: 1 }}>
                      <Body dim size={13}>
                        {r.label}
                      </Body>
                      <Label size={16} numberOfLines={2} style={{ marginTop: 2 }}>
                        {r.value || "Not answered"}
                      </Label>
                    </View>
                    <Icon name="chevron" size={18} stroke={color.faint} />
                  </Press>
                </View>
              ))}
            </Card>
          </View>
        ))
      )}
    </ScrollView>
  );
}
