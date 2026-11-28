import { useEffect, useRef, useState } from "react";
import { Linking, StyleSheet, TextInput, View, useWindowDimensions } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CAPTION_MAX } from "@shared/tracker";
import { CARD_WORDS, cardButtons, cardFace, cardKey, cardTitle, instagramWay, rememberSaved, savedAlready, type CardButton } from "@shared/session-card";
import { seedDay } from "@shared/voice";
import { useMe } from "@/api/queries";
import { refreshFree, useFreeYou } from "@/api/free";
import { AskNotifications } from "@/AskNotifications";
import { cardSource, exampleCardSource, forgetCardSource } from "@/card-source";
import { makeCardFile, saveCard, shareMore, shareToStory } from "@/card-native";
import { FIXTURES, META_APP_ID } from "@/config";
import { feel, tick } from "@/feel";
import { FormScreen } from "@/FormScreen";
import { homeOf } from "@/navigation";
import { loadPrefs, prefsNow, setPref } from "@/prefs";
import { QuoteRow } from "@/QuoteRow";
import { ScaledCard, type CardView } from "@/SessionCard";
import { useInstagram } from "@/use-instagram";
import { Body, Button, Card, Eyebrow, Hairline, Head, Icon, Label, Press } from "@/ui";
import { color, font } from "@/theme";

