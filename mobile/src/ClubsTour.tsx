import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { Image } from "expo-image";
import {
  CLUBS_TOUR,
  CLUBS_TOUR_CODE,
  CLUBS_TOUR_LAST,
  clubsTourDue,
  TOUR_CLUB,
  TOUR_MATCHUP,
  TOUR_RIVAL,
  tourAheadLine,
  tourChampsNotice,
  tourMvp,
  TOUR_MVP,
} from "@shared/clubs-tour";
import Svg, { Path } from "react-native-svg";
import { CHAMPS_MARK } from "@shared/club-matchup-words";
import { fmtDuration } from "@shared/time-trained";
import { FIXTURES } from "@/config";
import { fixtureClubsTour } from "@/api/fixtures";
import { loadPrefs, prefsNow, setPref } from "@/prefs";
import { MyAvatar } from "@/Avatar";
import { Crest } from "@/Crest";
import { Head, Label } from "@/ui";
import {
  CoachFace,
  Pop,
  TourShell,
  tourStyles,
  useSceneTime,
} from "@/TourShell";
import { color, metal } from "@/theme";

// THE FIRST LOOK AT CLUBS (lib/elite/clubs-tour.ts decides every word and
// number): three cards over the Clubs tab the first time a player opens it
// on this phone, in the first-run tour's frame (src/TourShell.tsx). One:
// a club comes together, your photo and your friends'. Two: this week's
// matchup, your club pulling ahead per player. Three: the champs
// notification, the app's own words, and the gold mark. The last button
// starts a club; "Have a club code?" sits under it. Once per account on
// this phone (prefs.clubsTourSeen, by email).
const ICON = require("../assets/icon.png");

export function ClubsTour({
  email,
  onStart,
  onCode,
}: {
  email: string | null | undefined;
  onStart: () => void;
  onCode: () => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadPrefs().then(() => {
      if (!alive) return;
      const seen = prefsNow().clubsTourSeen;
      setOpen(
        FIXTURES
          ? fixtureClubsTour() && seen === ""
          : clubsTourDue({ email, seen }),
      );
    });
    return () => {
      alive = false;
    };
  }, [email]);
  if (!open) return null;
  function close() {
    setOpen(false);
    void setPref("clubsTourSeen", (email ?? "").trim().toLowerCase() || "seen");
  }
  return (
    <TourShell
      cards={CLUBS_TOUR}
      lastLabel={CLUBS_TOUR_LAST}
      onLast={onStart}
      lastQuiet={{ label: CLUBS_TOUR_CODE, onPress: onCode }}
      onClose={close}
      scene={(card, { play, still, stage }) => {
        // a small iPhone's stage: smaller crests, the extras left out
        const small = stage < 260;
        return card.key === "club" ? (
          <ClubScene play={play} still={still} small={small} />
        ) : card.key === "matchup" ? (
          <MatchupScene play={play} still={still} small={small} />
        ) : card.key === "mvp" ? (
          <MvpScene play={play} still={still} small={small} />
        ) : (
          <ChampsScene play={play} still={still} small={small} />
        );
      }}
    />
  );
}

// A number that counts from 0 to `to` between `from` ms and `from + ms`.
function countAt(
  t: number,
  to: number,
  from: number,
  ms: number,
  start = 0,
): number {
  const k = Math.max(0, Math.min(1, (t - from) / ms));
  return Math.round(start + (to - start) * (1 - Math.pow(1 - k, 3)));
}

// ONE: the club's crest and name, then its players pop in: you, then your
// friends; then the club's week counts up.
function ClubScene({
  play,
  still,
  small,
}: {
  play: boolean;
  still: boolean;
  small: boolean;
}) {
  const t = useSceneTime(play, still, 2400);
  const players = countAt(t, TOUR_CLUB.players, 1100, 900);
  const week = countAt(t, TOUR_CLUB.weekMinutes, 1100, 1100);
  return (
    <View
      style={[tourStyles.sceneFill, styles.center, small ? styles.tight : null]}
    >
      <Pop at={80} t={t} still={still}>
        <View style={[styles.crestHalo, small ? { padding: 4 } : null]}>
          <Crest club={TOUR_CLUB} size={small ? 50 : 84} ring="plain" />
        </View>
      </Pop>
      <Head size={small ? 22 : 26} style={{ marginTop: small ? 6 : 12 }}>
        {TOUR_CLUB.name}
      </Head>
      <View style={styles.faces}>
        <Pop at={420} t={t} still={still}>
          <View style={styles.face}>
            <MyAvatar initials="" size={44} />
          </View>
        </Pop>
        <Pop at={620} t={t} still={still}>
          <View style={[styles.face, styles.overlap]}>
            <CoachFace who="yinka" size={44} />
          </View>
        </Pop>
        <Pop at={820} t={t} still={still}>
          <View style={[styles.face, styles.overlap]}>
            <CoachFace who="gary" size={44} />
          </View>
        </Pop>
        <Pop at={1020} t={t} still={still}>
          <View style={[styles.face, styles.overlap, styles.more]}>
            <Label size={13}>{`+${TOUR_CLUB.players - 3}`}</Label>
          </View>
        </Pop>
      </View>
      {small ? null : (
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Head size={22}>{String(players)}</Head>
            <Label dim size={11} style={tourStyles.tracked}>
              PLAYERS
            </Label>
          </View>
          <View style={styles.statLine} />
          <View style={styles.stat}>
            <Head size={22}>{fmtDuration(week)}</Head>
            <Label dim size={11} style={tourStyles.tracked}>
              THIS WEEK
            </Label>
          </View>
        </View>
      )}
    </View>
  );
}

