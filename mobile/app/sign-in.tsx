import { useRef, useState, type ComponentRef } from "react";
import { Keyboard, StyleSheet, Text, TextInput, View } from "react-native";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { signInWithPassword } from "@/auth/session";
import { queryClient } from "@/api/queryClient";
import { keys } from "@/api/queries";
import { useJoinOpen } from "@/api/free";
import { API_BASE } from "@/config";
import { FormScreen } from "@/FormScreen";
import { Body, Button, Head, Label, Press } from "@/ui";
import { color, font } from "@/theme";

// Sign in: the same email and password as the website. Forgot your
// password opens the website's own reset in a sheet inside the app (the
// emailed link is the website's too). A member's account is made by the
// coach's invite or on the website. A FREE account can be made here: the
// screen opens on joining (Dec 4 2026, his "tailored towards sign ups, not
// log ins ... the log in should be in the corner"): one big Join free
// button, Sign in in the top corner. It shows unless the server says free
// sign-up is closed (the coaches' switch, the same one the website's /join reads). A
// check that failed or has not come back yet still shows it: the join
// itself refuses when sign-up is closed, so a slow network never hides it.
export default function SignIn() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const joinOpen = useJoinOpen().data?.open !== false;
  const [signingIn, setSigningIn] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordField = useRef<ComponentRef<typeof TextInput>>(null);

  async function go() {
    Keyboard.dismiss();
    setBusy(true);
    setError(null);
    const problem = await signInWithPassword(email, password);
    setBusy(false);
    if (problem) setError(problem);
    else await queryClient.invalidateQueries({ queryKey: keys.me });
  }

  if (joinOpen && !signingIn) {
    return (
      <View style={[styles.welcome, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.corner}>
          <Press style={styles.cornerLink} accessibilityRole="button" accessibilityLabel="Sign in" onPress={() => setSigningIn(true)}>
            <Label>Sign in</Label>
          </Press>
        </View>
        <View style={styles.welcomeMiddle}>
          <Image source={require("../assets/splash.png")} style={styles.bigMark} contentFit="contain" accessibilityLabel="Strive" />
          <Head size={48} style={{ marginTop: 26, textAlign: "center" }}>
            Strive <Text style={{ color: color.gold }}>Soccer</Text>
          </Head>
          <Body dim style={{ marginTop: 10, textAlign: "center" }}>
            Train. Post it. See who puts in more work.
          </Body>
        </View>
        <Button label="Join free" onPress={() => router.push("/join/age")} />
        <Press
          style={styles.link}
          accessibilityRole="button"
          accessibilityLabel="Already have an account? Sign in"
          onPress={() => setSigningIn(true)}
        >
          <Label dim>
            Already have an account? <Text style={{ color: color.bone }}>Sign in</Text>
          </Label>
        </Press>
      </View>
    );
  }

  return (
    <FormScreen safeTop contentStyle={{ paddingHorizontal: 24, paddingTop: 44, paddingBottom: insets.bottom + 24 }}>
      <Image source={require("../assets/splash.png")} style={styles.mark} contentFit="contain" accessibilityLabel="Strive" />
      <Head size={40} style={{ marginTop: 22 }}>
        Strive <Text style={{ color: color.gold }}>Soccer</Text>
      </Head>
      <Body dim style={{ marginTop: 8 }}>
        Sign in to your Strive Soccer account with the email and password you use on thestriveapp.com.
      </Body>

      <View style={{ marginTop: 24, gap: 12 }}>
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={color.faint}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="username"
          value={email}
          onChangeText={setEmail}
          returnKeyType="next"
          onSubmitEditing={() => passwordField.current?.focus()}
          submitBehavior="submit"
          accessibilityLabel="Email"
        />
        <TextInput
          ref={passwordField}
          style={styles.input}
          placeholder="Password"
          placeholderTextColor={color.faint}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          value={password}
          onChangeText={setPassword}
          returnKeyType="go"
          onSubmitEditing={go}
          accessibilityLabel="Password"
        />
      </View>
      {error ? (
        <View style={styles.error} accessibilityLiveRegion="polite">
          <Body size={14}>{error}</Body>
        </View>
      ) : null}
      <Button style={{ marginTop: 18 }} label="Sign in" busy={busy} onPress={go} />
      <Press
        style={styles.link}
        accessibilityRole="link"
        onPress={() => WebBrowser.openBrowserAsync(`${API_BASE}/forgot`, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET })}
      >
        <Label dim>Forgot your password?</Label>
      </Press>
      {joinOpen ? (
        <Press style={styles.join} accessibilityRole="link" accessibilityLabel="Back to Join free" onPress={() => setSigningIn(false)}>
          <Label dim>New here?</Label>
          <Label>Join free</Label>
        </Press>
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  welcome: { flex: 1, backgroundColor: color.black, paddingHorizontal: 24 },
  corner: { flexDirection: "row", justifyContent: "flex-end" },
  cornerLink: { minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: 8 },
  welcomeMiddle: { flex: 1, alignItems: "center", justifyContent: "center" },
  bigMark: { width: 96, height: 96 },
  mark: { width: 56, height: 56 },
  input: {
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: color.fill,
    borderWidth: 1,
    borderColor: color.line,
    paddingHorizontal: 16,
    color: color.bone,
    fontFamily: font.body,
    fontSize: 16,
  },
  error: { marginTop: 14, padding: 14, borderRadius: 14, backgroundColor: "rgba(255,107,94,0.12)", borderWidth: 1, borderColor: "rgba(255,107,94,0.35)" },
  link: { alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 12, marginTop: 10 },
  join: { alignSelf: "center", minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, marginTop: 4 },
});
