import { StyleSheet, TextInput, View } from "react-native";
import {
  AGES,
  FEET,
  LEVELS,
  POSITIONS,
  RATING_MAX,
  RATING_MIN,
  RATING_WORDS,
  SPACES,
  TEAM_TRAINING,
  attributesIn,
  type QuizStepId,
} from "@shared/quiz";
import type { FreeAnswers, FreeStepId } from "@shared/free-intake";
import { GOALS, GRADES } from "@shared/tracker";
import { MEDIA_BASE } from "@/config";
import { tick } from "@/feel";
import { useRevealOnFocus } from "@/FormScreen";
import { PICK_WAIT } from "@/film-motion";
import { PhotoTiles } from "@/PhotoTiles";
import { Body, Head, Icon, Label, Press } from "@/ui";
import { color, font } from "@/theme";

// The answers to one quiz question: the choices, the photo tiles, the 1 to
// 5 ratings or the typed box. One component for the quiz itself
// (app/onboarding/[step].tsx) and for changing an answer later
// (app/answers/[step].tsx), so the two can never read differently.
export function Choice({ label, line, on, onPress }: { label: string; line?: string; on: boolean; onPress: () => void }) {
  return (
    <Press onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={label} style={[styles.choice, on ? styles.choiceOn : null]}>
      <View style={{ flex: 1 }}>
        <Label size={17}>{label}</Label>
        {line ? (
          <Body dim size={13} style={{ marginTop: 3 }}>
            {line}
          </Body>
        ) : null}
      </View>
      {on ? (
        <View style={styles.tickOn}>
          <Icon name="check" size={14} stroke={color.black} />
        </View>
      ) : null}
    </Press>
  );
}

