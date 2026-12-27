// Reading the kid columns of a free account (migration 116,
// lib/elite/kid-mode.ts). Until 116 is applied the columns are not there:
// every read then answers "not a kid", so the app behaves exactly as it did
// before kid mode. A missing column is remembered for a few minutes, so a
// database without 116 is not asked a failing question on every request;
// once 116 is applied every server sees the columns within that time.
export const KID_COLUMNS = "kid, parent_name";

const RETRY_MS = 5 * 60_000;
let missingUntil = 0;

export function kidColumnsMissingError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return ["42703", "PGRST204"].includes(error.code ?? "") || /\b(kid|parent_name)\b/i.test(error.message ?? "");
}

// Should a read ask for the kid columns right now?
export function askKidColumns(now: number = Date.now()): boolean {
  return now >= missingUntil;
}

// A read found no kid columns: do not ask again for a few minutes.
export function noteKidColumnsMissing(now: number = Date.now()): void {
  missingUntil = now + RETRY_MS;
}

// The kid flag as a row holds it: true only when the column says so.
export function kidOf(row: Record<string, unknown> | null | undefined): boolean {
  return Boolean(row && row.kid === true);
}

export function parentNameOf(row: Record<string, unknown> | null | undefined): string | null {
  return row && typeof row.parent_name === "string" ? row.parent_name : null;
}
