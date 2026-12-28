import { useId } from "react";
import Svg, { Circle, ClipPath, Defs, G, Line, Polygon, RadialGradient, Stop } from "react-native-svg";

// A soccer ball, drawn (never an emoji): white with black pentagons, the
// classic look, on a 100 x 100 grid. One pentagon in the middle, five cut by
// the edge, the seams between them. Used by Pass the ball (src/Ball.tsx).

function pentagon(cx: number, cy: number, r: number, turn: number): string {
  return Array.from({ length: 5 }, (_, i) => {
    const a = turn + (i * 2 * Math.PI) / 5;
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
}

const UP = -Math.PI / 2;
const MID = pentagon(50, 50, 16, UP);
// the five around the edge, each pointing back at the middle one
const OUTER = Array.from({ length: 5 }, (_, i) => {
  const a = UP + Math.PI / 5 + (i * 2 * Math.PI) / 5;
  const cx = 50 + 44 * Math.cos(a);
  const cy = 50 + 44 * Math.sin(a);
  return pentagon(cx, cy, 13, a + Math.PI);
});
// seams: from each corner of the middle pentagon out to the edge
const SEAMS = Array.from({ length: 5 }, (_, i) => {
  const a = UP + (i * 2 * Math.PI) / 5;
  return { x1: 50 + 16 * Math.cos(a), y1: 50 + 16 * Math.sin(a), x2: 50 + 48 * Math.cos(a), y2: 50 + 48 * Math.sin(a) };
});

export function SoccerBall({ size }: { size: number }) {
  // each ball its own ids, so two balls on one screen never share a gradient
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const clip = `ballClip${id}`;
  const shade = `ballShade${id}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs>
        <ClipPath id={clip}>
          <Circle cx={50} cy={50} r={48} />
        </ClipPath>
        <RadialGradient id={shade} cx="38%" cy="32%" r="75%">
          <Stop offset="0" stopColor="#ffffff" />
          <Stop offset="0.7" stopColor="#f2efe8" />
          <Stop offset="1" stopColor="#c9c5bb" />
        </RadialGradient>
      </Defs>
      <Circle cx={50} cy={50} r={48} fill={`url(#${shade})`} />
      <G clipPath={`url(#${clip})`}>
        {SEAMS.map((l, i) => (
          <Line key={i} {...l} stroke="#2a2a2a" strokeWidth={1.8} strokeLinecap="round" />
        ))}
        <Polygon points={MID} fill="#111111" />
        {OUTER.map((p, i) => (
          <Polygon key={i} points={p} fill="#111111" />
        ))}
      </G>
      <Circle cx={50} cy={50} r={48} fill="none" stroke="#111111" strokeWidth={2.5} />
    </Svg>
  );
}
