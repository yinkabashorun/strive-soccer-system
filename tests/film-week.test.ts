import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

// THE WEEK, THE BOARD AND HOME, AS GOOD AS THE FILM (Coach Yinka, Nov 29
// 2026: the real app must be at least as good as the walkthrough film,
// marketing/app-redesign/film/). The phone's own files are read as text (a
// site test never imports the app's code, tests/app-shared.test.ts); the
// timings and the small rules live in mobile/src/count-up.ts and are tested
// in mobile/tests/logic.test.ts.

const root = path.resolve(__dirname, "..");
const code = (f: string) =>
  readFileSync(path.join(root, f), "utf8")
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");

describe("the friends board, the film's", () => {
  const week = code("mobile/app/(free)/my-week.tsx");
  const row = week.slice(week.indexOf("function FriendRow("), week.indexOf("function Glow("));

  it("the rows rise one after another, 0.45 s, 0.1 s apart; with Reduce Motion they only fade", () => {
    expect(week).toContain(
      "entering={reduce ? FadeIn.duration(250) : FadeInDown.delay(boardRowDelay(i)).duration(BOARD_MOTION.riseMs)}"
    );
    // the slide past a friend is kept as it was
    expect(week).toContain("layout={moving ? LinearTransition.duration(480).easing(Easing.out(Easing.cubic)) : undefined}");
  });

  it("every time counts up from 0 over 1.2 s, a row lower a beat later; the screen reader hears the real time", () => {
    expect(row).toContain("const time = useCountTo(r.minutes, reduce, { ms: BOARD_MOTION.countMs, delay: boardCountDelay(i), replay });");
    expect(row).toContain("{fmtDuration(time)}");
    expect(row).toContain(': ""}. ${r.time}`} style={styles.row}>');
  });

  it("your own row is gold: place, name and time, and a gold ring with a black gap around your face; faces 46, times 23", () => {
    expect(row).toContain("const tone = r.me ? color.gold : undefined;");
    expect(row).toContain("color: tone ?? color.faint");
    expect(row).toContain("color: tone ?? color.dim");
    expect(row).toContain("<Head size={23} style={tone ? { color: tone } : undefined}>");
    expect(row.match(/size=\{46\}/g)?.length).toBe(2);
    expect(week).toContain('face: { width: 54, height: 54, borderRadius: 27, alignItems: "center", justifyContent: "center" }');
    expect(week).toContain("faceMe: { borderWidth: 2, borderColor: color.gold, backgroundColor: color.black }");
  });

  it("passing a friend washes your row gold as a sine over 1.2 s, the same curve as passGlow", () => {
    expect(row).toContain("{r.me ? <Glow passed={passed} /> : null}");
    expect(week).toContain("withTiming(1, { duration: BOARD_MOTION.glowMs, easing: Easing.linear })");
    expect(week).toContain("opacity: GLOW_ALPHA * Math.sin(Math.PI * Math.min(1, Math.max(0, g.value)))");
    expect(week).toContain("const GLOW_ALPHA = BOARD_MOTION.glowAlpha;");
    expect(week).toContain('<Card style={{ marginTop: 10, padding: 0, overflow: "hidden" }}>');
    // "passed" plays only inside the climb, never anywhere else on the tab
    expect(week.match(/sfx\(/g)?.length).toBe(1);
  });

  it("pull to refresh plays the week again: the ring fills, the times count from 0, the bars grow", () => {
    expect(week).toContain("const refresh = () => refreshFree().finally(() => setReplay((n) => n + 1));");
    expect(week).toContain("<Screen onRefresh={refresh}>");
    expect(week).toMatch(/function Bar\([\s\S]*withSequence\(withTiming\(0, \{ duration: 0 \}\), withDelay\(delay,/);
  });

  it("the line over the board rises in after it, and again when it says something new", () => {
    expect(week).toContain("const stand = standingLine(w.board, perDayMinutes(w.target, w.planDays.length));");
    expect(week).toMatch(/<Animated\.View key=\{standKey\} entering=\{reduce \? FadeIn\.duration\(250\) : FadeInDown/);
  });

  it("the decided ring stays: gold against the friend with the most time, no target shown, nothing owed", () => {
    expect(week).toContain("value={raceShare(minutes, rows)}");
    expect(week).toContain("<Body dim size={11.5}>this week</Body>");
    expect(week).not.toMatch(/missed|behind|to go|left this week|hasn't|has not trained/i);
  });
});

describe("numbers count up on the first look", () => {
  const seen = code("mobile/src/use-when-seen.ts");
  const count = seen.slice(seen.indexOf("export function useCountTo("));

  it("the first time a screen is in view a number counts from 0, unless it is told not to", () => {
    expect(count).toContain("const { ms = 900, delay = 0, first = true, replay = 0 } = o;");
    expect(count).toContain("const start = first && !still ? 0 : value;");
    // it waits until the screen is in view
    expect(count).toContain("if (!seen) return;");
    // a re-render with the same value does nothing; Reduce Motion just changes it
    expect(count).toContain("if (still || from === value) {");
    expect(count).toContain("countValue(from, value, t, ms, delay)");
  });

  it("a value can be remembered past the screen, so it moves when it changed since the player last saw it", () => {
    expect(seen).toContain("const memory = new Map<string, unknown>();");
    expect(seen).toContain("if (key && !isEmpty(shown)) memory.set(key, shown);");
  });
});

describe("Home right after a session, the film's", () => {
  const home = code("mobile/src/HomeScreen.tsx");

  it("the ring fills over 0.9 s when the sessions done changed, never on an ordinary visit", () => {
    expect(home).not.toContain("animate={false}");
    expect(home).toContain('<Ring key={w ? "week" : "none"} size={58} stroke={4} value={shownShare} from={shownShare} duration={HOME_MOTION.ringMs}>');
    expect(home).toContain("const shownShare = useWhenSeen(w ? doneShare : undefined, seenKey && `${seenKey}:ring`) ?? 0;");
  });

  it("time trained, all time, counts up over 0.8 s, only when it changed", () => {
    expect(home).toContain("<AllTime minutes={shownTotal} still={reduce} />");
    expect(home).toContain("const shown = useCountTo(minutes, still, { first: false, ms: HOME_MOTION.countMs });");
  });

  it("the dot of the session just done pops with the film's overshoot", () => {
    expect(home).toContain("const popped = useMemo(() => newlyDone(lastDone.current, shownDone), [shownDone]);");
    expect(home).toContain("<PopIn pop={popped.includes(s.n)} still={reduce}>");
    const pop = code("mobile/src/PopIn.tsx");
    expect(pop).toContain("Easing.out(Easing.back(1.4))");
    expect(pop).toContain("HOME_MOTION.popMs");
    // Reduce Motion: a fade where it stands, nothing grows
    expect(pop).toContain("still ? { opacity: k.value } : { transform: [{ scale: Math.max(0, k.value) }] }");
  });
});

describe("the Pro Week tab, the film's", () => {
  const week = code("mobile/app/(tabs)/week.tsx");

  it("a metal bar, one piece per session, filled once that session is done", () => {
    expect(week).toContain("<Segment key={s.n} on={doneNow.has(s.n)} i={i} still={reduce} />");
    const seg = week.slice(week.indexOf("function Segment("), week.indexOf("const RAIL"));
    expect(seg).toContain("<MetalFill radius={3} />");
    expect(seg).toContain("k.value = still ? to :");
  });

  it("a done session keeps its photo, darkened, with a 40 point metal check that pops when it was just done", () => {
    const done = week.slice(week.indexOf('if (state === "done") {'), week.indexOf("return (\n    <Press onPress={onPress} accessibilityLabel={`${s.name}. ${line}`}"));
    expect(done).toContain("opacity: 0.28");
    expect(done).toContain("<PopIn pop={pop} still={still}>");
    expect(done).toContain("<Disc size={40} earned>");
    expect(done).toContain("{`Done · ${line}`}");
  });

  it("the rows rise in, and only fade with Reduce Motion; nothing says a session was missed", () => {
    expect(week).toContain("entering={reduce ? FadeIn.duration(250) : FadeInDown.delay(i * 60).duration(320)}");
    expect(week).not.toMatch(/missed|late\b|behind/i);
  });
});
