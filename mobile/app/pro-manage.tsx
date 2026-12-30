import { useState } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CANCEL_BUTTON,
  CANCEL_CONFIRM,
  CANCEL_KEEP,
  PRO_MANAGE_ROW,
  RESUME_BUTTON,
  cancelAsk,
  manageLine,
} from "@shared/pro-manage";
import { SUPPORT_EMAIL } from "@shared/support";
import { useChangePro, useProManage } from "@/api/queries";
import { ApiError } from "@/api/client";
import { useBelowClock } from "@/Screen";
import { Body, Button, Card, Head, Icon, Label, Press } from "@/ui";
import { color } from "@/theme";

// MANAGE STRIVE ELITE (pro-manage.ts), from Settings: the price, when the
// next payment is, and Cancel Strive Elite. Cancelling asks once, then stops
// the card: no more charges, Strive Elite stays on until the end of the
// month already paid for, the same as the website's Account page. A
// player who cancelled can take it back with Keep Strive Elite.
export default function ProManageScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const status = useProManage();
  const change = useChangePro();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const m = status.data?.manage ?? null;

  async function go(what: "cancel" | "resume") {
    setError(null);
    try {
      await change.mutateAsync(what);
      setAsking(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That didn't go through. Try again.");
    }
  }

  return (
    <ScrollView
      style={[{ flex: 1, backgroundColor: color.black }, belowClock]}
      contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 40, paddingHorizontal: 20 }}
    >
      <Press onPress={() => router.back()} style={{ width: 44, height: 44, justifyContent: "center" }} accessibilityLabel="Back">
        <Icon name="back" />
      </Press>
      <Head size={36} style={{ marginTop: 8 }}>
        {PRO_MANAGE_ROW}
      </Head>

      {status.isPending ? (
        <ActivityIndicator color={color.bone} style={{ marginTop: 40 }} />
      ) : !m ? (
        <View style={{ marginTop: 20 }}>
          <Body>
            {status.error instanceof ApiError ? status.error.message : "We couldn't load your membership. Try again."}
          </Body>
          <Button style={{ marginTop: 16 }} quiet label="Try again" onPress={() => void status.refetch()} />
        </View>
      ) : (
        <>
          <Card style={{ marginTop: 20 }}>
            <Label dim size={13}>
              Strive Elite
            </Label>
            <Body size={20} style={{ marginTop: 6, fontWeight: "600" }}>
              {m.price}
            </Body>
            <Body dim style={{ marginTop: 6 }}>
              {manageLine(m)}
            </Body>
          </Card>

          {m.state === "on" && !asking ? (
            <Button style={{ marginTop: 20 }} quiet label={CANCEL_BUTTON} onPress={() => setAsking(true)} />
          ) : null}

          {m.state === "on" && asking ? (
            <Card style={{ marginTop: 20 }}>
              <Body>{cancelAsk(m)}</Body>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
                <Button style={{ flex: 1 }} quiet label={CANCEL_KEEP} onPress={() => setAsking(false)} />
                <Button style={{ flex: 1 }} label={CANCEL_CONFIRM} busy={change.isPending} onPress={() => void go("cancel")} />
              </View>
            </Card>
          ) : null}

          {m.state === "ending" ? (
            <Button style={{ marginTop: 20 }} label={RESUME_BUTTON} busy={change.isPending} onPress={() => void go("resume")} />
          ) : null}

          {error ? <Body style={{ marginTop: 14, color: color.danger }}>{error}</Body> : null}

          <Body dim size={13} style={{ marginTop: 24 }}>
            {`Questions about a payment? Email ${SUPPORT_EMAIL}.`}
          </Body>
        </>
      )}
    </ScrollView>
  );
}
