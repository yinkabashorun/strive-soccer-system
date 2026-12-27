import { useRef, useState, type ComponentRef, type RefObject } from "react";
import { Keyboard, StyleSheet, View, type TextInput } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { APP_API } from "@shared/app-contract";
import { TERMS_STATEMENT } from "@shared/legal";
import { nyToday } from "@shared/time";
import {
  BIRTH_REQUIRED_MESSAGE,
  FREE_AGE_STATEMENT,
  FREE_AGREEMENT_POINTS,
  MONTH_NAMES,
  UNDER_AGE_LINE,
  UNDER_AGE_TITLE,
  birthYears,
  cleanBirth,
  joinProblem,
  oldEnough,
  type JoinStep,
} from "@shared/tracker";
import { ApiError, api } from "@/api/client";
import { keys } from "@/api/queries";
import { queryClient } from "@/api/queryClient";
import { signInAfterJoin } from "@/auth/session";
import { FormScreen } from "@/FormScreen";
import { ZipCheckLine, useZipCheck } from "@/ZipCheck";
import { LabeledField } from "@/LabeledField";
import { tick } from "@/feel";
import { clearJoin, isJoinStep, isKidStep, joinSteps, kidScreenOf, setJoin, useJoin, type JoinStepId } from "@/join-draft";
import {
  KID_ACCOUNT_LINE,
  KID_ACCOUNT_TITLE,
  KID_AGREEMENT_POINTS,
  KID_AGREE_LINE,
  KID_AGREE_TITLE,
  KID_CREATE,
  KID_NAME_LINE,
  KID_NAME_TITLE,
  KID_PARENT_LINE,
  KID_PARENT_READY,
  KID_PARENT_STATEMENT,
  KID_PARENT_TITLE,
  KID_TICK_BOX,
  kidJoinProblem,
} from "@shared/kid-mode";
import { useJoinOpen } from "@/api/free";
import { ZIP_BAD, ZIP_LINE, ZIP_SKIP, ZIP_TITLE, ZIP_UNKNOWN, cleanZip } from "@shared/suggestions";
import { openSite } from "@/links";
import { dropInvite, heldInvite } from "@/invite";
import { Body, Button, Head, Icon, Label, Press } from "@/ui";
import { color, font } from "@/theme";
import { FIXTURES } from "@/config";

// The password box asks the iPhone for a strong password (newPassword). In
// the simulator that suggestion takes the box over and nothing typed reaches
// it, so the example build (never TestFlight) asks for a plain password and
// the tapping check can walk sign-up to the photo step (Dec 2 2026).
const NEW_PASSWORD = FIXTURES ? "password" : "newPassword";

// Join free, one question a screen: the same rules as the website's free
// sign-up (lib/elite/tracker.ts joinProblem, the website's own route). The
// month and year of birth come first, before anything else is typed: the
// free app is for players 13 and older, and an answer under 13 ends here
// with nothing sent and nothing kept. The account is made on the last
// screen, then this phone signs in with the email and password just chosen.
const YEARS_SHOWN = 24;
const TICK_BOTH = "Tick both boxes to go on.";

