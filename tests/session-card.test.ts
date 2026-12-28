import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import {
  APP_STORE_BADGE_LIVE,
  CARD_LINK,
  CARD_PIXELS,
  CARD_POINT,
  CARD_POINTS,
  CARD_WORDS,
  SAVED_KEEP,
  toInstagram,
  cardButtons,
  instagramWay,
  shareButtons,
  POST_INSTAGRAM_BUTTON,
  cardCapture,
  cardFace,
  cardKey,
  cardLine,
  cardSaid,
  cardShade,
  shadeAt,
  CARD_WORDS_TOP,
  CARD_WORDS_DARK,
  cardTitle,
  quoteSize,
  rememberSaved,
  savedAlready,
  type CardInput,
} from "@/lib/elite/session-card";
import { QUOTES } from "@/lib/elite/quotes";
import { CLOCK_WORDS } from "@/lib/elite/training-clock";

// THE TRAINING CARD (Coach Yinka, Nov 28 2026: "the card is like strava
// ... literally copy strava with our own spin"): what is on it, how big the
// picture is, which buttons show, and that it is saved to Photos once per
// version. The phone's own files are read as text (a site test never
// imports the app's code, tests/app-shared.test.ts).

const root = path.resolve(__dirname, "..");
const read = (f: string) => readFileSync(path.join(root, f), "utf8");
const code = (f: string) =>
  read(f)
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");

const base: CardInput = {
  day: "2026-11-28",
  today: "2026-11-28",
  name: "Marcus B.",
  minutes: 75,
  kind: "training",
  note: "Weak foot only.",
  quoteId: null,
};

