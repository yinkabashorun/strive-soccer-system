import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

// THE FILM'S MOMENTS IN THE APP (Nov 29 2026): a friend's profile, the drop,
// the quiz's picture question, the member card and the medals, held to the
// walkthrough film (marketing/app-redesign/film/). The phone's own files are
// read as text (a site test never imports the app's code); the small rules
// are tested where they live (mobile/tests/logic.test.ts, film-motion.ts).

const root = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");
const code = (f: string) =>
  read(f)
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");

describe("a friend's profile, as the film draws it", () => {
  const page = code("mobile/app/player/[id].tsx");
  const parts = code("mobile/src/ProfileParts.tsx");

  it("the level ring carries the real level on a metal pill that pops in as the ring closes", () => {
    expect(page).toContain("<LevelRing aura={p.aura} photo={p.photo} initials={p.initials} />");
    expect(parts).toContain("{levelPill(aura.level)}");
    expect(parts).toContain("withDelay(PROFILE_BEATS.pill,");
    expect(parts).toContain("<MetalFill radius={10} />");
    // with Reduce Motion the pill is simply there
    expect(parts).toMatch(/if \(reduce\) \{\s*pop\.value = 1;\s*return;/);
    // never a number written by hand in place of the real one
    expect(parts).not.toMatch(/LVL \d/);
  });

  it("the two numbers count up to the real values, and say the real values to a screen reader", () => {
    expect(parts).toContain("const week = useCountUp(weekMinutes, opts);");
    expect(parts).toContain("accessibilityLabel={`${fmtDuration(weekMinutes)} this week`}");
    expect(parts).toContain("accessibilityLabel={`${fmtDuration(allMinutes)} all time`}");
    const hook = code("mobile/src/use-count-up.ts");
    // only the real number at the end, and at once with Reduce Motion
    expect(hook).toContain("const live = run && !reduce && total > 0;");
    expect(hook).toContain("setShown(countAt(total, k));");
    // the You tab keeps its numbers still unless it asks
    expect(code("mobile/app/(free)/me.tsx")).not.toMatch(/<TwoNumbers[^>]*\bcount\b/);
  });

  it("the latest photo leads, big, with its real kind and day in gold over its time", () => {
    expect(page).toContain("<PostGrid posts={p.posts} first={p.first} mine={p.you} lead pinned={p.pinned} tagged={p.tagged} />");
    expect(parts).toContain("const stamp = postStamp(post.kind, post.day, nyToday(), post.at);");
    expect(parts).toMatch(/latest: \{[^}]*height: 330/);
    expect(parts).toContain("<Head size={40}>{fmtDuration(post.minutes)}</Head>");
    // the photo shown big is not shown again in the grid
    expect(parts).toContain("const rest = big ? unpinned.slice(1) : unpinned;");
  });

  it("club crests are the film's 64", () => {
    expect(parts).toContain("<Crest club={c} size={64} />");
  });
});

describe("the drop, as the film draws it", () => {
  const drop = code("mobile/app/drop.tsx");
  it("a 52 headline, the week's focus in gold, and 108 tall cards with a radius of 24", () => {
    expect(drop).toContain("<Head size={52}");
    expect(drop).toContain("dropLineParts(w.dropLine)");
    expect(drop).toMatch(/color: color\.gold[^}]*\}\}>\{line\.gold\}/);
    expect(drop).toMatch(/card: \{ height: 108, borderRadius: radius\.tile/);
    expect(read("mobile/src/theme.ts")).toMatch(/tile: 24/);
  });
  it("session 1 has the bone outline and the 44 point play button, and starts the session", () => {
    expect(drop).toMatch(/now: \{[^}]*borderWidth: 2\.5, borderColor: color\.bone/);
    expect(drop).toMatch(/play: \{ width: 44, height: 44[^}]*backgroundColor: color\.bone/);
    expect(drop).toContain("accessibilityLabel={`Start session 1.");
  });
  it("the cards rise with the film's overshoot, one after another, and are simply there with Reduce Motion", () => {
    expect(drop).toContain("withDelay(dropCardDelay(i), withTiming(1, { duration: DROP_CARD.rise");
    expect(drop).toContain("const r = dropRise(k.value);");
    expect(drop).toContain("const k = useSharedValue(reduce ? 1 : 0);");
  });
});

describe("the quiz's picture question, as the film draws it", () => {
  // the question screen and its answers (src/QuizAnswer.tsx, shared with changing an answer later)
  const quiz = code("mobile/app/onboarding/[step].tsx") + code("mobile/src/QuizAnswer.tsx");
  const tiles = code("mobile/src/PhotoTiles.tsx");
  it("is photo tiles two across, the answer's own words on each, same answers as before", () => {
    expect(quiz).toContain("<PhotoTiles");
    expect(quiz).toContain("choices={SPACES.map((s) => ({ id: s.id, label: s.label, line: s.line, image: `${MEDIA_BASE}${s.image}` }))}");
    expect(quiz).toContain("onPick={(space) => pick({ space: space as (typeof SPACES)[number][\"id\"] }, PICK_WAIT.photo)}");
    expect(tiles).toContain("<Head size={22}>{choice.label}</Head>");
    expect(tiles).toContain("<Body size={12.5} style={styles.line}>");
    // the simulator taps a tile by its words
    expect(tiles).toContain("accessibilityLabel={choice.label}");
    expect(read("mobile/sim/flows/05-quiz.yaml")).toContain('- tapOn: "Room to run"');
  });
  it("the others step back once one is picked, and the tick springs in", () => {
    expect(tiles).toContain("const look = tileLook(on, anyOn);");
    expect(tiles).toContain("withSpring(1,");
    // with Reduce Motion, a fade and no shrink
    expect(tiles).toContain("s.value = reduce ? look.scale : withTiming(look.scale, ease);");
  });
  it("the progress is in segments, one per question", () => {
    expect(quiz).toContain("<QuizSegments index={index} total={total} />");
    expect(tiles).toContain("segments(index, total).map(");
  });
});

describe("the member card and the medals, as the film draws them", () => {
  const card = code("mobile/src/MemberCard.tsx");
  const earned = code("mobile/src/YouEarned.tsx");
  it("the card's face is the film's dark gradient with fine lines, and its light is warm", () => {
    expect(card).toContain("<CardFace />");
    expect(card).toContain('<LinearGradient id="cardFace" x1="0.25" y1="0" x2="0.75" y2="1">');
    expect(card).toContain('<Pattern id="cardLines"');
    expect(card).toContain('const SHEEN = "rgb(255,240,200)";');
    expect(card).toContain("stopOpacity={0.16}");
    expect(card).not.toContain("rgba(255,255,255,0.08)");
  });
  it("the card still rises flat, now with the film's overshoot", () => {
    expect(card).toContain("withTiming(1, { duration: 900, easing: Easing.out(Easing.back(1.2)) })");
    expect(card).not.toMatch(/perspective|rotateX|rotateY|shadow/i);
  });
  it("an earned hours medal is the Medal, with its black gap and gold ring, and catches the light", () => {
    const medals = earned.slice(earned.indexOf("y.medals.map"), earned.indexOf("y.achievements.length"));
    expect(medals).toContain("<Medal size={DISC} mark={`${m.hours}H`} />");
    expect(medals).toContain("<Shine order={earnedBefore(y.medals, i)} />");
    // a medal not yet earned is only dim, never a count of what is left
    expect(medals).toMatch(/<Disc size=\{DISC\} earned=\{false\}>/);
    expect(earned).toMatch(/if \(reduce\) return null;/);
    expect(earned).not.toMatch(/missed|streak|to go|left to/i);
  });
});