export default function Join() {
  const { step } = useLocalSearchParams<{ step: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const d = useJoin();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [allYears, setAllYears] = useState(false);
  // the second box on a screen with two: the keyboard's Next key moves to it
  const second = useRef<ComponentRef<typeof TextInput>>(null);
  const third = useRef<ComponentRef<typeof TextInput>>(null);
  // the zip screen only once the server can store a zip (111)
  const open = useJoinOpen().data;
  const zipAsked = open?.zip === true;
  // KID MODE (116): the server can hold a kid account, so a player under 13
  // is handed to a parent instead of turned away
  const kidsOn = open?.kids === true;
  const kidPath = isKidStep(step);
  const STEPS = joinSteps(zipAsked, kidPath);
  // a typed zip must be a real one: its town shows under the box (src/ZipCheck.tsx)
  const zipCheck = useZipCheck(d.zip ?? "");

  if (!isJoinStep(step)) return null;
  const id: JoinStepId = step;
  const index = Math.max(0, STEPS.indexOf(id));
  const today = nyToday();

  // Under 13: a parent finishes it in kid mode (116), or, before kid mode
  // is on, the plain screen as before. The answer stays: the adult path is
  // never reopened by going back.
  if (d.young && !(kidsOn && kidPath)) {
    return (
      <View style={[styles.young, { paddingTop: insets.top + 120, paddingBottom: insets.bottom + 24 }]}>
        <Head size={40}>{kidsOn ? KID_PARENT_TITLE : UNDER_AGE_TITLE}</Head>
        <Body dim style={{ marginTop: 12 }}>
          {kidsOn ? KID_PARENT_LINE : UNDER_AGE_LINE}
        </Body>
        {kidsOn ? <Button style={{ marginTop: 28 }} label={KID_PARENT_READY} onPress={() => router.replace("/join/kid")} /> : null}
        <Button quiet style={{ marginTop: kidsOn ? 12 : 28 }} label="Back to sign in" onPress={() => router.replace("/sign-in")} />
      </View>
    );
  }

  function go(to: JoinStepId) {
    setError(null);
    router.push(`/join/${to}`);
  }

  function next() {
    Keyboard.dismiss();
    setError(null);
    if (id === "age") {
      const birth = cleanBirth({ month: d.month, year: d.year }, today);
      if (!birth) return setError(BIRTH_REQUIRED_MESSAGE);
      if (!oldEnough(birth, today)) {
        setJoin({ young: true });
        return kidsOn ? go("kid-intro") : undefined;
      }
      return go("name");
    }
    if (id === "agree") return void create();
    // kid mode (116): the parent's screens, checked by the shared rule
    if (id === "kid-intro") return go("kid");
    if (id === "kid" || id === "kid-parent") {
      const problem = kidJoinProblem(d, id === "kid" ? "kid" : "parent");
      if (problem) return setError(problem.message);
      return go(id === "kid" ? "kid-parent" : "kid-agree");
    }
    if (id === "kid-agree") return void createKid();
    if (id === "zip") {
      if (d.zip && !cleanZip(d.zip)) return setError(ZIP_BAD);
      if (d.zip && zipCheck.state === "unknown") return setError(ZIP_UNKNOWN);
      if (d.zip && zipCheck.state === "checking") return;
      return go("agree");
    }
    const problem =
      id === "contact"
        ? (joinProblem(d, "contact", { phone: "optional" }) ?? joinProblem(d, "password"))
        : joinProblem(d, id as JoinStep);
    if (problem) return setError(problem.message);
    go(STEPS[index + 1]);
  }

  async function create() {
    if (!d.agreedAge || !d.agreedTerms) return setError(TICK_BOTH);
    setBusy(true);
    // AN INVITE LINK THAT OPENED THE APP (Dec 1 2026): its code rides with
    // the sign-up exactly as it does on the website's /join, so the friend
    // who sent it counts toward their 5 friends from the moment this
    // account exists, and the friend request (or the club's) is sent by
    // the sign-up itself. The website ignores a code that matches nobody.
    const invite = heldInvite();
    const carried = invite?.kind === "friend" ? { ref: invite.code } : invite?.kind === "club" ? { club: invite.code } : {};
    try {
      await api(APP_API.freeJoin, {
        method: "POST",
        open: true,
        timeoutMs: 30_000,
        body: {
          firstName: d.firstName,
          lastName: d.lastName,
          email: d.email,
          password: d.password,
          // optional; skipped, the app asks once in 24 hours
          ...(cleanZip(d.zip) ? { zip: cleanZip(d.zip) } : {}),
          birth: { month: d.month, year: d.year },
          agreed: { guardian: d.agreedAge, terms: d.agreedTerms },
          ...carried,
        },
      });
      // the sign-up sent the request: the invite screen is not shown again
      if (invite) dropInvite();
    } catch (e) {
      setBusy(false);
      const data = e instanceof ApiError ? e.data : null;
      if (data?.reason === "age") return setJoin({ young: true });
      // a typed detail was turned down: back to the screen it is on
      // (the password sits on the email's screen)
      const at = String(data?.step) === "password" ? "contact" : String(data?.step);
      if (data?.reason === "field" && isJoinStep(at)) {
        setJoin({ problem: { step: at, message: e instanceof ApiError ? e.message : "Check this and try again." } });
        return router.navigate(`/join/${at}`);
      }
      return setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    }
    const problem = await signInAfterJoin(d.email, d.password);
    if (problem) {
      // the account exists; the sign-in screen is the way in
      setBusy(false);
      clearJoin();
      return router.replace("/sign-in");
    }
    clearJoin();
    await queryClient.invalidateQueries({ queryKey: keys.me });
  }

  // KID MODE (116): the parent makes the account. The player's first name
  // and last initial, the parent's own name, email and password, and the
  // parent's one box. Nothing else rides with it: no invite, no zip.
  async function createKid() {
    if (!d.agreedParent) return setError(KID_TICK_BOX);
    setBusy(true);
    try {
      await api(APP_API.freeJoin, {
        method: "POST",
        open: true,
        timeoutMs: 30_000,
        body: {
          kid: true,
          kidFirst: d.kidFirst,
          kidInitial: d.kidInitial,
          parentName: d.parentName,
          email: d.email,
          password: d.password,
          birth: { month: d.month, year: d.year },
          agreed: { parent: d.agreedParent },
        },
      });
      // a kid never joins with an invite
      if (heldInvite()) dropInvite();
    } catch (e) {
      setBusy(false);
      const data = e instanceof ApiError ? e.data : null;
      // kid mode is not on after all: the plain screen
      if (data?.reason === "age") {
        setJoin({ young: true });
        return router.replace("/join/age");
      }
      const at = kidScreenOf(data?.step);
      if (data?.reason === "field" && at) {
        setJoin({ problem: { step: at, message: e instanceof ApiError ? e.message : "Check this and try again." } });
        return router.navigate(`/join/${at}`);
      }
      return setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    }
    const problem = await signInAfterJoin(d.email, d.password);
    if (problem) {
      setBusy(false);
      clearJoin();
      return router.replace("/sign-in");
    }
    clearJoin();
    await queryClient.invalidateQueries({ queryKey: keys.me });
  }

  const sent = d.problem?.step === id ? d.problem.message : null;
  const shown = error ?? sent;
  const years = birthYears(today);

  return (
    <FormScreen
      contentStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
      header={
        <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
          <Press onPress={() => router.back()} style={styles.back} accessibilityLabel="Back">
            <Icon name="back" />
          </Press>
          <View style={styles.progress} accessible accessibilityLabel={`Step ${index + 1} of ${STEPS.length}`}>
            <View style={[styles.progressFill, { width: `${((index + 1) / STEPS.length) * 100}%` }]} />
          </View>
        </View>
      }
      footer={
        <View style={[styles.cta, { paddingBottom: insets.bottom + 16 }]}>
          {shown ? (
            <View style={styles.error} accessibilityLiveRegion="polite">
              <Body size={14}>{shown}</Body>
            </View>
          ) : null}
          {id === "age" ? (
            <Body dim size={13} style={{ textAlign: "center", marginBottom: 10 }}>
              {kidsOn ? "Under 13? A parent finishes it." : "For players 13 and older"}
            </Body>
          ) : null}
          {id === "kid-agree" ? (
            <View style={{ marginBottom: 12 }}>
              <Box label={KID_PARENT_STATEMENT} on={d.agreedParent} onPress={() => setJoin({ agreedParent: !d.agreedParent })} />
            </View>
          ) : null}
          {id === "agree" ? (
            // the two boxes stay in reach with the button: the points above
            // them scroll, the boxes never sit below the fold
            <View style={{ gap: 8, marginBottom: 12 }}>
              <Box label={FREE_AGE_STATEMENT} on={d.agreedAge} onPress={() => setJoin({ agreedAge: !d.agreedAge })} />
              <Box label={TERMS_STATEMENT} on={d.agreedTerms} onPress={() => setJoin({ agreedTerms: !d.agreedTerms })} />
            </View>
          ) : null}
          <Button
            label={id === "agree" ? "Create my account" : id === "kid-agree" ? KID_CREATE : id === "kid-intro" ? KID_PARENT_READY : "Next"}
            busy={busy}
            onPress={next}
          />
          {id === "zip" ? (
            <Button
              quiet
              style={{ marginTop: 10 }}
              label={ZIP_SKIP}
              onPress={() => {
                setJoin({ zip: "" });
                go("agree");
              }}
            />
          ) : null}
        </View>
      }
    >
      <Animated.View entering={FadeInDown.duration(320)}>
        {id === "age" ? (
          <>
            <Question title="When were you born?" line="Month and year only. It's never shown to anyone." />
            <Label dim size={13} style={{ marginTop: 22 }}>
              Month
            </Label>
            <View style={styles.grid}>
              {MONTH_NAMES.map((name, i) => (
                <Tile key={name} label={name.slice(0, 3)} said={name} on={d.month === i + 1} onPress={() => setJoin({ month: i + 1 })} />
              ))}
            </View>
            <Label dim size={13} style={{ marginTop: 22 }}>
              Year
            </Label>
            <View style={styles.grid}>
              {(allYears ? years : years.slice(0, YEARS_SHOWN)).map((y) => (
                <Tile key={y} label={String(y)} said={String(y)} on={d.year === y} onPress={() => setJoin({ year: y })} />
              ))}
            </View>
            {!allYears ? (
              <Press onPress={() => setAllYears(true)} style={styles.more} accessibilityLabel="Earlier years">
                <Label dim size={14}>
                  Earlier years
                </Label>
              </Press>
            ) : null}
          </>
        ) : id === "name" ? (
          <>
            <Question title="What's your name?" line="Your friends see your first name and last initial." />
            <View style={styles.fields}>
              <Field label="First name" value={d.firstName} onChange={(firstName) => setJoin({ firstName })} content="givenName" capitalize="words" onNext={() => second.current?.focus()} />
              <Field label="Last name" value={d.lastName} onChange={(lastName) => setJoin({ lastName })} content="familyName" capitalize="words" inputRef={second} onNext={next} />
            </View>
          </>
        ) : id === "contact" ? (
          <>
            <Question title="Make your account" line="Your email signs you in. Your friends never see it." />
            <View style={styles.fields}>
              <Field label="Email" value={d.email} onChange={(email) => setJoin({ email })} content="username" keyboard="email-address" onNext={() => second.current?.focus()} />
              <Field label="Password, at least 8 characters" value={d.password} onChange={(password) => setJoin({ password })} content={NEW_PASSWORD} secure inputRef={second} onNext={next} />
            </View>
          </>
        ) : id === "kid-intro" ? (
          <Question title={KID_PARENT_TITLE} line={KID_PARENT_LINE} />
        ) : id === "kid" ? (
          <>
            <Question title={KID_NAME_TITLE} line={KID_NAME_LINE} />
            <View style={styles.fields}>
              <Field label="Player's first name" value={d.kidFirst} onChange={(kidFirst) => setJoin({ kidFirst })} content="givenName" capitalize="words" onNext={() => second.current?.focus()} />
              <Field
                label="First letter of the last name"
                value={d.kidInitial}
                onChange={(v) => setJoin({ kidInitial: v.replace(/[^A-Za-z]/g, "").slice(0, 1).toUpperCase() })}
                content="familyName"
                capitalize="words"
                inputRef={second}
                onNext={next}
              />
            </View>
          </>
        ) : id === "kid-parent" ? (
          <>
            <Question title={KID_ACCOUNT_TITLE} line={KID_ACCOUNT_LINE} />
            <View style={styles.fields}>
              <Field label="Your full name" value={d.parentName} onChange={(parentName) => setJoin({ parentName })} content="name" capitalize="words" onNext={() => second.current?.focus()} />
              <Field label="Your email" value={d.email} onChange={(email) => setJoin({ email })} content="username" keyboard="email-address" inputRef={second} onNext={() => third.current?.focus()} />
              <Field label="Password, at least 8 characters" value={d.password} onChange={(password) => setJoin({ password })} content={NEW_PASSWORD} secure inputRef={third} onNext={next} />
            </View>
          </>
        ) : id === "kid-agree" ? (
          <>
            <Question title={KID_AGREE_TITLE} line={KID_AGREE_LINE} />
            <View style={{ marginTop: 18, gap: 8 }}>
              {KID_AGREEMENT_POINTS.map((line) => (
                <View key={line} style={styles.point}>
                  <View style={styles.bullet} />
                  <Body dim size={13.5} style={{ flex: 1 }}>
                    {line}
                  </Body>
                </View>
              ))}
            </View>
            <View style={styles.links}>
              <Press onPress={() => void openSite("/terms")} style={styles.link} accessibilityRole="link">
                <Label dim size={14}>
                  Terms of Service
                </Label>
              </Press>
              <Press onPress={() => void openSite("/privacy")} style={styles.link} accessibilityRole="link">
                <Label dim size={14}>
                  Privacy Policy
                </Label>
              </Press>
              <Press onPress={() => void openSite("/parents")} style={styles.link} accessibilityRole="link">
                <Label dim size={14}>
                  For parents
                </Label>
              </Press>
            </View>
          </>
        ) : id === "zip" ? (
          <>
            <Question title={ZIP_TITLE} line={ZIP_LINE} />
            <View style={styles.fields}>
              <Field
                label="Zip code (optional)"
                value={d.zip}
                onChange={(zip) => {
                  setJoin({ zip: zip.replace(/\D/g, "").slice(0, 5) });
                  setError(null);
                }}
                content="postalCode"
                keyboard="number-pad"
                onNext={next}
              />
              <ZipCheckLine state={zipCheck.state} place={zipCheck.place} />
            </View>
          </>
        ) : (
          <>
            <Question title="One last thing" line="Read these, then tick both boxes." />
            <View style={{ marginTop: 18, gap: 8 }}>
              {FREE_AGREEMENT_POINTS.map((line) => (
                <View key={line} style={styles.point}>
                  <View style={styles.bullet} />
                  <Body dim size={13.5} style={{ flex: 1 }}>
                    {line}
                  </Body>
                </View>
              ))}
            </View>
            <View style={styles.links}>
              <Press onPress={() => void openSite("/terms")} style={styles.link} accessibilityRole="link">
                <Label dim size={14}>
                  Terms of Service
                </Label>
              </Press>
              <Press onPress={() => void openSite("/privacy")} style={styles.link} accessibilityRole="link">
                <Label dim size={14}>
                  Privacy Policy
                </Label>
              </Press>
            </View>
          </>
        )}
      </Animated.View>
    </FormScreen>
  );
}

function Question({ title, line }: { title: string; line: string }) {
  return (
    <View style={{ marginTop: 18 }}>
      <Head size={36}>{title}</Head>
      <Body dim style={{ marginTop: 10 }}>
        {line}
      </Body>
    </View>
  );
}

function Tile({ label, said, on, onPress }: { label: string; said: string; on: boolean; onPress: () => void }) {
  return (
    <Press
      onPress={() => {
        tick();
        onPress();
      }}
      style={[styles.tile, on ? styles.tileOn : null]}
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      accessibilityLabel={said}
    >
      <Label size={15} style={{ color: on ? color.black : color.bone }}>
        {label}
      </Label>
    </Press>
  );
}

function Box({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Press
      onPress={() => {
        tick();
        onPress();
      }}
      style={styles.box}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
    >
      <View style={[styles.check, on ? styles.checkOn : null]}>{on ? <Icon name="check" size={14} stroke={color.black} /> : null}</View>
      <Body size={15} style={{ flex: 1 }}>
        {label}
      </Body>
    </Press>
  );
}

function Field({
  label,
  value,
  onChange,
  content,
  keyboard,
  capitalize = "none",
  secure,
  inputRef,
  onNext,
}: {
  // the screen's handle on this box, and what the keyboard's Next key does
  inputRef?: RefObject<ComponentRef<typeof TextInput> | null>;
  onNext?: () => void;
  label: string;
  value: string;
  onChange: (v: string) => void;
  content: "givenName" | "familyName" | "name" | "username" | "newPassword" | "password" | "postalCode";
  keyboard?: "email-address" | "phone-pad" | "number-pad";
  capitalize?: "none" | "words";
  secure?: boolean;
}) {
  return (
    <LabeledField
      label={label}
      inputStyle={styles.input}
      value={value}
      onChangeText={onChange}
      keyboardType={keyboard}
      autoCapitalize={capitalize}
      autoCorrect={false}
      textContentType={content}
      secureTextEntry={secure}
      inputRef={inputRef}
      returnKeyType={onNext ? "next" : undefined}
      submitBehavior={onNext ? "submit" : undefined}
      onSubmitEditing={onNext}
    />
  );
}

const styles = StyleSheet.create({
  young: { flex: 1, backgroundColor: color.black, paddingHorizontal: 24 },
  head: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  progress: { flex: 1, height: 4, borderRadius: 2, backgroundColor: color.fill2, overflow: "hidden", marginRight: 10 },
  progressFill: { height: 4, backgroundColor: color.bone },
  cta: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: color.black },
  error: { marginBottom: 12, padding: 14, borderRadius: 14, backgroundColor: "rgba(255,107,94,0.12)", borderWidth: 1, borderColor: "rgba(255,107,94,0.35)" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  tile: { width: "23%", minHeight: 48, borderRadius: 14, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  tileOn: { backgroundColor: color.bone, borderColor: color.bone },
  more: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", marginTop: 6 },
  fields: { marginTop: 24, gap: 14 },
  input: { minHeight: 56, borderRadius: 16, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, paddingHorizontal: 16, color: color.bone, fontFamily: font.body, fontSize: 16 },
  point: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  bullet: { width: 4, height: 4, borderRadius: 2, backgroundColor: color.bone, marginTop: 8 },
  box: { minHeight: 56, borderRadius: 16, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, padding: 16, flexDirection: "row", alignItems: "center", gap: 12 },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: color.faint, alignItems: "center", justifyContent: "center" },
  checkOn: { backgroundColor: color.bone, borderColor: color.bone },
  links: { flexDirection: "row", gap: 22, marginTop: 6 },
  link: { minHeight: 44, justifyContent: "center" },
});
