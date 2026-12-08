import { useEffect, useState } from "react";
import { View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OFFICIAL_WORDS, TEAM_MESSAGE_MAX } from "@shared/official-teams";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { pinMessage, refreshOfficial, useTeamManage } from "@/api/official";
import { feel } from "@/feel";
import { FormScreen } from "@/FormScreen";
import { LabeledField } from "@/LabeledField";
import { BackButton, StepHead, officialInput } from "@/OfficialParts";
import { Body, Button } from "@/ui";
import { color } from "@/theme";

// PIN A MESSAGE (a team's coach, 103): any message, up to 280 letters, and
// an optional team target in minutes. It sits at the top of the team all
// week. The first post of a week sends the players one notification; a
// change after that sends nothing. A new week starts with no message.
export default function PinMessage() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useTeamManage(id);
  const t = q.data;
  const [body, setBody] = useState("");
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  // this week's message to change, once it is read
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    if (filled || !t) return;
    setFilled(true);
    if (t.message) {
      setBody(t.message.body);
      setTarget(t.message.target ? String(t.message.target) : "");
    }
  }, [t, filled]);

  async function post() {
    setError(null);
    setBusy(true);
    try {
      const res = await pinMessage(id ?? "", body, target.trim() ? Number(target) : null);
      if (res.ok) {
        feel("session");
        await Promise.all([refreshOfficial(), q.refetch()]);
        setDone(res.line ?? OFFICIAL_WORDS.pinSaved);
      } else setError(res.error ?? "That didn't go through. Try again.");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  return (
    <FormScreen
      safeTop
      contentStyle={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}
      footer={
        <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
          {error ? (
            <Body size={13.5} style={{ color: color.danger, marginBottom: 10 }}>
              {error}
            </Body>
          ) : null}
          {done ? (
            <Body size={13.5} style={{ marginBottom: 10 }}>
              {done}
            </Body>
          ) : null}
          <Button label={OFFICIAL_WORDS.pinPost} busy={busy} disabled={!body.trim()} onPress={() => void post()} />
        </View>
      }
    >
      <BackButton onPress={() => router.back()} />
      <StepHead title={OFFICIAL_WORDS.pinTitle} line={OFFICIAL_WORDS.pinBody} />
      <LabeledField
        label={`Your message, up to ${TEAM_MESSAGE_MAX} letters`}
        style={{ marginTop: 24 }}
        inputStyle={[officialInput, { minHeight: 120, paddingTop: 14, textAlignVertical: "top" }]}
        value={body}
        onChangeText={(v) => setBody(v.slice(0, TEAM_MESSAGE_MAX))}
        maxLength={TEAM_MESSAGE_MAX}
        multiline
        placeholder={OFFICIAL_WORDS.pinPlaceholder}
      />
      <LabeledField
        label={OFFICIAL_WORDS.targetLabel}
        style={{ marginTop: 18 }}
        inputStyle={officialInput}
        value={target}
        onChangeText={(v) => setTarget(v.replace(/[^0-9]/g, "").slice(0, 6))}
        keyboardType="number-pad"
        placeholder="600"
      />
      {!t?.message && t?.lastWeek ? (
        <Button
          quiet
          style={{ marginTop: 18 }}
          label={OFFICIAL_WORDS.pinRepost}
          onPress={() => {
            setBody(t.lastWeek!.body);
            setTarget(t.lastWeek!.target ? String(t.lastWeek!.target) : "");
          }}
        />
      ) : null}
    </FormScreen>
  );
}
