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

// A club has two images, both its captain's (Dec 5 2026, migration 100):
//   logo      its profile picture, drawn round in the crest (photo_path, 094)
//   backdrop  a wide image behind the top of its page and its card
//             (backdrop_path, 100); without one the backdrop is black
// Every rule in this file holds for both; only the file name and the
// column differ.
export type ClubImageSlot = "logo" | "backdrop";
export const CLUB_IMAGE_SLOTS: readonly ClubImageSlot[] = ["logo", "backdrop"];
export const CLUB_IMAGE_COLUMN: Record<ClubImageSlot, "photo_path" | "backdrop_path"> = { logo: "photo_path", backdrop: "backdrop_path" };
const FILE_PREFIX: Record<ClubImageSlot, string> = { logo: "photo", backdrop: "backdrop" };

// ?slot= on the photo route: "backdrop", otherwise the logo.
export function clubImageSlot(raw: unknown): ClubImageSlot {
  return raw === "backdrop" ? "backdrop" : "logo";
}

// clubs/<club id>/photo-<id>.jpg (the logo) or backdrop-<id>.jpg: the club's
// own folder, so the images belong to the club and not to whoever captains
// it this month.
export function clubImagePath(clubId: string, id: string, slot: ClubImageSlot): string | null {
  return UUID.test(clubId) && UUID.test(id) ? `clubs/${clubId}/${FILE_PREFIX[slot]}-${id}.jpg` : null;
}
export function clubPhotoPath(clubId: string, id: string): string | null {
  return clubImagePath(clubId, id, "logo");
}

// Is this stored path this club's own image of that slot? Anything that
// does not match the convention is nobody's, and is never signed.
export function ownsClubImagePath(path: unknown, clubId: string, slot: ClubImageSlot): path is string {
  if (typeof path !== "string") return false;
  const [root, folder, file, ...more] = path.split("/");
  const m = (slot === "logo" ? /^photo-([0-9a-f-]{36})\.jpg$/ : /^backdrop-([0-9a-f-]{36})\.jpg$/).exec(file ?? "");
  return more.length === 0 && root === "clubs" && folder === clubId && UUID.test(folder) && Boolean(m) && UUID.test(m?.[1] ?? "");
}
export function ownsClubPhotoPath(path: unknown, clubId: string): path is string {
  return ownsClubImagePath(path, clubId, "logo");
}

// ---- Where it shows ------------------------------------------------------------

// The club's backdrop and its crest (Coach Yinka, Dec 5 2026: "the
// emphasis should be on your clubs profile pic / logo and the backdrop
// should just be black and match the app. where they have the option to
// put a backdrop image"): the logo is drawn round in the crest; behind the
// top of the page and the card is the backdrop the captain set, otherwise
// black. A training photo is never the backdrop.
export function clubBackdrop(own: string | null | undefined): string | null {
  return own || null;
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
// The same for the backdrop (100): not sent until the server can keep one.
export function clubBackdropOffered(page: { clubBackdrop?: string | null }): boolean {
  return page.clubBackdrop !== undefined;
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
  // the logo on the captain's Edit club screen
  row: "Club logo",
  rowNone: "Add your club's logo.",
  rowSet: "Change the club logo, or take it off.",
  saving: "Saving the club logo.",
  // the picker
  title: "Your club's logo",
  line: "Only the players in your club see the club logo. A coach can take it down.",
  take: "Take a photo",
  choose: "Choose from photos",
  remove: "Remove the club logo",
  removeAsk: "Remove the club logo?",
  removeBody: "Your club goes back to its crest. You can add a new logo any time.",
  // a member, from the club page's menu: the report covers the logo and
  // the backdrop together
  report: "Report the club's pictures",
  reportAsk: "Report the club's pictures?",
  reportBody: "For a logo or backdrop that should not be in the app. A coach looks and can take both down. Nobody is told who reported it.",
  reportSend: "Send it to the coaches",
  reportSent: "Sent to the coaches. Thank you.",
  // when something is in the way
  cameraOff: "The camera is turned off for Strive Soccer. Turn it on in Settings, or choose from your photos.",
  cameraFailed: "The camera didn't open. Choose from your photos instead.",
  libraryFailed: "Your photos didn't open. Try again.",
  refused: AVATAR_MESSAGE,
  tooBig: "That photo is too big. Try another one.",
  notSaved: "The club logo wasn't saved. Check your connection and try again.",
  captainOnly: "Only the club's captain can change the club's logo and backdrop.",
  notReady: "Club pictures are not ready yet. Try again later.",
  gone: "That club picture is not there any more.",
  tooMany: "That is a lot of photos in a few minutes. Wait a little and try again.",
} as const;

// The backdrop (100): a wide photo behind the top of the club's page.
export const CLUB_BACKDROP_WORDS = {
  row: "Backdrop",
  none: "No backdrop. The top of your club's page is black.",
  add: "Add a backdrop",
  change: "Change backdrop",
  saving: "Saving the backdrop.",
  title: "Your club's backdrop",
  line: "A wide photo across the top of your club's page. Only the players in your club see it.",
  remove: "Remove the backdrop",
  removeAsk: "Remove the backdrop?",
  removeBody: "The top of your club's page goes back to black. You can add a new backdrop any time.",
  notSaved: "The backdrop wasn't saved. Check your connection and try again.",
} as const;

// The captain's Edit club screen, opened from the club's page.
export const CLUB_EDIT_WORDS = {
  button: "Edit club",
  title: "Edit club",
  addLogo: "Add a logo",
  changeLogo: "Change logo",
  logoHint: "A square picture works best. Your crest shows until you add one.",
  name: "Club name",
  saveName: "Save the name",
  saved: "Saved.",
} as const;

// Which words go with which image.
export function clubImageWords(slot: ClubImageSlot) {
  return slot === "backdrop"
    ? { title: CLUB_BACKDROP_WORDS.title, line: CLUB_BACKDROP_WORDS.line, remove: CLUB_BACKDROP_WORDS.remove, removeAsk: CLUB_BACKDROP_WORDS.removeAsk, removeBody: CLUB_BACKDROP_WORDS.removeBody, notSaved: CLUB_BACKDROP_WORDS.notSaved }
    : { title: CLUB_PHOTO_WORDS.title, line: CLUB_PHOTO_WORDS.line, remove: CLUB_PHOTO_WORDS.remove, removeAsk: CLUB_PHOTO_WORDS.removeAsk, removeBody: CLUB_PHOTO_WORDS.removeBody, notSaved: CLUB_PHOTO_WORDS.notSaved };
}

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
  photoUrl: string | null; // the logo, a signed address, good for a few minutes
  backdropUrl?: string | null; // the backdrop (100), the same
  reports: { reporter: string; at: string }[];
};

// What happened to a reported photo: a coach removed it, a coach said no
// action, or the captain replaced or removed it first.
export const CLUB_PHOTO_REPORT_ACTIONS = ["removed", "none", "replaced"] as const;
export type ClubPhotoReportAction = (typeof CLUB_PHOTO_REPORT_ACTIONS)[number];
