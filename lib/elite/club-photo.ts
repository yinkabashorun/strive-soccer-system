// THE CLUB PHOTO (Coach Yinka, Nov 27 2026: club pictures in the app, yes;
// "for the club photos you need to use a group photo"). Migration 094.
//
// One photo a club: its profile picture. Its captain sets it,
// changes it or takes it off. It is drawn round in the club's crest on the
// Clubs tab and the club's page (Dec 5 2026, his word; it was the backdrop
// before). A club with no photo keeps its shield and colours.
//
// The rules, all in this file so the server, the website and the phone
// read the same ones ("@shared/club-photo"):
//   WHO SETS IT     the club's captain, on a club that has not ended. A
//                   club a coach made has no captain, so nobody sets one
//                   for it; a coach can only take a photo down.
//   WHO IS SENT IT  the club's own members and the coaches. Nobody else is
//                   ever sent the photo or a link to it: a club near you,
//                   the club across the weekly matchup and a club on a
//                   friend's profile keep the crest.
//   WHO REPORTS IT  a member of the club who is not its captain. It waits
//                   in the coach queue; the reporter is never named to the
//                   club, and stops being sent that photo.
//   THE FILE        a small JPEG in the private bucket, in the club's own
//                   folder, handed out only as a short signed link
//                   (lib/elite/club-photo-server.ts).
//
// Pure: no database, no network.
import { AVATAR_MAX_BYTES, AVATAR_MESSAGE, isCaptain } from "./tracker";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// ---- The file ----------------------------------------------------------------

// A group photo keeps its shape (a team is wider than it is tall), so it
// is not cut square like a profile photo: the phone shrinks it until its
// longest side is this, and the screens crop it to fit.
export const CLUB_PHOTO_EDGE = 1280;
// What the server will take: the profile photo's own limit.
export const CLUB_PHOTO_MAX_BYTES = AVATAR_MAX_BYTES;
// How the phone shrinks it, a step at a time, until it is small enough.
export const CLUB_PHOTO_SHRINK: readonly { edge: number; compress: number }[] = [
  { edge: CLUB_PHOTO_EDGE, compress: 0.75 },
  { edge: 1080, compress: 0.6 },
  { edge: 800, compress: 0.5 },
];

// clubs/<club id>/photo-<photo id>.jpg: the club's own folder, so the
// photo belongs to the club and not to whoever captains it this month.
export function clubPhotoPath(clubId: string, id: string): string | null {
  return UUID.test(clubId) && UUID.test(id) ? `clubs/${clubId}/photo-${id}.jpg` : null;
}

// Is this stored path this club's own photo? Anything that does not match
// the convention is nobody's, and is never signed.
export function ownsClubPhotoPath(path: unknown, clubId: string): path is string {
  if (typeof path !== "string") return false;
  const [root, folder, file, ...more] = path.split("/");
  const m = /^photo-([0-9a-f-]{36})\.jpg$/.exec(file ?? "");
  return more.length === 0 && root === "clubs" && folder === clubId && UUID.test(folder) && Boolean(m) && UUID.test(m?.[1] ?? "");
}

// ---- Where it shows ------------------------------------------------------------

// The club's backdrop and its crest (Coach Yinka, Dec 5 2026: "the club
// photo shows in the backdrop instead of as the pfp"): the club photo is
// the club's profile picture, drawn round in the crest; the backdrop of its
// card and its page is this week's newest training photo the viewer may
// see, otherwise none (the crest's colour).
export function clubBackdrop(training: string | null | undefined): string | null {
  return training || null;
}
export function clubCrestPhoto(own: string | null | undefined): string | null {
  return own || null;
}

// Can a club photo be kept at all? The server sends the field (a link or
// null) once it can; a server from before it sends nothing, and then the
// phone shows no "Club photo" row.
export function clubPhotoOffered(page: { clubPhoto?: string | null }): boolean {
  return page.clubPhoto !== undefined;
}

// ---- Who may do what ----------------------------------------------------------

type ClubRow = { captain_id: string | null; archived_at: string | null };

// Set it, change it, take it off: the captain, on a club that has not
// ended. (A club a coach made has captain_id null until it is given one.)
export function maySetClubPhoto(club: ClubRow, viewerId: string): boolean {
  return isCaptain(club, viewerId);
}

// Who is sent the photo: a member of that club right now, or a coach.
export function maySeeClubPhoto(input: { member: boolean; staff: boolean }): boolean {
  return input.staff || input.member;
}

// Report it: a member who is not the captain (the captain changes the
// club photo, or takes it off).
export function mayReportClubPhoto(input: { captainId: string | null; memberIds: readonly string[]; viewerId: string }): boolean {
  return input.memberIds.includes(input.viewerId) && input.captainId !== input.viewerId;
}

// ---- The words -----------------------------------------------------------------

export const CLUB_PHOTO_WORDS = {
  // the captain's row on Manage
  row: "Club photo",
  rowNone: "Add your club's profile picture.",
  rowSet: "Change the club photo, or take it off.",
  saving: "Saving the club photo.",
  // the picker
  title: "Your club's profile picture",
  line: "Only the players in your club see the club photo. A coach can take it down.",
  take: "Take a photo",
  choose: "Choose from photos",
  remove: "Remove the club photo",
  removeAsk: "Remove the club photo?",
  removeBody: "Your club goes back to its crest. You can add a new club photo any time.",
  // a member, from the club page's menu
  report: "Report the club photo",
  reportAsk: "Report the club photo?",
  reportBody: "For a photo that should not be in the app. A coach looks at the club photo and can take it down. Nobody is told who reported it.",
  reportSend: "Send it to the coaches",
  reportSent: "Sent to the coaches. Thank you.",
  // when something is in the way
  cameraOff: "The camera is turned off for Strive Soccer. Turn it on in Settings, or choose from your photos.",
  cameraFailed: "The camera didn't open. Choose from your photos instead.",
  libraryFailed: "Your photos didn't open. Try again.",
  refused: AVATAR_MESSAGE,
  tooBig: "That photo is too big. Try another one.",
  notSaved: "The club photo wasn't saved. Check your connection and try again.",
  captainOnly: "Only the club's captain can change the club photo.",
  notReady: "Club photos are not ready yet. Try again later.",
  gone: "That club photo is not there any more.",
  tooMany: "That is a lot of photos in a few minutes. Wait a little and try again.",
} as const;

// The one text the coaches get for a reported club photo, the first time
// that photo is reported. Plain, no sign-off.
export function clubPhotoReportText(club: string, url: string): string {
  return `A club photo in the free app was reported (${club}). Look at it here: ${url}`;
}

// ---- The coach queue -------------------------------------------------------------

// One reported club photo, waiting for a coach: the club, the photo, and
// who reported it. Nothing here is ever shown to a player.
export type ReportedClubPhoto = {
  club_id: string;
  name: string;
  captain: string | null;
  photoUrl: string | null; // a signed address, good for a few minutes
  reports: { reporter: string; at: string }[];
};

// What happened to a reported photo: a coach removed it, a coach said no
// action, or the captain replaced or removed it first.
export const CLUB_PHOTO_REPORT_ACTIONS = ["removed", "none", "replaced"] as const;
export type ClubPhotoReportAction = (typeof CLUB_PHOTO_REPORT_ACTIONS)[number];
