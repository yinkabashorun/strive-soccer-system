import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Linking, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CAPTION_MAX, KINDS, LOG_CHIPS, POST_RULES_LINE, chipLabel, lockedLine, type Kind } from "@shared/tracker";
import { POST_SESSION_DETAIL, POST_SESSION_ROW } from "@shared/one-app";
import { CARD_WORDS, autoFor, cardFace, shareButtons, type ShareButton } from "@shared/session-card";
import { seedDay } from "@shared/voice";
import { CLOCK_MIN_SECONDS, CLOCK_WORDS, TYPED_LINE, clockFace, lessApplied, lessMax } from "@shared/training-clock";
import { useMe } from "@/api/queries";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { fetchFeedNow, logTraining, refreshFree, useFeed, useFreeYou } from "@/api/free";
import { Avatar } from "@/Avatar";
import { finishClock, retakeFinish, sendClock, startClock, stopClock, storedClock, takeClockNote, useClockView } from "@/clock";
import { cameraFirst, clockView, lessStep, readyMinutes, shotUri } from "@/clock-core";
import { FIXTURES } from "@/config";
import { feel, tick } from "@/feel";
import { FormScreen } from "@/FormScreen";
import { postTraining, type PickedPhoto } from "@/post-api";
import { loadPrefs, usePrefs } from "@/prefs";
import { AskNotifications } from "@/AskNotifications";
import { openCard, sessionCardFrom } from "@/card-source";
import { QuoteRow } from "@/QuoteRow";
import { ScaledCard } from "@/SessionCard";
import { useInstagram } from "@/use-instagram";
import { Body, Button, Card, Eyebrow, Head, Icon, Label, Press } from "@/ui";
import { color, font } from "@/theme";

// TRAINING, TIMED BETWEEN TWO PHOTOS (Coach Yinka, Nov 25 2026: "a pic
// when they arrive then when they dip", so nobody can just say they
// trained). The rules are lib/elite/training-clock.ts; the clock itself is
// kept on this phone (src/clock.ts), so it runs with no signal and with
// the app closed.
//
//   1. START   one photo, taken right now in the camera, starts the clock.
//   2. RUNNING the clock counts. The player puts the phone down and trains;
//              this screen can be closed and opened again.
//   3. FINISH  one more photo stops it. The time between the two photos is
//              the training: nobody picks or types a length.
//   4. SHARE   the training card is shown, made from the finish photo with
//              the session's time over it; training or gym, what they
//              worked on, an optional quote. Then his two buttons (Nov 28
//              2026): "Share to feed" (the post goes up and the card is
//              saved to Photos) and, under it, "Share to feed and
//              Instagram" (the same, then Instagram opens with the card).
//              The picture itself is made and saved on the card screen
//              (app/card.tsx), with the minutes the server counted. With no
//              signal the post stays ready on the phone and sends itself
//              later; no card is saved at that moment.
//
// BOTH PHOTOS COME FROM THE CAMERA, never from the photo library: a photo
// from last week cannot start or stop a clock. (The example build that the
// simulator pictures has no camera, so there, and only there, the phone's
// photos stand in for it.)
//
// "Trained without the clock?" keeps the old way for a session nobody
// timed: the player says how long. It goes on their own week, marked not
// timed, and counts on no board (TYPED_LINE).
//
// A clock that ran past three hours with no finish photo can no longer be
// timed; the player may add that training the typed way.
//
// MADE PRACTICAL (his word, Nov 25 2026):
//   - ONE TAP TO THE CAMERA. A button that says "Start training" or
//     "Finish my training" opens this screen with `go`: the camera opens
//     at once (src/clock-core.ts cameraFirst). The first clock ever shows
//     how it works first. Closing the camera leaves the screen as it is.
//   - A POST SENDS ITSELF. With no signal the post is kept on the phone
//     and the app sends it when it is back online (src/clock.ts).
//   - FORGOT TO STOP THE CLOCK. "Clock ran too long? Take time off."
//     takes time OFF, five minutes a tap. It can never add time.
//
// Opened from a finished session's "Post it to your friends" (a member
// with the free app: lib/elite/one-app.ts) it carries `session`: only a
// photo and the line are asked. The time is already on the week, counted
// by the server from the session itself.

// Where the note comes to rest under the top of the page once the keyboard
// is up: far enough down that what is above it stays on screen.
const NOTE_REVEAL_TOP = 112;

