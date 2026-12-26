import { useEffect } from "react";
import { AppState } from "react-native";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { APP_API, type AppSuggestion, type AppSuggestionContacts, type AppSuggestions, type AppZip, type AppZipAnswer, type AppZipLookup } from "@shared/app-contract";
import { SUGGESTIONS_STALE_MS, suggestionsStale } from "@shared/suggestions";
import { hasFreeApp } from "@/navigation";
import { prefsNow, setPref } from "@/prefs";
import { readContactHashes } from "@/contact-match";
import { api } from "./client";
import { useMe } from "./queries";
import { queryClient } from "./queryClient";

// SUGGESTED FOR YOU (111, lib/elite/suggestions.ts). Three calls:
//   people you may know   a page at a time (See all loads more on scroll)
//   your contacts         scrambled on this phone, matched on the server,
//                         nothing kept (src/contact-match.ts)
//   the zip code          for "Near you", and the one-time pop-up
export const suggestionKeys = {
  all: ["free", "suggestions"] as const,
  list: ["free", "suggestions", "list"] as const,
  contacts: ["free", "suggestions", "contacts"] as const,
  zip: ["free", "zip"] as const,
};

function useInFreeApp(): boolean {
  return hasFreeApp(useMe().data?.state, "ready");
}

// the x, kept on this phone too: sent along so a server before 111 leaves
// them out as well
function hiddenParam(): string {
  const h = prefsNow().suggestionsHidden;
  return h.length ? `&hide=${h.slice(-100).map(encodeURIComponent).join(",")}` : "";
}

export function useSuggestions() {
  const free = useInFreeApp();
  return useInfiniteQuery({
    queryKey: suggestionKeys.list,
    // later pages carry the first page's day, so a scroll across midnight
    // doesn't reshuffle the list (lib/elite/suggestions-server.ts dayOf)
    queryFn: ({ pageParam }) =>
      api<AppSuggestions>(`${APP_API.freeSuggestions}?offset=${pageParam.offset}${pageParam.day ? `&day=${pageParam.day}` : ""}${hiddenParam()}`),
    initialPageParam: { offset: 0, day: "" },
    getNextPageParam: (last, pages) => (last.next == null ? undefined : { offset: last.next, day: pages[0]?.day ?? last.day ?? "" }),
    enabled: free,
    staleTime: SUGGESTIONS_STALE_MS,
  });
}

// Contacts already on the app: read only once the player allowed contacts
// (the tap on "Find friends from my contacts", or contacts already allowed).
export function useContactSuggestions(allowed: boolean) {
  const free = useInFreeApp();
  return useQuery({
    queryKey: suggestionKeys.contacts,
    queryFn: async (): Promise<AppSuggestionContacts> => {
      const hashes = await readContactHashes();
      if (!hashes || hashes.length === 0) return { items: [] };
      return api<AppSuggestionContacts>(APP_API.freeSuggestionContacts, { method: "POST", body: { hashes }, timeoutMs: 30_000 });
    },
    enabled: free && allowed,
    staleTime: SUGGESTIONS_STALE_MS,
  });
}

// Read the list again: a friend accepted, the zip saved, contacts matched.
export function refreshSuggestions(): Promise<unknown> {
  return queryClient.invalidateQueries({ queryKey: suggestionKeys.all });
}

// The app coming back to the front reads the list again once it is older
// than a few hours (SUGGESTIONS_STALE_MS).
export function useSuggestionsOnReturn(): void {
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") return;
      const at = queryClient.getQueryState(suggestionKeys.list)?.dataUpdatedAt ?? 0;
      if (at && suggestionsStale(at, Date.now())) void refreshSuggestions();
    });
    return () => sub.remove();
  }, []);
}

// The x: off the list on this phone at once, and for good on the server.
export async function hideSuggestion(id: string): Promise<void> {
  const h = prefsNow().suggestionsHidden;
  if (!h.includes(id)) await setPref("suggestionsHidden", [...h, id].slice(-300));
  const drop = (items: AppSuggestion[]) => items.filter((x) => x.id !== id);
  queryClient.setQueryData<{ pages: AppSuggestions[]; pageParams: unknown[] }>(suggestionKeys.list, (d) =>
    d ? { ...d, pages: d.pages.map((p) => ({ ...p, items: drop(p.items) })) } : d
  );
  queryClient.setQueryData<AppSuggestionContacts>(suggestionKeys.contacts, (d) => (d ? { items: drop(d.items) } : d));
  await api(APP_API.freeSuggestions, { method: "POST", body: { hide: id } }).catch(() => undefined);
}

// An Add the server took: "Requested" stays on that player in the lists
// already on this phone (the next list from the server leaves them out).
export function markSuggestionRequested(id: string, relation: "requested" | "friends" = "requested"): void {
  const mark = (items: AppSuggestion[]) => items.map((x) => (x.id === id ? { ...x, relation } : x));
  queryClient.setQueryData<{ pages: AppSuggestions[]; pageParams: unknown[] }>(suggestionKeys.list, (d) =>
    d ? { ...d, pages: d.pages.map((p) => ({ ...p, items: mark(p.items) })) } : d
  );
  queryClient.setQueryData<AppSuggestionContacts>(suggestionKeys.contacts, (d) => (d ? { items: mark(d.items) } : d));
}

// The players this phone has shown in the row (with 5+ friends the row shows
// in the feed only when someone in it is new).
export function markSuggestionsSeen(ids: readonly string[]): void {
  const seen = prefsNow().suggestionsSeen;
  const add = ids.filter((id) => !seen.includes(id));
  if (add.length) void setPref("suggestionsSeen", [...seen, ...add].slice(-500));
}

// ---- The zip code ------------------------------------------------------------

export function useZip() {
  const free = useInFreeApp();
  return useQuery({ queryKey: suggestionKeys.zip, queryFn: () => api<AppZip>(APP_API.freeZip), enabled: free, staleTime: 60_000 });
}

export async function sendZip(change: { zip?: string; later?: boolean; never?: boolean; clear?: boolean }): Promise<AppZipAnswer> {
  const res = await api<AppZipAnswer>(APP_API.freeZip, { method: "POST", body: change });
  queryClient.setQueryData<AppZip>(suggestionKeys.zip, { available: res.available, zip: res.zip, due: res.due });
  if (change.zip !== undefined || change.clear) void refreshSuggestions();
  return res;
}

// Is the zip being typed a real one, and where ("Gainesville, VA")? Asked
// once the 5 digits are in; no sign-in needed (sign-up asks it first).
// data.place null: not a real zip, so it cannot be saved.
export function useZipPlace(zip: string | null) {
  return useQuery({
    queryKey: ["zip-town", zip],
    queryFn: () => api<AppZipLookup>(`${APP_API.zipLookup}?zip=${zip}`, { open: true }),
    enabled: zip !== null,
    staleTime: Infinity,
    retry: 2,
  });
}
