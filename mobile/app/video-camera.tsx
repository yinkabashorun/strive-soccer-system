import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { CameraView } from "expo-camera";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { POST_VIDEO_MAX_SECONDS, VIDEO_WORDS } from "@shared/social-batch";
import { settleVideoCamera } from "@/post-video";
import { tick } from "@/feel";
import { Icon, Label, Press } from "@/ui";
import { color } from "@/theme";

// THE APP'S OWN VIDEO CAMERA (122): a finish video of up to 15 seconds. The
// same screen as the photo camera (app/camera.tsx): the live picture full
// size, Close, one button, the front and back switch. Tap to start, tap to
// stop, and it stops by itself at 15 seconds. It records ON MUTE: the app
// never asks for the microphone (tests/app-shared.test.ts), so a recorded
// finish has no sound; a video picked from the phone keeps its own.
//
// The clock stops the moment the recording STARTS (that is the finish of
// the training), and the clip goes straight back with no review screen.
export default function VideoCameraScreen() {
  const [facing, setFacing] = useState<"front" | "back">("back");
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [failed, setFailed] = useState(false);
  const cam = useRef<CameraView>(null);
  const startedAt = useRef(0);
  const insets = useSafeAreaInsets();

  // closed any way at all: no video
  useEffect(() => () => settleVideoCamera(null), []);
  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setSeconds(Math.min(POST_VIDEO_MAX_SECONDS, Math.floor((Date.now() - startedAt.current) / 1000))), 250);
    return () => clearInterval(t);
  }, [recording]);

  async function record() {
    if (!cam.current || !ready) return;
    if (recording) {
      tick();
      cam.current.stopRecording();
      return;
    }
    tick();
    setFailed(false);
    setSeconds(0);
    startedAt.current = Date.now();
    setRecording(true);
    try {
      const clip = await cam.current.recordAsync({ maxDuration: POST_VIDEO_MAX_SECONDS });
      setRecording(false);
      if (!clip?.uri) throw new Error("no clip");
      settleVideoCamera({ uri: clip.uri, ms: Math.min(POST_VIDEO_MAX_SECONDS * 1000, Date.now() - startedAt.current), atMs: startedAt.current });
      router.back();
    } catch {
      setRecording(false);
      setFailed(true);
    }
  }

  return (
    <View style={styles.back}>
      <CameraView
        ref={cam}
        style={StyleSheet.absoluteFill}
        mode="video"
        mute
        facing={facing}
        mirror={facing === "front"}
        videoQuality="720p"
        onCameraReady={() => setReady(true)}
        onMountError={() => setFailed(true)}
      />
      <View style={[styles.top, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
        <Press onPress={() => router.back()} disabled={recording} style={styles.round} accessibilityRole="button" accessibilityLabel="Close the camera">
          <Icon name="close" />
        </Press>
        {recording ? (
          <View style={styles.timer} accessible accessibilityLabel={`${VIDEO_WORDS.recording}, ${seconds} of ${POST_VIDEO_MAX_SECONDS} seconds`}>
            <View style={styles.dot} />
            <Label size={15}>{`0:${String(seconds).padStart(2, "0")} / 0:${POST_VIDEO_MAX_SECONDS}`}</Label>
          </View>
        ) : null}
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]} pointerEvents="box-none">
        {failed ? (
          <Label size={14} style={{ textAlign: "center", marginBottom: 14 }}>
            {VIDEO_WORDS.failed}
          </Label>
        ) : !recording ? (
          <Label size={14} style={{ textAlign: "center", marginBottom: 14 }}>
            {VIDEO_WORDS.record}
          </Label>
        ) : null}
        <View style={styles.row}>
          <View style={styles.side} />
          <Press
            onPress={() => void record()}
            disabled={!ready}
            style={styles.shutter}
            accessibilityRole="button"
            accessibilityLabel={recording ? VIDEO_WORDS.stop : VIDEO_WORDS.record}
          >
            <View style={recording ? styles.stopInner : styles.recordInner} />
          </Press>
          <View style={styles.side}>
            <Press
              onPress={() => setFacing((f) => (f === "front" ? "back" : "front"))}
              disabled={recording}
              style={styles.round}
              accessibilityRole="button"
              accessibilityLabel={facing === "front" ? "Use the back camera" : "Use the front camera"}
            >
              <Icon name="flip" />
            </Press>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: color.black },
  top: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  timer: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, height: 36, borderRadius: 18, backgroundColor: "rgba(20,20,20,0.6)" },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.danger },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 24 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  side: { width: 52, alignItems: "center" },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(20,20,20,0.6)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.28)" },
  shutter: { width: 80, height: 80, borderRadius: 40, borderWidth: 4, borderColor: color.bone, alignItems: "center", justifyContent: "center" },
  recordInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: color.danger },
  stopInner: { width: 30, height: 30, borderRadius: 6, backgroundColor: color.danger },
});