// TWO: this week's matchup. Both clubs' time per player counts up; your
// club pulls ahead and the bar tips to gold.
function MatchupScene({
  play,
  still,
  small,
}: {
  play: boolean;
  still: boolean;
  small: boolean;
}) {
  const t = useSceneTime(play, still, 2600);
  const you = countAt(t, TOUR_MATCHUP.youTo, 600, 1700, TOUR_MATCHUP.youFrom);
  const them = countAt(
    t,
    TOUR_MATCHUP.themTo,
    600,
    1500,
    TOUR_MATCHUP.themFrom,
  );
  const share = you / (you + them);
  return (
    <View
      style={[
        tourStyles.sceneFill,
        { justifyContent: "center" },
        small ? styles.tight : null,
      ]}
    >
      <Label
        dim
        size={12}
        style={[tourStyles.tracked, { textAlign: "center" }]}
      >
        {"THIS WEEK'S MATCHUP"}
      </Label>
      <View style={styles.versus}>
        <Side club={TOUR_CLUB} mins={you} lead={you > them} small={small} />
        <Label dim size={13} style={tourStyles.tracked}>
          VS
        </Label>
        <Side club={TOUR_RIVAL} mins={them} lead={them > you} small={small} />
      </View>
      <View style={styles.split}>
        <View style={[styles.splitYou, { flex: share }]} />
        <View style={[styles.splitThem, { flex: 1 - share }]} />
      </View>
      <Label
        size={13}
        style={{
          textAlign: "center",
          marginTop: 12,
          color: you > them ? color.gold : color.bone,
        }}
      >
        {tourAheadLine(you, them)}
      </Label>
    </View>
  );
}

function Side({
  club,
  mins,
  lead,
  small,
}: {
  club: { id: string; name: string };
  mins: number;
  lead: boolean;
  small: boolean;
}) {
  return (
    <View style={styles.side}>
      <Crest
        club={club}
        size={small ? 40 : 56}
        ring={lead ? "gold" : "plain"}
      />
      <Label size={13} numberOfLines={1} style={{ marginTop: 8 }}>
        {club.name}
      </Label>
      <Head size={22} style={{ color: lead ? color.gold : color.bone }}>
        {fmtDuration(mins)}
      </Head>
      {small ? null : (
        <Label dim size={11}>
          per player
        </Label>
      )}
    </View>
  );
}

// THREE: the club's MVP of the week, Coach Gary. His photo rises in a gold
// ring, the crown drops onto it, his week counts up, and the app's own line
// names him.
function MvpScene({
  play,
  still,
  small,
}: {
  play: boolean;
  still: boolean;
  small: boolean;
}) {
  const t = useSceneTime(play, still, 2400);
  // the notice's own words, read aloud; the card draws the time big
  const words = tourMvp();
  const week = countAt(t, TOUR_MVP.weekMinutes, 900, 1100);
  const crown = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still || !play) return;
    crown.value = 0;
    crown.value = withDelay(
      600,
      withTiming(1, { duration: 480, easing: Easing.out(Easing.back(1.8)) }),
    );
  }, [play, still, crown]);
  const crownStyle = useAnimatedStyle(() => ({
    opacity: crown.value,
    transform: [
      { translateY: -36 * (1 - crown.value) },
      { rotate: `${-14 * (1 - crown.value)}deg` },
    ],
  }));
  const face = small ? 64 : 96;
  return (
    <View
      accessible
      accessibilityLabel={`${words.title}. ${words.body}`}
      style={[tourStyles.sceneFill, styles.center, small ? styles.tight : null]}
    >
      <Label
        size={12}
        style={[tourStyles.tracked, { color: color.gold }]}
      >
        MVP OF THE WEEK
      </Label>
      <View style={{ marginTop: small ? 18 : 30, alignItems: "center" }}>
        <Animated.View style={[styles.crown, crownStyle]}>
          <CrownMark size={small ? 30 : 42} />
        </Animated.View>
        <Pop at={120} t={t} still={still}>
          <View style={styles.mvpRing}>
            <CoachFace who="gary" size={face} />
          </View>
        </Pop>
      </View>
      <Head size={small ? 22 : 28} style={{ marginTop: small ? 8 : 12 }}>
        {TOUR_MVP.first}
      </Head>
      <Label dim size={13}>
        {TOUR_CLUB.name}
      </Label>
      <Head
        size={small ? 20 : 24}
        style={{ marginTop: small ? 6 : 10, color: color.gold }}
      >
        {fmtDuration(week)}
      </Head>
      {small ? null : (
        <Label dim size={11} style={[tourStyles.tracked, { marginTop: 2, textAlign: "center" }]}>
          LAST WEEK. MOST IN THE CLUB.
        </Label>
      )}
    </View>
  );
}

