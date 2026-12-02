// NEW FRIENDS COME IN BY LINK ONLY (Coach Yinka, Nov 30 2026: "lets make
// it so you can only find new people by link but once a friend is added
// there is a search bar to find those added friends").
//
// A player adds a friend one of two ways, and both are the same link:
//
//   my link      "Send my link": the share sheet, with the player's code
//                and their invite link (lib/elite/free-door.ts).
//   my QR code   the same invite link as a QR code
//                (mobile/app/friend/code.tsx). The other player's iPhone
//                camera reads it and opens the app on the invite
//                (lib/elite/friend-link.ts).
//
// Either way the other player taps once to send a request, and it is a
// request: accepted or declined (072), through the one function every
// request goes through (tracker-server.ts requestFriend).
//
// THE TYPED @USERNAME IS GONE (it was added Nov 26 2026): there is no
// screen to type one into, and the server route that looked one up
// (app/api/app/free/friend/ask) now refuses every call with ADD_BY_LINK, so
// an older build's screen says how a friend is added now and looks nobody
// up. Once friends are added, the search on Friends finds them
// (lib/elite/people-search.ts): accepted friends only.
//
// Pure, and shared with the phone ("@shared/friend-add").

// ---- The words ----------------------------------------------------------
// Coach Yinka, Nov 26 2026, on the You page: "the copy on this page is shit
// when you keep saying they ... it should be like share with your QR code".
// So every line names who it means ("your friend") and never says they,
// them or their; tests/add-friend.test.ts holds it.

// The add-friend button at the top of Friends (Nov 30 2026): its sheet's
// title and first choice. The second choice is ADD_MY_CODE.
export const ADD_FRIEND_TITLE = "Add a friend";
export const ADD_FRIEND_LINK = "Send my link";
export const ADD_MY_CODE = "Show my QR code";
export const ADD_MY_CODE_DETAIL = "Standing next to a friend? Share your QR code.";
// what the old typing route answers every call with (an older build shows it)
export const ADD_BY_LINK = "Add a friend with your link. Send it, or show your QR code, from the Friends tab.";
export const ADD_OFFLINE = "We could not reach the server. Try again in a minute.";

export const MY_CODE_TITLE = "My QR code";
export const MY_CODE_BODY = "Your friend points an iPhone camera at this code. You accept the request, and you see each other's training.";
export const MY_CODE_SEND = "Send my link";
// the invite row on the You page, beside My QR code
export const SEND_LINK_ROW = "Send my link to a teammate";
export const SEND_LINK_DETAIL = "Your teammate joins, you accept, and you see each other's training.";
// what a screen reader says for the picture (and what the tapped pass looks for)
export const MY_CODE_SAID = "Your QR code. A teammate scans it to send you a friend request.";
export function myCodeLine(code: string): string {
  return `My code: ${code}`;
}
