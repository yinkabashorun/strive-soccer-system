import { useState } from "react";
import { Alert, StyleSheet, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { COMMENT_MAX, COMMENT_REPORT_REASONS, COMMENT_WORDS, cleanComment, type CommentView } from "@shared/comments";
import { ApiError, OFFLINE_MESSAGE } from "@/api/client";
import { addComment, deleteComment, refreshComments, reportComment, useComments, useFriends } from "@/api/free";
import { Avatar } from "@/Avatar";
import { FormScreen, useRevealOnFocus } from "@/FormScreen";
import { PlayerLink } from "@/ProfileParts";
import { tick } from "@/feel";
import { sheet } from "@/sheet";
import { Body, Button, Head, Icon, Label, Press, Skeleton } from "@/ui";
import { color, font } from "@/theme";
import { MENTION_WORDS, mentionPieces, mentionSuggestions, mentionTyping, withMention } from "@shared/social-batch";

// COMMENTS ON A POST (Coach Yinka, Dec 10 2026: "And allow comments").
// Opened from the comment button under a post on the feed, or on a photo
// opened from a profile. Oldest first, the newest at the bottom by the box.
// Each comment: the face and name (a tap opens that player's profile), what
// was written, how long ago. A long press (or the three dots) opens the
// iPhone's own sheet: Delete on your own comments and on every comment on
// your own post; Report on anyone else's. The box rides on the keyboard.
// Who may comment and every word filter is the server's (lib/elite/comments-
// server.ts). @MENTIONS (122): typing @ suggests your friends over the box;
// a picked friend's @username goes in, and on a written comment every
// @username the server found is a gold link to that player's profile.
export default function Comments() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const postId = typeof id === "string" ? id : "";
  const q = useComments(postId);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const reveal = useRevealOnFocus();
  const rows = q.data?.comments;
  // @mentions (122): the friends whose @username starts with what is typed
  const friends = useFriends().data?.friends ?? [];
  const typing = mentionTyping(text);
  const suggest = typing ? mentionSuggestions(friends, typing.query) : [];

  async function run(work: () => Promise<{ ok: boolean; error?: string }>): Promise<boolean> {
    setError(null);
    try {
      const res = await work();
      if (!res.ok) {
        setError(res.error ?? "That didn't go through. Try again.");
        return false;
      }
      await refreshComments(postId);
      return true;
    } catch (e) {
      setError(e instanceof ApiError ? e.message : OFFLINE_MESSAGE);
      return false;
    }
  }

  async function post() {
    const cleaned = cleanComment(text);
    if (!cleaned.ok) return setError(cleaned.error);
    tick();
    setBusy(true);
    setNote(null);
    if (await run(() => addComment(postId, cleaned.body))) setText("");
    setBusy(false);
  }

  function askDelete(c: CommentView) {
    Alert.alert(COMMENT_WORDS.deleteAsk, COMMENT_WORDS.deleteBody, [
      { text: COMMENT_WORDS.cancel, style: "cancel" },
      { text: COMMENT_WORDS.delete, style: "destructive", onPress: () => void run(() => deleteComment(c.id)) },
    ]);
  }

  function askReport(c: CommentView) {
    const labels = COMMENT_REPORT_REASONS.map((r) => r.label);
    sheet(
      { title: COMMENT_WORDS.reportAsk, message: `${c.name} isn't told who reported it.`, options: [...labels, COMMENT_WORDS.cancel], cancelButtonIndex: labels.length },
      (i) => {
        const reason = COMMENT_REPORT_REASONS[i];
        if (!reason) return;
        void run(() => reportComment(c.id, reason.id)).then((ok) => (ok ? setNote(COMMENT_WORDS.reported) : undefined));
      }
    );
  }

  function more(c: CommentView) {
    const options: string[] = [];
    const acts: (() => void)[] = [];
    if (c.canDelete) {
      options.push(COMMENT_WORDS.delete);
      acts.push(() => askDelete(c));
    }
    if (c.canReport) {
      options.push(COMMENT_WORDS.report);
      acts.push(() => askReport(c));
    }
    if (options.length === 0) return;
    tick();
    sheet({ options: [...options, COMMENT_WORDS.cancel], destructiveButtonIndex: 0, cancelButtonIndex: options.length }, (i) => acts[i]?.());
  }

  const left = COMMENT_MAX - [...text].length;
  const footer = (
    <View style={styles.footer}>
      {error ? (
        <Body size={13.5} style={{ color: color.danger, marginBottom: 8 }}>
          {error}
        </Body>
      ) : null}
      {suggest.length ? (
        <View style={styles.suggest} accessibilityLabel={MENTION_WORDS.suggest}>
          {suggest.map((p) => (
            <Press
              key={p.id}
              style={styles.suggestRow}
              onPress={() => {
                tick();
                setText(withMention(text, p.username ?? ""));
              }}
              accessibilityRole="button"
              accessibilityLabel={`Mention ${p.name}, @${p.username}`}
            >
              <Avatar uri={p.photo} initials={p.initials} size={30} />
              <Label size={14} numberOfLines={1} style={{ flex: 1 }}>
                {p.name}
              </Label>
              <Label dim size={13}>
                @{p.username}
              </Label>
            </Press>
          ))}
        </View>
      ) : null}
      <View style={styles.boxRow}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={(t) => {
            setText(t);
            if (error) setError(null);
          }}
          onFocus={reveal}
          placeholder={COMMENT_WORDS.placeholder}
          placeholderTextColor={color.faint}
          maxLength={COMMENT_MAX}
          multiline
          accessibilityLabel={COMMENT_WORDS.placeholder}
        />
        <Button label={COMMENT_WORDS.post} busy={busy} disabled={!text.trim() || busy || !rows} onPress={() => void post()} style={{ minWidth: 76 }} />
      </View>
      {left <= 40 ? (
        <Label dim size={12} style={{ marginTop: 6 }}>
          {left} left
        </Label>
      ) : null}
    </View>
  );

  return (
    <FormScreen safeTop footer={footer} contentStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}>
      <Press onPress={() => router.back()} style={{ width: 44, height: 44, justifyContent: "center" }} accessibilityLabel="Back">
        <Icon name="back" />
      </Press>
      <Head size={36} style={{ marginTop: 4 }}>
        {COMMENT_WORDS.title}
      </Head>
      {note ? (
        <Body dim size={13.5} style={{ marginTop: 8 }}>
          {note}
        </Body>
      ) : null}
      {!rows ? (
        q.isError || q.isPaused ? (
          <View style={{ marginTop: 20 }}>
            <Body dim>{q.error instanceof ApiError && q.error.status === 404 ? COMMENT_WORDS.notThere : OFFLINE_MESSAGE}</Body>
            <Button quiet style={{ marginTop: 16 }} label="Try again" busy={q.isFetching} onPress={() => void q.refetch()} />
          </View>
        ) : (
          <Skeleton height={140} style={{ marginTop: 20 }} />
        )
      ) : rows.length === 0 ? (
        <Body dim style={{ marginTop: 28 }}>
          {COMMENT_WORDS.empty}
        </Body>
      ) : (
        <View style={{ marginTop: 16, gap: 4 }}>
          {rows.map((c) => (
            <Press key={c.id} onLongPress={() => more(c)} style={styles.row} accessibilityLabel={`${c.name}, ${c.ago}. ${c.body}`}>
              <PlayerLink id={c.authorId} you={c.mine} first={c.name} said={c.mine ? "You" : c.name}>
                <Avatar uri={c.photo} initials={c.initials} size={36} />
              </PlayerLink>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                  <PlayerLink id={c.authorId} you={c.mine} first={c.name} said={c.mine ? "You" : c.name}>
                    <Label size={14}>{c.mine ? "You" : c.name}</Label>
                  </PlayerLink>
                  <Label dim size={12}>
                    {c.ago}
                  </Label>
                </View>
                <Body size={15} selectable style={{ marginTop: 2 }}>
                  {mentionPieces(c.body, c.mentions ?? {}).map((piece, i) =>
                    piece.id ? (
                      <Text
                        key={i}
                        style={styles.mention}
                        onPress={() => router.push(piece.id === "me" ? "/(free)/me" : `/player/${piece.id}`)}
                        accessibilityRole="link"
                        accessibilityLabel={`${piece.text}. Open the profile.`}
                      >
                        {piece.text}
                      </Text>
                    ) : (
                      piece.text
                    )
                  )}
                </Body>
              </View>
              {c.canDelete || c.canReport ? (
                <Press onPress={() => more(c)} style={styles.dots} accessibilityRole="button" accessibilityLabel={c.canDelete ? COMMENT_WORDS.delete : COMMENT_WORDS.report}>
                  <Label dim size={18}>
                    ···
                  </Label>
                </Press>
              ) : null}
            </Press>
          ))}
        </View>
      )}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 10 },
  dots: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginTop: -10 },
  footer: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, backgroundColor: color.black, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.14)" },
  boxRow: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  suggest: { marginBottom: 10, borderRadius: 16, backgroundColor: color.fill2, paddingVertical: 4 },
  suggestRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12, minHeight: 44 },
  mention: { color: color.gold, fontFamily: font.label },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, backgroundColor: "rgba(255,255,255,0.08)", color: color.bone, fontFamily: font.body, fontSize: 16 },
});
