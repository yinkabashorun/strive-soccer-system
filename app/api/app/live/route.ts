import { appRoute } from "@/lib/elite/app-api";
import { APP_URL } from "@/lib/elite/app-url";
import { liveCallCardFor, pastShowsFor } from "@/lib/elite/live-call-data";
import { mayUseQuestions, questionsRowFor } from "@/lib/elite/live-questions-server";
import { cardExtraFor } from "@/lib/elite/sunday-live-server";

// THE SUNDAY LIVE CALL, for a member (107; lib/elite/live-call.ts): this
// week's call as the card on Train and on the member Home. Members only
// (the gate), and only a membership whose offer includes the call
// (tiers.ts "liveCall"); anyone else gets { live: null }. The Zoom link is
// in the card only inside the join window, 15 minutes before the start to
// the end. A free player never reaches this route.
//
// The card also carries the questions row (108, live-questions.ts) while
// asking is open: "Ask a question", "3 questions so far". A build before
// it reads the card as before and ignores the row.
//
// Sunday Live in the app (109, sunday-live.ts) adds when it starts (the
// card's countdown), the Watch button once the stream is set up, and the
// faces of who asked. Builds before it ignore all three and keep the Zoom
// button the card has always had.
export const dynamic = "force-dynamic";

export const GET = appRoute({ name: "live", access: "member" }, async ({ viewer, player }) => {
  const card = player ? await liveCallCardFor(player.tier, APP_URL).catch(() => null) : null;
  if (!card || !player) return { live: card };
  const pastShows = (await pastShowsFor(player.tier, APP_URL).catch(() => [])).length;
  if (!mayUseQuestions(player)) return { live: { ...card, questions: null, pastShows } };
  const me = { playerId: player.id, profileId: viewer.profile.id };
  const questions = await questionsRowFor(me).catch(() => null);
  const extra = await cardExtraFor(me, Boolean(questions?.open)).catch(() => null);
  return { live: { ...card, questions, ...(extra ?? {}), pastShows } };
});
