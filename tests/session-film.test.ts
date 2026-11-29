import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Nov 29 2026, Coach Yinka: the real app must be at least as good as the
// walkthrough film (marketing/app-redesign/film/film.src.js). The session
// player's three moments, held to the film: the count-in (scene 6), a drill
// ticked Done and the set timer (scene 7), the finish (scene 8). The beats
// and the words are pure (mobile/src/session-moment.ts, tested in
// mobile/tests/logic.test.ts); these read the screens' source.
const root = path.resolve(__dirname, "..");
const code = (f: string) =>
  readFileSync(path.join(root, f), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const session = code("mobile/app/session/[n].tsx");
const countIn = code("mobile/src/CountIn.tsx");
const timer = code("mobile/src/SetTimer.tsx");
const sparks = code("mobile/src/Sparks.tsx");
const moment = code("mobile/src/session-moment.ts");

describe("the count-in grows out of the session's card", () => {
  it("is its own piece, given the session's real photo, name and numbers", () => {
    expect(session).toContain("<CountIn");
    expect(session).toContain("image={session.image}");
    expect(session).toContain("eyebrow={countInEyebrow(week.sessions, session.n)}");
    expect(session).toContain("line={countInLine(drills.length, session.minutesTotal)}");
    // the old plain black screen is gone
    expect(session).not.toContain("Grab your ball\n");
  });

  it("grows the photo from the card's shape to the whole screen, dims it, and fills a gold ring with each number", () => {
    expect(countIn).toContain("borderRadius: CARD_FROM.radius * (1 - g)");
    expect(countIn).toContain("opacity: COUNT_DIM * grow.value");
    expect(countIn).toContain('<Ring size={ring} stroke={8} value={countInRing(state)}');
    expect(countIn).toContain("<Head size={150}>");
    expect(countIn).toContain("<Head size={44}");
  });

  it("a light tap on each number, a firmer one as the session starts, and the existing tones", () => {
    expect(session).toMatch(/countBeat\("number"\);\s*cue\("tick"\);/);
    expect(session).toMatch(/countBeat\("go"\);\s*cue\("go"\);/);
    expect(code("mobile/src/count-feel.ts")).toContain("if (!prefsNow().vibration) return;");
  });

  it("with Reduce Motion nothing grows, travels or scales", () => {
    expect(countIn).toContain("const grow = useSharedValue(reduce ? 1 : 0);");
    expect(countIn).toMatch(/if \(reduce\) return;\s*const ease/);
    expect(countIn).toContain("reduce ? { opacity: l.opacity } : { opacity: l.opacity, transform: [{ scale: l.scale }] }");
    // the number's fade still runs, or with Reduce Motion it would never show
    expect(countIn).toContain("easing: Easing.linear, reduceMotion: ReduceMotion.Never");
  });
});

describe("a drill ticked Done", () => {
  it("the button turns into the check for a moment and pops, then the next drill comes in", () => {
    expect(session).toContain("moving.current = setTimeout(move, reduce ? 300 : DONE_BEATS.check);");
    expect(session).toContain('<Icon name="check" size={30} stroke={color.black} />');
    expect(session).toContain("scale: popScale(pop.value)");
    // the drill moves 40 points, not a whole screen
    expect(session).not.toMatch(/SlideInRight|SlideOutLeft/);
    expect(session).toContain("entering={reduce ? FadeIn.duration(200) : SLIDE_IN}");
  });

  it("that drill's bar fills gold the moment it is done", () => {
    expect(session).toContain("<Seg done={shownDone(d.id, d.completed)}");
    expect(session).toContain("width: `${fill.value * 100}%`");
  });

  it("a second tap while the check shows does nothing", () => {
    expect(session).toContain("if (!drill || checking) return;");
  });
});

describe("the set timer rises as a sheet and its ring drains smoothly", () => {
  it("rises from the bottom and drops back, a fade with Reduce Motion", () => {
    expect(timer).toContain("reduce ? FadeIn.duration(250) : SlideInDown.duration(TIMER_BEATS.up)");
    expect(timer).toContain("reduce ? FadeOut.duration(200) : SlideOutDown.duration(TIMER_BEATS.down)");
  });

  it("sits on the film's dark gold light, and sets done are metal", () => {
    expect(timer).toContain('stopColor="#17140b"');
    expect(timer).toContain("{done ? <MetalFill radius={4} /> : null}");
  });

  it("the ring runs on the phone's frames over the time left, never in jumps with the clock", () => {
    expect(timer).not.toContain("animate={false}");
    // and with Reduce Motion too: the time left is information, and
    // Reanimated would otherwise jump the ring straight to empty
    expect(timer).toContain("withTiming(t.to, { duration: t.ms, easing: Easing.linear, reduceMotion: ReduceMotion.Never })");
    expect(timer).toContain("cancelAnimation(p);");
    expect(timer).toContain("timerRingTarget(step.phase, total,");
  });
});

describe("the finish", () => {
  it("is lit warm gold, the minutes are metal, the ring pulses and the flecks burst from it", () => {
    expect(session).toContain('<RadialGradient id="finishLight" cx="50%" cy="30%"');
    expect(session).toContain("<MetalText text={`+${shown}`}");
    expect(session).toContain("scale: pulseScale(pulse.value)");
    expect(session).toContain("{!reduce ? <Sparks burst delay={FINISH_BEATS.burst} duration={FINISH_BEATS.burstFor} /> : null}");
    expect(sparks).toContain("const f = fleckAt(i, p.value);");
    expect(sparks).toContain("<MetalFill radius={r} />");
  });

  it("the title and numbers rise in, the medal row overshoots into place on its gold", () => {
    expect(session).toContain("<Rise delay={FINISH_BEATS.title}");
    expect(session).toContain("<Rise delay={FINISH_BEATS.stats}");
    expect(session).toContain("<Rise delay={FINISH_BEATS.medal} duration={FINISH_BEATS.medalFor} dy={24} back");
    expect(session).toContain("Easing.out(Easing.back(1.4))");
    expect(session).toContain("<MedalLight />");
  });

  it("the haptic and the sound land as the ring closes", () => {
    expect(session).toContain("}, reduce ? 300 : FINISH_BEATS.pulse);");
  });

  it("the count climbs with a soft tick, never closer than TICK_EVERY_MS, and only to what was added", () => {
    expect(session).toContain("if (t - lastTick >= TICK_EVERY_MS && k < 1) {");
    expect(session).toContain("const v = finishCount(finish.added, k);");
    // all time climbs from where it stood to the week's own total
    expect(session).toContain("const allTime = Math.max(0, total - finish.added) + shown;");
  });

  it("the medal's line is the minutes in whole words, and sessions only when worked out from this one", () => {
    expect(session).toContain("medalAwayLine(next!.minutesAway, finish.added)");
    expect(session).not.toMatch(/\$\{fmtDuration\(next!\.minutesAway\)\} away/);
  });

  it("with Reduce Motion nothing pulses, bursts or counts", () => {
    expect(session).toContain("const [shown, setShown] = useState(reduce ? finish.added : 0);");
    expect(session).toMatch(/if \(reduce\) return;\s*glow\.value/);
  });
});

describe("the words in these moments", () => {
  it("have no em dash, nothing missed, no streak", () => {
    for (const src of [moment, countIn, session, timer]) {
      expect(src).not.toMatch(/—/);
      const words = [...src.matchAll(/["`]([^"`\n]{6,})["`]/g)].map((m) => m[1]);
      for (const w of words) expect(w, w).not.toMatch(/\bmissed\b|\bstreak\b|haven't trained|behind on/i);
    }
  });
});
