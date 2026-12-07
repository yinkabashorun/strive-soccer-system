import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/elite/session";
import { nyToday } from "@/lib/elite/time";
import { FREE_WEEK } from "@/lib/elite/tracker";
import { cleanPeriod } from "@/lib/elite/club-coaches";
import { clubCoachViewFor } from "@/lib/elite/club-coaches-server";
import { ClubCoachView } from "@/components/elite/ClubCoachView";
import { FreeTopBar } from "@/components/elite/FreeTopBar";

export const metadata = { title: "Coach view · Strive Soccer" };
export const dynamic = "force-dynamic";

// THE COACH VIEW of one club, for one of its coaches (102). Anyone else, a
// member of the club and its captain included, gets a not-found page: the
// page says nothing about a club they do not coach. Strive staff read the
// same table at /coach/free/club/[id] (this layout sends staff to /coach).
export default async function ClubCoachPage({ params, searchParams }: { params: { id: string }; searchParams: { period?: string } }) {
  const viewer = await getViewer();
  if (!viewer) redirect(`/login?next=${FREE_WEEK}`);
  const view = await clubCoachViewFor(viewer, params.id, cleanPeriod(searchParams.period), nyToday());
  if (typeof view === "string") notFound();
  return (
    <div>
      <FreeTopBar back="/log/clubs" />
      <ClubCoachView view={view} base={`/log/club/${params.id}/coach`} />
    </div>
  );
}
