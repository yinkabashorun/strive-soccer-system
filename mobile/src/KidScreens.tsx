import { useState } from "react";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useRouter, type Href } from "expo-router";
import { fmtDuration } from "@shared/time-trained";
import { initialsOf } from "@shared/tracker";
import {
  KID_COURSES,
  KID_DRILLS,
  KID_DRILLS_LINE,
  KID_START,
  KID_TRAIN_LINE,
  KID_TRAIN_TITLE,
  KID_WEEK_EMPTY,
  KID_YOU_PHOTOS,
  KID_YOU_PRIVATE,
} from "@shared/kid-mode";
import type { AppKidHome } from "@shared/app-contract";
import { useKidHome } from "@/api/queries";
import { refreshFree, deleteEntry } from "@/api/free";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { CoursesList } from "@/CoursesList";
import { PhotoViewer, type ViewedPhoto } from "@/PhotoViewer";
import { MyAvatar } from "@/Avatar";
import { useStartPro, SAFARI_LINE } from "@/use-start-pro";
import { PAGE_TOP, Screen } from "@/Screen";
import { tick } from "@/feel";
import { Body, Button, Card, Head, Icon, Label, Press, Ring, SettingRow, Skeleton } from "@/ui";
import { color } from "@/theme";

// KID MODE (116, lib/elite/kid-mode.ts): the three tabs of a kid account.
// Everything here is the kid's OWN training: no friends, no board, no
// clubs, no invites, no level shown to anyone. The photos are seen by this
// account alone. Read in one call (app/api/app/free/kid).

// TRAIN: start the clock, the whole drill bank and every course, free.
export function KidTrain() {
  const router = useRouter();
  return (
    <Screen onRefresh={refreshFree}>
      <View style={{ paddingHorizontal: 20, paddingTop: PAGE_TOP }}>
        <Head size={40}>{KID_TRAIN_TITLE}</Head>
        <Body dim style={{ marginTop: 8 }}>
          {KID_TRAIN_LINE}
        </Body>
        <Button
          style={{ marginTop: 22 }}
          label={KID_START}
          icon={<Icon name="timer" size={20} />}
          onPress={() => {
            tick();
            router.push("/post" as Href);
          }}
        />
        <Press
          onPress={() => {
            tick();
            router.push("/drills" as Href);
          }}
          style={[styles.row, { marginTop: 14 }]}
          accessibilityRole="button"
          accessibilityLabel={`${KID_DRILLS}. ${KID_DRILLS_LINE}`}
        >
          <Icon name="grid" size={20} />
          <View style={{ flex: 1 }}>
            <Label>{KID_DRILLS}</Label>
            <Body dim size={13}>
              {KID_DRILLS_LINE}
            </Body>
          </View>
          <Icon name="chevron" size={16} stroke={color.faint} />
        </Press>
        <Head size={28} style={{ marginTop: 34 }}>
          {KID_COURSES}
        </Head>
      </View>
      <CoursesList />
    </Screen>
  );
}

// WEEK: this week's own time and days, and one quiet card for Strive Elite.
export function KidWeek() {
  const home = useKidHome();
  const k = home.data;
  return (
    <Screen onRefresh={refreshFree}>
      <View style={{ paddingHorizontal: 20, paddingTop: PAGE_TOP }}>
        <Head size={40}>Week</Head>
        {k ? <Body dim style={{ marginTop: 6 }}>{k.label}</Body> : null}
      </View>
      {!k ? (
        <View style={{ paddingHorizontal: 20, marginTop: 20 }}>
          <Skeleton height={220} />
        </View>
      ) : (
        <View style={{ paddingHorizontal: 20 }}>
          <Card style={styles.weekCard}>
            <Ring size={150} stroke={10} value={k.percent / 100}>
              <View style={{ alignItems: "center" }} accessible accessibilityLabel={`${fmtDuration(k.minutes)} this week`}>
                <Head size={32}>{fmtDuration(k.minutes)}</Head>
                <Label dim size={12}>
                  this week
                </Label>
              </View>
            </Ring>
            <View style={styles.strip}>
              {k.strip.map((d) => (
                <View
                  key={d.day}
                  style={styles.day}
                  accessible
                  accessibilityLabel={`${d.letter}${d.trained ? `, ${fmtDuration(d.minutes)} trained` : ""}${d.today ? ", today" : ""}`}
                >
                  <View style={[styles.dot, d.trained ? styles.dotOn : null, d.today ? styles.dotToday : null]} />
                  <Label dim size={12}>
                    {d.letter}
                  </Label>
                </View>
              ))}
            </View>
          </Card>
          {k.entries.length === 0 ? (
            <Body dim style={{ marginTop: 18 }}>
              {KID_WEEK_EMPTY}
            </Body>
          ) : (
            <View style={{ marginTop: 18, gap: 8 }}>
              {k.entries.map((e) => (
                <View key={e.id} style={styles.entry}>
                  <Label style={{ flex: 1 }}>{e.label}</Label>
                  <Label dim>{fmtDuration(e.minutes)}</Label>
                </View>
              ))}
            </View>
          )}
          {k.pro ? <KidProCard pro={k.pro} /> : null}
        </View>
      )}
    </Screen>
  );
}

