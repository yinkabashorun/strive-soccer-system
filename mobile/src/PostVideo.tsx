import { useEffect } from "react";
import { StyleSheet } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";

// A FINISH VIDEO on a post (122): it plays on mute and loops, over the
// post's still (the still shows until the first frame is ready). Sound
// comes on only when the player taps for it (`muted` false).
export function PostVideo({ uri, muted = true, playing = true }: { uri: string; muted?: boolean; playing?: boolean }) {
  const player = useVideoPlayer({ uri }, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  useEffect(() => {
    player.muted = muted;
  }, [player, muted]);
  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} pointerEvents="none" />;
}
