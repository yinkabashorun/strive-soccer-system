import { useEffect, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ZIP_BAD, ZIP_LATER, ZIP_LINE, ZIP_NEVER, ZIP_REMOVE, ZIP_SAVE, ZIP_SAVE_ERROR, ZIP_TITLE, cleanZip } from "@shared/suggestions";
import { ApiError } from "@/api/client";
import { sendZip, useZip } from "@/api/suggestions";
import { FormScreen } from "@/FormScreen";
import { ZipCheckLine, useZipCheck, zipSavable } from "@/ZipCheck";
import { tick } from "@/feel";
import { Body, Button, Head, Icon, Press } from "@/ui";
import { color, font } from "@/theme";

// THE ZIP CODE (111, lib/elite/suggestions.ts), a sheet over the app:
// "What's your zip code?" / "We use it to find players near you. Nobody sees it."
//   ?mode=ask   the pop-up when the app opens (src/ZipPrompt.tsx): Save,
//               Remind me tomorrow, Never. It cannot be swiped away; it
//               comes back on the next opening until one of the three.
//   ?mode=edit  from Settings: Save, and Remove my zip code once one is set.
export default function ZipSheet() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const ask = useLocalSearchParams<{ mode?: string }>().mode === "ask";
  const zip = useZip();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const check = useZipCheck(value);
  useEffect(() => {
    if (zip.data?.zip) setValue(zip.data.zip);
  }, [zip.data?.zip]);

  const close = () => (router.canGoBack() ? router.back() : router.replace("/(free)/friends"));
  async function run(key: string, change: Parameters<typeof sendZip>[0]) {
    tick();
    setBusy(key);
    setError(null);
    try {
      const res = await sendZip(change);
      if (!res.ok) return setError(res.error ?? ZIP_SAVE_ERROR);
      close();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : ZIP_SAVE_ERROR);
    } finally {
      setBusy(null);
    }
  }
  function save() {
    const z = cleanZip(value);
    if (!z) return setError(ZIP_BAD);
    if (!zipSavable(check.state)) return;
    void run("save", { zip: z });
  }

  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !ask }} />
      <FormScreen
        contentStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
        header={
          <View style={styles.head}>
            <View style={styles.grip} />
            {ask ? null : (
              <Press onPress={close} style={styles.close} accessibilityLabel="Close">
                <Icon name="close" size={20} />
              </Press>
            )}
          </View>
        }
        footer={
          <View style={[styles.cta, { paddingBottom: insets.bottom + 16 }]}>
            {error ? (
              <Body size={13.5} style={{ color: color.danger, marginBottom: 10 }}>
                {error}
              </Body>
            ) : null}
            <Button label={ZIP_SAVE} busy={busy === "save"} disabled={!zipSavable(check.state)} onPress={save} />
            {ask ? (
              <>
                <Button quiet style={{ marginTop: 10 }} label={ZIP_LATER} busy={busy === "later"} onPress={() => void run("later", { later: true })} />
                <Button quiet style={{ marginTop: 10 }} label={ZIP_NEVER} busy={busy === "never"} onPress={() => void run("never", { never: true })} />
              </>
            ) : zip.data?.zip ? (
              <Button quiet style={{ marginTop: 10 }} label={ZIP_REMOVE} busy={busy === "clear"} onPress={() => void run("clear", { clear: true })} />
            ) : null}
          </View>
        }
      >
        <Head size={34} style={{ marginTop: 18 }}>
          {ZIP_TITLE}
        </Head>
        <Body dim style={{ marginTop: 10 }}>
          {ZIP_LINE}
        </Body>
        <TextInput
          value={value}
          onChangeText={(t) => {
            setValue(t.replace(/\D/g, "").slice(0, 5));
            setError(null);
          }}
          keyboardType="number-pad"
          textContentType="postalCode"
          autoComplete="postal-code"
          maxLength={5}
          placeholder="20155"
          placeholderTextColor={color.faint}
          accessibilityLabel={ZIP_TITLE}
          returnKeyType="done"
          onSubmitEditing={save}
          style={styles.input}
        />
        <ZipCheckLine state={check.state} place={check.place} />
      </FormScreen>
    </>
  );
}

const styles = StyleSheet.create({
  head: { paddingTop: 10, paddingHorizontal: 14, minHeight: 50, backgroundColor: color.black },
  grip: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: color.fill2 },
  close: { position: "absolute", right: 10, top: 4, width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  cta: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: color.black },
  input: {
    marginTop: 22,
    minHeight: 64,
    borderRadius: 16,
    backgroundColor: color.fill,
    borderWidth: 1,
    borderColor: color.line,
    paddingHorizontal: 18,
    color: color.bone,
    fontFamily: font.head,
    fontSize: 30,
    letterSpacing: 4,
  },
});
