// THE FIRST LOOK AT CLUBS (Coach Yinka, Dec 2 2026: "how about the clubs
// tour? i think that should be for the first time you click on clubs").
// Three cards over the Clubs tab the first time a player opens it, built
// like the first-run tour (mobile/src/TourShell.tsx): start your club, win
// the week, champs of the week. The last button starts a club; a quiet one
// opens "Have a club code?". Shown once per account on a phone. Pure words
// and numbers, shared with the phone (mobile/src/ClubsTour.tsx); the
// champs notification is the app's own (lib/elite/notices.ts), word for
// word. The clubs are examples: made-up names, no real club's name or logo.
import { clubChampsNotice } from "./notices";
import { CLUB_CAP } from "./tracker";

export type ClubsTourCard = { key: "club" | "matchup" | "mvp" | "champs"; title: string; line: string; extra: null };

export const CLUBS_TOUR: readonly ClubsTourCard[] = [
  {
    key: "club",
    title: "Start your club.",
    line: `Your team, your pickup crew, or your friends from anywhere. Up to ${CLUB_CAP} players.`,
    extra: null,
  },
  {
    key: "matchup",
    title: "Win the week.",
    line: "Every Monday your club gets matched with another club. More training per player by Sunday night wins.",
    extra: null,
  },
  {
    key: "mvp",
    title: "Be the club's MVP.",
    line: "Most training in your club that week gets the crown. Everyone in the club sees it.",
    extra: null,
  },
  {
    key: "champs",
    title: "Be champs of the week.",
    line: "Win the week and everyone in your club gets the news.",
    extra: null,
  },
];

export const CLUBS_TOUR_LAST = "Start a club";
export const CLUBS_TOUR_CODE = "Have a club code?";

// The example clubs and the week they play.
export const TOUR_CLUB = { id: "tour-renegados", name: "Renegados FC", players: 12, weekMinutes: 860 } as const;
export const TOUR_RIVAL = { id: "tour-haymarket", name: "Haymarket 08s" } as const;
// time per player, in minutes, as the week ends: your club pulls ahead
export const TOUR_MATCHUP = { youFrom: 58, youTo: 84, themFrom: 66, themTo: 72 } as const;

export function tourAheadLine(you: number, them: number): string {
  const gap = Math.abs(you - them);
  if (gap === 0) return "It's tied.";
  const who = you > them ? TOUR_CLUB.name : TOUR_RIVAL.name;
  return `${who} is up ${gap} ${gap === 1 ? "minute" : "minutes"} per player.`;
}

// The club's MVP of the week, the tour's example: Coach Gary (Coach Yinka,
// Dec 5 2026: "Use coach Gary as the MVP"). The words come from clubMvpLine,
// which the club MVP notice will use when it is built.
export const TOUR_MVP = { first: "Gary", weekMinutes: 370 } as const;

export function clubMvpLine(i: { first: string; club: string; minutes: number }): { title: string; body: string } {
  const h = Math.floor(i.minutes / 60);
  const m = i.minutes % 60;
  const time = h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
  return { title: `${i.first} is ${i.club}'s MVP of the week`, body: `${time} last week. Most in the club.` };
}

export function tourMvp(): { title: string; body: string } {
  return clubMvpLine({ first: TOUR_MVP.first, club: TOUR_CLUB.name, minutes: TOUR_MVP.weekMinutes });
}

// The champs notification, exactly as the app sends it.
export function tourChampsNotice(): { title: string; body: string } {
  const n = clubChampsNotice({
    club: TOUR_CLUB.name,
    clubId: TOUR_CLUB.id,
    other: TOUR_RIVAL.name,
    gap: TOUR_MATCHUP.youTo - TOUR_MATCHUP.themTo,
    weekMonday: "2026-11-30",
  });
  return { title: n.title, body: n.body };
}

// Due the first time this account opens Clubs on this phone.
export function clubsTourDue(i: { email: string | null | undefined; seen: string | null | undefined }): boolean {
  const email = (i.email ?? "").trim().toLowerCase();
  if (!email) return false;
  return (i.seen ?? "").trim().toLowerCase() !== email;
}
