import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { base64ToBytes, oneFileForm } from "@/lib/elite/upload-body";

// The native iPhone app (mobile/): what only shows on a real phone, held
// here so it cannot come back. (It lives with the site's tests because it
// reads the app's files as text, and the app's own tests are typed for a
// phone, with no Node. It never IMPORTS the app's code: the machine that
// runs the site's tests has only the site's packages.) Each of these was found on the first TestFlight build of the native app
// (Nov 23 2026): the profile photo never left the phone, the camera never
// opened, the sign-in keyboard could not be put away.

const root = path.resolve(__dirname, "../mobile");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}
const sources = [...files(path.join(root, "app")), ...files(path.join(root, "src"))];
const rel = (f: string) => path.relative(root, f);
const read = (f: string) => readFileSync(f, "utf8");
// code only: a rule explained in a comment is not a use of the thing
const code = (f: string) =>
  read(f)
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");

describe("a file upload from the phone", () => {
  it("base64 from the image tool decodes to the same bytes, at every length", () => {
    for (const n of [0, 1, 2, 3, 4, 5, 255, 256, 1000, 4097]) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 31 + n) % 256);
      const text = Buffer.from(bytes).toString("base64");
      expect(Array.from(base64ToBytes(text)), `length ${n}`).toEqual(Array.from(bytes));
      // line breaks and url-safe padding quirks from a tool do not matter
      expect(base64ToBytes(text.replace(/(.{60})/g, "$1\n")).length).toBe(n);
    }
  });

  it("arrives at the server as the photo, byte for byte", async () => {
    // every byte value, plus the sequences a multipart parser trips on
    const tricky = [...Buffer.from("\r\n--\r\n----StriveEliteUpload\r\n\r\n")];
    const bytes = Uint8Array.from([0xff, 0xd8, ...Array.from({ length: 256 }, (_, i) => i), ...tricky, 0xff, 0xd9]);
    const form = oneFileForm("photo", "photo.jpg", "image/jpeg", bytes);
    expect(form.contentType).toMatch(/^multipart\/form-data; boundary=----StriveEliteUpload[A-Za-z0-9]{24}$/);
    // the same call the site's photo route makes
    const req = new Request("https://thestriveapp.com/api/app/profile/photo", {
      method: "POST",
      headers: { "content-type": form.contentType },
      body: form.body as unknown as BodyInit,
    });
    const file = (await req.formData()).get("photo");
    expect(file).toBeInstanceOf(Blob);
    const got = file as File;
    expect(got.type).toBe("image/jpeg");
    expect(got.name).toBe("photo.jpg");
    expect(Array.from(new Uint8Array(await got.arrayBuffer()))).toEqual(Array.from(bytes));
  });

  it("is never a FormData, and never a fetch of a file on the phone", () => {
    // This Expo version's fetch refuses a React Native file part
    // ({ uri, name, type }): the request never leaves the phone.
    for (const f of sources) {
      expect(code(f), rel(f)).not.toMatch(/new FormData\b/);
    }
    const fetchers = sources.filter((f) => /(^|[^.\w])fetch\(/.test(code(f))).map(rel);
    expect(fetchers).toEqual(["src/api/client.ts"]);
    expect(code(path.join(root, "src/profile-api.ts"))).toContain("base64: true");
  });
});

