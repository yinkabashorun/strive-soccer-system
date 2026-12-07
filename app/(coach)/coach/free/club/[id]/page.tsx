import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getViewer } from "@/lib/elite/session";
import { nyToday } from "@/lib/elite/time";
import { cleanPeriod } from "@/lib/elite/club-coaches";
import { clubCoachViewFor } from "@/lib/elite/club-coaches-server";
import { ClubCoachView } from "@/components/elite/ClubCoachView";

export const metadata = { title: "Coach view · Strive Soccer" };
export const dynamic = "force-dynamic";

// THE COACH VIEW of one club for Strive staff (102): the same table a
// club's own coach reads at /log/club/[id]/coach. Linked from the Club
// coaches card on /coach/free.
export default async function StaffClubCoachPage({ params, searchParams }: { params: { id: string }; searchParams: { period?: string } }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/coach/free");
  if (viewer.role === "player") redirect("/dashboard");
  const view = await clubCoachViewFor(viewer, params.id, cleanPeriod(searchParams.period), nyToday());
  if (typeof view === "string") notFound();
  return (
    <div>
      <Link href="/coach/free" className="inline-flex min-h-[44px] items-center text-sm text-white/70 underline">
        Back to Free app
      </Link>
      <ClubCoachView view={view} base={`/coach/free/club/${params.id}`} />
    </div>
  );
}
