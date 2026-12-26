import { useEffect, useRef, useState } from "react";
import { DEFAULT_CORNER, type Corner } from "@shared/photo-corner";
import { Linking, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CAPTION_MAX } from "@shared/tracker";
import { CARD_WORDS, cardButtons, cardFace, cardTitle, type CardButton, type QuoteStyle } from "@shared/session-card";
import { seedDay } from "@shared/voice";
import { useMe } from "@/api/queries";
import { useFreeYou } from "@/api/free";
import { cardSource, exampleCardSource, forgetCardSource } from "@/card-source";
import { shareCard } from "@/card-share";
import { FIXTURES } from "@/config";
import { feel, tick } from "@/feel";
import { FormScreen } from "@/FormScreen";
import { homeOf } from "@/navigation";
import { QuoteRow } from "@/QuoteRow";
import { ScaledCard, type CardView } from "@/SessionCard";
import { useInstagram } from "@/use-instagram";
import { Body, Button, Card, Eyebrow, Hairline, Head, Icon, Label, Press } from "@/ui";
import { color, font } from "@/theme";

// A CARD MADE LATER (Coach Yinka, Nov 28 2026: "the card is like strava you
// complete your session and take the picture with text over it"): "Make my
// card" on a post that is already on the feed (the feed's menu on your own
// post, your own photos on You).
//
// A NEW post's card is not made here. It is put together on the post
// screen, and made, saved and shared from there the moment the post is up
// (app/post.tsx, src/card-share.ts); the player then lands on Friends.
//
// Under the card: what they worked on (the post's one line, which can be
// written or changed here; it changes the card, never the post), a quote
// one tap away, then "Save to Photos" and, when Instagram is on the phone,
// "Share to Instagram" (which saves too). There is no "More". The page is
// the shared typing page (src/FormScreen.tsx), so the box stays above the
// keyboard.
//
// The save, the once-per-version rule, the phone's Photos prompt and how
// Instagram is reached are src/card-share.ts. A no from the phone never
// stops the share: one plain line says the card was not saved, with Open
// Settings.
//
// Close is one tap and loses nothing.
//
// The example build (the simulator, the browser preview) opens the card
// from one of our own stills and never captures, saves or shares: it only
// shows the line a saved card shows.

