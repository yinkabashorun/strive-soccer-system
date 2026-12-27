import { hasFreeApp } from "@/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  APP_API,
  appProfilePath,
  appCommentPath,
  appCommentsPath,
  type AppComments,
  type AppBlocked,
  type AppDoorAnswer,
  type AppFreeFeed,
  type AppFreeWeek,
  type AppFreeYou,
  type AppFriends,
  type AppJoinOpen,
  type AppOffer,
  type AppProfile,
  type AppUpgradeStart,
  type AppAffiliateAttach,
  type AppDiscovery,
  type AppFriendRequestAnswer,
  type AppInvitedAnswer,
  type AppPublicBoard,
  type AppSearch,
} from "@shared/app-contract";
import { SEARCH_MIN_CHARS } from "@shared/discovery";
import { searchQuery } from "@shared/people-search";
import type { FreeAnswers } from "@shared/free-intake";
import type { Kind } from "@shared/tracker";
import type { Multipart } from "@shared/upload-body";
import type { AppWeekCard } from "@shared/app-contract";

import { inviteAsTyped, type AppInvite, type AskedInvite } from "@shared/friend-link";
import { ApiError, api } from "./client";
import { keys, useMe } from "./queries";
import { queryClient } from "./queryClient";

// The free app's calls (app/api/app/free/*). Every rule is the website's
// own, on the server; these only carry what was tapped.

export const freeKeys = {
  open: ["free", "open"] as const,
  offer: ["free", "offer"] as const,
  feed: ["free", "feed"] as const,
  week: ["free", "week"] as const,
  you: ["free", "you"] as const,
  profiles: ["free", "profile"] as const,
  profile: (id: string) => ["free", "profile", id] as const,
  comments: (postId: string) => ["free", "comments", postId] as const,
  blocked: ["free", "blocked"] as const,
  friends: ["free", "friends"] as const,
  search: (q: string) => ["free", "search", q] as const,
  board: ["free", "board"] as const,
  discovery: ["free", "discovery"] as const,
  invite: (code: string, kind: string | null) => ["free", "invite", code, kind] as const,
};

// Is free sign-up open? Asked from the sign-in screen, signed out.
export function useJoinOpen() {
  return useQuery({
    queryKey: freeKeys.open,
    queryFn: () => api<AppJoinOpen>(APP_API.freeOpen, { open: true }),
    staleTime: 60_000,
    retry: 3,
  });
}

function useIsFree(stage?: "ready"): boolean {
  return hasFreeApp(useMe().data?.state, stage);
}

export function useOffer() {
  const free = useIsFree();
  return useQuery({
    queryKey: freeKeys.offer,
    queryFn: () => api<AppOffer>(APP_API.freeOffer),
    enabled: free,
    staleTime: 60_000,
    // "quiz first" (a player who came in by the door) is an answer, not a
    // failure to try again: the offer screen opens the quiz at once
    retry: (count, error) => !(error instanceof ApiError && error.status === 409) && count < 2,
  });
}

export function useFeed() {
  const free = useIsFree("ready");
  return useQuery({ queryKey: freeKeys.feed, queryFn: () => api<AppFreeFeed>(APP_API.freeFeed), enabled: free });
}

// The feed read again now, whatever is on screen: the training card reads a
// session's post back from it (src/card-source.ts sessionCardFrom).
export function fetchFeedNow(): Promise<AppFreeFeed> {
  return queryClient.fetchQuery({ queryKey: freeKeys.feed, queryFn: () => api<AppFreeFeed>(APP_API.freeFeed), staleTime: 0 });
}

export function useFreeWeek() {
  const free = useIsFree("ready");
  return useQuery({ queryKey: freeKeys.week, queryFn: () => api<AppFreeWeek>(APP_API.freeWeek), enabled: free });
}

// The week (and its friends board) read again now, whatever is on screen:
// the moment after a post shows the ring and the friend passed from it
// (src/posted-now.ts).
export function fetchWeekNow(): Promise<AppFreeWeek> {
  return queryClient.fetchQuery({ queryKey: freeKeys.week, queryFn: () => api<AppFreeWeek>(APP_API.freeWeek), staleTime: 0 });
}

export function useFreeYou() {
  const free = useIsFree("ready");
  return useQuery({ queryKey: freeKeys.you, queryFn: () => api<AppFreeYou>(APP_API.freeYou), enabled: free });
}

// One player's profile ("me" is your own): only you, your friends and the
// coaches are ever sent one, so anyone else is a 404 and the screen says so.
export function useProfile(id: string | undefined) {
  const free = useIsFree("ready");
  return useQuery({
    queryKey: freeKeys.profile(id ?? ""),
    queryFn: async () => (await api<{ profile: AppProfile }>(appProfilePath(id as string))).profile,
    enabled: free && Boolean(id),
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  });
}

