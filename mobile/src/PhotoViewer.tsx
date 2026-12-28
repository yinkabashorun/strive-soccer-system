import { useState } from "react";
import { Alert, Modal, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CARD_WORDS } from "@shared/session-card";
import { REPORT_REASONS } from "@shared/tracker";
import { sheet } from "./sheet";
import { CommentButton } from "./CommentButton";
import { PostVideo } from "./PostVideo";
import { VIDEO_WORDS } from "@shared/social-batch";
import { Body, Button, Head, Icon, Label, Press } from "@/ui";
import { color } from "@/theme";

// A training photo, full screen: opened by a tap on a photo in a profile's
// grid. The whole photo is shown (never cropped), it can be pinched larger
// (the phone's own zoom), and Close or the phone's back gesture puts it
// away. Nothing can be saved, shared or sent from here: a friend's photo
// stays inside the app. On your OWN photo one button, "Make my card", opens
// your training card from it (app/card.tsx), which is yours to share, and
// "Delete my post" (Coach Yinka, Dec 5 2026: "delete your own post anywhere
// you see it"), asked once.
// when: the date and time it was posted ("Mon, Nov 24 at 6:42 PM"), empty if unknown
// video (122): a finish video plays over the photo, on mute until a tap
export type ViewedPhoto = { uri: string; said: string; time: string; kind: "training" | "gym"; when?: string; video?: string | null };
// More things a viewer can do (122): pin to your profile, share to a crew,
// take yourself off a post you were tagged on. A string back is why it failed.
export type ViewerAction = { label: string; run: () => Promise<string | null> | void; quiet?: boolean };

export const DELETE_POST = "Delete my post";
export const DELETE_ASK = "Delete your post?";
export const DELETE_BODY = "The photo is deleted and the time comes off your week.";
export const REPORT_POST = "Report this post";
export const REPORTED_POST = "Thanks. A coach looks at it, and it's gone from what you see.";

export function PhotoViewer({
  photo,
  onClose,
  onMakeCard,
  onDelete,
  onReport,
  comments,
  actions = [],
}: {
  photo: ViewedPhoto | null;
  actions?: ViewerAction[];
  // the post's comments (105): the button closes the photo and opens them
  comments?: { postId: string; count?: number };
  onClose: () => void;
  onMakeCard?: () => void;
  // your own post only: deletes it, then the viewer closes; a string is why it failed
  onDelete?: () => Promise<string | null>;
  // someone else's post (a profile is open to anyone since Dec 10): report it
  // with one of the feed's reasons; a string is why it failed
  onReport?: (reason: string) => Promise<string | null>;
}) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sound, setSound] = useState(false);
  const close = () => {
    setSound(false);
    setError(null);
    setReported(false);
    onClose();
  };
  const askDelete = () =>
    Alert.alert(DELETE_ASK, DELETE_BODY, [
      { text: "Cancel", style: "cancel" },
      {
        text: DELETE_POST,
        style: "destructive",
        onPress: () => {
          if (!onDelete) return;
          setBusy(true);
          setError(null);
          void onDelete()
            .then((why) => (why ? setError(why) : close()))
            .finally(() => setBusy(false));
        },
      },
    ]);
  const [reported, setReported] = useState(false);
  const askReport = () => {
    const labels = REPORT_REASONS.map((r) => r.label);
    sheet(
      { title: "What is wrong with it?", message: "A coach looks at it. Nobody is told who reported it.", options: [...labels, "Cancel"], cancelButtonIndex: labels.length },
      (i) => {
        const reason = REPORT_REASONS[i];
        if (!reason || !onReport) return;
        setBusy(true);
        setError(null);
        void onReport(reason.id)
          .then((why) => (why ? setError(why) : setReported(true)))
          .finally(() => setBusy(false));
      }
    );
  };
  const { width, height } = useWindowDimensions();
  return (
    <Modal visible={photo !== null} transparent={false} animationType="fade" presentationStyle="fullScreen" statusBarTranslucent onRequestClose={close}>
      <View style={styles.back}>
        {photo ? (
          <>
            <ScrollView
              style={StyleSheet.absoluteFill}
              contentContainerStyle={{ width, height }}
              maximumZoomScale={3}
              minimumZoomScale={1}
              bouncesZoom
              centerContent
              showsHorizontalScrollIndicator={false}
              showsVerticalScrollIndicator={false}
            >
              <Image source={{ uri: photo.uri }} style={{ width, height }} contentFit="contain" cachePolicy="disk" accessibilityLabel={photo.said} />
              {photo.video ? (
                <View style={{ position: "absolute", left: 0, top: 0, width, height }}>
                  <PostVideo uri={photo.video} muted={!sound} />
                </View>
              ) : null}
            </ScrollView>
            <View style={[styles.top, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
              <Press onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Close the photo">
                <Icon name="close" />
              </Press>
              {photo.video ? (
                <Press onPress={() => setSound((v) => !v)} style={styles.close} accessibilityRole="button" accessibilityLabel={sound ? VIDEO_WORDS.soundOff : VIDEO_WORDS.tapSound}>
                  <Icon name={sound ? "sound" : "mute"} />
                </Press>
              ) : null}
            </View>
            <View style={[styles.bottom, { paddingBottom: insets.bottom + 18 }]} pointerEvents="box-none">
              <Label size={12} dim style={{ letterSpacing: 1.6, textTransform: "uppercase" }}>
                {photo.kind === "gym" ? "Gym" : "Training"}
              </Label>
              <Head size={30}>{photo.time}</Head>
              {photo.when ? (
                <Label size={14} dim style={{ marginTop: 2 }}>
                  {photo.when}
                </Label>
              ) : null}
              {comments ? (
                <View style={{ marginTop: 10, alignSelf: "flex-start" }}>
                  <CommentButton postId={comments.postId} count={comments.count} onOpen={close} />
                </View>
              ) : null}
              {onMakeCard ? <Button label={CARD_WORDS.make} style={{ marginTop: 16 }} onPress={onMakeCard} /> : null}
              {actions.map((a) => (
                <Button
                  key={a.label}
                  quiet
                  label={a.label}
                  busy={busy}
                  style={{ marginTop: 8 }}
                  onPress={() => {
                    const out = a.run();
                    if (out && typeof (out as Promise<string | null>).then === "function") {
                      setBusy(true);
                      setError(null);
                      void (out as Promise<string | null>).then((why) => (why ? setError(why) : undefined)).finally(() => setBusy(false));
                    }
                  }}
                />
              ))}
              {onDelete ? <Button quiet label={DELETE_POST} busy={busy} style={{ marginTop: 8 }} onPress={askDelete} /> : null}
              {onReport && !reported ? <Button quiet label={REPORT_POST} busy={busy} style={{ marginTop: 8 }} onPress={askReport} /> : null}
              {reported ? (
                <Body size={13.5} dim style={{ marginTop: 8 }}>
                  {REPORTED_POST}
                </Body>
              ) : null}
              {error ? (
                <Body size={13.5} style={{ marginTop: 8, color: color.danger }}>
                  {error}
                </Body>
              ) : null}
            </View>
          </>
        ) : null}
      </View>
    </Modal>
  );
}

// The Close button keeps its own edge: a tall photo leaves black bars above
// and below it, and a dark circle with no edge is cut in half by the bar
// (the simulator's picture, Nov 25 2026).
const styles = StyleSheet.create({
  back: { flex: 1, backgroundColor: color.black },
  top: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: 14, flexDirection: "row", justifyContent: "space-between" },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(20,20,20,0.72)", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.28)" },
  bottom: { position: "absolute", left: 20, right: 20, bottom: 0 },
});
