import { appRoute } from "@/lib/elite/app-api";
import { appFriendsFor } from "@/lib/elite/free-app-server";

// Search your friends (lib/elite/people-search.ts): the caller's ACCEPTED
// friends, and nobody else. New people are found only by their link.
//   GET  { friends: [{ id, name, initials, username, photo }] }
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "free-friends", access: "free_app" }, async ({ viewer }) => appFriendsFor(viewer));
