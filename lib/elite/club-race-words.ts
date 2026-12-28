// THE WEEKLY CLUB RACE (Dec 25 2026): every word a player reads about it,
// in one place, for the iPhone app and the website alike.
//
// Same condition as the matchup's words (club-matchup-words.ts): short,
// common words, one idea a sentence, 16 words or fewer, no long dashes,
// nothing that names or counts who did not train. Name the club, one number
// a sentence. tests/club-race.test.ts reads every sentence here.
//
// Pure: only the voice's own picker.
import { pickLine } from "./voice";

// The leagues, lowest first. A new club starts in the first.
export const LEAGUE_NAMES = ["Bronze", "Silver", "Gold", "Diamond", "Champion"] as const;
export function leagueName(league: number): string {
  const i = Math.min(LEAGUE_NAMES.length, Math.max(1, Math.round(league || 1))) - 1;
  return LEAGUE_NAMES[i];
}
// "Gold league"
export function leagueBadge(league: number): string {
  return `${leagueName(league)} league`;
}

export const RACE_TITLE = "This week's race";
export const RACE_TITLE_OVER = "Last week's race";
export function raceTitle(state: "on" | "over" | "none"): string {
  return state === "over" ? RACE_TITLE_OVER : RACE_TITLE;
}
export const RACE_PER_PLAYER = "time per player";
export const RACE_HOW_LINK = "How the race works";
export const RACE_LAST_WEEK = "Last week";

export const RACE_HOW_TITLE = "How the race works";
export const RACE_HOW_LINES: readonly string[] = [
  "Every Monday your crew joins a race with 4 other crews.",
  "All week, every crew trains.",
  "We add up each crew's training time. Then we split it by its players. That is its time per player.",
  "On Sunday night the crew with the most time per player wins the race.",
  "The top 2 crews move up a league. Last place drops a league.",
  "The leagues go Bronze, Silver, Gold, Diamond, then Champion.",
  "Your crew races crews near you with a crew aura like yours.",
  "Gym time does not count.",
  "Players who join your crew this week start counting next Monday.",
];

// The two zones on the race board.
export function raceUpLine(input: { league: number; places: number }): string {
  if (input.league >= LEAGUE_NAMES.length) return `${leagueName(input.league)} is the top league. Stay in front.`;
  const next = leagueName(input.league + 1);
  return input.places >= 2 ? `Top 2 move up to ${next}.` : `First place moves up to ${next}.`;
}
export function raceDownLine(league: number): string | null {
  if (league <= 1) return null; // nothing below the first league
  return `Last place drops to ${leagueName(league - 1)}.`;
}

export function ordinal(n: number): string {
  const v = n % 100;
  const suffix = v >= 11 && v <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th";
  return `${n}${suffix}`;
}

const minutesWord = (n: number) => `${n} ${n === 1 ? "minute" : "minutes"}`;

// Where the club stands while the race is on. `ahead` is the club one
// place in front (null in first), `next` the club one place back (null in
// last). `gap` is the minutes per player between this club and that one.
export function raceStandingLines(input: {
  club: string;
  place: number;
  gap: number;
  ahead: string | null;
  next: string | null;
  started: boolean; // any club in the race has training this week
}): string[] {
  const { club, place, gap, ahead, next } = input;
  if (!input.started) return ["The race is on. The first session puts your crew on the board."];
  if (place === 1 && ahead) return [`${club} is tied for first with ${ahead}. The next session decides it.`];
  if (place === 1) {
    if (!next) return [`${club} leads the race. Keep it there.`];
    const n = minutesWord(gap);
    return [`${club} leads the race by ${n} a player. Keep it there.`, `${club} is out in front of ${next}. Don't let up.`];
  }
  if (gap === 0 && ahead) return [`${club} is tied with ${ahead}. The next session breaks it.`];
  const n = minutesWord(gap);
  return [
    `${club} is in ${ordinal(place)}. ${ahead} is ${n} a player in front.`,
    `${ahead} is ${n} a player up on ${club}. Let's work.`,
  ];
}
// Before anybody in the race has trained this week (Coach Yinka, Dec 28
// 2026, on a board of three crews all "1" with "0m" and up and down
// arrows: "I don't think this makes sense"): no board, no places, no
// arrows, just who the crew races and how to get in front.
export function raceNotStartedLine(club: string, others: string[]): string {
  const who =
    others.length === 0 ? null
    : others.length === 1 ? others[0]
    : others.length === 2 ? `${others[0]} and ${others[1]}`
    : `${others[0]} and ${others.length - 1} other crews`;
  const first = who ? `This week ${club} races ${who}.` : `This week's race starts now.`;
  return `${first} Nobody has trained yet. The first session puts your crew in front.`;
}