describe("the camera", () => {
  it("is asked for before it is opened, and a no is said plainly", () => {
    for (const f of sources) {
      const src = code(f);
      // the iPhone's camera, or the app's own (src/in-app-camera.ts)
      const open = src.search(/launchCameraAsync\(|openCamera\(\{/);
      if (open < 0 || rel(f).endsWith("in-app-camera.ts")) continue;
      expect(src.indexOf("requestCameraPermissionsAsync"), rel(f)).toBeGreaterThan(-1);
      expect(src.indexOf("requestCameraPermissionsAsync"), rel(f)).toBeLessThan(open);
      expect(src, rel(f)).toContain("Linking.openSettings()");
    }
    expect(code(path.join(root, "src/ProfileSteps.tsx"))).toContain("openCamera({");
    // posting a training photo opens the camera too
    expect(code(path.join(root, "app/post.tsx"))).toContain("openCamera({");
  });
});

describe("the keyboard", () => {
  const form = "src/FormScreen.tsx";

  it("is handled in one place", () => {
    const src = code(path.join(root, form));
    expect(src).toContain('keyboardShouldPersistTaps="handled"');
    expect(src).toContain("keyboardDismissMode");
    expect(src).toContain("KeyboardAvoidingView");
    const others = sources.filter((f) => rel(f) !== form && /KeyboardAvoidingView/.test(code(f))).map(rel);
    expect(others).toEqual([]);
  });

  it("every screen with something to type sits in that one place", () => {
    const typed = sources.filter((f) => /<TextInput\b/.test(code(f)));
    expect(typed.length).toBeGreaterThan(5);
    // a piece that holds a field, and the screens that show that piece
    const pieces = typed.filter((f) => rel(f).startsWith("src/"));
    for (const f of typed.filter((t) => rel(t).startsWith("app/"))) {
      expect(code(f), rel(f)).toMatch(/<FormScreen\b/);
    }
    for (const piece of pieces) {
      const name = path.basename(piece).replace(/\.tsx?$/, "");
      const hosts = sources.filter((f) => rel(f).startsWith("app/") && code(f).includes(`@/${name}"`));
      expect(hosts.length, `${name} is shown somewhere`).toBeGreaterThan(0);
      for (const h of hosts) expect(code(h), `${rel(h)} shows ${name}`).toMatch(/<FormScreen\b/);
    }
  });
});

// Found in the first simulator run (Nov 23 2026). The app is black on every
// screen, but the project was generated as "follow the phone's setting": on
// a phone in light mode the status bar clock and battery were drawn black
// on black, and the phone's own boxes (alerts, the photo picker) were white.
describe("the phone's own chrome", () => {
  const config = JSON.parse(read(path.join(root, "app.json"))).expo as {
    userInterfaceStyle?: string;
    plugins: unknown[];
  };
  it("is dark, whatever the phone is set to", () => {
    expect(config.userInterfaceStyle).toBe("dark");
    // a dark variant on the launch screen makes the generated project
    // "Automatic" again, over the line above
    const splash = config.plugins.find((p) => Array.isArray(p) && p[0] === "expo-splash-screen") as [string, Record<string, unknown>];
    expect(splash).toBeTruthy();
    expect(Object.keys(splash[1])).not.toContain("dark");
    expect(splash[1].backgroundColor).toBe("#000000");
  });
  it("has a light status bar on every screen", () => {
    const layout = code(path.join(root, "app/_layout.tsx"));
    expect(layout).toContain('statusBarStyle: "light"');
    expect(layout).toContain('<StatusBar style="light" />');
  });
});

// Also from the first simulator run: Home started a whole status bar too
// low. The iPhone tab bar adds room for the status bar to a tab's page by
// itself, and the page (src/Screen.tsx) was already leaving that room.
// A tab whose page is the one shared Home (src/HomeScreen.tsx: the member
// app's Home tab, and the Train tab Strive Elite adds to the free tabs) is
// held to the rules through that file.
const pageOf = (f: string) => (/<HomeScreen\b/.test(code(f)) ? path.join(root, "src/HomeScreen.tsx") : f);

describe("a tab's page", () => {
  const tabs = files(path.join(root, "app/(tabs)"))
    .filter((f) => !f.endsWith("_layout.tsx"))
    .map(pageOf);
  it("leaves room for the status bar and the tab bar once, in one place", () => {
    const layout = code(path.join(root, "app/(tabs)/_layout.tsx"));
    expect(layout).toMatch(/<NativeTabs\.Trigger[^>]*disableAutomaticContentInsets/);
    const screen = code(path.join(root, "src/Screen.tsx"));
    expect(screen).toContain('contentInsetAdjustmentBehavior="never"');
    // The room for the clock is on the frame AROUND the scroll view, so a
    // page scrolled up is cut off under the clock and never runs through
    // it (build 7 on his phone, Nov 24 2026: "WEEK 10" over the time).
    expect(screen).toMatch(/<View style=\{\{[^}]*paddingTop: insets\.top \+ WEB_TAB_BAR \}\}>\s*<ScrollView/);
    // the browser preview's top tab bar only; 0 on an iPhone
    expect(screen).toContain('const WEB_TAB_BAR = Platform.OS === "web" ? 72 : 0;');
    expect(screen).not.toMatch(/contentContainerStyle=\{\[\{ paddingTop: insets\.top/);
    expect(screen).toMatch(/paddingBottom: insets\.bottom \+ bottom/);
    expect(tabs.length).toBeGreaterThanOrEqual(3);
    for (const f of tabs) {
      expect(code(f), rel(f)).toContain("<Screen");
      expect(code(f), rel(f)).not.toContain("useSafeAreaInsets");
    }
  });
  it("starts its headline right under the status bar", () => {
    for (const f of tabs) {
      expect(code(f), rel(f)).toContain("paddingTop: PAGE_TOP");
      // no page pushes its top down by a number of its own
      for (const m of code(f).matchAll(/paddingTop: (\d+)/g)) expect(Number(m[1]), rel(f)).toBeLessThanOrEqual(24);
    }
    const top = Number(read(path.join(root, "src/Screen.tsx")).match(/PAGE_TOP = (\d+)/)?.[1]);
    expect(top).toBeLessThanOrEqual(12);
  });
});

// Build 7 on his phone (Nov 24 2026): a badge was a grey tile with its line
// cut short ("doesn't look like an achievement"), and the Week tab was five
// equal cards ("I don't think that screen is super addicting").
describe("what was earned, and the week's path", () => {
  // what was earned is ONE component, on both You tabs (src/YouEarned.tsx)
  const you = code(path.join(root, "src/YouEarned.tsx"));
  const week = code(path.join(root, "app/(tabs)/week.tsx"));
  it("a badge is a gold medal with its whole line, never cut short", () => {
    const badges = you.slice(you.indexOf("y.achievements.map"), you.indexOf("</>", you.indexOf("y.achievements.map")));
    expect(badges).toContain("<Medal");
    expect(badges).toContain("achievementMark(a.title)");
    expect(badges).not.toContain("numberOfLines");
    expect(badges).not.toContain("<Card");
  });
  it("the week has ONE big card, the session it is waiting on, worked out in one place", () => {
    expect(week).toContain("weekRows(w)");
    expect(week.match(/<NextCard\b/g)?.length).toBe(1);
    expect(week).toContain('state === "next"');
    // the rules are not re-derived on the screen
    expect(week).not.toMatch(/s\.n === w\.current/);
  });
  it("Start is a bone button with black words: gold is never a button", () => {
    const start = week.slice(week.indexOf("  start: {"), week.indexOf("}", week.indexOf("  start: {")));
    expect(start).toContain("backgroundColor: color.bone");
    expect(start).not.toMatch(/gold/);
  });
});

// The weekly check-in opens as a sheet. Lifting the whole page out of the
// keyboard's way measures from the top of the screen, and in a sheet it left
// the last box under the keyboard: a player typing into a box they could not
// see (simulator run, Nov 24 2026).
describe("the box being typed in", () => {
  const form = read(path.join(root, "src/FormScreen.tsx"));
  it("is brought above the keyboard by the scroll view itself", () => {
    expect(code(path.join(root, "src/FormScreen.tsx"))).toContain("automaticallyAdjustKeyboardInsets={!footer}");
    // the lift is used only where a footer rides on the keyboard
    expect(form).toMatch(/behavior=\{Platform\.OS === "ios" && footer \? "padding" : undefined\}/);
    expect(form).toContain("if (!header && !footer) return page;");
  });
  it("is labelled, so it can be found by name (screen readers, and the tapped pass)", () => {
    const field = code(path.join(root, "src/LabeledField.tsx"));
    expect(field).toMatch(/<TextInput[^>]*accessibilityLabel=\{label\}/);
    expect(code(path.join(root, "app/checkin.tsx"))).toMatch(/<LabeledField\b/);
  });
});

// Build 7 on his phone: a tab scrolled up and ran through the clock. The
// tabs were fixed in Screen.tsx; the simulator (Nov 24 2026) then showed
// the same thing on a pushed page, a club scrolled into the time. The rule
// is one rule: the status bar's room is never inside anything that scrolls.
describe("the room for the status bar", () => {
  it("is never part of what scrolls, on any screen", () => {
    for (const f of sources) {
      expect(code(f), rel(f)).not.toMatch(/content(Container)?Style=\{[^=]*?insets\.top/);
    }
  });
  it("is left on the black frame around the scroll view, by the two shared pieces", () => {
    const screen = code(path.join(root, "src/Screen.tsx"));
    expect(screen).toContain("export function useBelowClock()");
    expect(screen).toContain("return { marginTop: insets.top };");
    const form = code(path.join(root, "src/FormScreen.tsx"));
    expect(form).toContain("marginTop: safeTop && !header ? insets.top : 0");
    // the pushed pages that scroll on their own
    for (const f of ["app/club/[id]/index.tsx", "app/club/[id]/near.tsx", "app/settings.tsx"]) {
      // (a club's page scrolls on Reanimated's own scroll view, Nov 29
      // 2026, so its picture can follow the page)
      expect(code(path.join(root, f)), f).toMatch(/<(?:Animated\.)?ScrollView\s+style=\{\[[^\]]*belowClock\]\}/);
    }
    // pick, load, start: every step sits in one frame below the clock
    expect(code(path.join(root, "app/offer.tsx"))).toContain("<View style={[{ flex: 1 }, belowClock]} ");
    // a form with no fixed header of its own asks for the room
    for (const f of sources.filter((x) => /<FormScreen\b/.test(code(x)) && !x.endsWith("FormScreen.tsx"))) {
      for (const tag of code(f).match(/<FormScreen\b[^>]*>/g) ?? []) {
        // a sheet (the check-in, the post) and a form with a header do not sit under the clock
        if (/header=|^<FormScreen>$/.test(tag) || /app\/(checkin|post)\.tsx$/.test(f)) continue;
        expect(tag, rel(f)).toMatch(/\bsafeTop\b/);
      }
    }
  });
});

// A course scrolled past its picture (simulator, Nov 24 2026): the floating
// back arrow sat on top of a drill's name and the photo ran under the clock.
describe("a course scrolled past its top", () => {
  const course = code(path.join(root, "app/course/[slug].tsx"));
  it("gets a solid bar with the course's name, and the back button sits on it", () => {
    expect(course).toContain("onPastTop={setBarred}");
    expect(course).toMatch(/\{barred \? \(\s*<View style=\{\[styles\.bar, \{ height: insets\.top \+ BAR, paddingTop: insets\.top \}\]\}/);
    expect(course).toContain("{found.data.name}");
    expect(course).toMatch(/bar: \{[^}]*backgroundColor: color\.black/);
    // told only when it changes, not on every frame of a scroll
    expect(course).toContain("if (now !== past.current) {");
  });
});

// Join free, "How do we reach you?" (simulator, Nov 24 2026): with the
// keyboard up for the email, the phone box sat behind the Next button that
// rides on the keyboard, and a tap aimed at it pressed Next.
describe("a box behind the button that rides on the keyboard", () => {
  const form = code(path.join(root, "src/FormScreen.tsx"));
  it("the box being typed in is scrolled to the top of a page with a footer", () => {
    expect(form).toContain("TextInput.State.currentlyFocusedInput()");
    expect(form).toContain('Keyboard.addListener("keyboardDidShow", reveal)');
    expect(form).toMatch(/view\.scrollTo\(\{ y: Math\.max\(0, y\), animated: true \}\)/);
    expect(form).toContain("<RevealContext.Provider value={onBoxFocus}>");
    // only where a footer rides on the keyboard
    expect(form).toContain("if (!hasFooter) return;");
  });
  it("every named box tells the page when it takes the cursor", () => {
    const field = code(path.join(root, "src/LabeledField.tsx"));
    expect(field).toContain("const reveal = useRevealOnFocus();");
    expect(field).toMatch(/onFocus=\{\(e\) => \{\s*reveal\(\);/);
    // the quiz's typed boxes, in the quiz and when an answer is changed later
    expect(code(path.join(root, "src/QuizAnswer.tsx"))).toContain("onFocus={reveal}");
  });
  it("the keyboard's Next key moves to the next box on Join free", () => {
    const join = code(path.join(root, "app/join/[step].tsx"));
    // the name and the email screens, and kid mode's two (116)
    expect(join.match(/onNext=\{\(\) => second\.current\?\.focus\(\)\}/g)?.length).toBe(4);
    expect(join.match(/inputRef=\{second\}/g)?.length).toBe(4);
    expect(join).toContain("onNext={() => third.current?.focus()}");
    expect(join).toContain('returnKeyType={onNext ? "next" : undefined}');
  });
});

// Join free, the last screen (simulator, Nov 24 2026): eight points to read,
// and the second tick box sat below the fold, so "Create my account" was in
// reach while a box it needs was not on the screen.
describe("the two boxes on the last Join free screen", () => {
  it("stay with the button: the points scroll, the boxes never leave the screen", () => {
    const join = code(path.join(root, "app/join/[step].tsx"));
    const footer = join.slice(join.indexOf("footer={"), join.indexOf("<Animated.View"));
    expect(footer).toContain("label={FREE_AGE_STATEMENT}");
    expect(footer).toContain("label={TERMS_STATEMENT}");
    expect(footer.indexOf("label={TERMS_STATEMENT}")).toBeLessThan(footer.indexOf('"Create my account"'));
    // and they are written once, not also in the page
    expect(join.match(/label=\{TERMS_STATEMENT\}/g)?.length).toBe(1);
  });
});

// A name written above a box. The simulator's tapping pass (Nov 24 2026)
// tapped the words "First name" on the Join free screen, nothing happened,
// and the name was never typed: a player who aims at the words gets a dead
// tap. One shared piece holds the two rules, and every screen that writes a
// name above a box uses it.
describe("a name above a text box", () => {
  const field = code(path.join(root, "src/LabeledField.tsx"));
  it("a tap on the name puts the cursor in the box", () => {
    expect(field).toContain("onPress={() => box.current?.focus()}");
    expect(field).toMatch(/<TextInput\s+ref=\{box\}/);
  });
  it("the name and the box are one thing to a screen reader", () => {
    expect(field).toContain("accessible={false}");
    expect(field).toContain("accessibilityElementsHidden");
    expect(field).toContain('importantForAccessibility="no-hide-descendants"');
  });
  it("no screen keeps its own copy: a box named by a label above it is the shared piece", () => {
    const screens = files(path.join(root, "app")).concat(files(path.join(root, "src"))).filter((f) => /\.tsx$/.test(f) && !f.endsWith("LabeledField.tsx"));
    for (const f of screens) {
      // a box that takes its name from a `label` prop is a labelled box
      expect(code(f), rel(f)).not.toMatch(/<TextInput[^>]*accessibilityLabel=\{label\}/);
    }
    expect(code(path.join(root, "app/join/[step].tsx"))).toMatch(/<LabeledField\b/);
  });
});

// The first screen the app opens on used to be Home itself. Filmed in the
// simulator (Nov 24 2026): a new member saw the Home tabs for half a second
// before "You're in", and with no connection and nothing saved the app sat
// on an empty Home with no word of why.
describe("the first screen", () => {
  const tabs = code(path.join(root, "app/(tabs)/_layout.tsx"));
  const layout = code(path.join(root, "app/_layout.tsx"));
  const holding = code(path.join(root, "src/Holding.tsx"));
  it("is the tabs only for someone who belongs in the app", () => {
    expect(tabs).toMatch(/const area = ready \? areaFor\(signedIn, me\.data\?\.state, me\.data\?\.profileSetup\) : null;/);
    expect(tabs.indexOf('if (area !== "app")')).toBeGreaterThan(-1);
    expect(tabs.indexOf('if (area !== "app")')).toBeLessThan(tabs.indexOf("<NativeTabs"));
    expect(tabs).toContain("<Holding");
  });
  it("says so when it cannot be read, with a way to try again and a way out", () => {
    expect(tabs).toMatch(/failed = ready && signedIn && !me\.data && \(me\.isError \|\| me\.isPaused\)/);
    expect(holding).toContain("{OFFLINE_MESSAGE}");
    expect(holding).toContain('label="Try again"');
    expect(holding).toContain('label="Sign out"');
    expect(holding).toContain("if (!failed) return <View style={styles.fill} />;");
  });
  it("comes out from under the launch screen only once it is the right one, and never waits forever", () => {
    // one place hides the launch screen: when the gate has settled, or the clock runs out
    expect(layout.match(/SplashScreen\.hideAsync\(/g)?.length).toBe(2);
    expect(layout).toMatch(/const settled = unreadable \|\| \(area !== null && inArea\(area, segments, train, kid\)\);/);
    expect(layout).toMatch(/setTimeout\(\(\) => void SplashScreen\.hideAsync\(\)[^;]*LAUNCH_SCREEN_MAX_MS\)/);
    const max = Number(layout.match(/LAUNCH_SCREEN_MAX_MS = (\d+)/)?.[1]);
    expect(max).toBeGreaterThanOrEqual(2000);
    expect(max).toBeLessThanOrEqual(6000);
    // a font that will not load does not hold the app on the launch screen
    expect(layout).toContain("if (!fontsLoaded && !fontsFailed)");
  });
});

// Filmed in the simulator (Nov 24 2026): on "You're in", the mark, the gold
// line and the headline went blank on the display the frame the member card
// started to rise, and stayed blank. The card was the one view in the app
// with a 3D tilt and a shadow (a black one, on a black screen).
describe("nothing in the app is tilted in 3D or casts a shadow", () => {
  it("so no view can blank its neighbours while it moves", () => {
    for (const f of sources) {
      expect(code(f), rel(f)).not.toMatch(/perspective|rotateX|rotateY|shadowColor|shadowOpacity|shadowRadius|shadowOffset/);
    }
  });
  it("the member card still rises: up, a touch larger, fading in", () => {
    const card = code(path.join(root, "src/MemberCard.tsx"));
    expect(card).toContain("translateY: (1 - up.value) * 60");
    expect(card).toContain("scale: 0.96 + 0.04 * up.value");
    expect(card).toContain("opacity: up.value");
  });
});

// Nov 24 2026, the owner on the offer: "Drills like these" did not work,
// it was showing them the exact drills. The stills are a taste, shown
// locked; the drills' names never reach a free player's phone.
describe("the offer's drills", () => {
  const site = path.resolve(root, "..");
  it("are locked stills with no names, on the screen and in what the server sends", () => {
    const offer = read(path.join(site, "lib/elite/offer.ts"));
    expect(offer).toContain('OFFER_DRILLS_LABEL = "Inside your first week"');
    expect(offer).not.toMatch(/OFFER_DRILLS_LABEL = "Drills like these"/);
    const contract = read(path.join(site, "lib/elite/app-contract.ts"));
    expect(contract).toContain("drills: { poster: string }[];");
    const server = read(path.join(site, "lib/elite/free-app-server.ts"));
    const sent = server.slice(server.indexOf("drills: preview.drills.flatMap"), server.indexOf("gets: [...OFFER_GETS]"));
    expect(sent).toContain("[{ poster:");
    expect(sent).not.toMatch(/title/);
    // (the screen itself is builds 12 to 32; build 33 is pick, load, start)
  });
});

describe("the sign-in screen", () => {
  const src = read(path.join(root, "app/sign-in.tsx"));
  it("says whose app it is", () => {
    expect(src).toMatch(/Strive <Text[^>]*>Soccer<\/Text>/);
    expect(src).toContain("Sign in to your Strive Soccer account");
  });
  it("Next on the email moves to the password", () => {
    expect(src).toContain("passwordField.current?.focus()");
  });
});

// The Courses tab (Nov 24 2026). A course can hold seventeen drills, and a
// video player for each at once is a phone out of memory: one clip is live
// at a time. An account that is not a member is sent the shelf locked, and
// a locked card goes to the offer without asking the server for a course.
describe("the Courses tab", () => {
  const shelf = code(path.join(root, "src/CoursesList.tsx"));
  const course = code(path.join(root, "app/course/[slug].tsx"));
  const view = code(path.join(root, "src/course-view.ts"));

  it("is a tab, and a course is a screen of the app", () => {
    expect(code(path.join(root, "src/tabs.ts"))).toMatch(/key: "courses", route: "courses"/);
    expect(code(path.join(root, "app/(tabs)/courses.tsx"))).toContain("<CoursesList />");
    expect(code(path.join(root, "app/_layout.tsx"))).toContain('<Stack.Screen name="course/[slug]" />');
    expect(code(path.join(root, "src/navigation.ts"))).toMatch(/APP_ROUTES = new Set\(\[[^\]]*"course"/);
  });

  it("a locked card opens the offer and never reads a course", () => {
    expect(shelf).toContain('c.locked ? "/offer" : `/course/${c.slug}`');
    expect(shelf).not.toMatch(/useCourse\b|appCoursePath|prefetch/);
    // one course is asked for only from inside the member app
    const hooks = read(path.join(root, "src/api/queries.ts"));
    expect(hooks.slice(hooks.indexOf("export function useCourse("))).toMatch(/enabled: inApp && Boolean\(slug\)/);
  });

  it("plays one clip at a time, by the phone's own setting", () => {
    // the player is mounted for the live clip only; every other tile is a still
    expect(course.match(/<DrillVideo\b/g)?.length).toBe(1);
    expect(course).toMatch(/\{live \? \(\s*<DrillVideo src=\{step\.video\} poster=\{step\.poster\} autoplay \/>/);
    expect(course).toContain("liveClip({ autoplay: prefs.autoplay, picked, inView })");
    expect(view).toContain("return i.autoplay ? i.inView[0] ?? null : null;");
  });

  it("opens a lesson's download in the sheet over the app, https only", () => {
    expect(course).toContain("openLink(download)");
    expect(course).not.toMatch(/Linking\.openURL/);
    const links = code(path.join(root, "src/links.ts"));
    expect(links).toMatch(/export function openLink\(url: string\)[^}]*if \(!isHttps\(url\)\) return Promise\.resolve\(\);/);
    expect(links).toContain("PAGE_SHEET");
  });

  it("is a library: nothing is ticked, counted or tracked", () => {
    for (const src of [shelf, course, view]) {
      expect(src).not.toMatch(/completed|\bprogress|\bpercent|streak|useMutation|<Ring\b|<Disc\b/i);
    }
  });
});

// The free app (Nov 24 2026): a free account lives in the app, in its own
// tabs. The rules below are the owner's, each held to the files.
describe("the free app", () => {
  const free = files(path.join(root, "app/(free)"));
  const pages = free.filter((f) => !f.endsWith("_layout.tsx"));
  const layout = code(path.join(root, "app/(free)/_layout.tsx"));
  const names = (f: string) => path.basename(f).replace(/\.tsx$/, "");

  // Dec 1 2026: five tabs for everyone; a free player's Train is covered
  // by Strive Elite, and Strive Elite opens it (lib/elite/one-app.ts).
  it("has five tabs, Train, Friends, Week, Clubs, You, the same for a free player and a Pro member", () => {
    expect(pages.map(names).sort()).toEqual(["clubs", "friends", "me", "my-week", "train"]);
    const tabs = code(path.join(root, "src/tabs.ts"));
    for (const p of pages) expect(tabs, names(p)).toContain(`route: "${names(p)}"`);
    // which of them a person sees is the shared rule's, never this app's
    expect(tabs).toContain("oneAppTabs(train, org)");
    expect(layout).toContain("oneAppTabBar(train, org)");
    // a tab they do not have is hidden, and the bar is built again when
    // Train arrives or goes
    // kid mode (116): a kid's bar is its own, built again the same way
    expect(layout).toMatch(/<NativeTabs key=\{`\$\{kid \? "kid" : "all"\}-\$\{train \? "pro" : "free"\}-\$\{org \?\? "crews"\}`\}/);
    expect(layout).toContain("kid ? kidTabBar() : oneAppTabBar(train, org)");
    expect(layout).toMatch(/name=\{ONE_APP_SCREENS\[k\]\.route\} hidden/);
    expect(code(path.join(root, "app/_layout.tsx"))).toContain('<Stack.Screen name="(free)"');
  });

  it("draws its tabs only for an account that belongs in it", () => {
    expect(layout.indexOf('if (area !== "free")')).toBeGreaterThan(-1);
    expect(layout.indexOf('if (area !== "free")')).toBeLessThan(layout.indexOf("<NativeTabs"));
    expect(layout).toContain("<Holding");
    expect(layout).toMatch(/<NativeTabs\.Trigger[^>]*disableAutomaticContentInsets/);
  });

  it("every tab's page leaves its room in the one place, like a member's", () => {
    for (const f of pages.map(pageOf)) {
      expect(code(f), rel(f)).toContain("<Screen");
      expect(code(f), rel(f)).not.toContain("useSafeAreaInsets");
      expect(code(f), rel(f)).toContain("paddingTop: PAGE_TOP");
    }
  });

  it("Train is the member's own Home with the Courses shelf under the week, and a free player has no Courses tab", () => {
    expect(code(path.join(root, "app/(free)/train.tsx"))).toContain("if (hasTrain(me.data?.state)) return <HomeScreen train />;");
    // kid mode (116): a kid's Train is its own, never the cover
    expect(code(path.join(root, "app/(free)/train.tsx"))).toContain("return me.data?.kid === true ? <KidTrain /> : <TrainCover />;");
    const home = code(path.join(root, "src/HomeScreen.tsx"));
    expect(home).toMatch(/\{train \? \([\s\S]{0,600}<CoursesList \/>/);
    // the truth about saving is said on Train (the member app says it on Week)
    expect(home).toContain("REFUSED_LINE : UNSENT_LINE");
    expect(files(path.join(root, "app/(free)")).map(names)).not.toContain("courses");
  });

  it("Strive Elite adds to the You tab and the finish screen, and takes nothing off", () => {
    const me = code(path.join(root, "app/(free)/me.tsx"));
    expect(me).toContain("{train && member ? <YouEarned y={member} /> : null}");
    // the free numbers, the invite row and Settings are there for everyone
    expect(me).toContain("y.weekMinutes");
    expect(me).toContain("label={SEND_LINK_ROW}");
    const session = code(path.join(root, "app/session/[n].tsx"));
    expect(session).toMatch(/hasTrain\(me\.data\?\.state\) && finish\.added >= 1/);
    expect(session).toContain("/post?session=${week.week}-${session.n}");
    // one quiet row under the main button, never a second big button
    expect(session.match(/POST_SESSION_ROW\}/g)?.length).toBe(2);
  });

  // "Not too much CTAs": one prompt in the whole free app, the cover on
  // Train (Dec 1 2026: "the training tab should be covered with strive pro").
  it("has ONE upgrade prompt, the cover on the Train tab, and none anywhere else", () => {
    const users = sources.filter((f) => /<TrainCover\b/.test(code(f))).map(rel);
    expect(users).toEqual(["app/(free)/train.tsx"]);
    expect(sources.filter((f) => /UpgradeCard/.test(code(f))).map(rel)).toEqual([]);
    // the only ways to the offer: a locked course and the end of a free
    // quiz, and the Train lock's button (pick, load, start, Jan 2 2027)
    const toOffer = sources.filter((f) => /["`]\/offer["`]/.test(code(f))).map(rel).sort();
    expect(toOffer).toEqual(["app/onboarding/[step].tsx", "src/CoursesList.tsx", "src/TrainCover.tsx"]);
    const quiz = code(path.join(root, "app/onboarding/[step].tsx"));
    expect(quiz).toMatch(/if \(quizWasLater\([^\n]+\{\s*void refreshFree\(\);[^\n]*\s*if \(router\.canDismiss\(\)\) router\.dismissAll\(\);\s*router\.replace\("\/offer"\);/);
    expect(code(path.join(root, "src/TrainCover.tsx"))).toContain('onPress={() => router.push("/offer")}');
    // nothing on Friends, on Week, on You, in the tour, or after a post
    for (const f of ["app/(free)/friends.tsx", "app/(free)/my-week.tsx", "app/(free)/me.tsx", "app/post.tsx", "src/FeedCards.tsx", "src/FreeTour.tsx"]) {
      expect(code(path.join(root, f)), f).not.toMatch(/upgrade|Strive Elite|\/offer|a month|membership/i);
    }
  });

  it("the Strive Elite video plays on the Train cover, right over the button", () => {
    const cover = code(path.join(root, "src/TrainCover.tsx"));
    expect(cover).toMatch(/<EliteVideo \/>\s*\{join\}/);
    const video = code(path.join(root, "src/EliteVideo.tsx"));
    expect(video).toContain("/pro/vsl-app.mp4");
    for (const f of ["vsl-app.mp4", "vsl-poster.jpg"]) expect(existsSync(path.join(root, "../public/pro", f)), f).toBe(true);
    // quiet until a tap, and never playing behind another tab
    expect(video).toMatch(/p\.muted = true/);
    expect(video).toMatch(/inView\.current = false;\s*player\.pause\(\)/);
  });

  it("the cover is a page on its own tab: what it says is the one shared rule", () => {
    const card = code(path.join(root, "src/TrainCover.tsx"));
    expect(card).toContain('from "@shared/upgrade-card"');
    expect(card).toContain("trainCover({ member: false, area: up.area, sessions: up.sessions, price: up.price ?? null })");
    expect(card).not.toMatch(/<Modal\b|Alert\.alert|presentation/);
    // the price is never written on the phone: the offer's words are the
    // server's (the example data stands in for the server, and says so)
    for (const f of sources.filter((x) => rel(x) !== "src/api/fixtures.ts")) {
      expect(code(f), rel(f)).not.toMatch(/\$29|\$49|\$\s?\d+ a month/);
    }
  });

  it("a post can be reported and its poster blocked, from the post itself", () => {
    const cards = code(path.join(root, "src/FeedCards.tsx"));
    expect(cards).toContain('"Report this post"');
    expect(cards).toContain("`Block ${card.first}`");
    expect(cards).toContain("reportPost(card.id, reason.id)");
    expect(cards).toContain("blockPlayer(card.ownerId)");
    expect(cards).toContain("REPORT_REASONS");
    // a locked post shows nothing of the post: it is given no photo to draw
    const locked = cards.slice(cards.indexOf("export function LockedPost"), cards.indexOf("export function OpenPost"));
    expect(locked).not.toMatch(/photoUrl|caption/);
  });

  it("asks for notifications once, after a post, with the reason", () => {
    const post = code(path.join(root, "app/post.tsx"));
    // after a post that went up (the clock's, or a session's photo): never
    // after training added without the clock, which posts nothing
    expect(post.match(/prefs\.pushAsked \? toFeed\(\) : setAsking\(true\)/g)?.length).toBe(2);
    const typedAdd = post.slice(post.indexOf("async function addTyped()"), post.indexOf("if (asking)"));
    expect(typedAdd).not.toContain("pushAsked");
    // the ask itself is one shared screen, on the post screen once the post
    // is up and its moment has played (the reward first, the question
    // after); whatever the answer, the Friends feed opens after it
    const ask = code(path.join(root, "src/AskNotifications.tsx"));
    expect(ask).toContain("Know the moment your friends post?");
    expect(ask).toContain("turnOnNotifications()");
    expect(post.match(/<AskNotifications onDone=\{toFeed\} \/>/g)?.length).toBe(2);
    expect(code(path.join(root, "app/card.tsx"))).not.toContain("AskNotifications");
    // and never from the tabs themselves
    for (const f of pages) expect(code(f), rel(f)).not.toMatch(/turnOnNotifications|requestPermissionsAsync/);
  });

  it("never counts what was missed", () => {
    for (const f of [...free, path.join(root, "app/post.tsx"), path.join(root, "src/FeedCards.tsx"), path.join(root, "src/TrainCover.tsx"), path.join(root, "src/FreeTour.tsx")]) {
      expect(code(f), rel(f)).not.toMatch(/streak|missed|behind|\bpercent\b/i);
    }
  });
});

// Clubs in the iPhone app (Nov 24 2026): the Clubs tab, the club's page and
// the screens off it. What holds here is what a reader of the screens
// cannot see: that no rule or sentence was copied onto the phone, that
// nothing sells, that a locked photo is never drawn, and that the example
// clubs are made up.
describe("clubs", () => {
  const clubFiles = sources.filter((f) =>
    /^(app\/club\/|app\/\(free\)\/clubs\.tsx$|src\/(Crest|MatchupCard|PlanCards|play-terms|sheet|ClubMotion|ClubParts|club-view)\.tsx?$|src\/api\/clubs\.ts$)/.test(rel(f))
  );
  const at = (f: string) => code(path.join(root, f));

  it("is a tab, a club's page, and the screens off it", () => {
    expect(clubFiles.map(rel).sort()).toEqual([
      "app/(free)/clubs.tsx",
      // the coach view (102), for a club's coaches
      // the crew chat (121): the whole stream, the box on the keyboard
      "app/club/[id]/chat.tsx",
      "app/club/[id]/coach.tsx",
      "app/club/[id]/edit.tsx",
      "app/club/[id]/index.tsx",
      // crew invites (120): the inviter's screen, and the invited friend's
      "app/club/[id]/invite.tsx",
      "app/club/[id]/manage.tsx",
      "app/club/[id]/near.tsx",
      "app/club/[id]/plan.tsx",
      "app/club/drills.tsx",
      "app/club/how.tsx",
      "app/club/invited/[id].tsx",
      "app/club/join.tsx",
      // clubs and teams (103): the director's club, the coach's team, and the pinned message
      "app/club/org-start.tsx",
      "app/club/org/[id].tsx",
      "app/club/pin/[id].tsx",
      // the weekly club race (114): how it works, and the Top 10 clubs
      "app/club/race-how.tsx",
      "app/club/start.tsx",
      "app/club/team-drills/[id].tsx",
      "app/club/team-start.tsx",
      "app/club/team/[id].tsx",
      "app/club/top.tsx",
      "src/ClubMotion.tsx",
      "src/ClubParts.tsx",
      "src/Crest.tsx",
      "src/MatchupCard.tsx",
      "src/PlanCards.tsx",
      "src/api/clubs.ts",
      "src/club-view.ts",
      "src/play-terms.ts",
      "src/sheet.ts",
    ]);
    const layout = at("app/_layout.tsx");
    for (const name of ["club/[id]/index", "club/[id]/manage", "club/[id]/plan", "club/[id]/near", "club/[id]/coach", "club/start", "club/join", "club/how", "club/org-start", "club/team-start", "club/org/[id]", "club/team/[id]", "club/pin/[id]", "club/race-how", "club/top"]) {
      expect(layout, name).toContain(`<Stack.Screen name="${name}"`);
    }
    // only a free account is ever let onto them
    expect(at("src/navigation.ts")).toMatch(/FREE_ROUTES = new Set\(\[[^\]]*"club"/);
  });

  it("sells nothing: the one upgrade prompt stays on Train", () => {
    for (const f of clubFiles) {
      expect(code(f), rel(f)).not.toMatch(/upgrade|Strive Elite|\/offer|a month|membership|\bPro\b|unlock/i);
    }
  });

  it("never counts what was missed, and has no streaks", () => {
    for (const f of clubFiles) expect(code(f), rel(f)).not.toMatch(/streak|missed|behind|\bpercent\b|has not trained|did not train/i);
  });

  it("the matchup's words are the one shared file's, never written on the phone", () => {
    const card = at("src/MatchupCard.tsx");
    expect(card).toContain('from "@shared/club-matchup-words"');
    expect(card).toContain("{matchupTitle(matchup.state)}");
    expect(card).toContain("{matchup.line}");
    expect(card).toContain("MATCHUP_PER_PLAYER");
    expect(card).toContain('router.push("/club/how")');
    const how = at("app/club/how.tsx");
    expect(how).toContain("MATCHUP_HOW_LINES.map");
    expect(how).toContain("{MATCHUP_HOW_TITLE}");
    // no sentence about the matchup anywhere else on the phone
    for (const f of clubFiles.filter((x) => !/fixtures/.test(rel(x)))) {
      expect(code(f), rel(f)).not.toMatch(/won the week|per player\.|gets matched|Weeks won/);
    }
    // the record lines and the card line are the server's
    const page = at("app/club/[id]/index.tsx");
    // (Nov 24 2026: the page shows each record as the two numbers a player
    // says, "4-1", read from the server's own line; the plain sentence is
    // what a screen reader says)
    expect(page).toContain("says={c.recordLine}");
    expect(page).toContain("says={c.matchup!.recordLine}");
    expect(page).toContain("recordShort(c?.matchup?.recordLine)");
    // the crew home (121) says the race in the server's one line
    expect(code(path.join(root, "src/CrewHome.tsx"))).toContain("{h.raceLine}");
  });

  it("the two acceptance sheets are the website's words, recorded by the server", () => {
    const terms = at("src/play-terms.ts");
    expect(terms).toContain('from "@shared/club-teams"');
    for (const w of ["ORGANIZER_SHEET_TITLE", "ORGANIZER_SHEET_LINE", "PLAYER_SHEET_TITLE", "PLAYER_SHEET_LINE"]) expect(terms, w).toContain(w);
    expect(terms).toContain("acceptPlayTerms(kind)");
    // the server says when one is owed; the phone remembers nothing
    expect(terms).toContain("if (first.ok || !first.needs) return first;");
    expect(terms).not.toMatch(/AsyncStorage|SecureStore|prefs/);
    // every way to organize or to be in goes through it
    expect(at("src/PlanCards.tsx")).toContain("withPlayTerms(() => setImIn(card.id, !imIn))");
    expect(at("app/club/start.tsx")).toContain("withPlayTerms(");
    expect(at("app/club/[id]/plan.tsx")).toContain("withPlayTerms(");
    expect(at("app/club/[id]/manage.tsx")).toContain("withPlayTerms(() => answerGame(g.id, true))");
  });

  it("a session or game says which club organized it, never Strive", () => {
    const cards = at("src/PlanCards.tsx");
    expect(cards).toContain("{organizedBy(card.organizer.name)}");
    expect(cards).toContain('from "@shared/club-teams"');
    for (const f of clubFiles) expect(code(f), rel(f)).not.toMatch(/Organized by Strive|by Strive Elite/);
  });

  it("a locked photo is given no photo of the post to draw", () => {
    const page = at("app/club/[id]/index.tsx");
    const tile = page.slice(page.indexOf("function Tile("), page.indexOf("const styles"));
    const locked = tile.slice(tile.indexOf('tile.state === "locked"'), tile.indexOf("return (", tile.indexOf("</Press>")));
    expect(locked).toContain("<Avatar uri={tile.photo}");
    expect(locked).not.toMatch(/photoUrl|<Image\b/);
    // and the type itself carries none (lib/elite/app-contract.ts)
    const contract = read(path.resolve(root, "../lib/elite/app-contract.ts"));
    const type = contract.slice(contract.indexOf("export type AppClubTile"), contract.indexOf("export type AppClubRequest"));
    expect(type).toMatch(/state: "locked";[^}]*\}/);
    expect(type.slice(type.indexOf('state: "locked"')).split("}")[0]).not.toContain("photoUrl");
  });

  it("every member is drawn with their photo, and a crest is never a real logo", () => {
    const page = at("app/club/[id]/index.tsx");
    expect(page).toMatch(/<MyAvatar uri=\{m\.photo\}/);
    expect(page).toMatch(/<Avatar uri=\{m\.photo\}/);
    // the crew home (121): every member's face, with their photo
    const home = code(path.join(root, "src/CrewHome.tsx"));
    expect(home).toMatch(/<Avatar uri=\{p\.photo\}/);
    expect(home).toMatch(/<MyAvatar uri=\{p\.photo\}/);
    const crest = at("src/Crest.tsx");
    expect(crest).toContain('from "@shared/tracker"');
    expect(crest).toContain("crestOf(club)");
    // the drawn shield never loads a picture; the only picture a crest shows
    // is the club's own photo its captain set (Dec 5 2026), passed in
    const shield = crest.slice(crest.indexOf("function Shield("), crest.indexOf("export function CrestGlow"));
    expect(shield).not.toMatch(/<Image\b|uri:/);
    expect(crest).toContain("photo ? <ClubPhotoCircle uri={photo} size={size} /> : <Shield club={club} size={size} />");
    // two crests on one screen never share a colour by accident
    expect(crest).toContain("crest-${crestIndex(club.id)}");
  });

  it("joining asks, by a code typed or a whole link pasted, read by the one shared rule", () => {
    const join = at("app/club/join.tsx");
    expect(join).toContain('from "@shared/club-app"');
    expect(join).toContain("clubCodeFrom(code)");
    expect(join).toContain("CLUB_CODE_MESSAGE");
    expect(join).toContain("{done.line}");
    expect(join).toMatch(/<FormScreen\b/);
    // sharing sends the link and the code, in the server's words
    expect(at("app/club/[id]/index.tsx")).toContain("Share.share({ message: c.share!.text })");
  });

  it("a captain's tools sit behind one row, and a member is shown none of them", () => {
    const page = at("app/club/[id]/index.tsx");
    expect(page.match(/label="Manage"/g)?.length).toBe(1);
    // (Nov 29 2026: Invite to the crew is a button high on the page, as in
    // the walkthrough film, so Manage is the only row left at the bottom)
    expect(page).toMatch(/\{c\.captain \? \(\s*<Card style=\{styles\.rows\}>\s*<SettingRow label="Manage"/);
    // nothing planned: the captain is offered to plan, everyone else nothing
    expect(page).toContain(") : c.captain && !c.ended ? (");
    // a game is only ever sent to a club from the list of clubs near you
    const near = at("app/club/[id]/near.tsx");
    expect(near).toContain("plan?vs=");
    expect(at("app/club/[id]/plan.tsx")).toMatch(/<FormScreen\b/);
    expect(at("app/club/[id]/manage.tsx")).toMatch(/<FormScreen\b/);
    expect(at("app/club/start.tsx")).toMatch(/<FormScreen\b/);
  });

  it("the tab leaves its room in the one place and asks for nothing", () => {
    const tab = at("app/(free)/clubs.tsx");
    expect(tab).toContain("<Screen");
    expect(tab).toContain("paddingTop: PAGE_TOP");
    for (const f of clubFiles) expect(code(f), rel(f)).not.toMatch(/turnOnNotifications|requestPermissionsAsync/);
  });

  it("a tapped club notification opens that club, and only for a free account", () => {
    const nav = at("src/navigation.ts");
    expect(nav).toContain("export function pushRoute(");
    expect(at("app/_layout.tsx")).toContain("pushRoute(where.current,");
    // the notification's words say what the notification is for
    expect(at("app/settings.tsx")).toContain("or your crew plans a session or a game. Nothing else.");
  });

  it("the example clubs are made up, and every picture is a drill still", () => {
    const fx = read(path.join(root, "src/api/fixtures-clubs.ts"));
    expect(fx).toContain("const m = (file: string) => `${MEDIA_BASE}/drills/posters/${file}.jpg`;");
    // no other address, and no picture from anywhere but that one helper
    expect(code(path.join(root, "src/api/fixtures-clubs.ts")).match(/https?:\/\/[^"`\s]+/g) ?? []).toEqual([
      "https://thestriveapp.com/join?club=${code}",
      "https://thestriveapp.com",
    ]);
    const posters = readdirSync(path.resolve(root, "../public/drills/posters"));
    const stills = [...fx.matchAll(/m\("([a-z0-9-]+)"\)/g)].map((x) => x[1]).concat([...fx.matchAll(/open\("[a-z-]+", "[A-Za-z]+", "([a-z0-9-]+)"/g)].map((x) => x[1]));
    expect(stills.length).toBeGreaterThan(8);
    for (const s of stills) expect(posters, s).toContain(`${s}.jpg`);
    for (const name of ["Renegados FC", "Sunday Pickup", "Gainesville HS", "Diego R.", "Nico A.", "Jalen T.", "Kai M.", "Marcus B."]) expect(fx, name).toContain(name);
    // the example answers every clubs call the app makes
    const api = at("src/api/clubs.ts");
    expect(api).toContain("APP_API.freeClubs");
    expect(api).toContain("APP_API.freeClubJoin");
    expect(api).toContain("APP_API.freePlans");
    expect(api).toContain("APP_API.freePlayTerms");
    expect(read(path.join(root, "src/api/fixtures.ts"))).toContain("/^(clubs|plans|play-terms)(\\/|$)/.test(at)");
  });
});

// "When it shows the player card it should show the pfp" (Nov 24 2026).
describe("the member card", () => {
  const withCard = sources.filter((f) => rel(f).startsWith("app/") && /<MemberCard\b/.test(code(f)));

  it("is given the photo and the @username wherever it is shown", () => {
    expect(withCard.map(rel).sort()).toEqual(["app/(free)/me.tsx", "app/(tabs)/you.tsx", "app/onboarding/index.tsx"]);
    for (const f of withCard) {
      const src = code(f);
      for (const tag of src.match(/<MemberCard\b[^>]*\/>/g) ?? []) {
        expect(tag, rel(f)).toMatch(/\bphoto=\{photo\}/);
        expect(tag, rel(f)).toMatch(/\busername=\{/);
      }
      expect(src.match(/<MemberCard\b/g)?.length, rel(f)).toBe(src.match(/<MemberCard\b[^>]*\/>/g)?.length);
      expect(src, rel(f)).toContain("const photo = useMyPhoto();");
    }
  });

  it("shows the photo whenever there is one, never the mark in its place", () => {
    const card = code(path.join(root, "src/MemberCard.tsx"));
    expect(card).toMatch(/\{photo \? \(\s*<Image source=\{photo\}/);
  });

  it("the photo is picked before any screen that shows the card", () => {
    const nav = code(path.join(root, "src/navigation.ts"));
    // a new member: before "You're in". A free account: FIRST, before the
    // door's code, the quiz, the offer and the free app (a friend request
    // and a club request carry the photo, and the offer shows their card).
    expect(nav).toMatch(/case "onboarding":\s*return owed \? "profile" : "onboarding";/);
    expect(nav).toMatch(/if \(state\.stage === "web"\) return "gate";\s*if \(owed\) return "profile";\s*if \(state\.stage === "quiz"\) return "free-quiz";\s*return state\.stage === "offer" \? "free-offer" : "free";/);
    // and it is one screen, never a step of the quiz, so nobody is asked twice
    const quiz = code(path.join(root, "app/onboarding/[step].tsx"));
    expect(quiz).not.toMatch(/PhotoStep|UsernameStep/);
    const asks = sources.filter((f) => /<PhotoStep\b/.test(code(f))).map(rel);
    expect(asks).toEqual(["app/profile-setup.tsx"]);
  });

  it("every example account has a photo to show, and none is a real person's", () => {
    const fixtures = read(path.join(root, "src/api/fixtures.ts"));
    expect(fixtures).toMatch(/const ME_PHOTO = m\("\/drills\/posters\/[a-z0-9-]+\.jpg"\);/);
    expect(fixtures).toContain("const photo = l.owed.includes(\"photo\") ? null : ME_PHOTO;");
    // every picture in the example is a drill still from our own site
    for (const m of fixtures.matchAll(/photo(?:Url)?: m\((["`])([^"`]+)\1\)/g)) expect(m[2]).toMatch(/^\/drills\/posters\//);
  });
});

describe("the offer", () => {
  const offer = code(path.join(root, "app/offer.tsx"));
  const pick = code(path.join(root, "src/PickWork.tsx"));
  // Coach Yinka, Jan 2 2027: "pick what to work on, loading your week, then
  // the card", and "Send to a parent" big for anyone under 18.
  it("is pick, the week loading, then start, with no quiz before the card", () => {
    expect(offer).toMatch(/type Step = "pick" \| "loading" \| "start"/);
    expect(offer).not.toContain("/onboarding");
    expect(code(path.join(root, "src/use-start-pro.ts"))).not.toMatch(/needsQuiz|onboarding/);
    // the picks go to the server with Start, and to the parent on the link
    expect(offer.match(/start\(picked\)/g)).toHaveLength(2);
    expect(offer).toContain("parentLinkWith(s.parentLink, picked)");
    // the boxes and their words are the website's own list
    expect(pick).toContain("STORY_SPOTS.map(");
    expect(pick).toContain('from "@shared/pro-story"');
  });
  it("the words and the price are the server's, and under 18 the parent comes first", () => {
    for (const w of ["{s.title}", "{s.line}", "label={s.button}", "{s.terms}"]) expect(offer).toContain(w);
    const minor = offer.slice(offer.indexOf("{parentFirst ? ("), offer.indexOf(") : (", offer.indexOf("{parentFirst ? (")));
    expect(minor.indexOf("label={PARENT_SEND}")).toBeLessThan(minor.indexOf("label={s.button}"));
    expect(offer + pick).not.toMatch(/countdown|left today|guarantee|\d+% off|testimonial/i);
  });
  // Nov 29 2026, his "have it open in safari": the purchase happens outside
  // the app (Apple 3.1.1(a), United States), and coming back checks it.
  it("opens the checkout in Safari, then asks the server what happened when the player comes back", () => {
    // one piece starts Strive Elite for every button (the offer, and "Keep
    // Strive Elite" on Week once a free month ends, Dec 1 2026)
    const startPro = code(path.join(root, "src/use-start-pro.ts"));
    expect(offer).toContain("useStartPro()");
    expect(startPro).toContain("await openInSafari(res.url);");
    expect(startPro).not.toMatch(/openLink\(res\.url\)|WebBrowser/);
    expect(startPro).toMatch(/AppState\.addEventListener\("change"[\s\S]{0,80}"active"[\s\S]{0,40}back\(\)/);
    const back = startPro.slice(startPro.indexOf("const back = async"));
    expect(back.indexOf("await confirmUpgrade()")).toBeLessThan(back.indexOf("await rereadMe()"));
    expect(offer).toContain("{SAFARI_LINE}");
    const links = code(path.join(root, "src/links.ts"));
    expect(links).toMatch(/export function openInSafari\(url: string\)[^}]*if \(!isHttps\(url\)\) return Promise\.resolve\(\);[^}]*Linking\.openURL\(url\)/);
    // Safari is for the purchase only: every other page of ours stays in the sheet
    const users = sources.filter((f) => code(f).includes("openInSafari(")).map(rel);
    // and the club director's "Give every player Strive Elite" / "Manage plan" (the Club Pass, a purchase too)
    expect(users.sort()).toEqual(["src/OrgTab.tsx", "src/links.ts", "src/use-start-pro.ts"]);
  });
});

// The simulator, Nov 24 2026: on the quiz's typed questions ("What team do
// you play for?") the Next button was pinned to the bottom of the screen
// with position absolute, so it sat behind the keyboard and there was
// nothing to tap. A footer rides on the keyboard only when it is laid out
// in the page's own flow.
describe("a button under a typed question rides on the keyboard", () => {
  const withFooter = sources.filter((f) => rel(f).startsWith("app/") && /<FormScreen[\s\S]*?\bfooter=\{/.test(code(f)));
  it("no screen pins its footer with position absolute", () => {
    expect(withFooter.length).toBeGreaterThanOrEqual(2);
    for (const f of withFooter) {
      const src = code(f);
      for (const m of src.matchAll(/\b(cta|foot|footer)\w*: \{([^}]*)\}/g)) {
        expect(m[2], `${rel(f)} ${m[1]}`).not.toMatch(/position: "absolute"/);
      }
    }
    expect(code(path.join(root, "app/onboarding/[step].tsx"))).toMatch(/\bcta: \{ paddingHorizontal/);
  });
});

// Nov 24 2026 (Coach Yinka: "polish the social half to match the training
// loop"): Friends, Week, Clubs and You are held to the standard Train set:
// one picture and one button at the top, numbers a player can read at a
// glance, and never a plain grey box.
describe("the social half is built like the training loop", () => {
  const friends = code(path.join(root, "app/(free)/friends.tsx"));
  const hero = code(path.join(root, "src/TodayHero.tsx"));

  // Nov 30 2026: friends' posts are open whether or not you have posted, so
  // the hero card only shows on an empty feed; otherwise the Start training
  // button sits above the posts.
  it("Friends puts the one button first until today's post is up, and never hides a friend's post", () => {
    // one button to train, at the top, never a quiet second copy in the feed
    expect(friends.match(/<Button label=\{clockLabel\}/g)?.length).toBe(1);
    expect(friends).not.toMatch(/<Button quiet label=\{clockLabel\}/);
    expect(friends).toContain("const clockLabel = useClockButton();");
    expect(friends).toContain("<Button label={clockLabel} onPress={post} />");
    expect(friends).toContain("<TodayHero label={clockLabel} onPost={post} />");
    // every post is kept (nothing hidden); a long feed is only drawn a few at a time
    expect(friends).toContain("const feedCards = cards.slice(0, drawnUpTo);");
    expect(friends).toContain("const drawnUpTo = useGrowing(shown.length);");
    expect(friends).not.toMatch(/heroCard/);
    expect(hero).toContain("<Button label={label} onPress={onPost} />");
    expect(hero.match(/<Button\b/g)?.length).toBe(1);
    expect(hero).not.toMatch(/locked|has not|hasn't|missed|behind/i);
  });

  it("the first-days list never pushes the photos off the first screen", () => {
    expect(friends).toContain("const listAfterFirstPost = feedCards.length > 0;");
    expect(friends).toContain("{i === extrasAfter && listAfterFirstPost ? firstDays : null}");
  });

  // Coach Yinka, Nov 28 2026, from build 11: "When I post it should take me
  // directly to the friends feed where I see my post."
  it("a post that went up lands on Friends, at the top, on the player's own post", () => {
    const post = code(path.join(root, "app/post.tsx"));
    // both posts (the clock's, a finished session's photo) leave the same way
    // kid mode (116): a kid account has no Friends tab, so its post lands on its own You
    expect(post.match(/const toFeed = \(\) => \{\s*markPosted\(\);[^}]*if \(me\.data\?\.kid === true\) openKidHome\(router\);\s*else openFeed\(router\);\s*\};/g)?.length).toBe(2);
    expect(post.match(/else openFeed\(router\);/g)?.length).toBe(2);
    // the post screen (and a finished session under it) comes off the stack, whichever tab it was opened from
    const home = code(path.join(root, "src/go-home.ts"));
    expect(home).toContain('export const FEED = "/(free)/friends" as Href;');
    expect(home).toMatch(/export function openFeed\([^)]*\): void \{\s*if \(router\.canDismiss\(\)\) router\.dismissAll\(\);\s*router\.navigate\(FEED\);\s*\}/);
    // Friends takes the note once when it comes into view: the top of the page, and the posts rise in
    expect(friends).toMatch(/useFocusEffect\(\s*useCallback\(\(\) => \{\s*if \(!takePosted\(\)\) return;\s*scroll\.current\?\.scrollTo\(\{ y: 0, animated: false \}\);\s*setFresh\(Date\.now\(\)\);/);
    expect(friends).toContain("<Screen onRefresh={refreshAll} scrollRef={scroll}>");
    // after a post every post rises in; opening the app, the ones not seen yet do (src/seen-posts.ts)
    expect(friends).toContain("reveal={fresh && i < 4 ? i : rise.get(c.id)}");
    expect(friends).toContain('const rise = useRiseOrder(shown.filter((c) => c.state === "open").map((c) => c.id));');
    expect(code(path.join(root, "src/Screen.tsx"))).toContain("ref={scrollRef}");
    // nothing stands between the player's own post and the first friend's
    expect(friends).toContain('const extrasAfter = feedCards.length > 1 && feedCards[0].state === "open" && feedCards[0].mine ? 1 : 0;');
    // Dec 12 2026, "the post training button can be hard to find and not at
    // the top where it should be": the button to train sits above the feed,
    // before and after today's post, never buried inside it
    expect(friends).not.toContain("const again = (");
    expect(friends).not.toContain("? again :");
    expect(friends).toContain("{feedCards.length > 0 || clubsFeed || f.unlocked ? (");
    expect(friends.indexOf("<Button label={clockLabel} onPress={post} />")).toBeLessThan(friends.indexOf("{feedCards.map("));
  });

  // "Also, replicate how the be real feed works." Then, Nov 29 2026, after
  // build 13: "after you post youd see your post on the feed like how insta
  // and tiktok works": the player's own post is a full post at the top, the
  // same layout as a friend's, and its face and name open the You tab.
  it("every post reads the way an Instagram post does, the player's own included", () => {
    const cards = code(path.join(root, "src/FeedCards.tsx"));
    const open = cards.slice(cards.indexOf("export function OpenPost"));
    // no separate small card for the player's own post
    expect(cards).not.toMatch(/mineThumb|photoMine/);
    expect(open.indexOf("if (card.mine) {\n    if (reduce) return post;")).toBeGreaterThan(open.indexOf("const post = ("));
    // who and when first, then the photo, which is not inside a box
    expect(open.indexOf("<PlayerLink")).toBeLessThan(open.indexOf("<Pressable"));
    expect(cards).toMatch(/open: \{ marginHorizontal: 10 \}/);
    // the player's own face and name open their profile, the You tab
    expect(open).toContain("router.navigate(ONE_APP_ROUTE.you as Href)");
    expect(open).toContain("Open your profile.");
    // the start photo sits small in the corner, and a tap swaps the two
    expect(open).toContain("const big = swapped && card.startPhotoUrl ? card.startPhotoUrl : card.photoUrl;");
    expect(open).toContain("const small = swapped ? card.photoUrl : card.startPhotoUrl;");
    expect(open).toMatch(/setSwapped\(\(v\) => !v\);/);
    // (Dec 26 2026) the post is drawn as its card: the small photo in the
    // corner it was put in, a tap on it swaps (src/SessionCard.tsx InsetPhoto)
    expect(open).toContain("onSwap={small ? swap : undefined}");
    expect(open).toContain("insetCorner={card.corner}");
    // the player's own post says how many friends gave props, never a button
    // to give them, and a double tap on their own photo gives nothing
    // (the words themselves: mobile/tests/logic.test.ts, ownPropsLine)
    expect(open).toContain('const seenBy = ownPropsLine(props.count, alone, card.audience ?? "all", clubs);');
    expect(open).toContain("{seenBy}");
    expect(open).toContain("onPress={card.mine ? undefined : tapPhoto}");
    const mineRow = open.slice(open.indexOf("{card.mine ? (\n        // your own post: the props"), open.indexOf(") : (", open.indexOf("// your own post: the props")));
    expect(mineRow).not.toMatch(/onPress=\{give\}|tapPhoto/);
    // just posted: the player's own post lands with the gold glow; the
    // friends' posts rise in after it; the rest stand still
    expect(open).toContain("if (reveal === undefined) return post;");
    expect(open).toContain("<PostedGlow />");
    expect(open).toContain("entering={FadeInDown.delay(120 + reveal * 110).duration(420)}");
    // nothing on a post counts what was missed or says a player has not trained
    expect(open).not.toMatch(/has not|hasn't|missed|late\b/i);
  });

  // Build 13: a player with no friends yet never saw their own post (the
  // feed was swapped for the "add friends" card). The feed always shows,
  // and the invite sits under it.
  // Nov 30 2026 (Coach Yinka, on four boxes stacked on a new player's
  // Friends tab): with no friends yet there is ONE card to bring the squad in.
  // Nov 30 2026 (Coach Yinka, on a "+0 MINUTES" finish screen: "fake stats
  // / placeholders ... make people feel proud of their progress"): a session
  // that added no time never shows "+0"; it shows the drills done and says
  // how time counts.
  it("a session that added no time shows the drills done, never +0", () => {
    const s = code(path.join(root, "app/session/[n].tsx"));
    expect(s).toContain("{finish.added > 0 ? (");
    expect(s).toContain("text={`${drillIds.length}`}");
    expect(s).toContain('export const TIME_COUNTS_LINE = "Your time counts from when a drill opens to when you tap Done.";');
    expect(s).toContain("{finish.added === 0 ? (");
  });

  // Nov 30 2026 (Coach Yinka: "make it a bit more accessible to share to a
  // friend"): an add-friend button at the top of both feeds, one tap to
  // the link or the QR code (new people only come in that way).
  it("adding a friend is one tap from the top of Friends", () => {
    const friends = code(path.join(root, "app/(free)/friends.tsx"));
    expect(friends).toContain('<Press onPress={addFriendSheet} accessibilityLabel={ADD_FRIEND_TITLE} style={styles.addFriend}>');
    // Dec 26 2026 ("not instagram level"): a whole screen, not a menu
    expect(friends).toContain('const addFriendSheet = () => router.push("/friend/suggested");');
    expect(friends.indexOf("addFriendSheet} accessibilityLabel")).toBeLessThan(friends.indexOf("<FeedTabs"));
  });

  it("every training photo on a profile shows its date and time (Nov 30 2026)", () => {
    const parts = code(path.join(root, "src/ProfileParts.tsx"));
    expect(parts).toContain("const when = postWhen(p.day, today, p.at);");
    expect(parts).toContain("when: postFullWhen(p.day, p.at)");
    const viewer = code(path.join(root, "src/PhotoViewer.tsx"));
    expect(viewer).toContain("{photo.when ? (");
    // the server sends the time it was posted
    expect(read(path.resolve(__dirname, "../lib/elite/free-app-server.ts"))).toContain("at: g.at,");
  });

  it("a Strive Elite player can open the drills from a running clock, never a free player", () => {
    const post = code(path.join(root, "app/post.tsx"));
    expect(post).toContain("const pro = hasTrain(me.data?.state);");
    // every drill is free in kid mode (116)
    expect(post).toContain("{pro || me.data?.kid === true ? <EliteDrills /> : null}");
    expect(post).toContain('router.push("/drills" as Href);');
    // the row sits on the running clock, above "Stop without posting"
    const running = post.slice(post.indexOf('if (clock && (view.at === "running" || view.at === "capped"))'), post.indexOf("{CLOCK_WORDS.startHead}"));
    expect(running.length).toBeGreaterThan(200);
    expect(running.indexOf("<EliteDrills />")).toBeGreaterThan(running.indexOf("CLOCK_WORDS.finish"));
    expect(running.indexOf("<EliteDrills />")).toBeLessThan(running.indexOf("onPress={stop}"));
    // a drill opened while the clock runs is trained on the clock's time, not
    // started as a session too (the same time would count twice)
    const drill = code(path.join(root, "app/drills/[id].tsx"));
    expect(drill).toContain('const onClock = ["running", "capped"].includes(useClockView().view.at);');
    // kid mode (116): a kid trains on the clock, never Extra Work
    expect(drill.indexOf("{onClock ? (")).toBeLessThan(drill.indexOf("drill.trainable && !kid ? ("));
    // the post is the point: the clock and "Take my finish photo" stay one
    // tap away under every drill page while it runs
    expect(drill.slice(drill.indexOf("{onClock ? ("), drill.indexOf("drill.trainable && !kid ? (")).includes("<ClockRow />")).toBe(true);
    const bank = code(path.join(root, "app/drills/index.tsx"));
    expect(bank).toContain("footer={clockOn ? <ClockFooter /> : undefined}");
  });

  it("a player with no friends yet sees one card, not a stack", () => {
    const friends = code(path.join(root, "app/(free)/friends.tsx"));
    expect(friends).toContain("const alone = f.friendCount === 0;");
    expect(friends).toContain("const firstDays = f.firstDays && !alone && !clubsFeed ? (");
    expect(friends).toContain(") : f.squad && (!alone || squadReady) ? (");
    expect(friends).toMatch(/\{!alone && !clubsFeed \? \(\s*<Press onPress=\{showCode\}/);
    expect(friends.match(/\{FRIENDS_EMPTY_TITLE\}/g)?.length).toBe(1);
  });

  it("a player with no friends yet still sees their own post on Friends", () => {
    const friends = code(path.join(root, "app/(free)/friends.tsx"));
    expect(friends).toContain("{feedCards.length > 0 ? (");
    expect(friends).not.toMatch(/f\.friendCount === 0 \? \(\s*<Card style=\{styles\.empty\}>[\s\S]{0,600}\) : cards\.length === 0/);
    expect(friends.indexOf("{feedCards.length > 0 ? (")).toBeLessThan(friends.indexOf("{FRIENDS_EMPTY_TITLE}"));
    expect(friends).toContain("alone={f.friendCount === 0}");
    expect(friends).toContain("const listAfterFirstPost = feedCards.length > 0;");
  });

  it("the friends board shows who is ahead at a glance, and the player's own time is the gold one", () => {
    const week = code(path.join(root, "app/(free)/my-week.tsx"));
    // each bar grows a beat after its row rises, and again on pull to refresh
    expect(week).toContain("<Bar share={barShare(r.minutes, boardTop)} me={r.me} still={reduce} delay={boardCountDelay(i)} replay={replay} />");
    expect(week).toMatch(/me \? styles\.barMe : null/);
    expect(week).toMatch(/barMe: \{ backgroundColor: color\.gold \}/);
  });

  it("a club leads with its logo over its backdrop or black, and its record is numbers", () => {
    const page = code(path.join(root, "app/club/[id]/index.tsx"));
    // Dec 5 2026: the captain's backdrop, else black (no colour glow)
    expect(page).toMatch(/\{heroPhoto \? \([\s\S]{0,400}\) : null\}/);
    expect(page).toContain("hero: { overflow: \"hidden\", backgroundColor: color.black },");
    expect(page).toContain("<RecordChip big={c.record}");
    expect(code(path.join(root, "src/CrewHome.tsx"))).toMatch(/\{backdrop \? \([\s\S]{0,300}\) : null\}/);
    expect(code(path.join(root, "src/MatchupCard.tsx"))).toContain("matchupSplit(matchup.mine.minutes, matchup.theirs.minutes)");
  });

  it("You is one card: who they are, the level their training earned, their two numbers", () => {
    const me = code(path.join(root, "app/(free)/me.tsx"));
    const parts = code(path.join(root, "src/ProfileParts.tsx"));
    // the level and the two numbers are the profile's own pieces, shared
    // with a friend's profile so the two can never drift
    expect(me).toContain("<LevelBar aura={y.aura} />");
    expect(me).toContain("<TwoNumbers weekMinutes={y.weekMinutes} allMinutes={y.allMinutes} mine />");
    expect(parts).toContain("<Eyebrow>{aura.label}</Eyebrow>");
    expect(parts).toMatch(/fill: \{[^}]*backgroundColor: color\.gold/);
    // gold stays on what was earned, never on a button
    expect(me).not.toMatch(/<Button[^>]*gold/);
    // under the card: your clubs and your own training photos, the same
    // reader a friend's view of you comes from
    expect(me).toContain('useProfile("me")');
    expect(me).toContain("<ClubRow clubs={mine.data.clubs} />");
    expect(me).toContain("<PostGrid posts={mine.data.posts} first={mine.data.first} mine pinned={mine.data.pinned} tagged={mine.data.tagged} />");
  });

  // A social app where a face does nothing feels dead: every place a friend
  // is shown opens their profile, and the profile holds to the house rules.
  it("a friend's face opens their profile, from every place a friend is shown", () => {
    for (const f of ["app/(free)/friends.tsx", "app/(free)/my-week.tsx", "app/club/[id]/index.tsx", "src/FeedCards.tsx"]) {
      expect(code(path.join(root, f)), f).toMatch(/<PlayerLink\b/);
    }
    const parts = code(path.join(root, "src/ProfileParts.tsx"));
    // your own face is never a link (your profile is the You tab), and a
    // link says what the tap does
    expect(parts).toMatch(/if \(you \|\| !id\) \{\s*return \(\s*<View style=\{style\} accessible accessibilityLabel=\{said\}>/);
    expect(parts).toContain("router.push(`/player/${id}` as Href)");
    expect(parts).toContain("Open ${first}'s profile.");
    // a club the viewer is not in is only named: its page is its members'
    expect(parts).toMatch(/c\.mine \? \(\s*<Press[\s\S]{0,120}router\.push\(`\/club\/\$\{c\.id\}`/);
  });

  it("the post screen shows whose training opens when you post, only while today is locked", () => {
    const post = code(path.join(root, "app/post.tsx"));
    // only friends who trained today, never you, and only while locked
    expect(post).toContain("feed && !feed.unlocked && feed.friendsToday > 0 ? feed.faces.filter((f) => !f.you && f.active) : []");
    // the words are the feed's own line, said once, on the clock's start
    // screen; a session's photo has its own screen and never shows them
    expect(post).toContain("{waiting.length && feed ? (");
    const sessionPost = post.slice(post.indexOf("function SessionPost("));
    expect(sessionPost).not.toContain("friendsTrainedLine");
    expect(post.match(/friendsTrainedLine\(feed\.friendsToday\)/g)?.length).toBe(2);
  });

  // The simulator's first full walk of the free quiz (Nov 25 2026) stopped on
  // its last screen: Finish judged and saved the draft as it was BEFORE the
  // tap, so the screen's own answer was missing and the same screen opened
  // again. Finish is handed the answers with the last tap in them.
  it("the quiz's Finish saves the answers including the last screen's own", () => {
    const quiz = code(path.join(root, "app/onboarding/[step].tsx"));
    expect(quiz).toContain("else void finish(patch ? { ...a, ...patch } : a);");
    expect(quiz).toContain("const missing = order.find((s) => !readyOf(s, now));");
    expect(quiz).toContain("await saveIntake(now);");
    expect(quiz).toContain("await submit.mutateAsync(now);");
    expect(quiz).not.toMatch(/saveIntake\(a\)|mutateAsync\(a\)/);
  });

  // The simulator's first walk past the quiz (Nov 25 2026) stopped on "Your
  // week": Start my week saved, the button turned into Save, and the player
  // was left on the same screen. The gatekeeper only moves someone who is
  // OUTSIDE their area, and the week's set-up and the offer are inside the
  // free app's area too, so a screen that finishes a step there has to
  // leave by itself (src/go-home.ts).
  it("a finished step opens the app's first screen, it does not wait on the gatekeeper", () => {
    const home = code(path.join(root, "src/go-home.ts"));
    expect(home).toContain("if (router.canDismiss()) router.dismissAll();");
    expect(home).toContain("router.replace(homeOf(state) as Href);");
    const startPro = code(path.join(root, "src/use-start-pro.ts"));
    expect(startPro).toMatch(/await rereadMe\(\);\s*if \(hasTrain\([^\n]*\)\) openHome\(router\);/);
    // the rule, for any screen added later: one that stays allowed in the
    // free app and rereads who this is must leave by itself
    const nav = code(path.join(root, "src/navigation.ts"));
    const free = new Set([...(nav.match(/const FREE_ROUTES = new Set\(\[([^\]]+)\]/)?.[1] ?? "").matchAll(/"([()a-z-]+)"/g)].map((m) => m[1]));
    expect(free.has("offer")).toBe(true);
    expect(free.has("week-plan")).toBe(false);
    for (const f of files(path.join(root, "app"))) {
      const top = rel(f).split(path.sep)[1].replace(/\.tsx$/, "");
      if (!free.has(top) || !code(f).includes("rereadMe()")) continue;
      expect(code(f), `${rel(f)} rereads who this is and stays put`).toContain("openHome(router)");
    }
    // the photo and @username screen (build 18, Dec 2 2026: the photo step
    // froze at sign-up): allowed in both areas, so it leaves by itself too
    expect(free.has("profile-setup")).toBe(true);
    const setup = code(path.join(root, "app/profile-setup.tsx"));
    expect(setup).toMatch(/invalidateQueries\(\{ queryKey: keys\.me \}\);\s*if \(editing\) router\.back\(\);\s*else openArea\(router\);/);
    for (const f of files(path.join(root, "app"))) {
      const top = rel(f).split(path.sep)[1].replace(/\.tsx$/, "");
      if (!free.has(top) || !code(f).includes("invalidateQueries({ queryKey: keys.me })")) continue;
      expect(code(f), `${rel(f)} rereads who this is and stays put`).toMatch(/openHome\(router\)|openArea\(router\)|router\.back\(\)/);
    }
    const home2 = code(path.join(root, "src/go-home.ts"));
    expect(home2).toContain('if (!area || area === "profile") return;');
  });

  // The simulator's first walk of a first post (Nov 25 2026): with the
  // keyboard up for the note, the post button sat behind the keyboard and
  // the tap aimed at it typed a letter. The buttons are the page's footer,
  // which rides on the keyboard, and the note rests with the lengths in view.
  // (Nov 28 2026: the button became his two, "Share to feed" and "Share to
  // feed and Instagram", in the same footer.)
  it("the post buttons ride on the keyboard while the note is typed", () => {
    const post = code(path.join(root, "app/post.tsx"));
    // every screen with the note has its buttons in the footer
    const footers = post.match(/footer=\{\s*<Footer error=\{[^>]*>\s*(<Button label=\{CLOCK_WORDS\.typedButton\}|<ShareButtons )/g) ?? [];
    expect(footers.length).toBe(3);
    // the share buttons are never laid out in the page itself
    expect(post.match(/<ShareButtons /g)?.length).toBe(2);
    for (const m of post.matchAll(/<Note value=/g)) {
      const before = post.slice(0, m.index);
      const screen = before.slice(before.lastIndexOf("<FormScreen"));
      expect(screen).toContain("footer={");
      expect(screen).toContain("revealTop={NOTE_REVEAL_TOP}");
    }
    // the footer says what went wrong above the button
    expect(post).toMatch(/function Footer\([\s\S]{0,400}\{error \?/);
    const form = code(path.join(root, "src/FormScreen.tsx"));
    expect(form).toContain("revealTop = REVEAL_TOP");
    expect(form).toContain("- revealTop;");
  });

  // A screen the gatekeeper does not know is sent straight back home: a
  // friend's profile was built and its first open bounced to Friends. Every
  // screen in the app has to be named in one of the gatekeeper's lists.
  it("every screen is one the gatekeeper knows", () => {
    const nav = code(path.join(root, "src/navigation.ts"));
    const known = new Set([...nav.matchAll(/"([()a-z-]+)"/g)].map((m) => m[1]));
    const screens = readdirSync(path.join(root, "app"))
      .filter((n) => !n.startsWith("_") && !n.startsWith("+"))
      .map((n) => n.replace(/\.tsx$/, ""));
    expect(screens.length).toBeGreaterThan(15);
    for (const name of screens) expect(known.has(name), `mobile/app/${name} is not in src/navigation.ts`).toBe(true);
  });

  it("a profile never says a player has not trained, sells nothing, and keeps report, remove and block behind one menu", () => {
    const page = code(path.join(root, "app/player/[id].tsx"));
    const parts = code(path.join(root, "src/ProfileParts.tsx"));
    // no photos to show: the grid is simply not there
    expect(parts).toMatch(/export function PostGrid[\s\S]{0,900}if \(posts\.length === 0 && tagged\.length === 0\) return null;/);
    // a tap opens the photo full screen; the whole photo, never cropped,
    // and nothing can be saved, shared or sent from there. Your OWN photo
    // has one button more, Make my card (app/card.tsx); a friend's never
    expect(parts).toMatch(/<PhotoViewer\s+photo=\{open\}\s+onClose=\{\(\) => setOpen\(null\)\}/);
    expect(parts).toMatch(/onMakeCard=\{\s*mine && open/);
    const viewer = code(path.join(root, "src/PhotoViewer.tsx"));
    expect(viewer).toContain('contentFit="contain"');
    expect(viewer).toContain('accessibilityLabel="Close the photo"');
    expect(viewer).toContain("onRequestClose={close}");
    // your own post can be deleted from here too (Dec 5 2026); a friend's never
    expect(parts).toMatch(/onDelete=\{\s*mine && open/);
    expect(viewer).toContain("{onDelete ? <Button quiet label={DELETE_POST}");
    expect(viewer).not.toMatch(/\bShare\b|MediaLibrary|saveToLibrary|Clipboard|Linking/);
    for (const text of [page, parts]) {
      expect(text).not.toMatch(/has not (trained|posted)|hasn't|no training|missed|streak|upgrade|Strive Elite|\/offer|followers?/i);
    }
    // what the next level takes is said only to the player themselves: the
    // words are the server's, and it sends them to nobody else
    expect(parts).toContain("{aura.next ? (");
    expect(page).toContain("<LevelBar aura={p.aura} />");
    // the two numbers count up to their real values (the film's profile)
    expect(page).toContain("<TwoNumbers weekMinutes={p.weekMinutes} allMinutes={p.allMinutes} mine={p.you} count />");
    // one menu, the iPhone's own sheet; the player is never told
    expect(page).toContain("is never told about a report, a removal or a block.");
    for (const label of ['"Report the profile photo"', '"Report the Playing for line"', '"Remove from my friends"', "`Block ${first}`"]) {
      expect(page, label).toContain(label);
    }
    // a profile the server will not send is said plainly, never a blank page
    expect(page).toContain("error.status === 404");
    expect(page).toContain("{PROFILE_PRIVATE_LINE}");
    // the room for the clock is outside the scroll, like every pushed page
    expect(page).toContain("useBelowClock()");
    // a block can be taken back: Settings, for an account with friends
    const settings = code(path.join(root, "app/settings.tsx"));
    expect(settings).toMatch(/\{social \? \([\s\S]{0,120}label="Blocked players"/);
    expect(code(path.join(root, "app/blocked.tsx"))).toContain("Unblocking does not make you friends again.");
  });
});

// A control that is switched off has to look switched off. The dim sat in a
// plain style beside an animated one, and the animated one is applied last,
// so a disabled button showed at full brightness (the simulator, Nov 24
// 2026: Next on a rating page with a row missed).
describe("a switched-off control looks switched off", () => {
  const ui = read(path.resolve(root, "src/ui.tsx"));
  it("the dim is inside the one animated style", () => {
    const press = ui.slice(ui.indexOf("export function Press("), ui.indexOf("export function Button("));
    const styled = press.slice(press.indexOf("useAnimatedStyle("), press.indexOf("[off, reduce]"));
    expect(styled).toContain("opacity: (off ? DISABLED_OPACITY : 1)");
    expect(press).toMatch(/\[off, reduce\]/);
    // no plain opacity beside the animated style, where it would be dropped
    expect(press).not.toMatch(/disabled \? \{ opacity/);
    expect(press).toContain("style={[style, a]}");
  });
  it("the main button passes its off state down", () => {
    const button = ui.slice(ui.indexOf("export function Button("), ui.indexOf("export function Card("));
    expect(button).toContain("disabled={disabled || busy}");
  });
});

// Nov 27 2026, the owner on build 10: "what can we improve copy wise? and
// also stickyness of the layout", after "the copy on this page is shit when
// you keep saying they".
describe("the words name the person, and the scores come first", () => {
  // every word a player can read: JSX text and string literals, comments out
  const spoken = (f: string) =>
    code(f)
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split("\n")
      .filter((l) => !/^\s*(import |export type |type |\} from )/.test(l))
      .join("\n");
  const screens = sources.filter((f) => !/src\/api\/fixtures/.test(rel(f)));

  it("no screen says they, them or their for a person the player cannot see", () => {
    for (const f of screens) {
      const text = spoken(f);
      // strings and JSX text only: what is between quotes, backticks, or tags
      const said = [...text.matchAll(/"([^"\n]*)"|`([^`]*)`|>([^<>{}\n]+)</g)].map((m) => m[1] ?? m[2] ?? m[3] ?? "").join("\n");
      // a name worked out in code (${theirs.name}) is not a word on the screen
      const words = said.replace(/\$\{[^}]*\}/g, "X");
      expect(words, rel(f)).not.toMatch(/\b(they|them|their)\b/i);
    }
  });

  it("Week shows the friends board, with where you stand, and no upgrade card", () => {
    const week = code(path.join(root, "app/(free)/my-week.tsx"));
    expect(week.indexOf("{BOARD_TITLE}")).toBeGreaterThan(0);
    expect(week).not.toMatch(/UpgradeCard|week-plan/);
    expect(week.indexOf("<StandingLine board={w.board}")).toBeGreaterThan(week.indexOf("{BOARD_TITLE}"));
    expect(week).toContain("<StandingLine board={w.board} perDay={perDayMinutes(w.target, w.planDays.length)}");
    expect(week.indexOf("{rows.map(")).toBeGreaterThan(-1);
    expect(week.indexOf("<StandingLine board={w.board}")).toBeLessThan(week.indexOf("{rows.map("));
  });

  it("Friends says where you stand this week under the date, and a tap starts training", () => {
    const friends = code(path.join(root, "app/(free)/friends.tsx"));
    expect(friends).toContain("const myWeek = useFreeWeek().data;");
    // a session is the player's own planned day, and the line says a session wins it: the tap opens the clock
    expect(friends).toContain("const perDay = myWeek ? perDayMinutes(myWeek.target, myWeek.planDays.length) : null;");
    expect(friends).toContain("<StandingLine board={board} perDay={perDay} onPress={post}");
    expect(friends).toContain("const post = () => router.push(OPEN_CLOCK);");
    expect(friends.indexOf("{f.date}")).toBeLessThan(friends.indexOf("<StandingLine"));
    expect(friends.indexOf("<StandingLine")).toBeLessThan(friends.indexOf("<ClockRow"));
    const line = code(path.join(root, "src/StandingLine.tsx"));
    expect(line).toContain("standingLine(board, perDay)");
    // the payoff, in gold because it was earned: whenever the player's own
    // time went up (the voice guide, moment 2), a friend passed named
    expect(line).toContain("landedLine(last.current, board, seedDay())");
    expect(line).toContain("{landed ? <Eyebrow");
    expect(line).toContain("if (!s && !landed) return null;");
  });

  it("the crew home says the race in one line; the crew page keeps the full board and the score", () => {
    // THE CREW HOME (121, Dec 28 2026): the Crews tab is your crew, not a
    // list of cards; the race is one line opening the crew page
    const home = code(path.join(root, "src/CrewHome.tsx"));
    expect(home).toContain("{h.raceLine ? (");
    expect(home).toContain("onPress={openPage}");
    const page = code(path.join(root, "app/club/[id]/index.tsx"));
    expect(page).toContain("<RaceBoard");
    expect(page).toContain("<MatchupCard");
  });

  it("one minute is a minute on the finish ring", () => {
    expect(code(path.join(root, "app/session/[n].tsx"))).toContain('{finish.added === 1 ? "Minute" : "Minutes"}');
    expect(read(path.resolve(root, "../components/elite/SessionPlayer.tsx"))).toContain('{minutes === 1 ? "Minute" : "Minutes"}');
  });
});

// Nov 29 2026, Coach Yinka, on the Week tab: "I don't like how the numbers
// are cut off". Oswald's "2" stands 0.821 of its size above the baseline
// and the face's descent is 0.289, so a line under 1.11 of the size cuts
// the tops off on an iPhone. Every Oswald line keeps at least 1.12.
describe("the headline face is never cut off", () => {
  const theme = code(path.join(root, "src/theme.ts"));
  const ui = code(path.join(root, "src/ui.tsx"));
  const card = code(path.join(root, "src/SessionCard.tsx"));
  it("one line-height rule, at least 1.12 of the size, used by Head and the training card", () => {
    const n = Number(/export const HEAD_LINE = ([\d.]+);/.exec(theme)?.[1]);
    expect(n).toBeGreaterThanOrEqual(1.12);
    expect(ui).toMatch(/fontFamily: font\.head, fontSize: size, lineHeight: Math\.ceil\(size \* HEAD_LINE\)/);
    expect(card).toContain("lineHeight: size * HEAD_LINE");
  });
  it("every Oswald style with its own line height keeps the same room", () => {
    for (const f of sources) {
      for (const m of code(f).matchAll(/fontFamily: font\.head[^}]*?fontSize: px\((\d+)\)[^}]*?lineHeight: px\((\d+)\)/g)) {
        expect(Number(m[2]) / Number(m[1]), `${rel(f)}: ${m[0]}`).toBeGreaterThanOrEqual(1.12);
      }
      // a Head never takes a tighter line height through its style
      expect(code(f), rel(f)).not.toMatch(/<Head[^>]*lineHeight/);
    }
  });
});


describe("front camera photos come out the way the player saw them", () => {
  // Build 20 (Coach Yinka, Dec 2 2026): the iPhone's own camera showed its
  // review screen the un-mirrored way. Every camera in the app is now the
  // app's own, whose front picture is a mirror and whose photo is flipped
  // the same way, with no review screen in between.
  it("every camera in the app is the app's own, with no review screen", () => {
    for (const f of ["mobile/app/post.tsx", "mobile/src/club-photo.ts", "mobile/src/ProfileSteps.tsx"]) {
      const src = readFileSync(path.join(process.cwd(), f), "utf8");
      expect(src, f).not.toMatch(/launchCameraAsync\(/);
      expect(src, f).toMatch(/openCamera\(\{ facing: "(front|back)"/);
    }
    const bridge = readFileSync(path.join(process.cwd(), "mobile/src/in-app-camera.ts"), "utf8");
    const screen = readFileSync(path.join(process.cwd(), "mobile/app/camera.tsx"), "utf8");
    expect(screen).toContain("takePictureAsync");
    // the front photo is mirrored by the camera itself, never flipped again
    expect(screen).toContain('mirror={facing === "front"}');
    expect(bridge).not.toMatch(/FlipType/);
    expect(screen).toMatch(/asPreviewed\([^)]*, square\)/);
    // closed any way at all, the caller is told there is no photo
    expect(screen).toContain("useEffect(() => () => settleCamera(null), [])");
    // library photos still go through the details check
    const flip = readFileSync(path.join(process.cwd(), "mobile/src/selfie.ts"), "utf8");
    expect(flip).toMatch(/FlipType\.Horizontal/);
  });
  it("opens fast and keeps the shutter on when the camera is switched", () => {
    // Dec 3 2026 (Coach Yinka: "The camera takes so long to load especially
    // the front facing camera"). The iPhone camera says ready once per
    // screen, so turning the shutter off on a switch left it off for good.
    const screen = readFileSync(path.join(process.cwd(), "mobile/app/camera.tsx"), "utf8");
    const flipAt = screen.indexOf('accessibilityLabel={facing === "front"');
    const flipPress = screen.slice(screen.lastIndexOf("<Press", flipAt), flipAt);
    expect(flipPress).not.toContain("setReady(false)");
    expect(screen).toContain("pictureSize={CAMERA_PICTURE_SIZE}");
    const bridge = readFileSync(path.join(process.cwd(), "mobile/src/in-app-camera.ts"), "utf8");
    expect(bridge).toContain('export const CAMERA_PICTURE_SIZE = "1920x1080"');
    // a photo that is not a profile square goes back with no second save
    expect(bridge).toContain("if (!square) return pic;");
  });
});

describe("Join free on the sign-in screen", () => {
  it("is hidden only when the server says free sign-up is closed, never by a failed check", () => {
    const src = readFileSync(path.join(process.cwd(), "mobile/app/sign-in.tsx"), "utf8");
    expect(src).toContain("useJoinOpen().data?.open !== false");
    expect(src).not.toContain("data?.open === true");
  });
});

describe("the first screen is for joining", () => {
  it("opens on one big Join free button with Sign in in the corner", () => {
    const src = readFileSync(path.join(process.cwd(), "mobile/app/sign-in.tsx"), "utf8");
    expect(src).toContain('<Button label="Join free"');
    expect(src).toContain('accessibilityLabel="Sign in" onPress={() => setSigningIn(true)}');
    expect(src).toContain("if (joinOpen && !signingIn)");
  });

  it("colours the chat dot with the whole tab bar, so its arrival never restyles a bar on screen", () => {
    const bar = readFileSync(path.join(process.cwd(), "mobile/app/(free)/_layout.tsx"), "utf8");
    expect(bar).toContain("badgeBackgroundColor={color.gold}");
    expect(bar).toContain('<NativeTabs.Trigger.Badge>{" "}');
    expect(bar).not.toContain("selectedBackgroundColor");
    expect(bar).toContain("crewUnread && settled");
  });
});
