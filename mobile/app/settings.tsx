import { whatNotifications } from "@shared/notices";
import { featureOn, isPro } from "@shared/tiers";
import { PRO_MANAGE_ROW } from "@shared/pro-manage";
import { hasTrain } from "@/navigation";
import { Linking, ScrollView, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import Constants from "expo-constants";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SUPPORT_EMAIL, concernMailto } from "@shared/support";
import { useMe } from "@/api/queries";
import { hasFreeApp } from "@/navigation";
import { versionLine } from "@/version";
import { signOutEverywhere } from "@/account";
import { openSite } from "@/links";
import { usePrefs } from "@/prefs";
import { turnOffNotifications, turnOnNotifications } from "@/push";
import { NoticeChoices } from "@/NoticeChoices";
import { MY_ANSWERS_WORDS } from "@shared/my-answers";
import { Body, Card, Hairline, Head, Icon, Label, Press, SettingRow } from "@/ui";
import { useBelowClock } from "@/Screen";
import { color } from "@/theme";
import { CLUB_GAMES_IN_APP } from "@shared/club-games";
import { DISCOVERY_DETAIL, DISCOVERY_ROW, DISCOVERY_SAVE_ERROR, FEATURE_DETAIL, FEATURE_ROW, PRIVATE_DETAIL, PRIVATE_ROW } from "@shared/discovery";
import { setDiscovery, useDiscovery } from "@/api/free";
import { useState } from "react";
import { ZIP_NOT_SET, ZIP_ROW } from "@shared/suggestions";
import { useZip } from "@/api/suggestions";

