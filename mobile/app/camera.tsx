import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View, useWindowDimensions } from "react-native";
import { CameraView } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CAMERA_PICTURE_SIZE, asPreviewed, settleCamera, type Facing } from "@/in-app-camera";
import { tick } from "@/feel";
import { Icon, Label, Press } from "@/ui";
import { color } from "@/theme";

// The app's own camera (src/in-app-camera.ts says why). One screen: the
// live picture full size, Close, the shutter, and a switch between the
// front and the back camera. The front camera's picture is a mirror, and
// the camera itself saves the photo mirrored the same way (the mirror prop),
// so what the player saw is what they get with no second pass over the
// photo. No review screen: the shutter hands the photo straight back, and
// the app's own screens offer a retake.
//
// FAST (Coach Yinka, Dec 3 2026: "The camera takes so long to load
// especially the front facing camera"): the iPhone camera says it is ready
// ONCE per camera screen, so switching cameras keeps the shutter on (it
// used to wait for a second "ready" that never came, and the shutter stayed
// off); photos are taken at 1920 x 1080, plenty for a post, a profile
// photo or a club photo, instead of the full 12 to 48 megapixels; and the
// front photo is mirrored by the camera, not flipped again afterwards.
export default function CameraScreen() {
  const params = useLocalSearchParams<{ facing?: string; square?: string }>();
  const square = params.square === "1";
  const [facing, setFacing] = useState<Facing>(params.facing === "front" ? "front" : "back");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const cam = useRef<CameraView>(null);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  // closed any way at all (Close, the swipe down): no photo
  useEffect(() => () => settleCamera(null), []);

  async function shoot() {
    if (!cam.current || !ready || busy) return;
    setBusy(true);
    setFailed(false);
    tick();
    try {
      const pic = await cam.current.takePictureAsync({ quality: 0.9 });
      if (!pic) throw new Error("no photo");
      const shot = await asPreviewed({ uri: pic.uri, width: pic.width, height: pic.height }, square);
      settleCamera({ shot });
      router.back();
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <View style={styles.back}>
      <CameraView
        ref={cam}
        style={StyleSheet.absoluteFill}
        facing={facing}
        mirror={facing === "front"}
        pictureSize={CAMERA_PICTURE_SIZE}
        animateShutter
        onCameraReady={() => setReady(true)}
        onMountError={() => setFailed(true)}
      />
      {square ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <View style={styles.dim} />
          <View style={{ width, height: width, borderColor: "rgba(255,255,255,0.5)", borderWidth: StyleSheet.hairlineWidth }} />
          <View style={styles.dim} />
        </View>
      ) : null}
      <View style={[styles.top, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
        <Press onPress={() => router.back()} style={styles.round} accessibilityRole="button" accessibilityLabel="Close the camera">
          <Icon name="close" />
        </Press>
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]} pointerEvents="box-none">
        {failed ? (
          <Label size={14} style={{ textAlign: "center", marginBottom: 14 }}>
            The camera didn't take that one. Try again.
          </Label>
        ) : null}
        <View style={styles.row}>
          <View style={styles.side} />
          <Press onPress={shoot} disabled={!ready || busy} style={styles.shutter} accessibilityRole="button" accessibilityLabel="Take the photo">
            {busy ? <ActivityIndicator color={color.black} /> : <View style={styles.shutterInner} />}
          </Press>
          <View style={styles.side}>
            <Press
              onPress={() => setFacing((f) => (f === "front" ? "back" : "front"))}
              disabled={busy}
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
  dim: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  top: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: 14 },
  bottom: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: 24 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  side: { width: 52, alignItems: "center" },
  round: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(20,20,20,0.6)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.28)" },
  shutter: { width: 80, height: 80, borderRadius: 40, borderWidth: 4, borderColor: color.bone, alignItems: "center", justifyContent: "center" },
  shutterInner: { width: 64, height: 64, borderRadius: 32, backgroundColor: color.bone },
});
