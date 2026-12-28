import { useEffect, useId, type ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { color, font, HEAD_LINE, metal, MIN_TAP, motion, radius } from "./theme";

// The handful of pieces every screen is built from, in the approved look.

type TProps = { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number; selectable?: boolean };

// Oswald Bold, upper case: headlines and the big numbers.
export function Head({ children, size = 34, style, numberOfLines }: TProps & { size?: number }) {
  return (
    <Text
      numberOfLines={numberOfLines}
      maxFontSizeMultiplier={1.3}
      style={[{ fontFamily: font.head, fontSize: size, lineHeight: Math.ceil(size * HEAD_LINE), color: color.bone, textTransform: "uppercase", letterSpacing: 0.4 }, style]}
    >
      {children}
    </Text>
  );
}

// Inter SemiBold, tracked: the small gold or dim labels above things.
export function Eyebrow({ children, style, gold = true }: TProps & { gold?: boolean }) {
  return (
    <Text
      maxFontSizeMultiplier={1.4}
      style={[{ fontFamily: font.label, fontSize: 11, letterSpacing: 2.6, textTransform: "uppercase", color: gold ? color.gold : color.dim }, style]}
    >
      {children}
    </Text>
  );
}

// selectable: words a player is meant to copy out (a lesson's templates).
export function Body({ children, style, dim, size = 15, numberOfLines, selectable }: TProps & { dim?: boolean; size?: number }) {
  return (
    <Text numberOfLines={numberOfLines} selectable={selectable} style={[{ fontFamily: font.body, fontSize: size, lineHeight: Math.round(size * 1.4), color: dim ? color.dim : color.bone }, style]}>
      {children}
    </Text>
  );
}

export function Label({ children, style, dim, size = 15, numberOfLines }: TProps & { dim?: boolean; size?: number }) {
  return (
    <Text numberOfLines={numberOfLines} style={[{ fontFamily: font.label, fontSize: size, color: dim ? color.dim : color.bone }, style]}>
      {children}
    </Text>
  );
}

// How far a control that is switched off is dimmed.
export const DISABLED_OPACITY = 0.45;

// A control that answers the moment it is touched: it sinks a little and
// comes back (motion.tap), or just dims when the phone asks for less motion.
export function Press({ children, style, disabled, ...rest }: PressableProps & { style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const reduce = useReducedMotion();
  const s = useSharedValue(1);
  // The dim of a control that is switched off lives in this one style. An
  // animated style is applied after the plain ones, so a plain opacity
  // beside it was thrown away and a switched-off button looked switched on
  // (the simulator, Nov 24 2026: Next on a rating page with a row missed).
  const off = Boolean(disabled);
  const a = useAnimatedStyle(
    () => ({ transform: [{ scale: s.value }], opacity: (off ? DISABLED_OPACITY : 1) * (reduce && s.value < 1 ? 0.7 : 1) }),
    [off, reduce]
  );
  // The style sits on the pressable itself, so a control laid out with
  // flex (a segment, a rating box) takes its place in the row.
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      accessibilityRole={rest.accessibilityRole ?? "button"}
      onPressIn={(e) => {
        s.value = withTiming(0.97, { duration: motion.tap, easing: Easing.out(Easing.quad) });
        rest.onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.value = withTiming(1, { duration: motion.tap * 1.5, easing: Easing.out(Easing.quad) });
        rest.onPressOut?.(e);
      }}
      style={[style, a]}
    >
      {children}
    </AnimatedPressable>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// The one main button: bone with black text, never gold.
export function Button({
  label,
  onPress,
  disabled,
  busy,
  icon,
  style,
  quiet,
}: {
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  busy?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  quiet?: boolean;
}) {
  return (
    <Press
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }}
      style={[quiet ? styles.quiet : styles.button, style]}
    >
      {busy ? (
        <ActivityIndicator color={quiet ? color.bone : color.black} />
      ) : (
        <View style={styles.buttonRow}>
          {icon}
          <Text style={[styles.buttonText, quiet ? { color: color.bone } : null]}>{label}</Text>
        </View>
      )}
    </Press>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

// Grey shapes of what is coming, never a spinner (experience.md).
export function Skeleton({ height, width = "100%", style, r = 18 }: { height: number; width?: number | `${number}%`; style?: StyleProp<ViewStyle>; r?: number }) {
  const reduce = useReducedMotion();
  const o = useSharedValue(0.5);
  useEffect(() => {
    if (reduce) return;
    o.value = withRepeat(withSequence(withTiming(0.9, { duration: 700 }), withTiming(0.5, { duration: 700 })), -1);
  }, [o, reduce]);
  const a = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ height, width, borderRadius: r, backgroundColor: color.fill2 }, a, style]} />;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// The gold ring: what was done of what was planned. It closes over the
// reward time when it first shows (or at once, with less motion).
export function Ring({
  size,
  stroke,
  value,
  from = 0,
  track = color.fill2,
  animate = true,
  duration = motion.reward,
  children,
}: {
  size: number;
  stroke: number;
  value: number;
  // where the ring stands before it moves (the week before this post)
  from?: number;
  track?: string;
  animate?: boolean;
  duration?: number;
  children?: ReactNode;
}) {
  const reduce = useReducedMotion();
  // each ring's own gradient: two rings on screen (or one behind a full
  // screen moment) never borrow each other's paint
  const paint = `metal-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  const p = useSharedValue(animate && !reduce ? Math.max(0, Math.min(v, from)) : v);
  useEffect(() => {
    p.value = animate && !reduce ? withTiming(v, { duration, easing: Easing.out(Easing.cubic) }) : v;
  }, [v, animate, reduce, duration, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={paint} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={metal.from} />
            <Stop offset="0.45" stopColor={metal.mid} />
            <Stop offset="1" stopColor={metal.to} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        {v > 0 && (
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={`url(#${paint})`}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c} ${c}`}
            animatedProps={props}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>{children}</View>
    </View>
  );
}

// A disc in the metal gradient (a medal, a done tick), or dim when not
// earned yet.
export function Disc({ size, earned, children }: { size: number; earned: boolean; children?: ReactNode }) {
  // its own gradient name, like the rings: discs on one screen never borrow
  // each other's gold (the shared "disc" drew some of them dark)
  const paint = `disc-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={paint} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={metal.from} />
            <Stop offset="0.45" stopColor={metal.mid} />
            <Stop offset="1" stopColor={metal.to} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={earned ? `url(#${paint})` : color.fill2} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>{children}</View>
    </View>
  );
}

// A badge that was earned: the gold disc with its engraving, a fine gold
// ring around it and a soft gold light behind (drawn, not a shadow). With
// no engraving it carries a tick.
export function Medal({ size, mark }: { size: number; mark: string | null }) {
  const box = Math.round(size * 1.5);
  const c = box / 2;
  const text = mark ? (mark.length <= 2 ? 0.36 : mark.length === 3 ? 0.3 : 0.25) : 0;
  return (
    <View style={{ width: box, height: box, alignItems: "center", justifyContent: "center" }}>
      <Svg width={box} height={box} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="medalLight" cx="50%" cy="50%" r="50%">
            <Stop offset="0.55" stopColor={metal.mid} stopOpacity={0.26} />
            <Stop offset="1" stopColor={metal.mid} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={c} cy={c} r={c} fill="url(#medalLight)" />
        <Circle cx={c} cy={c} r={size / 2 + 4} fill="none" stroke={metal.mid} strokeOpacity={0.55} strokeWidth={1.5} />
      </Svg>
      <Disc size={size} earned>
        {mark ? (
          <Text
            maxFontSizeMultiplier={1}
            numberOfLines={1}
            style={{ fontFamily: font.head, fontSize: Math.round(size * text), color: "#1a1408", letterSpacing: 0.4 }}
          >
            {mark}
          </Text>
        ) : (
          <Icon name="check" size={Math.round(size * 0.4)} stroke="#1a1408" />
        )}
      </Disc>
    </View>
  );
}

// The film's metal: the gold gradient filling its parent, for what was
// earned (props given, a fleck).
export function MetalFill({ radius: r }: { radius: number }) {
  const id = `m${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={metal.from} />
          <Stop offset="0.45" stopColor={metal.mid} />
          <Stop offset="1" stopColor={metal.to} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" rx={r} ry={r} fill={`url(#${id})`} />
    </Svg>
  );
}

export function Icon({ name, size = 22, stroke = color.bone, fill }: { name: IconName; size?: number; stroke?: string; fill?: string }) {
  const d = ICONS[name];
  const solid = name === "play";
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={d}
        stroke={solid ? "none" : stroke}
        fill={solid ? fill ?? stroke : "none"}
        strokeWidth={name === "check" ? 3 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export type IconName = "play" | "check" | "close" | "timer" | "chevron" | "back" | "plus" | "lock" | "download" | "bell" | "bolt" | "search" | "grid" | "addFriend" | "flip" | "comment" | "contacts" | "link" | "qr" | "hash" | "sound" | "mute" | "pin" | "video";
const ICONS: Record<IconName, string> = {
  // a person with a plus beside them: add a friend
  addFriend: "M15 20a6 6 0 0 0-12 0M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM19 8v6M16 11h6",
  // two arrows chasing round: switch between the front and back camera
  flip: "M4 12a8 8 0 0 1 13.7-5.6M20 12a8 8 0 0 1-13.7 5.6M18 3v4h-4M6 21v-4h4",
  // a speech bubble: comments on a post (105)
  comment: "M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z",
  play: "M7 4.5v15l13-7.5z",
  // the social batch (122): a video post's sound, a pinned post, a finish video
  sound: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11",
  mute: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5",
  pin: "M9 3h6l-1 6 3 3H7l3-3zM12 12v9",
  video: "M4 7h11v10H4zM15 10.5l5-3v9l-5-3",
  check: "m5 12.5 4.5 4.5L19 7.5",
  close: "M6 6l12 12M18 6 6 18",
  timer: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2M9 2h6",
  chevron: "m9 6 6 6-6 6",
  back: "m15 6-6 6 6 6",
  plus: "M12 5v14M5 12h14",
  lock: "M7.5 11V8a4.5 4.5 0 0 1 9 0v3M6.5 11h11a1.5 1.5 0 0 1 1.5 1.5v6a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5v-6A1.5 1.5 0 0 1 6.5 11z",
  download: "M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14",
  bell: "M6 9.5a6 6 0 1 1 12 0c0 4.5 1.8 6 1.8 6H4.2S6 14 6 9.5zM10 19a2.1 2.1 0 0 0 4 0",
  // props (the film's own icon)
  bolt: "M13 2 4 14h7l-1 8 9-12h-7z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  // Add friends (Dec 26 2026): your contacts, your link, your QR code, a code
  contacts: "M7 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H7zM4 7h3M4 12h3M4 17h3M13 11.5a2 2 0 1 0 0-.01M10 16.5a3 3 0 0 1 6 0",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  qr: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 18v2",
  hash: "M10 4 8 20M16 4l-2 16M5 9h15M4 15h15",
  // the drill bank: a shelf of drills
  grid: "M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z",
};

export function SettingRow({
  label,
  detail,
  onPress,
  danger,
  value,
  onValue,
}: {
  label: string;
  detail?: string;
  onPress?: () => void;
  danger?: boolean;
  value?: boolean;
  onValue?: (v: boolean) => void;
}) {
  const body = (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Label style={danger ? { color: color.danger } : null}>{label}</Label>
        {detail ? (
          <Body dim size={13} style={{ marginTop: 2 }} numberOfLines={3}>
            {detail}
          </Body>
        ) : null}
      </View>
      {onValue ? (
        <Switch value={Boolean(value)} onValueChange={onValue} trackColor={{ true: color.bone, false: color.fill2 }} thumbColor={color.black} accessibilityLabel={label} />
      ) : onPress ? (
        <Icon name="chevron" size={18} stroke={color.faint} />
      ) : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Press onPress={onPress} accessibilityLabel={label}>
      {body}
    </Press>
  );
}

export function Hairline() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: "rgba(255,255,255,0.12)", marginLeft: 16 }} />;
}

export const styles = StyleSheet.create({
  button: {
    minHeight: 60,
    borderRadius: radius.button,
    backgroundColor: color.bone,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  quiet: {
    minHeight: 56,
    borderRadius: radius.button,
    backgroundColor: color.fill,
    borderWidth: 1,
    borderColor: color.line,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  buttonRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  buttonText: { fontFamily: font.head, fontSize: 19, letterSpacing: 1.6, textTransform: "uppercase", color: color.black },
  card: { backgroundColor: color.fill, borderRadius: radius.tile, borderWidth: 1, borderColor: color.line, padding: 16 },
  row: { minHeight: MIN_TAP + 16, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
});
