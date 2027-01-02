import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { useVideoPlayer, VideoView } from "expo-video";
import { Icon, Label, Press } from "./ui";
import { color } from "./theme";

// A TUTORIAL: a coach talking, the only kind of course video with sound
// (Coach Yinka, Jan 2 2027: "make sure only those tutorials have sound";
// lib/elite/courses.ts hasVoice). It never starts by itself. A tap opens it
// full screen, whole and with sound; closing it puts the picture back. The
// player is made on the tap, so a course never holds one it is not using.
export function TalkVideo({ src, poster, title }: { src: string; poster: string | null; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Press onPress={() => setOpen(true)} disabled={open} style={StyleSheet.absoluteFill} accessibilityLabel={`Watch ${title} with sound`}>
      {open ? <Full src={src} onClose={() => setOpen(false)} /> : null}
      {poster ? <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} /> : null}
      <View style={styles.pill} pointerEvents="none">
        <Icon name="play" size={13} fill={color.black} />
        <Label size={14} style={{ color: color.black }}>
          Watch with sound
        </Label>
      </View>
    </Press>
  );
}

function Full({ src, onClose }: { src: string; onClose: () => void }) {
  const view = useRef<VideoView>(null);
  const player = useVideoPlayer({ uri: src }, (p) => {
    p.loop = false;
    p.muted = false;
    p.play();
  });
  useEffect(() => {
    void view.current?.enterFullscreen().catch(onClose);
    // only when it opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <VideoView ref={view} player={player} style={StyleSheet.absoluteFill} contentFit="contain" nativeControls onFullscreenExit={onClose} />;
}

const styles = StyleSheet.create({
  pill: {
    position: "absolute",
    bottom: 16,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 18,
    height: 44,
    borderRadius: 22,
    backgroundColor: color.bone,
  },
});
