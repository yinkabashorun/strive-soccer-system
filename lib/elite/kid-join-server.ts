// KID MODE (116, lib/elite/kid-mode.ts): making a kid account. Called by
// the free sign-up route (app/api/elite/auth/join) only when the birthday
// says under 13, the form says a parent is finishing it, and the database
// can hold a kid account (kidModeReady). Server only.
//
// What is created: the login (the PARENT's email and password), the
// profile (the player's first name and last initial only), one
// elite_trackers row marked kid with the parent's name, and the parent's
// recorded agreement (elite_consents, source kid_parent, the parent's
// typed name). Never a friend request, a club request, a referral, a zip
// code or a phone: a kid is never among other players.
import { NextResponse } from "next/server";
import { createServiceClient } from "./supabase/server";
import { establishSession } from "./session-start";
import { sendFirstCode } from "./email-confirm-server";
import { recordConsent } from "./legal-server";
import { getTargetTable } from "./tracker-server";
import { DOOR_SEASON } from "./free-door";
import { freeLanding, newReferralCode, recommendation, type Birth } from "./tracker";
import { KID_TICK_BOX, cleanKidJoin, kidDisplayName, kidJoinProblem, type KidJoinInput } from "./kid-mode";

const FAILED = "We couldn't create the account. Please try again.";

export async function joinKid(
  body: KidJoinInput & { agreed?: { parent?: unknown } },
  birth: Birth,
  userAgent: string | null
): Promise<Response> {
  // the parent's one box, ticked by the parent, never by default
  if (body.agreed?.parent !== true) {
    return NextResponse.json({ error: KID_TICK_BOX, reason: "field", step: "agree" }, { status: 400 });
  }
  const problem = kidJoinProblem(body);
  const fields = cleanKidJoin(body);
  if (problem || !fields) {
    return NextResponse.json({ error: problem?.message ?? FAILED, reason: "field", step: problem?.step ?? "kid" }, { status: 400 });
  }
  const admin = createServiceClient();
  if (!admin) return NextResponse.json({ error: FAILED }, { status: 503 });

  const name = kidDisplayName(fields);
  const { data: created, error: createErr } = await admin.auth.admin.createUser({
    email: fields.email,
    password: fields.password,
    email_confirm: true,
    user_metadata: { full_name: name },
    app_metadata: { role: "player" },
  });
  if (createErr || !created?.user) {
    const msg = createErr?.message?.includes("already") ? "An account with that email already exists. Sign in instead." : FAILED;
    return NextResponse.json({ error: msg }, { status: 400 });
  }
  const userId = created.user.id;
  const undo = async () => {
    await admin.auth.admin.deleteUser(userId).catch(() => undefined);
  };

  await admin.from("elite_profiles").upsert({ id: userId, role: "player", full_name: name, email: fields.email });

  const target = recommendation(await getTargetTable().catch(() => []), DOOR_SEASON).minutes;
  let made = false;
  for (let attempt = 0; attempt < 4 && !made; attempt++) {
    const { error } = await admin.from("elite_trackers").insert({
      profile_id: userId,
      target_minutes: target,
      birth_year: birth.year,
      birth_month: birth.month,
      // unique and required on every free account; a kid is never shown it
      referral_code: newReferralCode(),
      kid: true,
      parent_name: fields.parentName,
    });
    made = !error;
  }
  if (!made) {
    await undo();
    return NextResponse.json({ error: FAILED }, { status: 500 });
  }

  // never findable, never featured, always private (the database holds the
  // same on every write of the profile, 116)
  await admin
    .from("elite_profiles")
    .update({ discoverable: false, feature_instagram: false, private_account: true })
    .eq("id", userId)
    .then(() => undefined, () => undefined);

  // The parent's agreement, with the parent's typed name. A kid account
  // never exists without it on record.
  const recorded = await recordConsent({ profileId: userId, source: "kid_parent", guardianName: fields.parentName, userAgent });
  if (!recorded) {
    await undo();
    return NextResponse.json({ error: FAILED }, { status: 500 });
  }

  // the code that confirms the email goes to the parent (093)
  await sendFirstCode(userId);
  const signedIn = await establishSession(fields.email, fields.password);
  return NextResponse.json({ ok: true, signedIn, kid: true, next: freeLanding(false) });
}
