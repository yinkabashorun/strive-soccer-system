import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

// AFTER A POST, THE APP ANSWERS (Coach Yinka, Nov 28 2026, from build 11:
// "What happened about making the app satisfying? The app feels nothing
// like the video we made", then "animations after posting and noises to
// actually make the vibe feel like the video").
//
// The moment a post goes up, the feed opening, props, the Week board moving,
// and the app's five sounds. The phone's own files are read as text (a site
// test never imports the app's code, tests/app-shared.test.ts); the small
// rules are tested where they live (mobile/tests/logic.test.ts).

const root = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");
const code = (f: string) =>
  read(f)
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");

describe("the moment a post goes up", () => {
  const post = code("mobile/app/post.tsx");
  const moment = code("mobile/src/PostedMoment.tsx");

  it("both posts show it once the post is up, before the notifications ask and before the feed", () => {
    // the clock's post: with the minutes the server counted, and the board as it stood before
    const clock = post.slice(post.indexOf("async function post(button: ShareButton)"), post.indexOf("async function addTyped()"));
    expect(clock.indexOf("const before = boardNow();")).toBeGreaterThan(-1);
    expect(clock.indexOf("const before = boardNow();")).toBeLessThan(clock.indexOf("await sendClock(kind, caption, less, audience, { corner,"));
    expect(clock).toContain("const moment = await postedNow({ minutes: res.minutes, counted: true, before });");
    expect(clock.indexOf("if (!res.ok) {")).toBeLessThan(clock.indexOf("setLanded(moment);"));
    // a finished session's photo adds no minutes, and claims none
    const session = post.slice(post.indexOf("async function send(button: ShareButton)"));
    expect(session).toContain("setLanded(await postedNow({ minutes: post?.minutes ?? 0, counted: false, before: null }));");
    // the question about notifications comes after the reward, never in front of it
    // (then, since Dec 27 2026, passing the ball sits between the moment and the ask)
    expect(post.match(/if \(asking\) return <AskNotifications onDone=\{toFeed\} \/>;\s*if \(passing\) return <PassBallScreen[^\n]*\s*if \(landed\)/g)?.length).toBe(2);
    expect(post.match(/<PostedMoment view=\{landed\}/g)?.length).toBe(2);
    // training added without the clock posts nothing, so it gets no moment
    const typed = post.slice(post.indexOf("async function addTyped()"), post.indexOf("const toFeed"));
    expect(typed).not.toMatch(/setLanded|postedNow/);
  });

  it("every number on it is the server's own, read back after the post", () => {
    const now = code("mobile/src/posted-now.ts");
    expect(now).toContain("fetchFeedNow().catch(() => queryClient.getQueryData<AppFreeFeed>(freeKeys.feed))");
    expect(now).toContain("fetchWeekNow().catch(() => undefined)");
    expect(now).toContain("after: week?.board ?? null,");
    expect(now).toContain("weekMinutes: feed?.week.minutes ?? o.minutes,");
    expect(now).not.toMatch(/Math\.random|Date\.now/);
    expect(code("mobile/src/api/free.ts")).toMatch(/export function fetchWeekNow\(\)[\s\S]{0,200}staleTime: 0/);
  });

  it("the ring fills from where the week stood, the minutes count up, then the line lands with the haptic and a sound", () => {
    expect(moment).toContain('<Ring size={232} stroke={12} from={view.from} value={filled ? view.to : view.from}');
    expect(moment).toContain("setShown(countAt(view.added, k));");
    // heard as it opens, felt and heard as the line lands; brighter when a friend was passed
    expect(moment).toMatch(/useEffect\(\(\) => \{\s*sfx\("posted"\);/);
    expect(moment).toMatch(/at\(reduce \? 0 : POSTED_BEATS\.line, \(\) => \{\s*feel\("session"\);\s*sfx\(view\.passed \? "passed" : "landed"\);/);
    // the haptic is the moment's: the post screen no longer fires it under the spinner
    expect(post).not.toContain('feel("session")');
    // a session's photo added no minutes: the player's photo, never "+0"
    expect(moment).toMatch(/\{view\.added > 0 \? \([\s\S]{0,300}\) : \(\s*<MyAvatar/);
  });

  it("about three seconds, then the feed; a tap moves on at once; it never leaves twice", () => {
    expect(moment).toContain("if (!FIXTURES) at(reduce ? POSTED_BEATS.doneStill : POSTED_BEATS.done, leave);");
    expect(moment).toMatch(/const leave = \(\) => \{\s*if \(left\.current\) return;\s*left\.current = true;\s*onDone\(\);/);
    expect(moment).toContain('<Pressable onPress={leave} style={styles.fill} accessibilityRole="button" accessibilityLabel={said}>');
    expect(moment).toContain('"Tap to keep going"');
  });

  it("Reduce Motion: nothing moves or counts, no flecks, and it moves on sooner", () => {
    expect(moment).toContain("const [shown, setShown] = useState(reduce ? view.added : 0);");
    expect(moment).toContain("const [filled, setFilled] = useState(reduce);");
    expect(moment).toContain("{!reduce ? <Sparks delay={POSTED_BEATS.count + 250} /> : null}");
    expect(moment).toMatch(/if \(!reduce\) \{\s*flash\.value = withTiming/);
  });

  it("the gold flecks are one piece, shared with the finished session's screen", () => {
    expect(code("mobile/app/session/[n].tsx")).toContain('import { Sparks } from "@/Sparks";');
    expect(code("mobile/app/session/[n].tsx")).not.toContain("function Sparks(");
    expect(moment).toContain('import { Sparks } from "./Sparks";');
  });

  it("its words claim nothing that is not on the screen's own numbers, and count nothing missed", () => {
    for (const f of ["mobile/src/PostedMoment.tsx", "mobile/src/posted-now.ts"]) {
      const words = [...code(f).matchAll(/"([^"\n]{12,})"/g)].map((m) => m[1]).filter((w) => / /.test(w) && !/^[@.\/]/.test(w) && !/rgba|absolute|center/.test(w));
      for (const w of words) {
        expect(w, w).not.toMatch(/streak|missed|behind|has not|hasn't/i);
        expect(w, w).not.toMatch(/[—–!]/);
        expect(w, w).not.toMatch(/\b(they|them|their)\b/i);
      }
    }
  });
});

describe("the feed opens, and props answer", () => {
  const cards = code("mobile/src/FeedCards.tsx");
  const friends = code("mobile/app/(free)/friends.tsx");

  it("arriving from a post, a friend's photo comes out of the dark as it rises, and the opening is heard once", () => {
    // a friend's photo, never the player's own, which lands with the gold glow
    expect(cards).toContain("{reveal !== undefined && !reduce && !card.mine ? <Veil delay={260 + reveal * 110} /> : null}");
    expect(cards).toMatch(/function Veil\(\{ delay \}[\s\S]{0,260}withDelay\(delay, withTiming\(0,/);
    expect(friends).toMatch(/if \(!takePosted\(\)\) return;[\s\S]{0,260}sfx\("open"\);/);
    expect(friends.match(/sfx\(/g)?.length).toBe(1);
  });

  // Nov 29 2026: the film's props (his "the props should look the same as the video")
  it("props given: the button pops, the film's eight metal flecks spin out, and it is heard; taking props back is silent", () => {
    const cheer = cards.slice(cards.indexOf("function cheer()"), cards.indexOf("function give()"));
    expect(cheer).toMatch(/pop\.value = withSequence\([^\n]*\n\s*sfx\("pop"\);\s*if \(!reduce\) setBurst\(\(n\) => n \+ 1\);/);
    const give = cards.slice(cards.indexOf("function give()"), cards.indexOf("const [stamp, setStamp]"));
    expect(give).toMatch(/const on = !props\.on;\s*set\(on\);\s*feel\("drill"\);\s*if \(on\) cheer\(\);/);
    expect(cards).toContain("{burst ? <Burst key={burst} /> : null}");
    expect(cards).toContain("const BURST = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ i, angle: (i / 8) * Math.PI * 2 + 0.4, far: 46 + (i % 3) * 14 }));");
    expect(cards).toMatch(/\{ rotate: `\$\{i \* 40 \* k\}deg` \}/);
    // the film's pill: the bolt, metal gold once given, the faces and names beside it
    expect(cards).toContain('<Icon name="bolt" size={18}');
    expect(cards).toContain("{props.on ? <MetalFill radius={22} /> : null}");
    expect(cards).toContain("const who = propsWho({ on: props.on, count: props.count, by: givers.map((g) => g.first) });");
    expect(cards).toMatch(/fleck: \{[^}]*overflow: "hidden"/);
  });
});

describe("the Week tab moves in front of the player", () => {
  const week = code("mobile/app/(free)/my-week.tsx");
  const seen = code("mobile/src/use-when-seen.ts");

  it("the ring and the board wait until the tab is in view", () => {
    expect(week).toContain("const minutes = useWhenSeen(w?.minutes ?? 0);");
    expect(week).toContain("const seenBoard = useWhenSeen(w?.board);");
    expect(seen).toMatch(/useFocusEffect\(\s*useCallback\(\(\) => \{\s*setSeen\(true\);\s*return \(\) => setSeen\(false\);/);
    expect(seen).toContain("if (!seen || Object.is(shown, value)) return;");
  });

  it("the time counts to its new value, the ring follows, the bars grow", () => {
    // Nov 29 2026, the film: the first look counts up from 0 too, and pull
    // to refresh plays it again (replay)
    expect(week).toContain("const counted = useCountTo(minutes, reduce, { replay });");
    expect(week).toContain("<Head size={28}>{fmtDuration(counted)}</Head>");
    // the ring races the board, never the target (Nov 29 2026)
    expect(week).toContain("<Ring key={`ring-${replay}`} size={132} stroke={10} value={raceShare(minutes, rows)}>");
    expect(week).toMatch(/function Bar\([\s\S]{0,300}withTiming\(share, \{ duration: 700/);
  });

  it("a row slides only when the order of the board changed, and the player feels their own row climb", () => {
    expect(week).toContain("layout={moving ? LinearTransition.duration(480).easing(Easing.out(Easing.cubic)) : undefined}");
    expect(week).toContain("if (reduce || !seenBoard || !board || orderOf(seenBoard) === orderOf(board)) return setBoard(seenBoard);");
    // felt, heard ("passed") and lit gold, once, only when the place went up
    // (src/count-up.ts placeRose, tested in mobile/tests/logic.test.ts)
    expect(week).toMatch(/if \(placeRose\(lastPlace\.current, place\)\) \{\s*feel\("drill"\);\s*sfx\("passed"\);\s*setPassed\(\(n\) => n \+ 1\);\s*\}/);
    // nothing is said or felt when the player's row goes down
    expect(week).not.toMatch(/place > lastPlace/);
  });
});

describe("the app's sounds", () => {
  const feelCode = code("mobile/src/feel.ts");
  const SFX = ["pop", "posted", "landed", "passed", "open"];
  const TIMER = ["tick", "go", "rest", "done"];

  it("five of ours beside the timer's four, each a small quiet file made by our own script", () => {
    for (const name of [...SFX, ...TIMER]) {
      const file = path.join(root, "mobile/assets/sounds", `${name}.wav`);
      expect(existsSync(file), name).toBe(true);
      const b = readFileSync(file);
      expect(b.toString("ascii", 0, 4)).toBe("RIFF");
      expect(b.readUInt16LE(22), `${name} mono`).toBe(1);
      expect(b.readUInt32LE(24), `${name} rate`).toBe(44100);
      expect(b.readUInt16LE(34), `${name} bits`).toBe(16);
      const samples = (b.length - 44) / 2;
      expect(samples / 44100, `${name} length`).toBeLessThanOrEqual(1.1);
      let peak = 0;
      for (let i = 44; i + 1 < b.length; i += 2) peak = Math.max(peak, Math.abs(b.readInt16LE(i)));
      // none louder than a third of full scale, and none ends on a click
      expect(peak / 32767, `${name} peak`).toBeLessThanOrEqual(0.33);
      expect(Math.abs(b.readInt16LE(b.length - 2)), `${name} end`).toBeLessThan(40);
    }
    const script = read("mobile/scripts/make-tones.py");
    for (const name of SFX) expect(script).toContain(`"${name}": sfx_${name}`);
    // made from nothing: the script reads no sound file and fetches nothing
    expect(script).not.toMatch(/wave\.open\([^)]*"rb"|urllib|requests|\.mp3|\.ogg/);
    expect(script).toContain("random.Random(seed)");
  });

  it("ours follow the phone's silent switch; the set timer still plays through it", () => {
    expect(feelCode).toContain('setAudioModeAsync({ playsInSilentMode: next === "timer", interruptionMode: "mixWithOthers" })');
    expect(feelCode).toMatch(/export function cue\(kind: Cue\): void \{\s*play\(kind, "timer"\);/);
    expect(feelCode).toMatch(/export function sfx\(kind: Sfx\): void \{\s*play\(kind, "app"\);/);
    // a sound waits for the phone to be told which kind it is
    expect(feelCode).toMatch(/void inMode\(as\)\.then\(\(\) => \{/);
    for (const name of SFX) expect(feelCode).toContain(`${name}: require("../assets/sounds/${name}.wav")`);
  });

  it("one switch in Settings turns every sound off", () => {
    expect(feelCode).toMatch(/function play\([^)]*\): void \{\s*if \(!prefsNow\(\)\.sound\) return;/);
    expect(code("mobile/app/settings.tsx")).toContain('<SettingRow label="Sounds" value={p.sound} onValue={(v) => set("sound", v)} />');
  });

  it("where each one plays: a drill done, a session finished, a post up, a friend passed, the feed opening, props", () => {
    const session = code("mobile/app/session/[n].tsx");
    expect(session).toMatch(/feel\("drill"\);\s*sfx\("pop"\);/);
    expect(session).toMatch(/feel\(weekDone \? "week" : "session"\);\s*sfx\(weekDone \? "passed" : "landed"\);/);
    // nothing plays on scrolling, on a tab, on opening a screen or on an undo
    // Nov 29 2026: the Week tab's board plays "passed" when the player's own
    // row climbs past a friend in front of them (never on opening the tab)
    // Dec 28 2026: Pass the ball pops when the ball lands on a friend's face
    const users = ["mobile/src/Ball.tsx", "mobile/app/session/[n].tsx", "mobile/src/PostedMoment.tsx", "mobile/src/FeedCards.tsx", "mobile/app/(free)/friends.tsx", "mobile/app/player/[id].tsx", "mobile/app/(free)/my-week.tsx", "mobile/app/club/drills.tsx"];
    const walk = (dir: string): string[] =>
      require("node:fs")
        .readdirSync(path.join(root, dir))
        .flatMap((n: string) => {
          const p = path.join(dir, n);
          return require("node:fs").statSync(path.join(root, p)).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
        });
    const withSfx = [...walk("mobile/app"), ...walk("mobile/src")].filter((f) => f !== "mobile/src/feel.ts" && /\bsfx\(/.test(code(f)));
    expect(withSfx.sort()).toEqual([...users].sort());
  });
});

describe("two rings never borrow each other's gold", () => {
  it("each disc draws with its own gradient too", () => {
    const ui = code("mobile/src/ui.tsx");
    expect(ui).toContain('const paint = `disc-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;');
    expect(ui).not.toContain('id="disc"');
  });
  it("each ring draws with its own gradient", () => {
    const ui = code("mobile/src/ui.tsx");
    expect(ui).toContain('const paint = `metal-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;');
    expect(ui).toContain("<LinearGradient id={paint}");
    expect(ui).toContain("stroke={`url(#${paint})`}");
    expect(ui).not.toContain('id="metal"');
  });
});

// The last two pieces of the video's list (Coach Yinka, Nov 28 2026: "build
// it all"): the coach's star popping on a profile, the light crossing the
// member card.
describe("the star and the member card", () => {
  it("the star springs in on a player's own profile card, and nowhere else", () => {
    const avatar = code("mobile/src/Avatar.tsx");
    expect(avatar).toContain("if (!pop) return star;");
    // Nov 29 2026, the film's star: it arrives after the level ring has
    // closed, pulses once more to 1.3 and glows (a drawn light, never a
    // shadow); with Reduce Motion it is simply there
    expect(avatar).toContain("return <PoppingStar size={size}>{star}</PoppingStar>;");
    expect(avatar).toContain("withTiming(1.3, { duration: B.pulse");
    expect(avatar).toMatch(/if \(reduce\) \{\s*s\.value = 1;\s*glow\.value = 0;\s*return;/);
    expect(avatar).toContain('RadialGradient id="starGlow"');
    expect(code("mobile/app/player/[id].tsx")).toContain("{p.starred ? <Star size={16} pop /> : null}");
    expect(code("mobile/app/(free)/me.tsx")).toContain("{y?.starred ? <Star size={16} pop /> : null}");
    // a star in a list, on a post or on a board is just drawn
    for (const f of ["mobile/src/FeedCards.tsx", "mobile/app/(free)/friends.tsx", "mobile/app/(free)/my-week.tsx", "mobile/app/club/[id]/index.tsx"]) {
      expect(code(f), f).not.toMatch(/<Star[^>]*\bpop\b/);
    }
  });
  it("the light crosses the member card when the You tab comes into view, never with Reduce Motion", () => {
    const card = code("mobile/src/MemberCard.tsx");
    expect(card).toMatch(/useFocusEffect\(\s*useCallback\(\(\) => \{\s*if \(!sweep \|\| reduce\) return;\s*sheen\.value = -1;\s*sheen\.value = withDelay\(350,/);
    expect(card).toContain("{(rise || sweep) && !reduce ?");
    for (const f of ["mobile/app/(tabs)/you.tsx", "mobile/app/(free)/me.tsx"]) expect(code(f), f).toMatch(/<MemberCard[^>]* sweep \/>/);
    // at the door the card still rises with its own light, once
    for (const f of ["mobile/app/onboarding/index.tsx", "mobile/app/offer.tsx"]) expect(code(f), f).not.toMatch(/<MemberCard[^>]* sweep/);
  });
});
