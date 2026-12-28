import { useQuery } from "@tanstack/react-query";
import { appCrewHomePath, type AppClubAnswer } from "@shared/app-contract";
import type { CrewHome, CrewReportReason } from "@shared/crew-chat";
import { hasFreeApp } from "@/navigation";
import { api } from "./client";
import { useMe } from "./queries";
import { queryClient } from "./queryClient";
import { clubKeys } from "./clubs";

// THE CREW HOME AND THE CREW CHAT (121): app/api/app/free/clubs/[id]/home.
// Every rule is the server's (lib/elite/crew-chat-server.ts): members only,
// the word filter, blocks both ways, 200 messages a day. These carry only
// what was tapped. Under clubKeys.all, so refreshing the clubs refreshes it.
export const crewKeys = {
  home: (id: string) => [...clubKeys.all, "crew", id, "home"] as const,
  chat: (id: string) => [...clubKeys.all, "crew", id, "chat"] as const,
};

function useInFreeApp(): boolean {
  return hasFreeApp(useMe().data?.state, "ready");
}

// The crew home (its newest messages), or the whole chat.
export function useCrewHome(id: string | undefined, all = false) {
  const free = useInFreeApp();
  return useQuery({
    queryKey: all ? crewKeys.chat(id ?? "") : crewKeys.home(id ?? ""),
    queryFn: async () => (await api<{ home: CrewHome }>(appCrewHomePath(id ?? "", all))).home,
    enabled: free && Boolean(id),
    refetchInterval: all ? 15_000 : 60_000,
  });
}

export function refreshCrew(id: string): Promise<unknown> {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: crewKeys.home(id) }),
    queryClient.invalidateQueries({ queryKey: crewKeys.chat(id) }),
    queryClient.invalidateQueries({ queryKey: clubKeys.list }),
  ]);
}

const post = (id: string, body: unknown) => api<AppClubAnswer>(appCrewHomePath(id), { method: "POST", body });

export const sendCrewMessage = (club: string, body: string) => post(club, { do: "send", body });
export const deleteCrewMessage = (club: string, id: string) => post(club, { do: "delete", id });
export const reportCrewMessage = (club: string, id: string, reason: CrewReportReason) => post(club, { do: "report", id, reason });
export const propsCrewMessage = (club: string, id: string, on: boolean) => post(club, { do: "props", id, on });
export const rollCall = (club: string) => post(club, { do: "roll_call" });
export const setCrewGoal = (club: string, hours: number | null) => post(club, { do: "goal", hours });
export const markCrewRead = (club: string) => post(club, { do: "read" });
