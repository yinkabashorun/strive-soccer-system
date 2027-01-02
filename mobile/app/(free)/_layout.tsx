import { useEffect, useState } from "react";
import { NativeTabs } from "expo-router/native-tabs";
import { useMe } from "@/api/queries";
import { useAuth } from "@/auth/session";
import { Holding } from "@/Holding";
import { areaFor, hasTrain } from "@/navigation";
import { color } from "@/theme";
import { ONE_APP_SCREENS, kidTabBar, oneAppTabBar } from "@/tabs";
import { ZipPrompt } from "@/ZipPrompt";
import { useSuggestionsOnReturn } from "@/api/suggestions";
import { useClubs } from "@/api/clubs";

// How long the bar is on screen, still, before the chat dot may join it.
const DOT_AFTER_MS = 1500;

// The one app's tab bar (lib/elite/one-app.ts): Friends, Week, Clubs and
// You for a free player, and the same four with Train in front once Strive
// Pro is on. Pro adds a tab; it never takes one away or swaps the bar for
// another. The same real iPhone tab bar the members' app uses
// (app/(tabs)/_layout.tsx), with the same two rules:
//
// disableAutomaticContentInsets: each tab's page (src/Screen.tsx) leaves its
// own room for the status bar and the tab bar.
//
// The tabs are drawn only for an account that belongs in the free app;
// anyone else gets the holding screen for the moment it takes the root
// layout to send them on.
export default function FreeLayout() {
  const { ready, signedIn } = useAuth();
  const me = useMe();
  // Suggested for you: read again on coming back after a few hours
  useSuggestionsOnReturn();
  // the crew chat's dot on the Crews tab (121): something new since the
  // member last opened it. A dot, never a count. Its gold belongs to the
  // whole bar from the start, so the dot never restyles a bar on screen.
  const crewUnread = useClubs().data?.crewUnread === true;
  const area = ready ? areaFor(signedIn, me.data?.state, me.data?.profileSetup) : null;
  // The dot joins once the bar has settled: one that arrived while the
  // iPhone was still laying the bar out left the tab names cut off.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    setSettled(false);
    if (area !== "free") return;
    const t = setTimeout(() => setSettled(true), DOT_AFTER_MS);
    return () => clearTimeout(t);
  }, [area]);
  if (area !== "free") {
    const failed = ready && signedIn && !me.data && (me.isError || me.isPaused);
    return <Holding failed={failed} busy={me.isFetching} retry={() => void me.refetch()} />;
  }
  const train = hasTrain(me.data?.state);
  // kid mode (116): Train, Week and You, nothing social
  const kid = me.data?.kid === true;
  // in an organization (club-offer.ts): the fourth tab is Team or Organization
  const org = kid ? null : me.data?.org ?? null;
  const bar = kid ? kidTabBar() : oneAppTabBar(train, org);
  // Every screen of the group has its trigger, so the bar is told about
  // each one; a tab this person does not have is hidden, never left out.
  // The bar is built again when Train arrives or goes (the key), so the
  // phone never has to add a tab to a bar that is already on screen.
  const hidden = (Object.keys(ONE_APP_SCREENS) as (keyof typeof ONE_APP_SCREENS)[]).filter((k) => !bar.some((t) => t.key === k));
  return (
    <>
    <NativeTabs key={`${kid ? "kid" : "all"}-${train ? "pro" : "free"}-${org ?? "crews"}`} tintColor={color.bone} iconColor={{ default: color.faint, selected: color.bone }} backgroundColor={color.black} badgeBackgroundColor={color.gold}>
      {bar.map((t) => (
        <NativeTabs.Trigger key={t.route} name={t.route} disableAutomaticContentInsets>
          <NativeTabs.Trigger.Icon sf={{ default: t.sf as never, selected: t.sfSelected as never }} />
          <NativeTabs.Trigger.Label>{t.label}</NativeTabs.Trigger.Label>
          {t.key === "clubs" && crewUnread && settled ? <NativeTabs.Trigger.Badge>{" "}</NativeTabs.Trigger.Badge> : null}
        </NativeTabs.Trigger>
      ))}
      {hidden.map((k) => (
        <NativeTabs.Trigger key={ONE_APP_SCREENS[k].route} name={ONE_APP_SCREENS[k].route} hidden disableAutomaticContentInsets />
      ))}
    </NativeTabs>
    {/* the zip code, asked once (111): until it is saved, or "Remind me
        tomorrow", or "Never" */}
    {kid ? null : <ZipPrompt />}
    </>
  );
}
