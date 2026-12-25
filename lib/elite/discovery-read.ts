// Who is findable (migration 101, elite_profiles.discoverable), read and
// written with the service client. Kept apart from discovery-server.ts so the
// profile reader in tracker-server.ts can ask it without a circle of imports.
//
// FAIL CLOSED. Until 101 is applied the column is not there: then NOBODY reads
// as findable, search finds friends only, the public board is empty, a profile
// opens only for friends, clubmates and coaches (the rule before Dec 7 2026),
// and the switch in Settings is not shown (available: false). The same goes
// for any read that fails: nobody is made findable by an error.
import type { createServiceClient } from "./supabase/server";

type Admin = NonNullable<ReturnType<typeof createServiceClient>>;

// Postgres "column does not exist" (42703), PostgREST's unknown column
// (PGRST204) and its schema-cache miss.
export function missingDiscoveryColumn(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return ["42703", "PGRST204"].includes(error.code ?? "") || /column .*discoverable.* does not exist|Could not find the 'discoverable'/i.test(error.message ?? "");
}

export type Discoverability = { available: boolean; ids: Set<string> };

// Which of these accounts are findable players. Only accounts with role
// "player" are ever returned; staff are never findable.
export async function discoverableAmong(admin: Admin, ids: readonly string[]): Promise<Discoverability> {
  const out = new Set<string>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 200) {
    const { data, error } = await admin
      .from("elite_profiles")
      .select("id")
      .in("id", unique.slice(i, i + 200))
      .eq("role", "player")
      .eq("discoverable", true);
    if (error) return { available: !missingDiscoveryColumn(error), ids: new Set() };
    for (const r of (data as { id: string }[] | null) ?? []) out.add(r.id);
  }
  return { available: true, ids: out };
}

// The account's own switch. available false: 101 is not applied (or the read
// failed), and the switch is not offered.
export async function readDiscoverable(admin: Admin, profileId: string): Promise<{ available: boolean; on: boolean }> {
  const { data, error } = await admin.from("elite_profiles").select("discoverable").eq("id", profileId).maybeSingle();
  if (error || !data) return { available: false, on: false };
  return { available: true, on: (data as { discoverable: boolean | null }).discoverable === true };
}

export async function writeDiscoverable(admin: Admin, profileId: string, on: boolean): Promise<boolean> {
  const { data, error } = await admin.from("elite_profiles").update({ discoverable: on }).eq("id", profileId).select("id");
  return !error && (data?.length ?? 0) > 0;
}

// ---- Private account (104, Dec 10 2026) ----------------------------------
// elite_profiles.private_account. Off (the default): the player's Everyone
// posts show on their profile to any player. On: friends and clubs only, the
// rule before Dec 10. FAIL CLOSED: until 104 is applied, or on any failed
// read, every account reads as private and nothing new is opened.

export function missingPrivateColumn(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return ["42703", "PGRST204"].includes(error.code ?? "") || /private_account/i.test(error.message ?? "");
}

// Of these accounts, the findable players whose posts are open.
export async function openPostsAmong(admin: Admin, ids: readonly string[]): Promise<Set<string>> {
  const out = new Set<string>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 200) {
    const { data, error } = await admin
      .from("elite_profiles")
      .select("id")
      .in("id", unique.slice(i, i + 200))
      .eq("role", "player")
      .eq("discoverable", true)
      .eq("private_account", false);
    if (error) return new Set();
    for (const r of (data as { id: string }[] | null) ?? []) out.add(r.id);
  }
  return out;
}

export async function readPrivate(admin: Admin, profileId: string): Promise<{ available: boolean; on: boolean }> {
  const { data, error } = await admin.from("elite_profiles").select("private_account").eq("id", profileId).maybeSingle();
  if (error || !data) return { available: false, on: true };
  return { available: true, on: (data as { private_account: boolean | null }).private_account !== false };
}

export async function writePrivate(admin: Admin, profileId: string, on: boolean): Promise<boolean> {
  const { data, error } = await admin.from("elite_profiles").update({ private_account: on }).eq("id", profileId).select("id");
  return !error && (data?.length ?? 0) > 0;
}

// ---- Feature me on Strive's Instagram (106, Dec 14 2026) -----------------
// elite_profiles.feature_instagram. ON for every account since 113 (Dec 25
// 2026, his "On for everyone"); a player can turn it off. FAIL CLOSED: until 106 is applied, or on any failed read, nobody is
// featured and the switch is not offered.

export async function readFeature(admin: Admin, profileId: string): Promise<{ available: boolean; on: boolean }> {
  const { data, error } = await admin.from("elite_profiles").select("feature_instagram").eq("id", profileId).maybeSingle();
  if (error || !data) return { available: false, on: false };
  return { available: true, on: (data as { feature_instagram: boolean | null }).feature_instagram === true };
}

export async function writeFeature(admin: Admin, profileId: string, on: boolean): Promise<boolean> {
  const { data, error } = await admin.from("elite_profiles").update({ feature_instagram: on }).eq("id", profileId).select("id");
  return !error && (data?.length ?? 0) > 0;
}