type Shoot = { photo: PickedPhoto } | { off: true } | { failed: string } | null;

// One photo, taken now. The camera opens only once the phone has said yes
// to it; a no is said plainly with the way to change it.
async function takePhoto(): Promise<Shoot> {
  try {
    let res: ImagePicker.ImagePickerResult;
    if (FIXTURES) {
      // the simulator has no camera: its own photos stand in, there only
      res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9 });
    } else {
      const asked = await ImagePicker.requestCameraPermissionsAsync();
      if (!asked.granted) return { off: true };
      res = await ImagePicker.launchCameraAsync({ quality: 0.9 });
    }
    const a = res.canceled ? null : res.assets[0];
    return a ? { photo: { uri: a.uri, width: a.width, height: a.height } } : null;
  } catch {
    return { failed: "The camera didn't open. Try again." };
  }
}

export default function Post() {
  const { session: sessionParam, go } = useLocalSearchParams<{ session?: string; go?: string }>();
  const session = typeof sessionParam === "string" && /^\d{1,3}-\d{1,2}$/.test(sessionParam) ? sessionParam : null;
  return session ? <SessionPost session={session} /> : <ClockPost go={go === "1"} />;
}

// How long the screen is given to finish opening before the camera is put
// on top of it: iOS refuses to show one screen while another is arriving.
const CAMERA_AFTER_MS = 600;

// ---- the pieces every state shares ---------------------------------------

function CloseBar() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 12 }}>
      <Press onPress={() => router.back()} style={{ width: 44, height: 44, justifyContent: "center", alignItems: "center" }} accessibilityLabel="Close">
        <Icon name="close" />
      </Press>
    </View>
  );
}

function CameraOff() {
  return (
    <View style={{ marginTop: 12 }}>
      <Body style={{ color: color.danger }}>{CLOCK_WORDS.cameraOff}</Body>
      <Press onPress={() => void Linking.openSettings()} style={styles.link} accessibilityRole="link">
        <Label size={14}>Open Settings</Label>
      </Press>
    </View>
  );
}

function Kinds({ kind, onPick }: { kind: Kind; onPick: (k: Kind) => void }) {
  return (
    <View style={styles.kinds} accessibilityRole="radiogroup" accessibilityLabel="What you are posting">
      {KINDS.map((k) => (
        <Press
          key={k.id}
          style={[styles.kind, kind === k.id ? styles.kindOn : null]}
          onPress={() => {
            tick();
            onPick(k.id);
          }}
          accessibilityRole="radio"
          accessibilityState={{ selected: kind === k.id }}
          accessibilityLabel={k.label}
        >
          <Label style={{ color: kind === k.id ? color.bone : color.dim }}>{k.label}</Label>
        </Press>
      ))}
    </View>
  );
}

function Note({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <>
      <TextInput
        style={styles.note}
        value={value}
        onChangeText={(v) => onChange(v.replace(/[\r\n]+/g, " "))}
        placeholder="What did you work on?"
        placeholderTextColor={color.faint}
        maxLength={CAPTION_MAX}
        returnKeyType="done"
        accessibilityLabel="One line about your training"
      />
      <Body dim size={12} style={{ marginTop: 10 }}>
        {POST_RULES_LINE}
      </Body>
    </>
  );
}

// The button rides on the keyboard. In the page's own flow it sat BEHIND
// the keyboard while the note was being typed, and a tap aimed at it typed
// a letter (the simulator's first walk of a first post, Nov 25 2026).
// `calm`: the line is not a fault (a post kept safe on the phone), so it
// is not said in red.
function Footer({ error, calm, children }: { error: string | null; calm?: boolean; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 16, backgroundColor: color.black }}>
      {error ? <Body style={{ color: calm ? color.bone : color.danger, marginBottom: 10 }}>{error}</Body> : null}
      {children}
    </View>
  );
}