// The players you blocked, so a block can be taken back (Settings).
export function useBlocked() {
  const free = useIsFree("ready");
  return useQuery({ queryKey: freeKeys.blocked, queryFn: () => api<AppBlocked>(APP_API.freeBlocked), enabled: free });
}

// Everything the free tabs show changes when something is logged.
export function refreshFree(): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: freeKeys.feed }),
    queryClient.invalidateQueries({ queryKey: freeKeys.week }),
    queryClient.invalidateQueries({ queryKey: freeKeys.you }),
    queryClient.invalidateQueries({ queryKey: freeKeys.profiles }),
    queryClient.invalidateQueries({ queryKey: freeKeys.blocked }),
    queryClient.invalidateQueries({ queryKey: freeKeys.board }),
    // a kid account's own Train, Week and You (kid mode, 116)
    queryClient.invalidateQueries({ queryKey: keys.kidHome }),
  ]);
}

type Ok = { ok: boolean; error?: string };

export const saveIntake = (answers: FreeAnswers) => api<Ok>(APP_API.freeIntake, { method: "POST", body: { answers } });
// The door (app/onboarding/index.tsx, src/CodeDoor.tsx): a teammate's or a
// club's code, typed once by a new free account.
export const enterCode = (code: string) => api<AppDoorAnswer>(APP_API.freeCode, { method: "POST", body: { code } });
// quizFirst: this build opens the quiz before the 3 free days (Dec 12 2026)
export const startUpgrade = () =>
  api<AppUpgradeStart>(APP_API.freeUpgrade, { method: "POST", body: { quizFirst: true }, timeoutMs: 30_000 });
// The box beside Join: an affiliate's code onto this account (099)
export const sendAffiliateCode = (code: string) => api<AppAffiliateAttach>(APP_API.affiliateCode, { method: "POST", body: { code } });
export const confirmUpgrade = () => api<{ active: boolean }>(APP_API.freeUpgradeConfirm, { method: "POST", timeoutMs: 30_000 });
export const sendPost = (upload: Multipart) => api<Ok & { id?: string }>(APP_API.freePost, { method: "POST", upload, timeoutMs: 90_000 });
export const logTraining = (minutes: number, kind: Kind) => api<Ok>(APP_API.freeLog, { method: "POST", body: { minutes, kind } });
export const deleteEntry = (id: string) => api<Ok>(APP_API.freeLog, { method: "DELETE", body: { id } });
// `on`: the state the player's tap asked for (a set, never a blind flip)
export const toggleProps = (id: string, on?: boolean) =>
  api<Ok & { propped?: boolean }>(APP_API.freeProps, { method: "POST", body: on === undefined ? { id } : { id, on } });
