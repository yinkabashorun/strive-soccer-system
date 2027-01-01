import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { MEDIA_BASE } from "./config";
import { eliteVideoSize } from "./layout-rules";
import { usePrefs } from "./prefs";
import { Icon, Label, Press } from "./ui";
import { color } from "./theme";

// THE STRIVE ELITE VIDEO on the locked Train tab (Coach Yinka, Dec 31 2026:
// "why the video not on strive pro screen"). It is the app version of the
// one on thestriveapp.com/pro: no "download the app" step, and it ends on
// "start your free 3 days, right under this video", so the button always
// sits right under it. The file lives on our own site.
//
// It plays on mute while the tab is in view (never behind another tab); a
// tap opens it full screen from the start, with sound. Closing it goes back
// to the quiet one.
const VIDEO = `${MEDIA_BASE}/pro/vsl-app.mp4`;
const POSTER = `${MEDIA_BASE}/pro/vsl-poster.jpg`;

export function EliteVideo() {
  const { width, height } = useWindowDimensions();
  const size = eliteVideoSize(width, height);
  const [prefs] = usePrefs();
  const auto = prefs.autoplay;
  const view = useRef<VideoView>(null);
  const [full, setFull] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const inView = useRef(false);
  const player = useVideoPlayer({ uri: VIDEO, useCaching: true }, (p) => {
    p.loop = true;
    p.muted = true;
  });

  useFocusEffect(
    useCallback(() => {
      inView.current = true;
      if (auto) player.play();
      return () => {
        inView.current = false;
        player.pause();
      };
    }, [player, auto])
  );

  // the phone's own controls show only once it is full screen
  useEffect(() => {
    if (full) void view.current?.enterFullscreen().catch(() => setFull(false));
  }, [full]);

  function open() {
    player.currentTime = 0;
    player.muted = false;
    player.loop = false;
    player.play();
    setFull(true);
  }

  function closed() {
    setFull(false);
    player.muted = true;
    player.loop = true;
    if (auto && inView.current) player.play();
    else player.pause();
  }

  return (
    <Press onPress={open} style={[styles.frame, size]} accessibilityLabel="Watch the Strive Elite video with sound">
      <VideoView
        ref={view}
        player={player}
        style={size}
        contentFit={full ? "contain" : "cover"}
        nativeControls={full}
        onFirstFrameRender={() => setDrawn(true)}
        onFullscreenExit={closed}
        pointerEvents="none"
      />
      {drawn && auto ? null : <Image source={{ uri: POSTER }} style={StyleSheet.absoluteFill} contentFit="cover" />}
      <View style={styles.pill} pointerEvents="none">
        <Icon name="play" size={11} stroke={color.black} />
        <Label size={11.5} style={{ color: color.black }}>
          Watch with sound
        </Label>
      </View>
    </Press>
  );
}

const styles = StyleSheet.create({
  frame: { alignSelf: "center", marginTop: 18, borderRadius: 22, overflow: "hidden", backgroundColor: color.fill2 },
  pill: {
    position: "absolute",
    bottom: 6, // under the video's own words
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    height: 26,
    borderRadius: 13,
    backgroundColor: "#f2efe8",
  },
});
