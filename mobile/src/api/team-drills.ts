import { useQuery } from "@tanstack/react-query";
import { APP_API, appTeamDrillsCoachPath, type AppDrillBank } from "@shared/app-contract";
import type { AppTeamDrills, AppTeamDrillsCoach } from "@shared/team-drills";
import { hasFreeApp } from "@/navigation";
import { api } from "./client";
import { useMe } from "./queries";
import { queryClient } from "./queryClient";

// Team drills (117, app/api/app/free/team-drills): drills a team's coach
// picked from the drill bank this week. Every rule is the server's. Before
// 117 is applied the player's card is null and the coach is told they are
// not switched on.
export const teamDrillKeys = {
  mine: ["free", "team-drills"] as const,
  coach: (id: string) => ["free", "team-drills", "coach", id] as const,
  bank: (id: string) => ["free", "team-drills", "bank", id] as const,
};

// The player's "From Coach" card (null: no team, or nothing picked).
export function useTeamDrills() {
  const me = useMe().data;
  const free = hasFreeApp(me?.state, "ready") && me?.kid !== true;
  return useQuery({
    queryKey: teamDrillKeys.mine,
    queryFn: async () => (await api<{ drills: AppTeamDrills | null }>(APP_API.freeTeamDrills)).drills,
    enabled: free,
  });
}

export function useTeamDrillsCoach(id: string | undefined) {
  return useQuery({
    queryKey: teamDrillKeys.coach(id ?? ""),
    queryFn: async () => (await api<{ coach: AppTeamDrillsCoach }>(appTeamDrillsCoachPath(id ?? ""))).coach,
    enabled: Boolean(id),
  });
}

export function useTeamDrillsBank(id: string | undefined, on: boolean) {
  return useQuery({
    queryKey: teamDrillKeys.bank(id ?? ""),
    queryFn: async () => (await api<{ bank: AppDrillBank }>(appTeamDrillsCoachPath(id ?? "", true))).bank,
    enabled: Boolean(id) && on,
    staleTime: 10 * 60_000,
  });
}

export const saveTeamDrills = (team: string, drillIds: string[]) =>
  api<{ ok: boolean; line?: string; error?: string }>(APP_API.freeTeamDrills, { method: "POST", body: { do: "set", team, drillIds } });

export function refreshTeamDrills(): Promise<unknown> {
  return queryClient.invalidateQueries({ queryKey: teamDrillKeys.mine });
}