export const reportPost = (id: string, reason: string) => api<Ok>(APP_API.freeReport, { method: "POST", body: { id, reason } });
// COMMENTS ON POSTS (105): only on a post this player may see; the server
// checks it again, and the word filter, and the 30 a day.
export function useComments(postId: string | undefined) {
  const free = useIsFree("ready");
  return useQuery({
    queryKey: freeKeys.comments(postId ?? ""),
    queryFn: () => api<AppComments>(appCommentsPath(postId as string)),
    enabled: free && Boolean(postId),
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  });
}
export const addComment = (post: string, body: string) => api<Ok & { id?: string }>(APP_API.freeComments, { method: "POST", body: { post, body } });
export const deleteComment = (id: string) => api<Ok>(appCommentPath(id), { method: "DELETE" });
export const reportComment = (id: string, reason: string) => api<Ok>(APP_API.freeCommentReport, { method: "POST", body: { id, reason } });
// A post's count changes on the feed and the profiles once a comment is
// written, deleted or reported.
export function refreshComments(postId: string): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: freeKeys.comments(postId) }),
    queryClient.invalidateQueries({ queryKey: freeKeys.feed }),
    queryClient.invalidateQueries({ queryKey: freeKeys.profiles }),
  ]);
}
export const blockPlayer = (id: string) => api<Ok>(APP_API.freeBlock, { method: "POST", body: { id } });
export const removeFriend = (id: string) => api<Ok>(appProfilePath(id), { method: "POST", body: { do: "remove" } });
export const reportProfile = (id: string, what: "photo" | "line") => api<Ok>(appProfilePath(id), { method: "POST", body: { do: what === "photo" ? "report_photo" : "report_line" } });
export const unblockPlayer = (id: string) => api<Ok>(APP_API.freeBlocked, { method: "POST", body: { id } });
export const answerFriend = (id: string, accept: boolean) => api<Ok>(APP_API.freeFriend, { method: "POST", body: { id, accept } });
// SEARCH YOUR FRIENDS (app/search.tsx): the player's accepted friends, and
// nobody else; who matches what was typed is decided on the phone
// (lib/elite/people-search.ts). New people come in by link only.
export function useFriends() {
  const free = useIsFree("ready");
  return useQuery({ queryKey: freeKeys.friends, queryFn: () => api<AppFriends>(APP_API.freeFriends), enabled: free, staleTime: 30_000 });
}
// FIND ANYONE (Dec 7 2026, app/search.tsx): every findable player by the
// start of a name or @username, asked of the server from two letters on
// (lib/elite/discovery.ts decides who comes back).
export function useSearch(raw: string) {
  const free = useIsFree("ready");
  const q = searchQuery(raw);
  return useQuery({
    queryKey: freeKeys.search(q),
    queryFn: () => api<AppSearch>(`${APP_API.freeSearch}?q=${encodeURIComponent(q)}`),
    enabled: free && q.length >= SEARCH_MIN_CHARS,
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });
}
// "Add" beside a player in search or on a profile: a friend request
export const requestFriendById = (id: string) => api<AppFriendRequestAnswer>(APP_API.freeFriendRequest, { method: "POST", body: { id } });
// "Who invited you?": the friend who brought a new player in (lib/elite/free-door.ts)
export const nameInviter = (id: string) => api<AppInvitedAnswer>(APP_API.freeInvited, { method: "POST", body: { id } });
// THE PUBLIC BOARD, "Top players this week" (the Week tab's Everyone)
export function usePublicBoard() {
  const free = useIsFree("ready");
  return useQuery({ queryKey: freeKeys.board, queryFn: () => api<AppPublicBoard>(APP_API.freeBoard), enabled: free, staleTime: 60_000 });
}
// The switch in Settings, "Show me in search and on the leaderboard" (101)
export function useDiscovery(enabled: boolean) {
  return useQuery({ queryKey: freeKeys.discovery, queryFn: () => api<AppDiscovery>(APP_API.freeDiscovery), enabled, staleTime: 60_000 });
}
export async function setDiscovery(change: { on?: boolean; private?: boolean; feature?: boolean }): Promise<AppDiscovery> {
  const saved = await api<AppDiscovery>(APP_API.freeDiscovery, { method: "POST", body: change });
  queryClient.setQueryData(freeKeys.discovery, saved);
  void queryClient.invalidateQueries({ queryKey: freeKeys.board });
  return saved;
}
// An invite link a player opened (app/friend/link.tsx): who it is from,
// read before anything is sent. A link that is no invite is an answer,
// not a failure to try again.
export function useInvite(asked: AskedInvite | null) {
  const free = useIsFree("ready");
  return useQuery({
    queryKey: freeKeys.invite(asked?.code ?? "", asked?.kind ?? null),
    queryFn: () => api<AppInvite>(`${APP_API.freeCode}?code=${asked!.code}${asked!.kind ? `&kind=${asked!.kind}` : ""}`),
    enabled: free && Boolean(asked),
    staleTime: 60_000,
    retry: (count, error) => !(error instanceof ApiError && error.status === 400) && count < 2,
  });
}
// The invite screen's one button: the door's own route, which asks the way
// the website's link does (a friend request, or the club's captain).
export const sendInvite = (asked: AskedInvite) => enterCode(inviteAsTyped(asked));
// Share my week: the player's own week as a story-size picture, drawn on
// the server, with the words that go with it (src/ShareWeekRow.tsx).
export const getWeekCard = () => api<AppWeekCard>(APP_API.freeWeekCard, { timeoutMs: 30_000 });

// After anything that can change where this account belongs (the quiz, the
// week's set-up, a checkout): read who this is again and let the
// gatekeeper follow it.
export function rereadMe(): Promise<unknown> {
  return queryClient.invalidateQueries({ queryKey: keys.me });
}

// PASS THE BALL (Dec 27 2026, lib/elite/ball.ts): today's ball, and a pass.
export const ballKey = ["free", "ball"] as const;
// The ball read again now (the screen after a session or a post asks right
// after the training was written).
export function fetchBallNow() {
  return queryClient.fetchQuery({ queryKey: ballKey, queryFn: () => api<import("@shared/app-contract").AppBall>(APP_API.freeBall), staleTime: 0 });
}
export function useBall() {
  const free = useIsFree("ready");
  return useQuery({ queryKey: ballKey, queryFn: () => api<import("@shared/app-contract").AppBall>(APP_API.freeBall), enabled: free, staleTime: 30_000 });
}
export const passBallTo = (to: string) => api<Ok>(APP_API.freeBall, { method: "POST", body: { to } });