export function QuizAnswer({ id, a, pick, set }: { id: QuizStepId | FreeStepId; a: FreeAnswers; pick: (p: Partial<FreeAnswers>, wait?: number) => void; set: (p: Partial<FreeAnswers>) => void }) {
  switch (id) {
    // the free quiz's own two questions (lib/elite/free-intake.ts)
    case "grade":
      return (
        <View style={{ gap: 10 }}>
          {GRADES.map((g) => (
            <Choice key={g.id} label={g.label} on={a.grade === g.id} onPress={() => pick({ grade: g.id })} />
          ))}
        </View>
      );
    case "aim":
      return (
        <View style={{ gap: 10 }}>
          {GOALS.map((g) => (
            <Choice key={g.id} label={g.label} on={a.aim === g.id} onPress={() => pick({ aim: g.id })} />
          ))}
        </View>
      );
    case "gender":
      return (
        <View style={{ gap: 10 }}>
          <Choice label="Boy" on={a.gender === "boy"} onPress={() => pick({ gender: "boy" })} />
          <Choice label="Girl" on={a.gender === "girl"} onPress={() => pick({ gender: "girl" })} />
        </View>
      );
    case "age":
      return (
        <View style={styles.grid}>
          {AGES.map((n) => (
            <Press key={n} onPress={() => pick({ age: n })} style={[styles.age, a.age === n ? styles.choiceOn : null]} accessibilityState={{ selected: a.age === n }} accessibilityLabel={`${n}`}>
              <Head size={24}>{String(n)}</Head>
            </Press>
          ))}
        </View>
      );
    case "position":
      return (
        <View style={{ gap: 10 }}>
          {POSITIONS.map((p) => (
            <Choice key={p} label={p} on={a.position === p} onPress={() => pick({ position: p })} />
          ))}
        </View>
      );
    case "foot":
      return (
        <View style={{ gap: 10 }}>
          {FEET.map((f) => (
            <Choice key={f} label={f} on={a.foot === f} onPress={() => pick({ foot: f })} />
          ))}
        </View>
      );
    case "level":
      return (
        <View style={{ gap: 10 }}>
          {LEVELS.map((l) => (
            <Choice key={l} label={l} on={a.level === l} onPress={() => pick({ level: l })} />
          ))}
        </View>
      );
    case "team":
      return (
        <View style={{ gap: 10 }}>
          {TEAM_TRAINING.map((t) => (
            <Choice key={t.id} label={t.label} on={a.team === t.id} onPress={() => pick({ team: t.id })} />
          ))}
        </View>
      );
    case "space":
      // the picture question: photo tiles two across, as the film draws it
      return (
        <PhotoTiles
          choices={SPACES.map((s) => ({ id: s.id, label: s.label, line: s.line, image: `${MEDIA_BASE}${s.image}` }))}
          picked={a.space}
          onPick={(space) => pick({ space: space as (typeof SPACES)[number]["id"] }, PICK_WAIT.photo)}
        />
      );
    case "nearby":
      return (
        <View style={{ gap: 10 }}>
          <Choice label="A wall" line="To pass and receive against." on={a.wall} onPress={() => { tick(); set({ wall: !a.wall }); }} />
          <Choice label="A goal" line="Any size, to shoot at." on={a.goal} onPress={() => { tick(); set({ goal: !a.goal }); }} />
          <Body dim size={13}>Neither is fine too.</Body>
        </View>
      );
    case "club":
      return <Field value={a.club} onChange={(club) => set({ club })} placeholder="Club and age group" />;
    case "goals":
      return <Field value={a.goals} onChange={(goals) => set({ goals })} placeholder="Make the A team" multiline />;
    case "onBall":
    case "offBall":
      return (
        <View style={{ gap: 18 }}>
          {attributesIn(id === "onBall" ? "on" : "off").map((x) => (
            <View key={x.id}>
              <Label size={16}>{x.label}</Label>
              <Body dim size={13} style={{ marginTop: 2 }}>
                {x.line}
              </Body>
              <View style={styles.scale}>
                {Array.from({ length: RATING_MAX - RATING_MIN + 1 }, (_, i) => i + RATING_MIN).map((v) => {
                  const on = a.attrs[x.id] === v;
                  return (
                    <Press
                      key={v}
                      onPress={() => {
                        tick();
                        set({ attrs: { [x.id]: v } });
                      }}
                      style={[styles.dot, on ? styles.dotOn : null]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${x.label} ${v} of ${RATING_MAX}`}
                    >
                      <Head size={18} style={{ color: on ? color.black : color.dim }}>{String(v)}</Head>
                    </Press>
                  );
                })}
              </View>
              <View style={styles.scaleWords}>
                <Body dim size={11}>{RATING_WORDS[1]}</Body>
                <Body dim size={11}>{RATING_WORDS[3]}</Body>
                <Body dim size={11}>{RATING_WORDS[5]}</Body>
              </View>
            </View>
          ))}
        </View>
      );
    case "parent":
      return (
        <View style={{ gap: 12 }}>
          <Field value={a.parentName} onChange={(parentName) => set({ parentName })} placeholder="Parent's full name" />
          <Field value={a.parentEmail} onChange={(parentEmail) => set({ parentEmail })} placeholder="Parent's email (optional)" keyboard="email-address" />
          <Field value={a.parentPhone} onChange={(parentPhone) => set({ parentPhone })} placeholder="Parent's phone" keyboard="phone-pad" />
        </View>
      );
    default:
      return null;
  }
}

function Field({
  value,
  onChange,
  placeholder,
  multiline,
  keyboard,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  multiline?: boolean;
  keyboard?: "email-address" | "phone-pad";
}) {
  // the box that takes the cursor is scrolled into reach (FormScreen)
  const reveal = useRevealOnFocus();
  return (
    <TextInput
      style={[styles.input, multiline ? { minHeight: 120, textAlignVertical: "top", paddingTop: 16 } : null]}
      value={value}
      onChangeText={onChange}
      onFocus={reveal}
      placeholder={placeholder}
      placeholderTextColor={color.faint}
      multiline={multiline}
      keyboardType={keyboard}
      autoCapitalize={keyboard ? "none" : "sentences"}
      accessibilityLabel={placeholder}
    />
  );
}


const styles = StyleSheet.create({
  choice: { minHeight: 60, borderRadius: 18, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, paddingHorizontal: 18, paddingVertical: 14, flexDirection: "row", alignItems: "center", overflow: "hidden" },
  choiceOn: { borderColor: color.bone, borderWidth: 2 },
  tickOn: { width: 26, height: 26, borderRadius: 13, backgroundColor: color.bone, alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  age: { width: "22%", minHeight: 64, borderRadius: 18, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  scale: { flexDirection: "row", gap: 8, marginTop: 10 },
  dot: { flex: 1, height: 48, borderRadius: 14, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, alignItems: "center", justifyContent: "center" },
  dotOn: { backgroundColor: color.bone, borderColor: color.bone },
  scaleWords: { flexDirection: "row", justifyContent: "space-between", marginTop: 6 },
  input: { minHeight: 56, borderRadius: 16, backgroundColor: color.fill, borderWidth: 1, borderColor: color.line, paddingHorizontal: 16, color: color.bone, fontFamily: font.body, fontSize: 16 },
});
