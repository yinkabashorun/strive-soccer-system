import { useId } from "react";
import { View } from "react-native";
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from "react-native-svg";
import { font, HEAD_LINE, metal } from "./theme";

// A headline number in the film's metal (the gold gradient running through
// the letters, film.html `.cring .c b`), the way the member card writes
// ELITE. Oswald Bold, centred, in a box as tall as a Head line of the same
// size, so nothing is cut off. A screen reader hears `label`.
export function MetalText({ text, size, width, label }: { text: string; size: number; width: number; label?: string }) {
  const id = `mt${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const height = Math.ceil(size * HEAD_LINE);
  // Oswald's figures stand 0.82 of the size above the baseline: set it so
  // they sit in the middle of the line
  const baseline = Math.round((height + size * 0.82) / 2);
  return (
    <View accessible accessibilityLabel={label ?? text} style={{ width, height }}>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={metal.from} />
            <Stop offset="0.45" stopColor={metal.mid} />
            <Stop offset="1" stopColor={metal.to} />
          </LinearGradient>
        </Defs>
        <SvgText x={width / 2} y={baseline} textAnchor="middle" fontFamily={font.head} fontSize={size} letterSpacing={0.4} fill={`url(#${id})`}>
          {text}
        </SvgText>
      </Svg>
    </View>
  );
}
