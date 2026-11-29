import * as Haptics from "expo-haptics";
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { hapticFor, type Moment } from "@shared/session-flow";
import { prefsNow } from "./prefs";

// The felt and heard side of the app, one ladder shared with the website
// (lib/elite/session-flow.ts hapticFor): a light tap for a drill done, the
// success notification for a session, two beats for a week. A choice in the
// quiz or a tab of the count-in gets the lightest selection tick. Nothing on
// scrolling, navigation or undo. Off when this phone switched vibration off.

const IMPACT: Record<string, Haptics.ImpactFeedbackStyle> = {
  LIGHT: Haptics.ImpactFeedbackStyle.Light,
  MEDIUM: Haptics.ImpactFeedbackStyle.Medium,
  HEAVY: Haptics.ImpactFeedbackStyle.Heavy,
};
const NOTE: Record<string, Haptics.NotificationFeedbackType> = {
  SUCCESS: Haptics.NotificationFeedbackType.Success,
  WARNING: Haptics.NotificationFeedbackType.Warning,
  ERROR: Haptics.NotificationFeedbackType.Error,
};

export function feel(moment: Moment): void {
  if (!prefsNow().vibration) return;
  let wait = 0;
  for (const step of hapticFor(moment).native) {
    wait += step.after ?? 0;
    const run = () => {
      if (step.method === "impact") void Haptics.impactAsync(IMPACT[step.options.style] ?? Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      else void Haptics.notificationAsync(NOTE[step.options.type] ?? Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    };
    if (wait > 0) setTimeout(run, wait);
    else run();
  }
}

export function tick(): void {
  if (!prefsNow().vibration) return;
  void Haptics.selectionAsync().catch(() => undefined);
}

// SOUND, two kinds, one switch in Settings ("Sounds").
//
// THE SET TIMER'S FOUR TONES (the website's own, as files: scripts/
// make-tones.py) mix with whatever the player is listening to and play even
// with the phone on silent, like a gym timer.
//
// THE APP'S FIVE SOUNDS (Coach Yinka, Nov 28 2026: "noises to actually make
// the vibe feel like the video"; made by the same script, no samples):
//   pop     a drill ticked Done, props given
//   posted  a post went up
//   landed  the minutes are locked in
//   passed  a friend was just passed
//   open    the friends' training opens
// These mix with music too, and they FOLLOW THE PHONE'S SILENT SWITCH: a
// phone on silent in a classroom makes no sound of ours. So the phone is
// told which kind is about to play, and a sound waits for that to be set.
export type Cue = "tick" | "go" | "rest" | "done";
export type Sfx = "pop" | "posted" | "landed" | "passed" | "open";
const SOURCES: Record<Cue | Sfx, number> = {
  tick: require("../assets/sounds/tick.wav"),
  go: require("../assets/sounds/go.wav"),
  rest: require("../assets/sounds/rest.wav"),
  done: require("../assets/sounds/done.wav"),
  pop: require("../assets/sounds/pop.wav"),
  posted: require("../assets/sounds/posted.wav"),
  landed: require("../assets/sounds/landed.wav"),
  passed: require("../assets/sounds/passed.wav"),
  open: require("../assets/sounds/open.wav"),
};
const players: Partial<Record<Cue | Sfx, AudioPlayer>> = {};

// "timer" plays through silent; "app" does not. Set once per change.
type Mode = "timer" | "app";
let mode: Mode | null = null;
let setting: Promise<unknown> = Promise.resolve();
function inMode(next: Mode): Promise<unknown> {
  if (mode === next) return setting;
  mode = next;
  setting = setting.then(() => setAudioModeAsync({ playsInSilentMode: next === "timer", interruptionMode: "mixWithOthers" }).catch(() => undefined));
  return setting;
}

function play(kind: Cue | Sfx, as: Mode): void {
  if (!prefsNow().sound) return;
  void inMode(as).then(() => {
    try {
      const p = (players[kind] ??= createAudioPlayer(SOURCES[kind]));
      p.seekTo(0);
      p.play();
    } catch {
      // a sound is a nicety
    }
  });
}

export function cue(kind: Cue): void {
  play(kind, "timer");
}

export function sfx(kind: Sfx): void {
  play(kind, "app");
}
