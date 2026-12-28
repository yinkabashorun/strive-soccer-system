import { useQuery } from "@tanstack/react-query";
import { APP_API, type AppCrewChoices, type AppCrewShareAnswer, type AppPinAnswer, type AppVideoUpload } from "@shared/app-contract";
import { api } from "./client";
import { freeKeys } from "./free";
import { queryClient } from "./queryClient";

// THE SOCIAL BATCH (122, lib/elite/social-batch.ts): the phone's calls. Every
// rule is on the server; these only carry what was tapped.

type Ok = { ok: boolean; error?: string };

// Pin one of your own posts to the top of your profile, or unpin it.
export async function pinPost(post: string, on: boolean): Promise<AppPinAnswer> {
  const res = await api<AppPinAnswer>(APP_API.freePins, { method: "POST", body: { post, on } });
  await queryClient.invalidateQueries({ queryKey: freeKeys.profiles });
  return res;
}

// A friend tagged on a post takes themselves off it.
export async function leaveTaggedPost(post: string): Promise<Ok> {
  const res = await api<Ok>(APP_API.freeTags, { method: "POST", body: { post } });
  await queryClient.invalidateQueries({ queryKey: freeKeys.profiles });
  return res;
}

// The crews this player is in, for "Share to my crew".
export const crewChoicesKey = ["free", "crew-share"] as const;
export function useCrewChoices(enabled: boolean) {
  return useQuery({ queryKey: crewChoicesKey, queryFn: () => api<AppCrewChoices>(APP_API.freeCrewShare), enabled, staleTime: 60_000 });
}
export const fetchCrewChoices = () => queryClient.fetchQuery({ queryKey: crewChoicesKey, queryFn: () => api<AppCrewChoices>(APP_API.freeCrewShare), staleTime: 60_000 });
export const shareToCrew = (post: string, crew: string) => api<AppCrewShareAnswer>(APP_API.freeCrewShare, { method: "POST", body: { post, crew } });

// Where a finish video goes: a one-time address in the player's own folder.
export const startVideoUpload = (type: "video/mp4" | "video/quicktime", bytes: number) =>
  api<AppVideoUpload>(APP_API.freeVideo, { method: "POST", body: { type, bytes } });
