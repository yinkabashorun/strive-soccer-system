import { ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RACE_HOW_LINES, RACE_HOW_TITLE, RACE_TITLE } from "@shared/club-race-words";
import { Body, Button, Eyebrow, Head } from "@/ui";
import { color } from "@/theme";

// "How the race works": the weekly club race (114), explained once, in a
// sheet over the club's page. Every line is lib/elite/club-race-words.ts's.
export default function HowTheRaceWorks() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: color.black }}
      contentContainerStyle={{ paddingTop: 28, paddingHorizontal: 24, paddingBottom: insets.bottom + 28 }}
      contentInsetAdjustmentBehavior="never"
      showsVerticalScrollIndicator={false}
    >
      <Eyebrow>{RACE_TITLE}</Eyebrow>
      <Head size={38} style={{ marginTop: 10 }}>
        {RACE_HOW_TITLE}
      </Head>
      <View style={{ marginTop: 18, gap: 16 }}>
        {RACE_HOW_LINES.map((line) => (
          <Body key={line} size={17}>
            {line}
          </Body>
        ))}
      </View>
      <Button style={{ marginTop: 30 }} label="Got it" onPress={() => router.back()} />
    </ScrollView>
  );
}
