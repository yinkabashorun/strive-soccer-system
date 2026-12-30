import { useState } from "react";
import { Linking, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { turnOnNotifications } from "@/push";
import { setPref } from "@/prefs";
import { Body, Button, Head } from "@/ui";
import { color } from "@/theme";

// The ask on open (src/notify-ask.ts): one screen, one reason, one button.
// A phone that already said no in iOS can only be turned on in Settings.
export default function Notify() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { s } = useLocalSearchParams<{ s?: string }>();
  const settings = s === "settings";
  const [busy, setBusy] = useState(false);
  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));
  return (
    <View style={{ flex: 1, backgroundColor: color.black, paddingTop: insets.top + 90, paddingBottom: insets.bottom + 24, paddingHorizontal: 24 }}>
      <Head size={34}>Don't miss your friends training.</Head>
      <Body dim style={{ marginTop: 12 }}>
        Turn on notifications and we'll tell you when a friend posts, passes you the ball, or messages your crew. Never late at night.
      </Body>
      {settings ? (
        <Body dim size={13} style={{ marginTop: 10 }}>
          Tap Open Settings, then Notifications, and turn on Allow Notifications.
        </Body>
      ) : null}
      <View style={{ flex: 1 }} />
      <Button
        label={settings ? "Open Settings" : "Turn on notifications"}
        busy={busy}
        onPress={() => {
          if (settings) {
            void Linking.openSettings();
            close();
            return;
          }
          setBusy(true);
          void turnOnNotifications()
            .catch(() => false)
            .then(() => close());
        }}
      />
      <Button quiet style={{ marginTop: 10 }} label="Not now" onPress={() => void setPref("pushAsked", true).then(close)} />
    </View>
  );
}