function CrownMark({ size }: { size: number }) {
  return (
    <Svg width={size} height={size * 0.75} viewBox="0 0 40 30">
      <Path
        d="M3 9 L11 17 L20 3 L29 17 L37 9 L34 27 L6 27 Z"
        fill={color.gold}
        stroke={metal.mid}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// FOUR: Sunday night, the notification drops in, the app's own words;
// then the club wears the gold.
function ChampsScene({
  play,
  still,
  small,
}: {
  play: boolean;
  still: boolean;
  small: boolean;
}) {
  const t = useSceneTime(play, still, 2200);
  const note = tourChampsNotice();
  const drop = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still || !play) return;
    drop.value = withDelay(
      250,
      withTiming(1, { duration: 520, easing: Easing.out(Easing.back(1.2)) }),
    );
  }, [play, still, drop]);
  const banner = useAnimatedStyle(() => ({
    opacity: drop.value,
    transform: [{ translateY: -40 * (1 - drop.value) }],
  }));
  return (
    <View
      style={[
        tourStyles.sceneFill,
        { justifyContent: "space-between" },
        small ? styles.tight : null,
      ]}
    >
      <Animated.View style={[styles.banner, banner]}>
        <Image alt="" source={ICON} style={styles.icon} contentFit="cover" />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <View style={styles.bannerTop}>
            <Label dim size={11} style={tourStyles.tracked}>
              STRIVE SOCCER
            </Label>
            <Label dim size={11}>
              now
            </Label>
          </View>
          <Label size={13} style={{ marginTop: 3 }}>
            {note.title}
          </Label>
          <Label dim size={12} style={{ marginTop: 2 }}>
            {note.body}
          </Label>
        </View>
      </Animated.View>
      <View style={small ? styles.champRow : styles.center}>
        <Pop at={1100} t={t} still={still}>
          <View style={[styles.champCrest, small ? { padding: 4 } : null]}>
            <Crest club={TOUR_CLUB} size={small ? 44 : 72} ring="gold" />
          </View>
        </Pop>
        <Pop at={1400} t={t} still={still}>
          <View
            style={[
              styles.champPill,
              small ? { marginTop: 0, marginLeft: 10 } : null,
            ]}
          >
            <Label
              size={12}
              style={[tourStyles.tracked, { color: color.black }]}
            >
              {CHAMPS_MARK.toUpperCase()}
            </Label>
          </View>
        </Pop>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  tight: { padding: 12 },
  champRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  crestHalo: {
    padding: 10,
    borderRadius: 70,
    backgroundColor: "rgba(200,168,88,0.10)",
  },
  faces: { flexDirection: "row", alignItems: "center", marginTop: 14 },
  face: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: color.fill,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: color.fill2,
  },
  overlap: { marginLeft: -10 },
  more: { backgroundColor: color.fill2 },
  stats: { flexDirection: "row", alignItems: "center", marginTop: 16 },
  stat: { alignItems: "center", paddingHorizontal: 18 },
  statLine: { width: 1, height: 34, backgroundColor: color.line },
  versus: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
  },
  side: { width: "42%", alignItems: "center" },
  split: {
    flexDirection: "row",
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    marginTop: 18,
    backgroundColor: color.fill2,
  },
  splitYou: { backgroundColor: metal.mid },
  splitThem: { backgroundColor: color.faint },
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: 12,
    borderRadius: 20,
    backgroundColor: "rgba(40,40,40,0.95)",
    borderWidth: 1,
    borderColor: color.line,
  },
  icon: { width: 36, height: 36, borderRadius: 9 },
  bannerTop: { flexDirection: "row", justifyContent: "space-between" },
  crown: { position: "absolute", top: -26, zIndex: 2 },
  mvpRing: {
    padding: 4,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: color.gold,
  },
  champCrest: {
    padding: 8,
    borderRadius: 60,
    backgroundColor: "rgba(200,168,88,0.14)",
  },
  champPill: {
    marginTop: 12,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: color.gold,
  },
});