export function raceStandingLine(input: Parameters<typeof raceStandingLines>[0] & { seed: string }): string {
  return pickLine(raceStandingLines(input), `race:${input.seed}`);
}

// Once the week is over. `move` is what happened to the club's league.
export function raceResultLine(input: { place: number; move: -1 | 0 | 1; leagueAfter: number }): string {
  const where = input.place === 1 ? "Your crew won the race" : `Your crew finished ${ordinal(input.place)}`;
  if (input.move > 0) return `${where} and moved up to ${leagueName(input.leagueAfter)}.`;
  if (input.move < 0) return `${where} and dropped to ${leagueName(input.leagueAfter)}.`;
  return `${where}.`;
}

export const RACE_NONE_LINE = "No race this week. There were no other crews to race.";
export function raceSmallLine(minPlayers: number): string {
  return `Races start when your crew has ${minPlayers} players.`;
}
export const RACE_SOON_LINE = "Your crew's first race starts Monday.";

// The one line on a club's card on the Clubs tab.
export function raceCardLine(league: number, clubs: number): string {
  return `This week: a ${leagueName(league)} race with ${clubs} crews.`;
}

// The club's own record in races.
export function raceRecordLine(won: number): string {
  return `Races won: ${won}.`;
}

// CLUB AURA (Coach Yinka, Dec 25 2026: "clubs should have an aura level of
// the average aura level of the players in the club").
export function clubAuraLabel(level: number): string {
  return `Crew Aura ${level}`;
}
export const CLUB_AURA_LINE = "Add up your players' aura levels, then split by your players.";

// TOP CLUBS (Coach Yinka: "the clubs need a leaderboard for the race and
// then for every top ten club").
export const TOP_CLUBS_TITLE = "Top crews this week";
export const TOP_CLUBS_LINK = "Top crews";
export const TOP_CLUBS_WORLDWIDE = "Worldwide";
export const TOP_CLUBS_HOW = "Ranked by league first. Then by time per player this week.";
export const TOP_CLUBS_EMPTY = "No crews here yet. Start one and get it on the board.";
export const TOP_CLUBS_NO_ZIP = "Add your zip code in Settings to see the top crews in your state.";
export function topClubsPlayers(n: number): string {
  return `${n} ${n === 1 ? "player" : "players"}`;
}

// Every fixed sentence, and every built one with example names, for the
// test that holds the words.
export function everyRaceSentence(): string[] {
  const club = "Renegados FC";
  const other = "Haymarket 08s";
  return [
    ...LEAGUE_NAMES.map((_, i) => leagueBadge(i + 1)),
    RACE_TITLE,
    RACE_TITLE_OVER,
    RACE_PER_PLAYER,
    RACE_HOW_LINK,
    RACE_LAST_WEEK,
    RACE_HOW_TITLE,
    ...RACE_HOW_LINES,
    ...[1, 2, 3, 4, 5].map((league) => raceUpLine({ league, places: 2 })),
    raceUpLine({ league: 2, places: 1 }),
    ...[2, 3, 4, 5].map((league) => raceDownLine(league)!),
    ...raceStandingLines({ club, place: 1, gap: 12, ahead: null, next: other, started: true }),
    ...raceStandingLines({ club, place: 1, gap: 0, ahead: other, next: null, started: true }),
    ...raceStandingLines({ club, place: 1, gap: 0, ahead: null, next: null, started: true }),
    ...raceStandingLines({ club, place: 3, gap: 7, ahead: other, next: "Bristow Boys", started: true }),
    ...raceStandingLines({ club, place: 2, gap: 0, ahead: other, next: null, started: true }),
    ...raceStandingLines({ club, place: 1, gap: 0, ahead: null, next: null, started: false }),
    raceNotStartedLine(club, [other]),
    raceNotStartedLine(club, [other, "Bristow Boys"]),
    raceNotStartedLine(club, [other, "Bristow Boys", "Kai's Crew", "Ashburn FC"]),
    raceResultLine({ place: 1, move: 1, leagueAfter: 3 }),
    raceResultLine({ place: 3, move: 0, leagueAfter: 3 }),
    raceResultLine({ place: 5, move: -1, leagueAfter: 2 }),
    RACE_NONE_LINE,
    raceSmallLine(3),
    RACE_SOON_LINE,
    raceCardLine(3, 5),
    raceRecordLine(4),
    clubAuraLabel(4),
    CLUB_AURA_LINE,
    TOP_CLUBS_TITLE,
    TOP_CLUBS_LINK,
    TOP_CLUBS_WORLDWIDE,
    TOP_CLUBS_HOW,
    TOP_CLUBS_EMPTY,
    TOP_CLUBS_NO_ZIP,
    topClubsPlayers(12),
  ];
}
