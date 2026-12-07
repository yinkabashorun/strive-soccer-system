import Link from "next/link";
import { OFFICIAL_WORDS, type AppOfficial, type OfficialMessage } from "@/lib/elite/official-teams";
import { OfficialForms } from "./OfficialForms";

// CLUBS AND TEAMS on the website (103): the app's Official side as plain
// sections above Top clubs. Nothing here for a player on no team who
// coaches and directs nothing: just the two quiet Start buttons.
export function OfficialSection({ o }: { o: AppOfficial }) {
  if (!o.available) return null;
  const any = Boolean(o.team || o.coaching.length || o.directing.length);
  return (
    <section className="pb-4 pt-2">
      {o.team ? (
        <div className="mx-[18px] mt-3 rounded-[20px] bg-[#141414] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">Your team</p>
          <Link href={`/log/club/${o.team.id}`} className="mt-1 block font-display text-[26px] font-black uppercase leading-tight">
            {o.team.name}
          </Link>
          <p className="text-[13px] text-white/60">
            {o.team.org.name}
            {o.team.org.verified ? ` · ${OFFICIAL_WORDS.verified}` : ""} · {o.team.weekTime} this week
          </p>
          {o.team.message ? <Pinned m={o.team.message} /> : null}
          {o.team.place ? <p className="mt-2 text-[13.5px]">{o.team.place}</p> : null}
        </div>
      ) : null}
      {o.club ? (
        <div className="mx-[18px] mt-3 rounded-[20px] bg-[#141414] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">{OFFICIAL_WORDS.competitionTitle}</p>
          <p className="mt-1 text-[13px] text-white/60">{o.club.competition.line}</p>
          {o.club.competition.on ? (
            <ol className="mt-2">
              {o.club.competition.rows.map((r) => (
                <li key={r.id} className={"flex h-10 items-center gap-3 border-b border-white/[0.06] text-[14px] " + (r.mine ? "text-accent" : "")}>
                  <span className="w-5 font-display">{r.place}</span>
                  <span className="flex-1 truncate">{r.name}</span>
                  <span>{r.time} per player</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 break-all text-[13px] text-white/80">{o.club.coachShare.link}</p>
          )}
        </div>
      ) : null}
      {o.coaching.length ? (
        <div className="mx-[18px] mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">Your teams</p>
          {o.coaching.map((t) => (
            <div key={t.id} className="mt-2 rounded-[16px] bg-[#141414] p-3 text-[14px]">
              <p className="font-semibold">{t.name}</p>
              <p className="text-[12.5px] text-white/60">
                {t.players} players · {t.messageSet ? OFFICIAL_WORDS.messageSet : OFFICIAL_WORDS.messageNone}
              </p>
              <p className="mt-1 break-all text-[12.5px] text-white/80">{t.share.link}</p>
            </div>
          ))}
          <p className="mt-2 text-[12.5px] text-white/50">Pin a message and see who&apos;s training in the iPhone app.</p>
        </div>
      ) : null}
      {o.directing.length ? (
        <div className="mx-[18px] mt-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">Your clubs</p>
          {o.directing.map((d) => (
            <div key={d.id} className="mt-2 rounded-[16px] bg-[#141414] p-3 text-[14px]">
              <p className="font-semibold">
                {d.name}
                {d.verified ? <span className="ml-2 text-[12px] text-accent">{OFFICIAL_WORDS.verified}</span> : null}
              </p>
              <p className="mt-1 font-display text-[28px] tracking-[0.1em] text-accent">{d.code}</p>
              <p className="text-[12.5px] text-white/60">{OFFICIAL_WORDS.orgCodeLine}</p>
              <p className="mt-1 break-all text-[12.5px] text-white/80">{d.share.link}</p>
              <p className="mt-1 text-[12.5px] text-white/60">{d.teams.length ? d.teams.map((t) => t.name).join(", ") : OFFICIAL_WORDS.noTeamsYet}</p>
              <p className="mt-1 text-[12px] text-white/50">{d.earnsLine}</p>
            </div>
          ))}
        </div>
      ) : null}
      {!any ? <p className="mx-[18px] mt-2 text-[13px] text-white/60">{OFFICIAL_WORDS.forCoaches}</p> : null}
      <OfficialForms canStartOrg={o.canStartOrg} canStartTeam={o.canStartTeam} />
    </section>
  );
}

export function Pinned({ m }: { m: OfficialMessage }) {
  return (
    <div className="mt-3 rounded-[14px] border border-white/[0.08] p-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">{m.header}</p>
      <p className="mt-1 whitespace-pre-line text-[14px]">{m.body}</p>
      {m.progress ? (
        <>
          <div className="mt-2 h-1.5 rounded-full bg-white/10">
            <div className="h-1.5 rounded-full bg-accent" style={{ width: `${Math.round(m.progress.share * 100)}%` }} />
          </div>
          <p className="mt-1 text-[12px] text-white/60">{m.progress.line}</p>
        </>
      ) : null}
    </div>
  );
}
