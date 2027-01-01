// THE STRIVE ELITE SALES PAGE (thestriveapp.com/pro), Dec 29 2026. Coach
// Yinka: "a landing page that just uses the oldest marketing tactics from
// the all-time greats ... I'll be calling the parents tonight and DMing
// players ... then sending them to this site." Then, on the first draft:
// "Use these photos to display the offer ... Simplicity and aesthetics
// win."
//
// The readers are warm (they just talked to him), so the page is short:
// the offer in the headline, the photos carry it, one button made three
// times, the price against one private session, the free days, four
// questions. Every word lives here so a test holds the rules: no em
// dashes, "your player", nothing the app does not really do, and the
// counts (drills, courses) come in live from the database.

import { PRO_PRICE_LINE, TRIAL_DAYS, priceLabel } from "./pro";

export const APP_STORE_SEARCH = "Search Strive Soccer on the App Store. iPhone.";

// One private session with Coach Yinka ($100, his word, Dec 31 2026).
export const PRIVATE_SESSION_DOLLARS = 100;

// The value of each piece on the offer block (Dec 30 2026, MY numbers, his
// to change). The week built every Monday is one private session a week.
export const VALUES = {
  firstWeek: PRIVATE_SESSION_DOLLARS,
  drills: 199,
  courses: 297,
  weeks: PRIVATE_SESSION_DOLLARS * 4,
  calls: 200,
};
export const VALUE_TOTAL = Object.values(VALUES).reduce((a, b) => a + b, 0);
// The regular price (decided for new members Dec 22 2026, held while the
// New Year's sale keeps it at $29: PRO_MONTHLY_CENTS).
export const REGULAR_DOLLARS = 49;
function money(d: number): string {
  return `$${d.toLocaleString("en-US")}`;
}

// THE BUTTON and the line under it: all the page says since Jan 1 2027
// (the video and the button, nothing else). The rest of startPage below is
// the longer page's words, kept for the day he wants it back.
export function startButton(priceLine: string = PRO_PRICE_LINE) {
  return {
    button: `Start my ${TRIAL_DAYS} days free`,
    underButton: `Free for ${TRIAL_DAYS} days, then ${priceLine}. Cancel anytime.`,
  };
}