export default function CardScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const me = useMe();
  const you = useFreeYou().data;
  const instagram = useInstagram();
  const [src] = useState(() => cardSource() ?? (FIXTURES ? exampleCardSource(seedDay()) : null));
  // the quote the post already carries, where it sat (115)
  const [quoteId, setQuoteId] = useState<string | null>(() => src?.quoteId ?? null);
  const [quoteStyle, setQuoteStyle] = useState<QuoteStyle | null>(() => src?.quoteStyle ?? null);
  // what they worked on: starts as the post's one line
  const [line, setLine] = useState(() => src?.note ?? "");
  // the photo is drawn on the card (true), could not be loaded (false), or
  // is still loading (null); a card is never captured before it is drawn
  const [drawn, setDrawn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<CardButton | null>(null);
  const [note, setNote] = useState<{ text: string; settings?: boolean } | null>(null);
  const cardRef = useRef<CardView>(null);
  // the start photo leads instead of the finish photo (a tap on the small one)
  const [startBig, setStartBig] = useState(() => src?.lead === "start" && Boolean(src?.startPhoto));
  const [corner, setCorner] = useState<Corner>(() => src?.corner ?? DEFAULT_CORNER);

  const leave = () => {
    forgetCardSource();
    if (router.canGoBack()) router.back();
    else router.replace(homeOf(me.data?.state) as Href);
  };

  // nothing to make a card from (the app was reopened on this screen)
  useEffect(() => {
    if (!src) leave();
    // once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!src) return <View style={{ flex: 1, backgroundColor: color.black }} />;

  const name = you?.name ?? me.data?.free?.name ?? "";
  const face = cardFace({ day: src.day, today: seedDay(), name, minutes: src.minutes, kind: src.kind, note: line, quoteId });
  const buttons = cardButtons({ instagram });

  async function run(which: CardButton) {
    if (busy || !src) return;
    tick();
    setNote(null);
    // a card is never made without its photo on it (the example build makes none)
    if (!FIXTURES && drawn !== true) return setNote({ text: CARD_WORDS.failed });
    setBusy(which);
    const kept = await shareCard({ view: cardRef, photoKey: startBig ? `${src.key}:start` : src.key, quoteId, line, style: quoteStyle, corner, instagram: which === "instagram" });
    setBusy(null);
    if (kept === "refused") return setNote({ text: CARD_WORDS.notSaved, settings: true });
    if (kept === "failed") return setNote({ text: CARD_WORDS.failed });
    if (kept === "saved") feel("drill");
    setNote({ text: CARD_WORDS.saved });
  }

  const label: Record<CardButton, string> = { save: CARD_WORDS.save, instagram: CARD_WORDS.shareInstagram };

  return (
    <View style={{ flex: 1, backgroundColor: color.black }}>
      <FormScreen safeTop contentStyle={{ paddingBottom: insets.bottom + 28 }}>
        <View style={styles.bar}>
          <Press onPress={leave} style={styles.close} accessibilityLabel={CARD_WORDS.close}>
            <Icon name="close" />
          </Press>
        </View>
        <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
          <Eyebrow>{CARD_WORDS.eyebrow}</Eyebrow>
          <Head size={32} style={{ marginTop: 4 }}>
            {cardTitle(`${me.data?.viewer.email ?? ""}:${src.key}`)}
          </Head>
        </View>

        {/* under half the screen's height, so the box, the quote row, both
            buttons and the line a save answers with fit without a scroll */}
        <ScaledCard
          key={startBig ? "start-big" : "finish-big"}
          height={height * 0.42}
          maxWidth={width - 40}
          cardRef={cardRef}
          face={face}
          photo={startBig && src.startPhoto ? src.startPhoto : src.photo}
          inset={src.startPhoto ? (startBig ? src.photo : src.startPhoto) : null}
          onSwap={
            busy || !src.startPhoto
              ? undefined
              : () => {
                  tick();
                  setDrawn(null);
                  setStartBig((v) => !v);
                }
          }
          onReady={setDrawn}
          insetCorner={corner}
          onInsetCorner={(c) => {
            setCorner(c);
            setNote(null);
          }}
          quoteStyle={quoteStyle}
          onQuoteStyle={(st) => {
            setQuoteStyle(st);
            setNote(null);
          }}
        />

        <Card style={{ marginHorizontal: 20, marginTop: 18, padding: 0 }}>
          <TextInput
            style={styles.line}
            value={line}
            onChangeText={(v) => {
              setLine(v.replace(/[\r\n]+/g, " "));
              setNote(null);
            }}
            placeholder={CARD_WORDS.line}
            placeholderTextColor={color.faint}
            maxLength={CAPTION_MAX}
            returnKeyType="done"
            accessibilityLabel={CARD_WORDS.line}
          />
          <Hairline />
          <QuoteRow
            quoteId={quoteId}
            onPick={(id) => {
              setQuoteId(id);
              setNote(null);
            }}
            look={quoteStyle}
            onLook={(st) => {
              setQuoteStyle(st);
              setNote(null);
            }}
          />
        </Card>

        <View style={{ paddingHorizontal: 20, marginTop: 16, gap: 10 }}>
          {note ? (
            <View accessibilityLiveRegion="polite">
              <Body dim size={13.5}>
                {note.text}
              </Body>
              {note.settings ? (
                <Press onPress={() => void Linking.openSettings()} style={styles.link} accessibilityRole="link">
                  <Label size={14}>{CARD_WORDS.openSettings}</Label>
                </Press>
              ) : null}
            </View>
          ) : null}
          {buttons.map((b, i) => (
            <Button key={b} quiet={i > 0} label={label[b]} busy={busy === b} disabled={busy !== null && busy !== b} onPress={() => void run(b)} />
          ))}
        </View>
      </FormScreen>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 12, paddingTop: 6 },
  close: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  line: { minHeight: 56, paddingHorizontal: 18, color: color.bone, fontFamily: font.body, fontSize: 16 },
});
