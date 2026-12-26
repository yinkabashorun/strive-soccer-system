import { useState } from "react";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FIXTURES } from "@/config";
import { QUOTES, dealQuotes, newQuoteDeck, quoteById, type Quote, type QuoteDeck } from "@shared/quotes";
import { CARD_WORDS } from "@shared/session-card";
import { tick } from "@/feel";
import { Body, Button, Eyebrow, Hairline, Head, Icon, Label, Press, SettingRow } from "@/ui";
import { color } from "@/theme";

// "Add a quote" (Coach Yinka, Nov 28 2026: "an option to add a quote to
// it"): one row that opens the list of quotes (lib/elite/quotes.ts, word
// for word) with "No quote" first. One tap picks and closes. Used where a
// card is put together: the post screen before a post goes up, and the card
// screen for a card made later.
//
// Dec 26 2026 (his "shuffled fully ... get a new 3 infinitely"): the sheet
// deals three quotes from a full shuffle (lib/elite/quotes.ts dealQuotes),
// and Shuffle deals the next three, for as long as the player likes. The deck
// lives for as long as the app is open, so reopening the sheet goes on where
// it left off instead of starting over.
// (the example build deals in the list's own order, so the simulator's taps
// know which three are on screen)
let deck: QuoteDeck | null = null;
function nextHand(): Quote[] {
  const d = dealQuotes(deck ?? (FIXTURES ? { order: QUOTES.map((q) => q.id), at: 0 } : newQuoteDeck()));
  deck = d.deck;
  return d.hand;
}

export function QuoteRow({ quoteId, onPick }: { quoteId: string | null; onPick: (id: string | null) => void }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [hand, setHand] = useState<Quote[]>([]);
  const quote = quoteById(quoteId);
  function show() {
    setHand(nextHand());
    setOpen(true);
  }
  function shuffle() {
    tick();
    setHand(nextHand());
  }
  // the pick stays on the list with its tick while new ones are dealt
  const rows: (Quote | null)[] = [null, ...(quote && !hand.some((q) => q.id === quote.id) ? [quote] : []), ...hand];
  return (
    <>
      <SettingRow label={quote ? CARD_WORDS.quoteChange : CARD_WORDS.quoteRow} detail={quote ? quote.by : undefined} onPress={show} />
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: color.fill }}>
          <View style={styles.head}>
            <Head size={24}>{CARD_WORDS.quoteSheet}</Head>
            <Press onPress={() => setOpen(false)} style={styles.close} accessibilityLabel={CARD_WORDS.close}>
              <Icon name="close" />
            </Press>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
            {rows.map((q, i) => {
              const id = q?.id ?? null;
              const on = id === quoteId;
              return (
                <View key={id ?? "none"}>
                  {i > 0 ? <Hairline /> : null}
                  <Press
                    onPress={() => {
                      tick();
                      onPick(id);
                      setOpen(false);
                    }}
                    style={styles.option}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={q ? `${q.text} ${q.by}` : CARD_WORDS.quoteNone}
                  >
                    <View style={{ flex: 1 }}>
                      {q ? (
                        <>
                          <Body size={15}>{q.text}</Body>
                          <Eyebrow style={{ marginTop: 6 }}>{q.by}</Eyebrow>
                        </>
                      ) : (
                        <Label>{CARD_WORDS.quoteNone}</Label>
                      )}
                    </View>
                    {on ? <Icon name="check" size={18} /> : null}
                  </Press>
                </View>
              );
            })}
            <Button
              label={CARD_WORDS.quoteShuffle}
              onPress={shuffle}
              icon={<Icon name="flip" size={18} stroke={color.black} />}
              style={{ marginHorizontal: 20, marginTop: 20 }}
            />
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  close: { width: 44, height: 44, justifyContent: "center", alignItems: "center" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 20, paddingRight: 8, paddingTop: 14, paddingBottom: 8 },
  option: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 14 },
});