// HIS TWO BUTTONS, in his order (lib/elite/session-card.ts shareButtons):
// "Share to feed", and under it "Share to feed and Instagram" when
// Instagram is on the phone. Both put the post up and save the card to
// Photos; the second opens Instagram with the card.
function ShareButtons({ instagram, busy, going, onShare }: { instagram: boolean; busy: boolean; going: ShareButton | null; onShare: (b: ShareButton) => void }) {
  const label: Record<ShareButton, string> = { feed: CARD_WORDS.shareFeed, feedInstagram: CARD_WORDS.shareFeedInstagram };
  return (
    <View style={{ gap: 10 }}>
      {shareButtons({ instagram }).map((b, i) => (
        <Button key={b} quiet={i > 0} label={label[b]} busy={busy && going === b} disabled={busy && going !== b} onPress={() => onShare(b)} />
      ))}
    </View>
  );
}

function useLeave() {
  const router = useRouter();
  return async () => {
    await refreshFree();
    router.back();
  };
}

// ---- the clock -------------------------------------------------------------

function ClockPost({ go }: { go: boolean }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const router = useRouter();
  const leave = useLeave();
  const me = useMe();
  const you = useFreeYou().data;
  const instagram = useInstagram();
  const [prefs] = usePrefs();
  const owner = me.data?.viewer.email ?? "";
  const gym = me.data?.free?.gym === true;
  const { clock, view } = useClockView();
  // The friends whose training today opens the moment this is posted:
  // their faces, and the one line the feed's own locked card says. Shown
  // only while today is still locked and a friend has trained; nobody is
  // ever named as not having trained.
  const feed = useFeed().data;
  const waiting = feed && !feed.unlocked && feed.friendsToday > 0 ? feed.faces.filter((f) => !f.you && f.active) : [];

  const [typed, setTyped] = useState(false);
  const [minutes, setMinutes] = useState<number | null>(null);
  // a post that is waiting to be sent opens with what was chosen for it
  const [kind, setKind] = useState<Kind>(clock?.post?.kind ?? "training");
  const [caption, setCaption] = useState(clock?.post?.caption ?? "");
  // minutes taken off, when the clock ran on after training ended
  const [less, setLess] = useState(clock?.post?.less ?? 0);
  const [lessOpen, setLessOpen] = useState((clock?.post?.less ?? 0) > 0);
  // the quote on the card, and which of the two buttons was tapped
  const [quoteId, setQuoteId] = useState<string | null>(null);
  const [going, setGoing] = useState<ShareButton | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraOff, setCameraOff] = useState(false);
  const [asking, setAsking] = useState(false);

  // One photo from the camera, then what to do with it.
  async function shoot(then: (photo: PickedPhoto) => Promise<void>) {
    setError(null);
    setCameraOff(false);
    const shot = await takePhoto();
    if (!shot) return;
    if ("off" in shot) return setCameraOff(true);
    if ("failed" in shot) return setError(shot.failed);
    setBusy(true);
    try {
      await then(shot.photo);
      feel("drill");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "That photo couldn't be used. Take another one.");
    } finally {
      setBusy(false);
    }
  }

  const start = () => shoot((photo) => startClock(owner, photo));

  function finish() {
    if (view.at === "running" && view.seconds < CLOCK_MIN_SECONDS) return setError(CLOCK_WORDS.tooSoon);
    void shoot(finishClock);
  }

  // ONE TAP TO THE CAMERA: opened by a button that already said what it
  // does, the camera comes up by itself, once. Read from the stored clock
  // and settings, not from this render, so a clock still being read from
  // the phone is never mistaken for no clock.
  const went = useRef(false);
  useEffect(() => {
    if (!go || !owner || went.current) return;
    went.current = true;
    let live = true;
    const t = setTimeout(() => {
      void Promise.all([storedClock(), loadPrefs()]).then(([c, p]) => {
        if (!live) return;
        const mine = c && c.owner === owner.toLowerCase() ? c : null;
        const to = cameraFirst(clockView(mine, Date.now()), p.clockKnown, CLOCK_MIN_SECONDS);
        if (to === "start") void shoot((photo) => startClock(owner, photo));
        if (to === "finish") void shoot(finishClock);
      });
    }, CAMERA_AFTER_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
    // once, when the account is known
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go, owner]);

  // a post that is waiting to be sent shows what was chosen for it
  const waitingFor = clock?.post ? clock.start.atMs : null;
  useEffect(() => {
    const p = clock?.post;
    if (!p) return;
    setKind(p.kind);
    setCaption(p.caption);
    setLess(p.less);
    setLessOpen(p.less > 0);
    // only when a waiting post appears, not on every keystroke
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitingFor]);

  // why a waiting post was let go of, said once
  useEffect(() => {
    void takeClockNote().then((note) => note && setError(note));
  }, []);

  function stop() {
    Alert.alert(CLOCK_WORDS.cancel, CLOCK_WORDS.cancelAsk, [
      { text: "Keep training", style: "cancel" },
      { text: CLOCK_WORDS.cancel, style: "destructive", onPress: () => void stopClock().then(() => setError(null)) },
    ]);
  }

  async function post(button: ShareButton) {
    setError(null);
    setGoing(button);
    setBusy(true);
    // What the training card is made from, read now: a post that goes up
    // clears the clock and its photos from the phone.
    const made = clock?.finish ? { photo: shotUri(clock.finish), startedMs: clock.start.atMs, finishedMs: clock.finish.atMs } : null;
    const res = await sendClock(kind, caption, less);
    setBusy(false);
    // A refusal that is final cleared the clock: the start screen says why.
    // A post kept for later says so calmly, over the buttons (the footer
    // reads it off the clock itself).
    if (!res.ok) return setError(!res.final && res.message === CLOCK_WORDS.kept ? null : res.message);
    feel("drill");
    // THE CARD (lib/elite/session-card.ts), with the minutes the server
    // counted: the card screen makes the picture and saves it to Photos by
    // itself, and for "Share to feed and Instagram" hands it to Instagram
    // (app/card.tsx, auto). The notifications ask follows it, once. Done
    // goes back to where posting started.
    if (made?.photo && res.minutes > 0) {
      void refreshFree();
      return openCard(
        router,
        {
          key: `clock:${made.startedMs}`,
          photo: made.photo,
          day: seedDay(new Date(made.finishedMs)),
          minutes: res.minutes,
          kind,
          note: caption.trim() || null,
          quoteId,
          auto: autoFor(button),
          askAfter: !prefs.pushAsked,
        },
        "replace"
      );
    }
    // asked once, after the first post that went up
    if (!prefs.pushAsked) {
      void refreshFree();
      return setAsking(true);
    }
    await leave();
  }

  async function addTyped() {
    if (minutes === null) return;
    setError(null);
    setBusy(true);
    try {
      const res = await logTraining(minutes, kind);
      if (!res.ok) throw new ApiError(400, null, res.error ?? "Your time wasn't saved. Try again.");
      feel("drill");
      await leave();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  if (asking) return <AskNotifications onDone={() => void leave()} />;

  // ---- said how long, without the clock ----
  if (typed) {
    return (
      <FormScreen
        header={<CloseBar />}
        contentStyle={{ paddingHorizontal: 20, paddingBottom: 16 }}
        footer={
          <Footer error={error}>
            <Button label={CLOCK_WORDS.typedButton} busy={busy} disabled={minutes === null} onPress={() => void addTyped()} />
          </Footer>
        }
      >
        <Head size={36} style={{ marginTop: 18 }}>
          {CLOCK_WORDS.typedHead}
        </Head>
        <Body dim style={{ marginTop: 10 }}>
          {TYPED_LINE}
        </Body>
        {gym ? <Kinds kind={kind} onPick={setKind} /> : null}
        <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="How long">
          {LOG_CHIPS.map((m) => (
            <Press
              key={m}
              style={[styles.chip, minutes === m ? styles.chipOn : null]}
              onPress={() => {
                tick();
                setMinutes(m);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: minutes === m }}
              accessibilityLabel={chipLabel(m)}
            >
              {/* small enough that "1h 30m" fits its chip on the narrowest phone */}
              <Head size={19} numberOfLines={1} style={{ color: minutes === m ? color.black : color.bone, textTransform: "none", letterSpacing: 0 }}>
                {chipLabel(m)}
              </Head>
            </Press>
          ))}
        </View>
        {view.at === "none" ? (
          <Press
            onPress={() => {
              setError(null);
              setTyped(false);
            }}
            disabled={busy}
            style={[styles.link, { alignSelf: "center", marginTop: 14 }]}
          >
            <Label dim size={14}>
              {CLOCK_WORDS.backToClock}
            </Label>
          </Press>
        ) : null}
      </FormScreen>
    );
  }

  // ---- both photos taken: ready to post ----
  if (clock && clock.finish && view.at === "ready") {
    const finishUri = shotUri(clock.finish);
    // the time between the photos, and what it counts with time taken off
    const measured = readyMinutes(clock);
    const counted = lessApplied(measured, less);
    // the card as it will be shared: the finish photo with the session's
    // time, what they worked on and the quote over it
    const face = cardFace({
      day: seedDay(new Date(clock.finish.atMs)),
      today: seedDay(),
      name: you?.name ?? me.data?.free?.name ?? "",
      minutes: counted,
      kind,
      note: caption,
      quoteId,
    });
    return (
      <FormScreen
        header={<CloseBar />}
        contentStyle={{ paddingHorizontal: 20, paddingBottom: 16 }}
        // the note comes to rest with the time still in view above it
        revealTop={NOTE_REVEAL_TOP}
        footer={
          <Footer error={error ?? (view.waiting ? `${CLOCK_WORDS.kept} ${CLOCK_WORDS.waiting}` : null)} calm={!error || error === CLOCK_WORDS.kept}>
            <ShareButtons instagram={instagram} busy={busy} going={going} onShare={(b) => void post(b)} />
          </Footer>
        }
      >
        {/* The card as it will be shared. The session's time is on it, big;
            nothing under the card repeats it. (Coach Yinka, Nov 28 2026, on
            "Ready to post / The time between your two photos. / Finished
            before you took this photo?" sitting here: "this is unclear".) */}
        {finishUri ? <ScaledCard height={height * 0.33} maxWidth={width - 40} face={face} photo={finishUri} /> : null}
        {/* Forgot to stop the clock: time comes OFF, five minutes a tap. */}
        {lessOpen ? (
          <Body dim size={13.5} style={{ marginTop: 14 }}>
            {CLOCK_WORDS.lessBody}
          </Body>
        ) : null}
        {lessOpen ? (
          <View style={styles.less}>
            <Press
              onPress={() => {
                tick();
                setLess(lessStep(measured, less, -1));
              }}
              disabled={busy || less >= lessMax(measured)}
              style={styles.lessButton}
              accessibilityLabel={CLOCK_WORDS.lessMinus}
            >
              <Label size={14}>{CLOCK_WORDS.lessMinus}</Label>
            </Press>
            <Press
              onPress={() => {
                tick();
                setLess(lessStep(measured, less, 1));
              }}
              disabled={busy || less === 0}
              style={styles.lessButton}
              accessibilityLabel={CLOCK_WORDS.lessPlus}
            >
              <Label size={14}>{CLOCK_WORDS.lessPlus}</Label>
            </Press>
          </View>
        ) : lessMax(measured) > 0 ? (
          <Press onPress={() => setLessOpen(true)} disabled={busy} style={[styles.link, { alignSelf: "center", marginTop: 6 }]} accessibilityLabel={CLOCK_WORDS.lessLink}>
            <Label dim size={14}>
              {CLOCK_WORDS.lessLink}
            </Label>
          </Press>
        ) : null}
        {gym ? <Kinds kind={kind} onPick={setKind} /> : null}
        <Note value={caption} onChange={setCaption} />
        <Card style={{ marginTop: 14, padding: 0 }}>
          <QuoteRow quoteId={quoteId} onPick={setQuoteId} />
        </Card>
        <Press
          onPress={() => {
            setError(null);
            setLess(0);
            setLessOpen(false);
            void retakeFinish();
          }}
          disabled={busy}
          style={[styles.link, { alignSelf: "center", marginTop: 10 }]}
        >
          <Label dim size={14}>
            {CLOCK_WORDS.retake}
          </Label>
        </Press>
      </FormScreen>
    );
  }

  // ---- ran too long with no finish photo ----
  if (view.at === "expired") {
    return (
      <FormScreen header={<CloseBar />} contentStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}>
        <Head size={36} style={{ marginTop: 12 }}>
          {CLOCK_WORDS.expiredHead}
        </Head>
        <Body dim style={{ marginTop: 10 }}>
          {CLOCK_WORDS.expiredBody}
        </Body>
        <View style={{ gap: 10, marginTop: 24 }}>
          <Button
            label={CLOCK_WORDS.typedButton}
            onPress={() => {
              setError(null);
              void stopClock().then(() => setTyped(true));
            }}
          />
          <Button quiet label={CLOCK_WORDS.skip} onPress={() => void stopClock()} />
        </View>
      </FormScreen>
    );
  }

  // ---- the clock is running ----
  if (clock && (view.at === "running" || view.at === "capped")) {
    const startUri = shotUri(clock.start);
    const face = clockFace(view.seconds);
    return (
      <FormScreen header={<CloseBar />} contentStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}>
        <View style={styles.clock} accessible accessibilityRole="timer" accessibilityLabel={`${CLOCK_WORDS.running}. ${face}`}>
          {startUri ? (
            <View style={styles.startThumb}>
              <Image source={{ uri: startUri }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel="Your start photo" />
            </View>
          ) : null}
          <Eyebrow style={{ marginTop: 18 }}>{CLOCK_WORDS.running}</Eyebrow>
          <Head size={84} style={styles.face}>
            {face}
          </Head>
        </View>
        <Body dim style={{ marginTop: 6, textAlign: "center" }}>
          {view.at === "capped" ? CLOCK_WORDS.capped : CLOCK_WORDS.runningBody}
        </Body>
        {view.at === "running" ? (
          <Body dim size={12.5} style={{ marginTop: 8, textAlign: "center" }}>
            {CLOCK_WORDS.cap}
          </Body>
        ) : null}
        <View style={{ marginTop: 26 }}>
          <Button label={CLOCK_WORDS.finish} busy={busy} onPress={finish} />
        </View>
        {cameraOff ? <CameraOff /> : null}
        {error ? <Body style={{ color: color.danger, marginTop: 12, textAlign: "center" }}>{error}</Body> : null}
        <Press onPress={stop} disabled={busy} style={[styles.link, { alignSelf: "center", marginTop: 14 }]} accessibilityLabel={CLOCK_WORDS.cancel}>
          <Label dim size={14}>
            {CLOCK_WORDS.cancel}
          </Label>
        </Press>
      </FormScreen>
    );
  }

  // ---- no clock yet: the start photo ----
  return (
    <FormScreen header={<CloseBar />} contentStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}>
      <Head size={36} style={{ marginTop: 12 }}>
        {CLOCK_WORDS.startHead}
      </Head>
      <Body dim style={{ marginTop: 10 }}>
        {CLOCK_WORDS.startBody}
      </Body>
      {waiting.length && feed ? (
        <View style={styles.waiting} accessible accessibilityLabel={lockedLine(feed.friendsToday)}>
          <View style={{ flexDirection: "row" }}>
            {waiting.slice(0, 4).map((f, i) => (
              <View key={f.id} style={{ marginLeft: i === 0 ? 0 : -12 }}>
                <Avatar uri={f.photo} initials={f.initials} size={40} ring />
              </View>
            ))}
          </View>
          <Body size={13.5} style={{ flex: 1 }}>
            {lockedLine(feed.friendsToday)}
          </Body>
        </View>
      ) : null}
      <View style={{ marginTop: 24 }}>
        <Button label={CLOCK_WORDS.startButton} busy={busy} disabled={!owner} onPress={() => void start()} />
      </View>
      {cameraOff ? <CameraOff /> : null}
      {error ? <Body style={{ color: color.danger, marginTop: 12 }}>{error}</Body> : null}
      <Press
        onPress={() => {
          setError(null);
          setCameraOff(false);
          setTyped(true);
        }}
        disabled={busy}
        style={[styles.link, { alignSelf: "center", marginTop: 14 }]}
        accessibilityLabel={CLOCK_WORDS.typedLink}
      >
        <Label dim size={14}>
          {CLOCK_WORDS.typedLink}
        </Label>
      </Press>
    </FormScreen>
  );
}

