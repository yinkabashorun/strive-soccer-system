import { useState } from "react";
import { Alert, Platform, View } from "react-native";
import { CODE_BOX_APPLY, CODE_BOX_ASK, CODE_BOX_PLACEHOLDER } from "@shared/affiliate-checkout";
import type { AppAffiliate } from "@shared/app-contract";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { sendAffiliateCode } from "@/api/free";
import { Body, Label, Press } from "@/ui";
import { color } from "@/theme";
import { tick } from "@/feel";

// THE CODE BESIDE JOIN (lib/elite/affiliate.ts). Two states, one place:
//   no code yet   a quiet row, "Have a code? Get 10% off". A tap asks for
//                 the code in the phone's own box (no field on the page, so
//                 the keyboard never covers a button), and the server puts
//                 it on the account, once, for good.
//   a code is on  the full price struck through, the price with the code,
//                 and the gold line "Coach Mike's code is on."
// The server decides both (codeBox, affiliate): a code that cannot be
// added (already one on the account, already paid) is never asked for.
export function CodeBox({
  affiliate,
  codeBox,
  onAdded,
  center = true,
}: {
  affiliate?: AppAffiliate;
  codeBox?: boolean;
  onAdded: () => void | Promise<unknown>;
  center?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const align = center ? ("center" as const) : ("left" as const);

  if (affiliate) {
    return (
      <View style={{ marginTop: 10, alignItems: center ? "center" : "flex-start" }} accessible accessibilityLabel={`${affiliate.on} ${affiliate.price}.`}>
        <Body dim size={14} style={{ textDecorationLine: "line-through", textAlign: align }}>
          {affiliate.regular}
        </Body>
        <Label size={15} style={{ color: color.gold, marginTop: 2, textAlign: align }}>
          {affiliate.price}
        </Label>
        <Body size={13} style={{ color: color.gold, marginTop: 6, textAlign: align }}>
          {affiliate.on}
        </Body>
      </View>
    );
  }
  if (!codeBox) return null;

  async function send(raw: string | null | undefined) {
    const code = (raw ?? "").trim();
    if (!code) return;
    setBusy(true);
    setError(null);
    try {
      const res = await sendAffiliateCode(code);
      if (!res.ok) return setError(res.error);
      tick();
      await onAdded();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  function ask() {
    setError(null);
    if (Platform.OS === "ios") {
      Alert.prompt(
        CODE_BOX_PLACEHOLDER,
        undefined,
        [
          { text: "Cancel", style: "cancel" },
          { text: CODE_BOX_APPLY, onPress: (v?: string) => void send(v) },
        ],
        "plain-text",
        "",
        "default"
      );
    } else if (typeof globalThis.prompt === "function") {
      void send(globalThis.prompt(CODE_BOX_PLACEHOLDER));
    }
  }

  return (
    <View style={{ marginTop: 6, alignItems: center ? "center" : "flex-start" }}>
      <Press onPress={ask} disabled={busy} accessibilityRole="button" accessibilityLabel={CODE_BOX_ASK} style={{ minHeight: 44, justifyContent: "center" }}>
        <Label size={14} style={{ color: color.gold }}>
          {busy ? "Checking the code" : CODE_BOX_ASK}
        </Label>
      </Press>
      {error ? (
        <Body size={13} style={{ textAlign: align, color: color.danger }}>
          {error}
        </Body>
      ) : null}
    </View>
  );
}
