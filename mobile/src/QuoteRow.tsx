import { useState } from "react";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { QUOTES, quoteById } from "@shared/quotes";
import { CARD_WORDS } from "@shared/session-card";
import { tick } from "@/feel";
import { Body, Eyebrow, Hairline, Head, Icon, Label, Press, SettingRow } from "@/ui";
import { color } from "@/theme";

// "Add a quote" (Coach Yinka, Nov 28 2026: "an option to add a quote to
// it"): one row that opens the list of quotes (lib/elite/quotes.ts, word
// for word) with "No quote" first. One tap picks and closes. Used where a
// card is put together: the post screen before a post goes up, and the card
// screen for a card made later.
export function QuoteRow({ quoteId, onPick }: { quoteId: string | null; onPick: (id: string | null) => void }) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const quote = quoteById(quoteId);
  return (
    <>
      <SettingRow label={quote ? CARD_WORDS.quoteChange : CARD_WORDS.quoteRow} detail={quote ? quote.by : undefined} onPress={() => setOpen(true)} />
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: color.fill }}>
          <View style={styles.head}>
            <Head size={24}>{CARD_WORDS.quoteSheet}</Head>
            <Press onPress={() => setOpen(false)} style={styles.close} accessibilityLabel={CARD_WORDS.close}>
              <Icon name="close" />
            </Press>
          </View>
          <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
            {[null, ...QUOTES].map((q, i) => {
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