// ---- a finished Strive Pro session: one photo and the line ----------------

function SessionPost({ session }: { session: string }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const leave = useLeave();
  const instagram = useInstagram();
  const [prefs] = usePrefs();
  const [photo, setPhoto] = useState<PickedPhoto | null>(null);
  const [caption, setCaption] = useState("");
  const [quoteId, setQuoteId] = useState<string | null>(null);
  const [going, setGoing] = useState<ShareButton | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraOff, setCameraOff] = useState(false);
  const [asking, setAsking] = useState(false);

  async function shoot() {
    setError(null);
    setCameraOff(false);
    const shot = await takePhoto();
    if (!shot) return;
    if ("off" in shot) return setCameraOff(true);
    if ("failed" in shot) return setError(shot.failed);
    setPhoto(shot.photo);
  }

  async function send(button: ShareButton) {
    if (!photo) return;
    setError(null);
    setGoing(button);
    setBusy(true);
    try {
      const id = await postTraining({ photo, session, caption });
      feel("drill");
      // the card, with the session's own minutes read back from the feed:
      // the card screen makes the picture and saves it by itself, and hands
      // it to Instagram for the second button; when the post cannot be read
      // back, no card and nothing else changes
      const card = sessionCardFrom(await fetchFeedNow().catch(() => undefined), id, photo.uri, { quoteId, auto: autoFor(button) });
      if (card) {
        void refreshFree();
        return openCard(router, { ...card, askAfter: !prefs.pushAsked }, "replace");
      }
      if (!prefs.pushAsked) {
        void refreshFree();
        return setAsking(true);
      }
      await leave();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
    } finally {
      setBusy(false);
    }
  }

  if (asking) return <AskNotifications onDone={() => void leave()} />;

  if (!photo) {
    return (
      <FormScreen header={<CloseBar />} contentStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}>
        <Head size={36} style={{ marginTop: 12 }}>
          {POST_SESSION_ROW}
        </Head>
        <Body dim style={{ marginTop: 10 }}>
          {POST_SESSION_DETAIL}
        </Body>
        <View style={{ marginTop: 24 }}>
          <Button label="Take a photo" onPress={() => void shoot()} />
        </View>
        {cameraOff ? <CameraOff /> : null}
        {error ? <Body style={{ color: color.danger, marginTop: 12 }}>{error}</Body> : null}
      </FormScreen>
    );
  }

  return (
    <FormScreen
      header={<CloseBar />}
      contentStyle={{ paddingHorizontal: 20, paddingBottom: 16 }}
      revealTop={NOTE_REVEAL_TOP}
      footer={
        <Footer error={error}>
          <ShareButtons instagram={instagram} busy={busy} going={going} onShare={(b) => void send(b)} />
        </Footer>
      }
    >
      <View style={styles.preview}>
        <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel="Your training photo" />
      </View>
      <Head size={36} style={{ marginTop: 18 }}>
        Your session, your photo
      </Head>
      <Body dim style={{ marginTop: 10 }}>
        Your time is already on your week.
      </Body>
      <Note value={caption} onChange={setCaption} />
      <Card style={{ marginTop: 14, padding: 0 }}>
        <QuoteRow quoteId={quoteId} onPick={setQuoteId} />
      </Card>
      <Press
        onPress={() => {
          setPhoto(null);
          setError(null);
        }}
        disabled={busy}
        style={[styles.link, { alignSelf: "center", marginTop: 10 }]}
      >
        <Label dim size={14}>
          Take another photo
        </Label>
      </Press>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  waiting: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 22, padding: 14, borderRadius: 18, backgroundColor: color.fill2 },
  preview: { width: "62%", alignSelf: "center", aspectRatio: 4 / 5, borderRadius: 24, overflow: "hidden", backgroundColor: color.fill2, marginTop: 6 },
  clock: { alignItems: "center", marginTop: 18 },
  startThumb: { width: 96, height: 120, borderRadius: 18, overflow: "hidden", backgroundColor: color.fill2, borderWidth: 1, borderColor: color.line },
  // every digit the same width, so the clock does not shake as it counts
  face: { marginTop: 4, fontVariant: ["tabular-nums"], textTransform: "none" },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  less: { flexDirection: "row", gap: 10, marginTop: 10 },
  lessButton: { flex: 1, minHeight: 48, borderRadius: 16, backgroundColor: color.fill2, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  kinds: { flexDirection: "row", marginTop: 18, padding: 4, borderRadius: 16, backgroundColor: color.fill2, borderWidth: 1, borderColor: color.line },
  kind: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  kindOn: { backgroundColor: "#2b2b2b" },
  chips: { flexDirection: "row", gap: 8, marginTop: 18 },
  chip: { flex: 1, minHeight: 64, borderRadius: 18, backgroundColor: color.fill2, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  chipOn: { backgroundColor: color.bone, borderColor: color.bone },
  note: { marginTop: 14, minHeight: 54, borderRadius: 16, backgroundColor: color.fill2, borderWidth: 1, borderColor: color.line, paddingHorizontal: 16, color: color.bone, fontFamily: font.body, fontSize: 16 },
});