describe("what is on the card", () => {
  it("the brand line, the day and the short name; the session's time said the app's way; what they worked on; the link", () => {
    const f = cardFace(base);
    expect(f.dateLine).toBe("Sat, Nov 28 · Marcus B.");
    expect(f.eyebrow).toBe("Trained today");
    expect(f.time).toBe("1h 15m");
    expect(f.note).toBe("Weak foot only.");
    expect(f.link).toBe(CARD_LINK);
    expect(CARD_LINK).toBe("Strive Soccer on the App Store");
    expect(f.quote).toBeNull();
  });
  it("a gym post says gym; a card made later from an older post never says today", () => {
    expect(cardFace({ ...base, kind: "gym" }).eyebrow).toBe("Gym today");
    expect(cardFace({ ...base, day: "2026-11-24" }).eyebrow).toBe("Trained");
    expect(cardFace({ ...base, day: "2026-11-24", kind: "gym" }).eyebrow).toBe("Gym");
    expect(cardFace({ ...base, day: "2026-11-24" }).dateLine).toBe("Tue, Nov 24 · Marcus B.");
  });
  it("the quote only when one is picked, with who said it", () => {
    const f = cardFace({ ...base, quoteId: "king-pressure" });
    expect(f.quote).toEqual({ id: "king-pressure", text: "Pressure is a privilege.", by: "Billie Jean King" });
    expect(cardFace({ ...base, quoteId: "not-a-quote" }).quote).toBeNull();
  });
  it("no line, no name: nothing is drawn for them, never an empty space", () => {
    const f = cardFace({ ...base, note: "   ", name: "" });
    expect(f.note).toBeNull();
    expect(f.dateLine).toBe("Sat, Nov 28");
  });
  // Coach Yinka, Nov 28 2026: "it should just be the time of their session
  // and they can put what they worked on".
  it("just the session's time and what they worked on: no week total, no all-time total, no level", () => {
    const f = cardFace(base);
    expect(Object.keys(f).sort()).toEqual(["badge", "dateLine", "eyebrow", "link", "note", "quote", "time"]);
    expect(cardSaid(f)).toBe("Strive Soccer. Sat, Nov 28 · Marcus B.. Trained today, 1h 15m. Weak foot only.. Strive Soccer on the App Store");
    expect(cardSaid(f)).not.toMatch(/this week|all time|level|lvl/i);
    const drawn = code("mobile/src/SessionCard.tsx");
    expect(drawn).not.toMatch(/stats|weekMinutes|allMinutes|aura/);
    expect(code("mobile/app/card.tsx")).not.toMatch(/weekMinutes|allMinutes|aura/);
  });
  it("what they worked on is one line, the post's own length at most, and nothing when empty", () => {
    expect(cardLine("  Weak foot\n only.  ")).toBe("Weak foot only.");
    expect(cardLine("   ")).toBeNull();
    expect(cardLine(null)).toBeNull();
    expect(cardLine("x".repeat(200))?.length).toBe(80);
    expect(cardFace({ ...base, note: "First touch\nand finishing" }).note).toBe("First touch and finishing");
  });
  it("the card screen has a box for it: it starts as the post's line, and it changes the card, never the post", () => {
    const card = code("mobile/app/card.tsx");
    expect(CARD_WORDS.line).toBe("What did you work on?");
    expect(card).toContain('const [line, setLine] = useState(() => src?.note ?? "");');
    expect(card).toContain("placeholder={CARD_WORDS.line}");
    expect(card).toContain("accessibilityLabel={CARD_WORDS.line}");
    expect(card).toContain("maxLength={CAPTION_MAX}");
    expect(card).toContain("note: line, quoteId });");
    // the line is part of which version of the card this is
    expect(card).toContain("shareCard({ view: cardRef, photoKey: startBig ? `${src.key}:start` : src.key, quoteId, line, style: quoteStyle, corner, instagram: which === \"instagram\" })");
    expect(code("mobile/src/card-share.ts")).toContain("const key = cardKey(o.photoKey, o.quoteId, o.line, o.style ?? null)");
    // the shared typing page, with the room for the clock left outside what scrolls
    expect(card).toMatch(/<FormScreen safeTop\b/);
    // nothing is sent anywhere from the card screen but the picture itself
    expect(card).not.toMatch(/api\(|postJson|fetch\(/);
  });
  it("nothing on it claims a time was timed, names a friend or a place on a board", () => {
    for (const quoteId of [null, ...QUOTES.map((q) => q.id)]) {
      const said = cardSaid(cardFace({ ...base, quoteId }));
      expect(said).not.toMatch(/\btimed\b|clock|rank|place|#\d|ahead|passed|friend|board/i);
    }
  });
  it("the App Store badge is off until the app is live there, and nothing stands in its place", () => {
    expect(APP_STORE_BADGE_LIVE).toBe(false);
    expect(cardFace(base).badge).toBe(false);
    const card = code("mobile/src/SessionCard.tsx");
    expect(card).not.toMatch(/App Store|Download on/);
  });
});

describe("the picture", () => {
  it("is 1080 x 1920, laid out in points of three pixels", () => {
    expect(CARD_PIXELS).toEqual({ width: 1080, height: 1920 });
    expect(CARD_POINTS.width * CARD_POINT).toBe(1080);
    expect(CARD_POINTS.height * CARD_POINT).toBe(1920);
  });
  // On iOS react-native-view-shot draws width x height POINTS at the
  // screen's scale (ios/RNViewShot.mm), so the size asked for is pixels
  // divided by the phone's pixels a point.
  it("is captured as a JPEG file of exactly 1080 x 1920 on a phone of two or three pixels a point", () => {
    for (const ratio of [2, 3]) {
      const o = cardCapture(ratio);
      expect(o.width * ratio, `ratio ${ratio}`).toBe(1080);
      expect(o.height * ratio, `ratio ${ratio}`).toBe(1920);
      expect(o.format).toBe("jpg");
      expect(o.result).toBe("tmpfile");
      expect(o.quality).toBeGreaterThan(0.8);
      expect(o.quality).toBeLessThanOrEqual(1);
    }
    expect(cardCapture(Number.NaN).width).toBe(360);
    expect(cardCapture(0).height).toBe(640);
  });
  it("the phone asks for it with its own pixels a point", () => {
    expect(code("mobile/src/card-native.ts")).toContain("captureRef(view, cardCapture(PixelRatio.get()))");
  });
  it("a quote is set smaller as it gets longer, and the longest still fits", () => {
    const sizes = QUOTES.map((q) => [q.text.length, quoteSize(q.text)] as const).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < sizes.length; i++) expect(sizes[i][1]).toBeLessThanOrEqual(sizes[i - 1][1]);
    const longest = Math.max(...QUOTES.map((q) => q.text.length));
    expect(quoteSize("x".repeat(longest))).toBeLessThanOrEqual(50);
  });
  it("the dark fall runs further down with a quote, and stays black enough at the bottom for the time", () => {
    for (const q of [true, false]) {
      const s = cardShade(q);
      expect(s[0][0]).toBe(0);
      expect(s[s.length - 1]).toEqual([1, expect.any(Number)]);
      expect(s[s.length - 1][1]).toBeGreaterThanOrEqual(0.85);
      for (let i = 1; i < s.length; i++) expect(s[i][0]).toBeGreaterThan(s[i - 1][0]);
    }
    expect(cardShade(true)[1][0]).toBeGreaterThan(cardShade(false)[1][0]);
  });
  it("the fall is already dark where the bottom words start, and the middle of the photo stays clear", () => {
    // the first simulator pictures: the gold line over bright grass could not be read
    for (const q of [true, false]) {
      const s = cardShade(q);
      for (const at of [CARD_WORDS_TOP, 0.7, 0.8, 0.9, 1]) expect(shadeAt(s, at)).toBeGreaterThanOrEqual(CARD_WORDS_DARK);
      // and somewhere in the middle the photo is untouched
      expect(Math.min(...s.map((x) => x[1]))).toBe(0);
    }
    // the words really do start below that line: the block's bottom edge and its tallest height, in the picture's pixels
    const card = code("mobile/src/SessionCard.tsx");
    expect(card).toContain("bottom: px(230)");
    const tallest = 34 + 246 + 10 + 116; // the gold line, the time, a two-line note
    expect((1920 - 230 - tallest) / 1920).toBeGreaterThanOrEqual(CARD_WORDS_TOP);
    expect(card).toMatch(/eyebrow: \{[^}]*textShadowColor/);
  });
  it("the card leaves room on the screen for the line's box, the quote row and the buttons", () => {
    const card = code("mobile/app/card.tsx");
    // a card made later has the box, the quote row and the buttons under it
    expect(card).toMatch(/<ScaledCard\s+key=\{startBig \? "start-big" : "finish-big"\}\s+height=\{height \* 0\.42\}\s+maxWidth=\{width - 40\}/);
    // and on the post screen (the clock's post, a finished session's photo) it
    // sits over the line, the quote row and the two buttons
    expect(code("mobile/app/post.tsx").match(/<ScaledCard\s+(?:key=\{[^}]*\}\s+)?height=\{height \* 0\.31\}\s+maxWidth=\{width - 40\}\s+cardRef=\{cardRef\}/g)?.length).toBe(2);
    // one scaled card for both screens
    expect(code("mobile/src/SessionCard.tsx")).toContain("const scale = Math.min(maxWidth / CARD_POINTS.width, height / CARD_POINTS.height);");
  });
});

// Coach Yinka, Nov 28 2026: "what do you mean more. it should be share to
// feed, which saves to photos, and share to feed and instagram below, which
// also saves"; "the one that posts to both should auto post to feed but
// send them to instagram".
describe("the buttons", () => {
  const post = code("mobile/app/post.tsx");
  const card = code("mobile/app/card.tsx");

  it("a new post has his two, in his order: Share to feed, then Share to feed and Instagram when Instagram is on the phone", () => {
    // HELD OFF (Coach Yinka, Nov 30 2026: "hold off on the share to instagram
    // part for now to make room"): one switch keeps the second button off a
    // new post; the path itself is kept whole and comes back with the switch
    expect(POST_INSTAGRAM_BUTTON).toBe(false);
    expect(shareButtons({ instagram: true })).toEqual(["feed"]);
    expect(shareButtons({ instagram: false })).toEqual(["feed"]);
    expect(code("lib/elite/session-card.ts")).toContain('return input.instagram && POST_INSTAGRAM_BUTTON ? ["feed", "feedInstagram"] : ["feed"];');
    // a card made later from a post keeps its own Share to Instagram
    expect(cardButtons({ instagram: true })).toContain("instagram");
    expect([CARD_WORDS.shareFeed, CARD_WORDS.shareFeedInstagram]).toEqual(["Share to feed", "Share to feed and Instagram"]);
    // both post screens (the clock's post, a finished session's photo) show them in the footer, which rides on the keyboard
    expect(post.match(/<ShareButtons instagram=\{instagram\} busy=\{busy\} going=\{going\} onShare=/g)?.length).toBe(2);
    expect(post).toContain("shareButtons({ instagram }).map((b, i) =>");
    // kid mode (116): nothing goes to a feed, so a kid's button says what it does
    expect(post).toContain("const label: Record<ShareButton, string> = { feed: kid ? KID_SAVE_POST : CARD_WORDS.shareFeed, feedInstagram: CARD_WORDS.shareFeedInstagram };");
  });
  it("both put the post up first; the card is then made and saved by itself, and the second one is sent on to Instagram", () => {
    expect(toInstagram("feed")).toBe(false);
    expect(toInstagram("feedInstagram")).toBe(true);
    // THE CLOCK'S POST: the post goes up, and only then is the card's picture
    // made, from the card on this screen, with the minutes the server counted
    const clock = post.slice(post.indexOf("async function post(button: ShareButton)"), post.indexOf("async function addTyped()"));
    const sent = clock.indexOf("await sendClock(kind, caption, less, audience, { corner, lead: startBig && startPhoto ? \"start\" : \"finish\", quoteId, quoteStyle, with: tags })");
    const shared = clock.indexOf("await shareCard({ view: cardRef, photoKey: `clock:${snap.startedMs}`, quoteId, line: caption, style: quoteStyle, corner, instagram: toInstagram(button) })");
    expect(sent).toBeGreaterThan(-1);
    expect(shared).toBeGreaterThan(sent);
    expect(clock).toContain("setHeld({ ...snap, minutes: res.minutes });");
    expect(clock.indexOf("setHeld({ ...snap, minutes: res.minutes });")).toBeLessThan(clock.indexOf("await drawnNow();"));
    expect(clock.indexOf("await drawnNow();")).toBeLessThan(shared);
    // a post that did not go up makes no card
    expect(clock.indexOf("if (!res.ok) {")).toBeLessThan(shared);
    // never a picture of a card whose photo is not on it
    expect(clock).toContain("if (snap && res.minutes > 0 && (drawn.current || FIXTURES)) {");
    // A FINISHED SESSION'S PHOTO: the same order, with the session's own minutes read back from the feed
    const session = post.slice(post.indexOf("async function send(button: ShareButton)"));
    const up = session.indexOf("await postTraining({ photo, session, caption, audience, quoteId, quoteStyle })");
    const made = session.indexOf("await shareCard({ view: cardRef, photoKey: `post:${post.id}`, quoteId, line: caption, style: quoteStyle, instagram: toInstagram(button) })");
    expect(up).toBeGreaterThan(-1);
    expect(made).toBeGreaterThan(up);
    expect(session).toContain("const post = sessionPostFrom(await fetchFeedNow().catch(() => undefined), id);");
    expect(session).toContain("if (await drawn) {");
    // the picture, the save and Instagram are one function for every screen
    expect(post).not.toMatch(/makeCardFile|saveCard\(|shareToStory|shareMore/);
    expect(card).not.toMatch(/makeCardFile|saveCard\(|shareToStory|shareMore/);
  });
  it("the card as it will be shared is on the post screen before the tap, with the line and the quote", () => {
    const ready = post.slice(post.indexOf("if (held || (clock && clock.finish && view.at"), post.indexOf("// ---- ran too long"));
    expect(ready.length).toBeGreaterThan(0);
    // before the tap it is the phone's own count; once the post is up, the server's
    expect(ready).toContain("minutes: held?.minutes ?? counted,");
    expect(ready).toContain("note: caption,");
    expect(ready).toContain("<QuoteRow quoteId={quoteId} onPick={setQuoteId} look={quoteStyle} onLook={setQuoteStyle} />");
    expect(ready).toContain("<Note value={caption} onChange={setCaption} />");
    // WHAT GOES ON THE CARD SITS RIGHT UNDER IT, in one card, before anything
    // else on the page: the simulator's first picture of this screen had "Add
    // a quote" below the two buttons, out of sight (run #60, Nov 28 2026)
    // and who sees it, the last row of the same card (Nov 30 2026), for a player in a club
    expect(ready).toMatch(/<Card style=\{\{ marginTop: 16, padding: 0 \}\}>\s*<Note value=\{caption\} onChange=\{setCaption\} \/>\s*<Hairline \/>\s*<QuoteRow quoteId=\{quoteId\} onPick=\{setQuoteId\} look=\{quoteStyle\} onLook=\{setQuoteStyle\} \/>\s*<\/Card>/);
    const at = (x: string) => ready.indexOf(x);
    expect(at("<ScaledCard")).toBeGreaterThan(-1);
    expect(at("<ScaledCard")).toBeLessThan(at("<Note value="));
    for (const later of ["{gym ? <Kinds", "{lessOpen ?", "{CLOCK_WORDS.retake}", "<Rules pick />"]) {
      expect(at(later), later).toBeGreaterThan(at("<QuoteRow quoteId="));
    }
    // a finished session's photo is laid out the same way
    const sessionScreen = post.slice(post.lastIndexOf("{made || minutes > 0 ? ("));
    expect(sessionScreen).toMatch(/<Card style=\{\{ marginTop: 16, padding: 0 \}\}>\s*<Note value=\{caption\} onChange=\{setCaption\} \/>\s*<Hairline \/>\s*<QuoteRow/);
    expect(sessionScreen.indexOf("<QuoteRow")).toBeLessThan(sessionScreen.indexOf("<Rules pick />"));
    // the note is just the box; who sees a post is said last, once per screen
    expect(post).toMatch(/function Note\([\s\S]{0,120}\) \{\s*return \(\s*<TextInput/);
    expect(post.match(/<Rules pick \/>/g)?.length).toBe(2);
    // the quote list is one piece, shared with the card screen
    expect(card).toContain("<QuoteRow");
    expect(code("mobile/src/QuoteRow.tsx")).toContain("rows.map(");
    expect(code("mobile/src/QuoteRow.tsx")).toContain("dealQuotes(");
    // Dec 26 2026 ("remove the author from each quote"): the words only, on
    // the card, in the list and read aloud; who said it stays in quotes.ts
    for (const f of ["mobile/src/QuoteRow.tsx", "mobile/src/SessionCard.tsx"]) expect(code(f)).not.toMatch(/\.by\b/);
  });
  // His screenshot of the three lines under the card, Nov 28 2026: "this is
  // unclear". The time is on the card; the one line left says what it does.
  it("nothing under the card repeats the time, and the time-off line says what it does", () => {
    const ready = post.slice(post.indexOf("if (held || (clock && clock.finish && view.at"), post.indexOf("// ---- ran too long"));
    expect(ready.length).toBeGreaterThan(0);
    expect(ready).not.toMatch(/CLOCK_WORDS\.ready|CLOCK_WORDS\.between|clockLength\(/);
    expect(CLOCK_WORDS.lessLink).toBe("Clock ran too long? Take time off.");
    expect(Object.keys(CLOCK_WORDS)).not.toContain("between");
    // opened, it says what the two buttons take off
    expect(ready).toContain("{CLOCK_WORDS.lessBody}");
    expect(CLOCK_WORDS.lessBody).toBe("Take off the time after you stopped training.");
  });
  it("a card made later has Save to Photos, and Share to Instagram when Instagram is on the phone; there is no More", () => {
    expect(cardButtons({ instagram: true })).toEqual(["save", "instagram"]);
    expect(cardButtons({ instagram: false })).toEqual(["save"]);
    expect([CARD_WORDS.save, CARD_WORDS.shareInstagram]).toEqual(["Save to Photos", "Share to Instagram"]);
    expect(card).toContain("cardButtons({ instagram })");
    expect(Object.values(CARD_WORDS).flat()).not.toContain("More");
    expect(Object.keys(CARD_WORDS)).not.toContain("more");
  });
  it("Instagram opens on a story when the build has a Meta app ID, else the phone's share sheet opens with the card", () => {
    expect(instagramWay("1234567890123456")).toBe("story");
    for (const id of [null, undefined, "", "  ", "not-an-id"]) expect(instagramWay(id)).toBe("sheet");
    const config = code("mobile/src/config.ts");
    expect(config).toContain('export const META_APP_ID = (process.env.EXPO_PUBLIC_META_APP_ID ?? "").trim() || null;');
    const share = code("mobile/src/card-share.ts");
    expect(share).toContain('if (instagramWay(META_APP_ID) === "story" && META_APP_ID) await shareToStory(file, META_APP_ID).catch(() => shareMore(file));');
    expect(share).toContain("else await shareMore(file);");
    // and only when the tap asked for Instagram
    expect(share).toMatch(/if \(o\.instagram\) \{\s*if \(instagramWay\(/);
  });
  it("whether Instagram is on the phone is asked in one place", () => {
    const hook = code("mobile/src/use-instagram.ts");
    expect(hook).toContain("if (FIXTURES) return;\n    void instagramReady().then(setOn);");
    for (const f of ["mobile/app/card.tsx", "mobile/app/post.tsx"]) {
      expect(code(f), f).toContain("useInstagram()");
      expect(code(f), f).not.toContain("instagramReady(");
    }
  });
  it("no TikTok, no Snapchat", () => {
    for (const f of ["mobile/app/card.tsx", "mobile/app/post.tsx", "mobile/src/card-native.ts"]) expect(code(f), f).not.toMatch(/tiktok|snapchat/i);
  });
});

describe("saved to Photos once per card version", () => {
  it("the same photo and quote is one version; a new quote is a new one", () => {
    expect(cardKey("post:1", null)).toBe(cardKey("post:1", null));
    expect(cardKey("post:1", null)).not.toBe(cardKey("post:1", "king-adjust"));
    expect(cardKey("post:1", "king-adjust")).not.toBe(cardKey("post:2", "king-adjust"));
    // a changed line is a new card; the same line typed with stray spaces is not
    expect(cardKey("post:1", null, "Weak foot only.")).not.toBe(cardKey("post:1", null, "First touch."));
    expect(cardKey("post:1", null, " Weak foot  only. ")).toBe(cardKey("post:1", null, "Weak foot only."));
    expect(cardKey("post:1", null, "")).toBe(cardKey("post:1", null));
  });
  it("remembered newest last, never twice, kept to the last few", () => {
    let saved: string[] = [];
    saved = rememberSaved(saved, "a");
    saved = rememberSaved(saved, "b");
    saved = rememberSaved(saved, "a");
    expect(saved).toEqual(["b", "a"]);
    expect(savedAlready(saved, "a")).toBe(true);
    expect(savedAlready(saved, "c")).toBe(false);
    for (let i = 0; i < 100; i++) saved = rememberSaved(saved, `k${i}`);
    expect(saved).toHaveLength(SAVED_KEEP);
    expect(saved[saved.length - 1]).toBe("k99");
  });
  it("every share saves first, through the one save that checks the version", () => {
    const share = code("mobile/src/card-share.ts");
    const run = share.slice(share.indexOf("export async function shareCard("), share.indexOf("async function saveOnce("));
    expect(run.indexOf("await saveOnce(key, file)")).toBeGreaterThan(-1);
    expect(run.indexOf("await saveOnce(key, file)")).toBeLessThan(run.indexOf("shareToStory("));
    expect(run.indexOf("await saveOnce(key, file)")).toBeLessThan(run.indexOf("shareMore(file)"));
    expect(share).toContain("if (savedAlready(kept, key))");
    expect(share).toContain('setPref("cardsSaved", rememberSaved(kept, key))');
    // one save for the whole app: the post screen and the card screen both go through it
    for (const f of ["mobile/app/post.tsx", "mobile/app/card.tsx"]) expect(code(f), f).toContain('import { shareCard } from "@/card-share";');
  });
  it("a no from the phone never stops the share or the post: one plain line, and Open Settings", () => {
    const share = code("mobile/src/card-share.ts");
    // Instagram is reached whatever Photos answered
    expect(share.indexOf("const kept = await saveOnce(key, file);")).toBeLessThan(share.indexOf("if (o.instagram) {"));
    // a card made later says it under the card
    const card = code("mobile/app/card.tsx");
    expect(card).toContain('if (kept === "refused") return setNote({ text: CARD_WORDS.notSaved, settings: true });');
    expect(card).toContain("Linking.openSettings()");
    // a new post is already up: said once in the phone's own box, and the feed opens all the same
    const post = code("mobile/app/post.tsx");
    expect(post.match(/if \(kept === "refused"\) tellNotSaved\(\);/g)?.length).toBe(2);
    expect(post).toMatch(/function tellNotSaved\(\) \{\s*Alert\.alert\(CARD_WORDS\.notSavedTitle, CARD_WORDS\.notSaved, \[\s*\{ text: CARD_WORDS\.openSettings, onPress: \(\) => void Linking\.openSettings\(\) \},/);
    expect(CARD_WORDS.notSavedTitle).toBe("Your post is up");
    expect(CARD_WORDS.notSaved).toMatch(/Settings/);
  });
  it("asks for add-only access, and saves with the SDK 58 class API", () => {
    const native = code("mobile/src/card-native.ts");
    expect(native).toContain("requestPermissionsAsync(true)");
    expect(native).toContain("await Asset.create(file)");
    expect(native).not.toMatch(/saveToLibraryAsync|expo-media-library\/legacy/);
  });
});

describe("Instagram", () => {
  const app = JSON.parse(read("mobile/app.json")).expo;
  it("is asked whether it is on the phone through its story scheme, which the app declares", () => {
    expect(app.ios.infoPlist.LSApplicationQueriesSchemes).toEqual(["instagram-stories"]);
    expect(code("mobile/src/card-native.ts")).toContain('Linking.canOpenURL("instagram-stories://share")');
  });
  it("gets the card as the story's background, with the app ID, on black", () => {
    const native = code("mobile/src/card-native.ts");
    expect(native).toMatch(/RNShare\.shareSingle\(\{\s*social: Social\.InstagramStories,\s*appId,\s*backgroundImage: file,/);
    expect(native).toContain('backgroundTopColor: "#000000"');
    expect(native).toContain('backgroundBottomColor: "#000000"');
  });
});

describe("where it lives in the app", () => {
  it("only one file touches the phone's capture, Photos and share packages, and the browser build has its own", () => {
    const walk = (dir: string): string[] =>
      readdirSync(path.join(root, dir)).flatMap((n) => {
        const p = path.join(dir, n);
        return statSync(path.join(root, p)).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
      });
    const users = [...walk("mobile/app"), ...walk("mobile/src")].filter((f) => /from\s+["'](react-native-view-shot|react-native-share|expo-media-library)["']/.test(read(f)));
    expect(users).toEqual(["mobile/src/card-native.ts"]);
    expect(code("mobile/src/card-native.web.ts")).not.toMatch(/react-native-view-shot|react-native-share|expo-media-library/);
  });
  it("the example build never captures, saves or shares", () => {
    const share = code("mobile/src/card-share.ts");
    const run = share.slice(share.indexOf("export async function shareCard("), share.indexOf("async function saveOnce("));
    expect(run.indexOf('if (FIXTURES) return "saved";')).toBeGreaterThan(-1);
    expect(run.indexOf('if (FIXTURES) return "saved";')).toBeLessThan(run.indexOf("makeCardFile("));
    const card = code("mobile/app/card.tsx");
    expect(card).toContain("cardSource() ?? (FIXTURES ? exampleCardSource(seedDay()) : null)");
    // its example photo is one of our own stills
    expect(code("mobile/src/card-source.ts")).toContain("/drills/posters/weak-foot-tap-pull-push.jpg");
  });
  // Coach Yinka, Nov 28 2026, from build 11: "When I post it should take me
  // directly to the friends feed where I see my post."
  it("a new post never opens the card screen: the card is made on the post screen, and the player lands on Friends", () => {
    const post = code("mobile/app/post.tsx");
    expect(post).not.toMatch(/openCard\(|router\.push\("\/card"/);
    expect(post.match(/openFeed\(router\);/g)?.length).toBe(2);
    // the card screen is "Make my card" on a post already up: nothing runs by itself there, and it asks for nothing
    const card = code("mobile/app/card.tsx");
    expect(card).not.toMatch(/\bauto\b|AskNotifications|askAfter/);
    expect(Object.keys(CARD_WORDS)).not.toContain("done");
  });
  it("Make my card is on your own post in the feed and your own photo on You, never on a friend's", () => {
    const feed = code("mobile/src/FeedCards.tsx");
    const mine = feed.slice(feed.indexOf("if (card.mine) {"), feed.indexOf("sheet(\n      {\n        message"));
    expect(mine).toContain("CARD_WORDS.make");
    expect(mine).toContain("openCard(router, cardFromFeed(card))");
    const grid = code("mobile/src/ProfileParts.tsx");
    expect(grid).toMatch(/onMakeCard=\{\s*mine && open/);
    expect(code("mobile/src/navigation.ts")).toMatch(/const FREE_ROUTES = new Set\(\[[^\]]*"card"/);
  });
  it("the Week tab's Share my week stays as it was", () => {
    expect(code("mobile/src/ShareWeekRow.tsx")).toContain("getWeekCard()");
  });
});

describe("the screen's words", () => {
  const words = [...Object.values(CARD_WORDS).flat()];
  it("no exclamation mark, emoji or long dash; never they or them; never the machinery", () => {
    for (const w of words) {
      expect(w, w).not.toMatch(/!/);
      expect(w, w).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(w, w).not.toMatch(/[—–]/);
      expect(w, w).not.toMatch(/\b(they|them|their)\b/i);
      expect(w, w).not.toMatch(/\b(AI|automated|algorithm)\b/);
    }
  });
  it("the title line is one of three, the same one every time for the same card", () => {
    expect(CARD_WORDS.titles).toEqual(["In the books.", "That one's yours.", "Locked in."]);
    expect(cardTitle("me:post:1")).toBe(cardTitle("me:post:1"));
    const seen = new Set(Array.from({ length: 60 }, (_, i) => cardTitle(`me:post:${i}`)));
    expect([...seen].sort()).toEqual([...CARD_WORDS.titles].sort());
  });
});

describe("both photos on the training card, swapped with a tap", () => {
  const read = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");
  it("the card draws the other photo small in the corner and a tap on it swaps", () => {
    const card = read("mobile/src/SessionCard.tsx");
    expect(card).toMatch(/inset\?: string \| null/);
    expect(card).toMatch(/onDeactivate: \(e\) => !e\.canceled && onSwap\?\.\(\)/);
    expect(card).toContain("onAccessibilityTap={onSwap}");
    expect(card).toMatch(/Swap the two photos on your card/);
  });
  it("the post screen and a card made later both pass the start photo and swap it", () => {
    for (const f of ["mobile/app/post.tsx", "mobile/app/card.tsx"]) {
      const src = read(f);
      expect(src).toMatch(/inset=\{/);
      expect(src).toMatch(/setStartBig\(\(v\) => !v\)/);
      expect(src).toMatch(/key=\{startBig \? "start-big" : "finish-big"\}/);
    }
    expect(read("mobile/src/card-source.ts")).toMatch(/startPhoto: card\.startPhotoUrl/);
  });
});

// THE QUOTE AS THE PLAYER SETS IT (Dec 26 2026: "move the quote as theyd
// like and make it smaller or bigger ... adjust the font as theyd like")
import { QUOTE_FONTS, QUOTE_SIZE_MAX, QUOTE_SIZE_MIN, cardKey as keyOf, defaultQuoteStyle, placeQuote, quoteFont } from "@/lib/elite/session-card";
describe("the quote's place, size, font and colour", () => {
  it("starts where the quote always sat, in the house font, white", () => {
    expect(defaultQuoteStyle()).toEqual({ x: 24, y: 110, size: 1, font: "bold", color: "white" });
    expect(defaultQuoteStyle(true).y).toBe(180);
  });
  it("can never be dragged off the card or pinched to nothing", () => {
    const far = placeQuote({ ...defaultQuoteStyle(), x: 5000, y: -5000, size: 99 });
    expect(far.size).toBe(QUOTE_SIZE_MAX);
    expect(far.x).toBeLessThan(360);
    expect(far.y).toBeGreaterThanOrEqual(-120 * QUOTE_SIZE_MAX * 0.8);
    expect(placeQuote({ ...defaultQuoteStyle(), size: 0 }).size).toBe(QUOTE_SIZE_MIN);
    expect(placeQuote({ ...defaultQuoteStyle(), size: Number.NaN }).size).toBe(1);
  });
  it("an unknown font or colour falls back, never breaks the card", () => {
    expect(quoteFont("nope").id).toBe("bold");
    expect(placeQuote({ ...defaultQuoteStyle(), font: "nope" as never, color: "pink" as never })).toMatchObject({ font: "bold", color: "white" });
  });
  it("every font is loaded by the app, with its licence beside it", () => {
    const layout = code("mobile/app/_layout.tsx");
    for (const f of QUOTE_FONTS) expect(layout, f.family).toContain(`"${f.family}": require("../assets/fonts/${f.family}.ttf")`);
  });
  it("a moved or restyled quote is a new card, saved once more", () => {
    const a = keyOf("post:1", "jordan-happen", null, defaultQuoteStyle());
    const b = keyOf("post:1", "jordan-happen", null, { ...defaultQuoteStyle(), y: 300 });
    expect(a).not.toBe(b);
    expect(keyOf("post:1", null, null, defaultQuoteStyle())).toBe(keyOf("post:1", null, null));
  });
  it("the card draws the quote where it was put, with drag and pinch, and the outlined wordmark", () => {
    const card = code("mobile/src/SessionCard.tsx");
    expect(card).toContain("usePanGesture(");
    expect(card).toContain("usePinchGesture(");
    expect(card).toMatch(/fill=\{color\.gold\} stroke=\{color\.gold\} strokeWidth=\{px\(4\)\}[\s\S]{0,200}fill=\{color\.bone\}/);
    for (const f of ["mobile/app/post.tsx", "mobile/app/card.tsx"]) expect(code(f)).toContain("style: quoteStyle");
  });
});

// THE SMALL PHOTO'S CORNER (Dec 26 2026: "control where the small photo is
// ... everything must also look the same / intergrate to the actual feed")
import { cleanCorner, cleanLead, nearestCorner } from "@/lib/elite/photo-corner";
describe("the small photo's corner, on the card and on the feed", () => {
  it("lands in the corner nearest where it was let go", () => {
    expect(nearestCorner(30, 30, 360, 640)).toBe("tl");
    expect(nearestCorner(300, 30, 360, 640)).toBe("tr");
    expect(nearestCorner(30, 600, 360, 640)).toBe("bl");
    expect(nearestCorner(300, 600, 360, 640)).toBe("br");
  });
  it("an older build, or anything odd, reads as before: top right, the finish photo big", () => {
    expect(cleanCorner(undefined)).toBe("tr");
    expect(cleanCorner("middle")).toBe("tr");
    expect(cleanLead(null)).toBe("finish");
    expect(cleanLead("start")).toBe("start");
  });
  it("the post carries the corner and the big photo up, and the feed draws them", () => {
    expect(code("mobile/src/clock-core.ts")).toContain("corner: p.corner ?? DEFAULT_CORNER");
    expect(code("app/api/app/free/clock/finish/route.ts")).toContain('corner: cleanCorner(form.get("corner"))');
    expect(code("lib/elite/tracker-server.ts")).toContain("start_photo_path, audience, inset_corner, lead");
    const feed = code("mobile/src/FeedCards.tsx");
    expect(feed).toContain('useState(card.lead === "start")');
    expect(feed).toContain("insetCorner={card.corner}");
    expect(code("mobile/src/SessionCard.tsx")).toContain("nearestCorner(");
  });
});

// THE FEED IS THE CARD (Dec 26 2026: "make sure now all the posts on the feed
// are the same cards as the ones that will be saved to your phone") and the
// quote between quotation marks ("add quotations to the begining and end")
import { cleanQuoteLook, quoteLookColumns, quoted } from "@/lib/elite/card-look";
describe("the quote on the post, and the feed drawn as the card", () => {
  it("a quote is shown between quotation marks", () => {
    expect(quoted("Doubt is only removed by action.")).toBe("\u201cDoubt is only removed by action.\u201d");
    expect(code("mobile/src/SessionCard.tsx")).toContain("{quoted(text)}");
  });
  it("only a quote on the list is stored, with a look that stays on the card", () => {
    expect(cleanQuoteLook("nope", null)).toEqual({ quoteId: null, quoteStyle: null });
    expect(quoteLookColumns(cleanQuoteLook("nope", null))).toEqual({});
    const l = cleanQuoteLook("mcgregor-see", JSON.stringify({ x: 9999, y: 50, size: 1.5, font: "classic", color: "gold" }));
    expect(l.quoteId).toBe("mcgregor-see");
    expect(l.quoteStyle).toMatchObject({ size: 1.5, font: "classic", color: "gold" });
    expect(l.quoteStyle!.x).toBeLessThan(360);
    expect(cleanQuoteLook("mcgregor-see", "{not json").quoteStyle).toBeNull();
  });
  it("the feed draws every post as its card, and the caption is said once, on it", () => {
    const feed = code("mobile/src/FeedCards.tsx");
    expect(feed).toContain("<ScaledCard");
    expect(feed).toContain("quoteStyle={card.quoteStyle ?? null}");
    expect(feed).not.toContain("{card.caption ? <Body>{card.caption}</Body> : null}");
  });
});
