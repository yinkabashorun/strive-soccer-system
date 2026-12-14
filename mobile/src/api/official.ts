import { useQuery } from "@tanstack/react-query";
import { APP_API, appOrgCrestPath, appTeamManagePath, type AppOfficial, type AppOfficialAnswer, type AppTeamManage } from "@shared/app-contract";
import { hasFreeApp } from "@/navigation";
import { saveImageTo } from "@/club-photo";
import { api } from "./client";
import { useMe } from "./queries";
import { queryClient } from "./queryClient";

// Clubs and teams (103, app/api/app/free/official). Every rule is the
// server's; these carry what was tapped. Before 103 is applied the server
// answers { available: false } and the Clubs tab shows only crews.

export const officialKeys = {
  all: ["free", "official"] as const,
  tab: ["free", "official", "tab"] as const,
  team: (id: string) => ["free", "official", "team", id] as const,
};

export function useOfficial() {
  const free = hasFreeApp(useMe().data?.state, "ready");
  return useQuery({ queryKey: officialKeys.tab, queryFn: async () => (await api<{ official: AppOfficial }>(APP_API.freeOfficial)).official, enabled: free });
}

export function useTeamManage(id: string | undefined) {
  const free = hasFreeApp(useMe().data?.state, "ready");
  return useQuery({
    queryKey: officialKeys.team(id ?? ""),
    queryFn: async () => (await api<{ team: AppTeamManage }>(appTeamManagePath(id ?? ""))).team,
    enabled: free && Boolean(id),
  });
}

export function refreshOfficial(): Promise<unknown> {
  return Promise.all([queryClient.invalidateQueries({ queryKey: officialKeys.all }), queryClient.invalidateQueries({ queryKey: ["free", "clubs"] })]);
}

const post = (body: Record<string, unknown>) => api<AppOfficialAnswer>(APP_API.freeOfficial, { method: "POST", body });

export const startOrg = (name: string) => post({ do: "org", name });
export const lookupOrg = (code: string) => post({ do: "lookup", code });
export const startTeamWith = (code: string, name: string, age: string) => post({ do: "team", code, name, age });
export const renameOrg = (id: string, name: string) => post({ do: "org_rename", id, name });
export const newOrgCode = (id: string) => post({ do: "org_code", id });
export const removeOrgTeam = (id: string, team: string) => post({ do: "org_remove_team", id, team });
export const renameTeam = (id: string, name: string) => post({ do: "team_rename", id, name });
export const newTeamCode = (id: string) => post({ do: "team_code", id });
export const endTeam = (id: string) => post({ do: "team_end", id });
export const removeTeamPlayer = (id: string, player: string) => post({ do: "team_remove", id, player });
export const answerTeamRequest = (id: string, player: string, accept: boolean) => post({ do: "team_request", id, player, accept });
export const pinMessage = (id: string, body: string, target: number | null) => post({ do: "pin", id, body, target });
export const reportTeamMessage = (id: string) => post({ do: "report_message", id });
export const saveOrgCrest = (id: string, photo: { uri: string; width: number; height: number }) => saveImageTo(appOrgCrestPath(id), photo);