// YOUR CARD (Coach Yinka, Nov 28 2026: "the card is like strava you
// complete your session and take the picture with text over it"; "it
// should be share to feed, which saves to photos, and share to feed and
// instagram below, which also saves").
//
// TWO WAYS IN (src/card-source.ts):
//
// 1. STRAIGHT AFTER A POST WENT UP (`auto`). The card was put together on
//    the post screen (app/post.tsx: the line, the quote) and the player
//    tapped "Share to feed" or "Share to feed and Instagram". This screen
//    then does the rest BY ITSELF, once the photo is drawn: it makes the
//    picture with the minutes the server counted, saves it to Photos, and
//    for "instagram" hands it to Instagram. What the player sees is their
//    card, "Saved to Photos.", and Done. Nothing to choose here.
//
// 2. A CARD MADE LATER from a post that is already on the feed ("Make my
//    card": the feed's menu, your photos on You). Under the card: what they
//    worked on (the post's one line, which can be written or changed here;
//    it changes the card, never the post), a quote one tap away, then "Save
//    to Photos" and, when Instagram is on the phone, "Share to Instagram".
//    The page is the shared typing page (src/FormScreen.tsx), so the box
//    stays above the keyboard.
//
// EVERY SHARE SAVES THE CARD TO PHOTOS ("every time you post it must save
// to camera roll"), once per card version: the same photo with the same
// quote and the same line is never saved twice (the versions kept on this
// phone, prefs.cardsSaved). The iPhone asks for add-only access at the
// first save with our sentence (app.json NSPhotoLibraryAddUsageDescription).
// A no never stops the share: one plain line says the card was not saved,
// with Open Settings.
//
// INSTAGRAM (lib/elite/session-card.ts instagramWay): with a Meta app ID in
// the build, Instagram opens on a new story with the card filling it. With
// none, the phone's own share sheet opens with the card.
//
// Close, or Done, is one tap and loses nothing: the post is already up.
// Straight after a first post, the notifications ask that used to follow
// the post follows the card (src/AskNotifications.tsx), once.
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
  const [src] = useState(() => cardSource() ?? (FIXTURES ? exampleCardSource(seedDay()) : null));
  const auto = src?.auto ?? null;
  const [quoteId, setQuoteId] = useState<string | null>(() => src?.quoteId ?? null);
  // what they worked on: starts as the post's one line
  const [line, setLine] = useState(() => src?.note ?? "");
  // the photo is drawn on the card (true), could not be loaded (false), or
  // is still loading (null); a card is never captured before it is drawn
  const [drawn, setDrawn] = useState<boolean | null>(null);
  const instagram = useInstagram();
  const [busy, setBusy] = useState<CardButton | null>(null);
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState<{ text: string; settings?: boolean } | null>(null);
  const [asking, setAsking] = useState(false);
  const cardRef = useRef<CardView>(null);
  // one picture per card version: sharing twice does not capture twice
  const made = useRef<{ key: string; file: string } | null>(null);

  const leave = async () => {
    forgetCardSource();
    await refreshFree();
    if (router.canGoBack()) router.back();
    else router.replace(homeOf(me.data?.state) as Href);
  };

  // nothing to make a card from (the app was reopened on this screen)
  useEffect(() => {
    if (!src) void leave();
    // once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // STRAIGHT AFTER A POST: the picture is made, saved and (for Instagram)
  // handed on by itself, once, as soon as the photo is on the card.
  const ran = useRef(false);
  useEffect(() => {
    if (!auto || ran.current) return;
    if (!FIXTURES && drawn === null) return;
    ran.current = true;
    void run(auto);
    // once, when the photo is drawn or could not be
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, drawn]);

  if (!src) return <View style={{ flex: 1, backgroundColor: color.black }} />;
  if (asking) return <AskNotifications onDone={() => void leave()} />;

  const name = you?.name ?? me.data?.free?.name ?? "";
  const face = cardFace({ day: src.day, today: seedDay(), name, minutes: src.minutes, kind: src.kind, note: line, quoteId });
  const buttons = cardButtons({ instagram });

  function close() {
    if (src?.askAfter && !prefsNow().pushAsked) {
      forgetCardSource();
      return setAsking(true);
    }
    void leave();
  }

  async function picture(key: string): Promise<string> {
    if (made.current?.key === key) return made.current.file;
    const file = await makeCardFile(cardRef);
    made.current = { key, file };
    return file;
  }

  // Saved once per version. "already": this phone saved this card before.
  async function saveOnce(key: string, file: string) {
    const p = await loadPrefs();
    const kept = Array.isArray(p.cardsSaved) ? p.cardsSaved : [];
    if (savedAlready(kept, key)) return "already" as const;
    const r = await saveCard(file);
    if (r === "saved") await setPref("cardsSaved", rememberSaved(kept, key));
    return r;
  }

  async function run(which: CardButton) {
    if (busy || !src) return;
    setNote(null);
    // the example build captures, saves and shares nothing
    if (FIXTURES) {
      setSaved(true);
      return setNote({ text: CARD_WORDS.saved });
    }
    // a card is never made without its photo on it
    if (drawn !== true) return setNote({ text: CARD_WORDS.failed });
    setBusy(which);
    try {
      const key = cardKey(src.key, quoteId, line);
      const file = await picture(key);
      const kept = await saveOnce(key, file);
      if (kept === "refused") setNote({ text: CARD_WORDS.notSaved, settings: true });
      else if (kept === "saved" || kept === "already") {
        setSaved(true);
        setNote({ text: CARD_WORDS.saved });
      } else if (which === "save") setNote({ text: CARD_WORDS.failed });
      if (kept === "saved") feel("drill");
      if (which === "instagram") {
        // Instagram that will not open falls back to the share sheet
        if (instagramWay(META_APP_ID) === "story" && META_APP_ID) await shareToStory(file, META_APP_ID).catch(() => shareMore(file));
        else await shareMore(file);
      }
    } catch {
      setNote({ text: CARD_WORDS.failed });
    } finally {
      setBusy(null);
    }
  }

  const label: Record<CardButton, string> = { save: CARD_WORDS.save, instagram: CARD_WORDS.shareInstagram };

  return (
    <View style={{ flex: 1, backgroundColor: color.black }}>
      <FormScreen safeTop contentStyle={{ paddingBottom: insets.bottom + 28 }}>
        <View style={styles.bar}>
          <Press onPress={close} style={styles.close} accessibilityLabel={CARD_WORDS.close}>
            <Icon name="close" />
          </Press>
        </View>
        <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
          <Eyebrow>{CARD_WORDS.eyebrow}</Eyebrow>
          <Head size={32} style={{ marginTop: 4 }}>
            {cardTitle(`${me.data?.viewer.email ?? ""}:${src.key}`)}
          </Head>
        </View>

        {/* straight after a post there is nothing to choose, so the card gets
            the room; a card made later leaves room for the box, the quote
            row and the buttons under it without a scroll */}
        <ScaledCard height={height * (auto ? 0.54 : 0.42)} maxWidth={width - 40} cardRef={cardRef} face={face} photo={src.photo} onReady={setDrawn} />

        {auto ? null : (
          <Card style={{ marginHorizontal: 20, marginTop: 18, padding: 0 }}>
            <TextInput
              style={styles.line}
              value={line}
              onChangeText={(v) => {
                setLine(v.replace(/[\r\n]+/g, " "));
                setSaved(false);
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
                setSaved(false);
                setNote(null);
              }}
            />
          </Card>
        )}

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
          {auto ? (
            <>
              <Button
                label={CARD_WORDS.done}
                busy={busy !== null}
                onPress={() => {
                  tick();
                  close();
                }}
              />
              {/* only when the card did not reach Photos by itself */}
              {!saved && busy === null && ran.current ? <Button quiet label={CARD_WORDS.save} onPress={() => void run("save")} /> : null}
            </>
          ) : (
            buttons.map((b, i) => (
              <Button
                key={b}
                quiet={i > 0}
                label={label[b]}
                busy={busy === b}
                disabled={busy !== null && busy !== b}
                onPress={() => {
                  tick();
                  void run(b);
                }}
              />
            ))
          )}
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