export function startPage(input: { price?: string; priceLine?: string; drills: number; courses: number; lessons?: number; courseNames?: string[] }) {
  const price = input.price ?? priceLabel();
  const priceLine = input.priceLine ?? PRO_PRICE_LINE;
  return {
    ...startButton(priceLine),

    hero: {
      eyebrow: "Strive Elite",
      title: "Know exactly what to work on.",
      line: "A new week of training every Monday, built around your player's weak spots. Every drill on video, and Sunday calls with pros and D1 standouts.",
    },

    // THE OFFER BLOCK (Dec 30 2026, Coach Yinka on the white version: "i
    // love this"): what they get today and every month, each with a quiet
    // true note on the right. Sunday calls always named "with pros and D1
    // standouts" (his rule, CLAUDE.md).
    offer: {
      // "Unlocked the second you join" (Dec 30 2026, Coach Yinka: no
      // double, and wording that says it is theirs right away). The Sunday
      // calls are said once, under every month.
      // The note on the right is each piece's value (Dec 30 2026, Coach
      // Yinka: "we should add prices, so we can do a price drop"). MY
      // numbers, his to change: VALUES below. A week built for the player is
      // priced at one private session ($100).
      today: [
        { item: "Your first week, built after a 2-min quiz", note: money(VALUES.firstWeek) },
        { item: `${drillsAndLessonsTitle(input.drills, input.lessons ?? 0)}, unlocked`, note: money(VALUES.drills) },
        { item: input.courses > 0 ? `${input.courses} courses, open right away` : "Every course, open right away", note: money(VALUES.courses), list: (input.courseNames ?? []).map(courseSalesName) },
      ],
      month: [
        { item: "A new week of training every Monday", note: `${money(VALUES.weeks)}/mo` },
        { item: "Sunday calls with pros and D1 standouts", note: `${money(VALUES.calls)}/mo` },
        { item: "New drills and courses", note: "Included" },
      ],
      // The price drop: the total, the regular price, then the sale.
      total: `Total value ${money(VALUE_TOTAL)}`,
      regular: `Regular ${money(REGULAR_DOLLARS)}/month`,
      sale: "New Year's sale",
    },

    steps: [
      { title: "Take a 2-minute quiz", body: "Your player rates their game. We find the weak spots." },
      { title: "Get a new week every Monday", body: "Four sessions in season, six in the off season, every drill on video." },
      { title: "Train, post, get better", body: "A ball and a few yards is enough. Post every session and race your friends to the top of the weekly board." },
    ],

    tiles: [
      { photo: "/pro/cones.jpg", title: "Their own week", body: "A short quiz finds the weak spots. Every Monday a new week goes after them." },
      {
        photo: "/pro/juggle.jpg",
        // Coach Yinka, Dec 29 2026: "say 100 plus ... you forget the courses".
        // The drills on video plus the written lessons inside the courses,
        // shown as "100+" only while the live count really passes 100.
        title: drillsAndLessonsTitle(input.drills, input.lessons ?? 0),
        body: `${input.drills > 0 ? `${input.drills} drills on video, plus the lessons inside every course.` : "Every drill on video, plus the lessons inside every course."} A ball and a few yards is enough.`,
      },
      {
        photo: "/pro/hurdles.jpg",
        title: input.courses > 0 ? `${input.courses} courses` : "Every course",
        body: "Speed, strength, weak foot, dribbling, recruiting and more.",
      },
      { photo: "/pro/kick.jpg", title: "Sunday calls with pros and D1 standouts", body: "Inside access to pro and Division I players who've stood exactly where your player is standing. Before each call your player sends their questions in the app, and I interview the guest live with them. Every Sunday at 7 PM ET, first class January 10. Miss one? Watch it back any time in the app's video library." },
    ],

    coach: {
      quote:
        "I was out five months with a hip tear. I came back training one thing at a time, and walked into preseason in the best form of my life. That is how every Strive Elite week works.",
      name: "Coach Yinka",
      gary: "Built with Coach Gary: Armenia U19 national team, Fortuna Köln U19 Bundesliga.",
    },

    // Coach Gary's own card (Dec 30 2026, Coach Yinka: "use the picture of
    // coach Gary and use his credentials"). His resume as confirmed in
    // CLAUDE.md, nothing added.
    gary: {
      name: "Coach Gary",
      role: "Co-built Strive Elite",
      credentials: [
        "Armenia U19 National Team, UEFA U19 qualifiers",
        "SC Fortuna Köln U19, U19 Bundesliga",
        "Armenia U16 and U17 National Team",
        "Captain of VDA ECNL",
        "2x Mid-Atlantic All-Conference First Team",
      ],
    },

    price: {
      anchor: `One private session with us: $${PRIVATE_SESSION_DOLLARS}.`,
      price,
      per: "a month for every week",
      free: `First ${TRIAL_DAYS} days free. Cancel in the app before then and you pay nothing.`,
    },

    faq: [
      { q: "What do we need?", a: "A ball, a few yards and an iPhone. A wall or a goal is a bonus." },
      { q: "How much time?", a: "Four sessions a week in season, six in the off season. Your player picks the days." },
      { q: "Does it replace their club?", a: "No. It's for the days between practices." },
      { q: "How do we cancel?", a: `In the app: Settings, Manage Strive Elite. Within ${TRIAL_DAYS} days, nothing is charged.` },
    ],

    final: "Give your player a plan.",
  };
}

// How each course is named on the sales page (Dec 30 2026, Coach Yinka:
// "Name keep it up as first touch. And name them more premium and
// appealing"). Keyed by the course's name in the app; a course not listed
// shows its own name. "General" stays in the nutrition guide's name (his
// Oct 25 rule).
export const COURSE_SALES_NAMES: Record<string, string> = {
  "Keep It Up": "First Touch Mastery",
  "Dribbling Transformation": "The 30-Day Dribbling Transformation",
  "Weak Foot": "The Two-Footed Player",
  Strength: "Strength and Power",
  Speed: "Explosive Speed",
  "College Recruiting": "The College Recruiting Playbook",
  "Academy Recruiting": "The Academy Pathway",
  "General Nutrition Guide": "Game-Day Fuel: The General Nutrition Guide",
};
export function courseSalesName(name: string): string {
  return COURSE_SALES_NAMES[name] ?? name;
}

// "100+ drills and lessons" once the two together pass 100; under that,
// the drills alone, counted. Never a number the database does not hold.
export function drillsAndLessonsTitle(drills: number, lessons: number): string {
  const total = drills + lessons;
  if (total >= 100) return `${Math.floor(total / 100) * 100}+ drills and lessons`;
  return drills > 0 ? `${drills} drills on video` : "Every drill on video";
}