// The one quiet card: the weekly built plan is Strive Elite, which a parent
// adds. The same way in as everyone's (src/use-start-pro.ts).
function KidProCard({ pro }: { pro: NonNullable<AppKidHome["pro"]> }) {
  const start = useStartPro();
  return (
    <Card style={{ marginTop: 26, padding: 18 }}>
      <Head size={24}>{pro.title}</Head>
      <Body dim style={{ marginTop: 8 }}>
        {pro.body}
      </Body>
      <Body dim size={13} style={{ marginTop: 8 }}>
        {pro.price}
      </Body>
      <Button quiet style={{ marginTop: 14 }} label={pro.button} busy={start.busy} onPress={() => void start.start()} />
      {start.inSafari ? (
        <Body dim size={13} style={{ marginTop: 10 }}>
          {SAFARI_LINE}
        </Body>
      ) : null}
      {start.error ? (
        <Body size={13} style={{ marginTop: 10, color: color.danger }}>
          {start.error}
        </Body>
      ) : null}
    </Card>
  );
}

// YOU: the kid's own name, this week and all time, the training photos (only
// they see them), and Settings.
export function KidYou() {
  const router = useRouter();
  const home = useKidHome();
  const k = home.data;
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState<(ViewedPhoto & { id: string }) | null>(null);
  const gap = 3;
  const side = Math.floor((width - gap * 2) / 3);
  const name = k?.name ?? "";
  return (
    <Screen onRefresh={refreshFree}>
      <View style={{ paddingHorizontal: 20, paddingTop: PAGE_TOP }}>
        <Head size={40}>You</Head>
      </View>
      <Card style={styles.youCard}>
        <MyAvatar initials={initialsOf(name)} size={72} />
        <View style={{ flex: 1 }}>
          <Head size={28} numberOfLines={1}>
            {name}
          </Head>
          <View style={{ flexDirection: "row", gap: 22, marginTop: 8 }}>
            <View accessible accessibilityLabel={`${fmtDuration(k?.minutes ?? 0)} this week`}>
              <Head size={22}>{fmtDuration(k?.minutes ?? 0)}</Head>
              <Label dim size={12}>
                this week
              </Label>
            </View>
            <View accessible accessibilityLabel={`${fmtDuration(k?.allMinutes ?? 0)} all time`}>
              <Head size={22}>{fmtDuration(k?.allMinutes ?? 0)}</Head>
              <Label dim size={12}>
                all time
              </Label>
            </View>
          </View>
        </View>
      </Card>

      {k && k.posts.length > 0 ? (
        <View style={{ marginTop: 28 }}>
          <View style={{ paddingHorizontal: 20, marginBottom: 10 }}>
            <Label dim size={12}>
              {KID_YOU_PHOTOS}
            </Label>
            <Body dim size={13}>
              {KID_YOU_PRIVATE}
            </Body>
          </View>
          <View style={[styles.grid, { gap }]}>
            {k.posts.map((p) => {
              const said = `Your training photo, ${fmtDuration(p.minutes)}`;
              return (
                <Press
                  key={p.id}
                  style={{ width: side, height: side, backgroundColor: color.fill2 }}
                  onPress={() => setOpen({ id: p.id, uri: p.photoUrl, said, time: fmtDuration(p.minutes), kind: "training" })}
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`${said}. Open the photo.`}
                >
                  <Image source={{ uri: p.photoUrl }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} cachePolicy="disk" />
                  <View style={styles.time}>
                    <Label size={12}>{fmtDuration(p.minutes)}</Label>
                  </View>
                </Press>
              );
            })}
          </View>
        </View>
      ) : null}

      <View style={{ paddingHorizontal: 20, marginTop: 28 }}>
        <SettingRow label="Settings" onPress={() => router.push("/settings" as Href)} />
      </View>

      <PhotoViewer
        photo={open}
        onClose={() => setOpen(null)}
        onDelete={
          open
            ? async () => {
                try {
                  const res = await deleteEntry(open.id);
                  if (!res.ok) return res.error ?? "That didn't go through. Try again.";
                  await refreshFree();
                  return null;
                } catch (e) {
                  return e instanceof ApiError ? e.message : OFFLINE_MESSAGE;
                }
              }
            : undefined
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, borderRadius: 18, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18 },
  weekCard: { marginTop: 18, alignItems: "center", paddingVertical: 24 },
  strip: { flexDirection: "row", gap: 14, marginTop: 20 },
  day: { alignItems: "center", gap: 6 },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: color.fill2 },
  dotOn: { backgroundColor: color.gold },
  dotToday: { borderWidth: 1.5, borderColor: color.bone },
  entry: { minHeight: 48, borderRadius: 14, backgroundColor: color.fill, flexDirection: "row", alignItems: "center", paddingHorizontal: 16 },
  youCard: { marginTop: 18, marginHorizontal: 20, flexDirection: "row", alignItems: "center", gap: 16, padding: 18 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  time: { position: "absolute", left: 8, bottom: 6 },
});