// Settings: what this phone does (notifications, vibration, the timer's
// tones, drill demos), what the account is told about (one switch per kind
// of notification, and a member's reminder time: src/NoticeChoices.tsx),
// the account (password, sign out, delete), and help.
// Reachable from every screen of the app, the gate and the agreement
// included, so deleting the account is never behind anything.
export default function Settings() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const belowClock = useBelowClock();
  const me = useMe();
  const [p, set] = usePrefs();
  const name = me.data?.viewer.name ?? "";
  // A free account has no sessions: no set timer and no drill demos to
  // switch, and its notifications are about its friends.
  const free = me.data?.state.kind === "free";
  // friends and clubs (a free player, or Strive Elite on top of the free
  // app): a block made there can be taken back here
  // A kid account (kid mode, 116) has none of it: no blocks, no zip, never
  // findable, never featured, always private.
  const social = hasFreeApp(me.data?.state) && me.data?.kid !== true;
  // Show me in search and on the leaderboard (Dec 7 2026, 101): asked of the
  // server, and drawn only once it can be stored
  const discovery = useDiscovery(social);
  const [discoveryError, setDiscoveryError] = useState(false);
  const flipDiscovery = (on: boolean) => {
    setDiscoveryError(false);
    void setDiscovery({ on }).catch(() => setDiscoveryError(true));
  };
  // Feature me on Strive's Instagram (106, Dec 14 2026): the weekly top-5 post
  const flipFeature = (on: boolean) => {
    setDiscoveryError(false);
    void setDiscovery({ feature: on }).catch(() => setDiscoveryError(true));
  };
  // the zip code (111): only for "Near you" suggestions, never shown
  const zip = useZip();
  // the Private account switch (104, Dec 10 2026)
  const flipPrivate = (on: boolean) => {
    setDiscoveryError(false);
    void setDiscovery({ private: on }).catch(() => setDiscoveryError(true));
  };

  return (
    <ScrollView style={[{ flex: 1, backgroundColor: color.black }, belowClock]} contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 40, paddingHorizontal: 20 }}>
      <Press onPress={() => router.back()} style={{ width: 44, height: 44, justifyContent: "center" }} accessibilityLabel="Back">
        <Icon name="back" />
      </Press>
      <Head size={40} style={{ marginTop: 8 }}>
        Settings
      </Head>
      {me.data ? (
        <Body dim size={13.5} style={{ marginTop: 6 }}>
          {me.data.viewer.email}
        </Body>
      ) : null}

      <Section title="This phone">
        <SettingRow
          label="Notifications"
          detail={
            free
              ? CLUB_GAMES_IN_APP
                ? "A friend posts or gives you props, or your crew plans a session or a game. Nothing else."
                : "A friend posts or gives you props, your crew plans a session, or your crew wins the week. Nothing else."
              : whatNotifications({ coachTime: featureOn(me.data?.player?.tier, "coachChat"), friends: hasTrain(me.data?.state) })
          }
          value={p.pushOn}
          onValue={(v) => void (v ? turnOnNotifications() : turnOffNotifications())}
        />
        <Hairline />
        <SettingRow label="Vibration" value={p.vibration} onValue={(v) => set("vibration", v)} />
        {free ? null : (
          <>
            <Hairline />
            <SettingRow label="Sounds" value={p.sound} onValue={(v) => set("sound", v)} />
            <Hairline />
            <SettingRow label="Play drill demos automatically" value={p.autoplay} onValue={(v) => set("autoplay", v)} />
          </>
        )}
      </Section>

      <NoticeChoices>{(rows) => <Section title="Notifications">{rows}</Section>}</NoticeChoices>

      {isPro(me.data?.player?.tier) ? (
        <Section title="Strive Elite">
          <SettingRow label={PRO_MANAGE_ROW} detail="Your payment, or cancel" onPress={() => router.push("/pro-manage" as Href)} />
        </Section>
      ) : null}

      <Section title="Account">
        {/* your goals and every quiz answer (app/answers): for a player in the
            app, not one still at a gate */}
        {me.data?.state.kind === "ok" || me.data?.state.kind === "free" ? (
          <>
            <SettingRow label={MY_ANSWERS_WORDS.row} detail={MY_ANSWERS_WORDS.rowDetail} onPress={() => router.push("/answers" as Href)} />
            <Hairline />
          </>
        ) : null}
        {me.data?.profileSetup ? (
          <>
            <SettingRow
              label="Username"
              detail={me.data.profileSetup.username ? `@${me.data.profileSetup.username}` : undefined}
              onPress={() => router.push("/profile-setup?edit=username")}
            />
            <Hairline />
            <SettingRow label="Profile photo" onPress={() => router.push("/profile-setup?edit=photo")} />
            <Hairline />
          </>
        ) : null}
        {social ? (
          <>
            <SettingRow label="Blocked players" onPress={() => router.push("/blocked")} />
            <Hairline />
            {zip.data?.available ? (
              <>
                <SettingRow label={ZIP_ROW} detail={zip.data.zip ? (zip.data.place ? `${zip.data.place} ${zip.data.zip}` : zip.data.zip) : ZIP_NOT_SET} onPress={() => router.push("/friend/zip?mode=edit" as Href)} />
                <Hairline />
              </>
            ) : null}
            {discovery.data?.available ? (
              <>
                {discovery.data.privateAvailable ? (
                  <>
                    <SettingRow label={PRIVATE_ROW} detail={PRIVATE_DETAIL} value={discovery.data.private === true} onValue={flipPrivate} />
                    <Hairline />
                  </>
                ) : null}
                <SettingRow label={DISCOVERY_ROW} detail={DISCOVERY_DETAIL} value={discovery.data.on} onValue={flipDiscovery} />
                {discovery.data.featureAvailable ? (
                  <>
                    <Hairline />
                    <SettingRow label={FEATURE_ROW} detail={FEATURE_DETAIL} value={discovery.data.feature === true} onValue={flipFeature} />
                  </>
                ) : null}
                {discoveryError ? (
                  <Body size={13} style={{ color: color.danger, paddingHorizontal: 16, paddingBottom: 14 }}>
                    {DISCOVERY_SAVE_ERROR}
                  </Body>
                ) : null}
                <Hairline />
              </>
            ) : null}
          </>
        ) : null}
        <SettingRow label="Change password" onPress={() => router.push("/change-password")} />
        <Hairline />
        <SettingRow label="Sign out" onPress={() => void signOutEverywhere()} />
        <Hairline />
        <SettingRow label="Delete my account" danger onPress={() => router.push("/delete-account")} />
      </Section>

      <Section title="Help">
        <SettingRow label="Support" detail={SUPPORT_EMAIL} onPress={() => openSite("/support")} />
        <Hairline />
        <SettingRow label="Report a concern" onPress={() => Linking.openURL(concernMailto(name))} />
        <Hairline />
        <SettingRow label="Privacy Policy" onPress={() => openSite("/privacy")} />
        <Hairline />
        <SettingRow label="Terms of Service" onPress={() => openSite("/terms")} />
      </Section>

      <Body dim size={12} style={{ textAlign: "center", marginTop: 24 }}>
        {versionLine(Constants.expoConfig?.version, Constants.expoConfig?.ios?.buildNumber)}
      </Body>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 26 }}>
      <Label dim size={13} style={{ marginBottom: 8, marginLeft: 4 }}>
        {title}
      </Label>
      <Card style={{ padding: 0, overflow: "hidden" }}>{children}</Card>
    </View>
  );
}
