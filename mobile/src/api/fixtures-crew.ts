import type { CrewChatItem, CrewFace, CrewHome } from "@shared/crew-chat";
import { CREW_GOAL_HOURS_MAX, goalShare } from "@shared/crew-chat";
import {
  ballChainLine,
  ballLine,
  crewGoalLine,
  crewRaceLine,
  crewTodayLine,
  goalLines,
  leadLines,
  passLines,
  raceDownLines,
  rollCallLine,
  rollCallTitle,
  trainingTitle,
} from "@shared/crew-chat-words";
import { pickLine } from "@shared/voice";
import { initialsOf } from "@shared/tracker";
import { MEDIA_BASE } from "@/config";

// THE CREW HOME AND THE CREW CHAT (121), the example answers for review
// screenshots (EXPO_PUBLIC_FIXTURES=1). Never the build that goes to
// TestFlight. Every name is made up and every picture is a still of one of
// our own drill clips. What is sent or tapped is kept until the app closes.
//
// The states (?state=...): the default crew home has a full chat (messages,
// training cards, a roll call, Pass the ball and Strive's live updates);
// crewempty: a crew with nothing in its chat yet; crewoff: before 121 is
// applied; nocrew: no crew at all (fixtures-clubs.ts answers the list).
const m = (file: string) => `${MEDIA_BASE}/drills/posters/${file}.jpg`;

type Person = { id: string; name: string; photo: string | null };
const ME: Person = { id: "me", name: "Marcus B.", photo: null };
const DIEGO: Person = { id: "f-diego", name: "Diego R.", photo: m("weak-foot-pop-and-juggle") };
const NICO: Person = { id: "f-nico", name: "Nico A.", photo: m("two-touch-ball-mastery-v1") };
const JALEN: Person = { id: "f-jalen", name: "Jalen T.", photo: m("speed-kneel-and-drive") };
const KAI: Person = { id: "f-kai", name: "Kai M.", photo: m("plyo-broad-jumps") };

const live = {
  sent: [] as { id: string; body: string; at: string }[],
  props: new Set<string>(),
  deleted: new Set<string>(),
  rolled: false,
  goalHours: 10 as number | null,
};

const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

function face(p: Person, gold: boolean, mePhoto: string | null): CrewFace {
  const you = p.id === ME.id;
  return { id: p.id, name: you ? "You" : p.name, initials: initialsOf(p.name), photo: you ? mePhoto : p.photo, you, trainedToday: gold };
}

function message(id: string, p: Person, body: string, minutesAgo: number, props: number, mePhoto: string | null): CrewChatItem {
  const mine = p.id === ME.id;
  const propped = live.props.has(id);
  return {
    type: "message",
    id,
    at: at(minutesAgo),
    authorId: p.id,
    name: mine ? "You" : p.name,
    initials: initialsOf(p.name),
    photo: mine ? mePhoto : p.photo,
    body,
    mine,
    props: props + (propped ? 1 : 0),
    propped,
    canDelete: mine,
    canReport: !mine,
  };
}

export function fixtureCrewHome(clubId: string, name: string, opts: { mePhoto: string | null; captain: boolean; state: "full" | "empty" | "off"; all: boolean }): CrewHome {
  const goldIds = new Set([DIEGO.id, NICO.id, ...(live.sent.length ? [ME.id] : [])]);
  const crew = [DIEGO, NICO, ME, JALEN, KAI];
  const people = crew
    .map((p) => face(p, goldIds.has(p.id), opts.mePhoto))
    .sort((a, b) => Number(b.trainedToday) - Number(a.trainedToday) || Number(b.you) - Number(a.you) || a.name.localeCompare(b.name));
  const weekMinutes = 615;
  const goalMinutes = live.goalHours ? live.goalHours * 60 : null;
  const empty = opts.state === "empty";
  const off = opts.state === "off";
  const items: CrewChatItem[] = [];
  if (!empty && !off) {
    items.push(
      message("cm-1", DIEGO, "Turf at 6 tonight. Who's in?", 300, 3, opts.mePhoto),
      message("cm-2", NICO, "I'm in. Bringing cones.", 290, 1, opts.mePhoto),
      { type: "live", id: "cl-1", at: at(260), kind: "pass", line: pickLine(passLines("Nico", "Jalen", 12), "pass:example"), gold: false },
      {
        type: "training",
        id: "t-1",
        postId: "p-diego",
        at: at(200),
        authorId: DIEGO.id,
        name: DIEGO.name,
        initials: "DR",
        photo: DIEGO.photo,
        photoUrl: m("weak-foot-pop-and-juggle"),
        title: trainingTitle("Diego", 75, false),
        line: "Weak foot only.",
        mine: false,
        props: 4 + (live.props.has("p-diego") ? 1 : 0),
        propped: live.props.has("p-diego"),
        comments: 2,
      },
      { type: "live", id: "cl-2", at: at(199), kind: "lead", line: pickLine(leadLines("Diego", 195), "lead:example"), gold: false },
      {
        type: "roll_call",
        id: "rc-1",
        at: at(150),
        title: rollCallTitle("Diego", false),
        faces: crew.map((p) => face(p, goldIds.has(p.id), opts.mePhoto)),
        line: rollCallLine(goldIds.size, crew.length),
      },
      {
        type: "ball",
        id: "b-1",
        at: at(120),
        line: [ballLine({ receiver: "Nico", passer: "Diego" }), ballChainLine(3)].filter(Boolean).join(" "),
        faces: [face(DIEGO, true, null), face(NICO, true, null)],
      },
      message("cm-3", KAI, "Locked in tomorrow. Watch.", 90, 2, opts.mePhoto),
      { type: "live", id: "cl-3", at: at(60), kind: "race", line: pickLine(raceDownLines("Haymarket 08s", 4), "race:example"), gold: false },
      message("cm-4", ME, "Let's go. 2 hours left in the day.", 30, 1, opts.mePhoto),
      { type: "live", id: "cl-4", at: at(10), kind: "goal", line: pickLine(goalLines(10), "goal:example"), gold: true }
    );
    if (live.rolled) {
      items.push({ type: "roll_call", id: "rc-me", at: at(1), title: rollCallTitle("You", true), faces: crew.map((p) => face(p, goldIds.has(p.id), opts.mePhoto)), line: rollCallLine(goldIds.size, crew.length) });
    }
  }
  for (const s of live.sent) items.push(message(s.id, ME, s.body, (Date.now() - Date.parse(s.at)) / 60_000, 0, opts.mePhoto));
  const shown = items.filter((i) => !live.deleted.has(i.id)).sort((a, b) => a.at.localeCompare(b.at));
  return {
    available: !off,
    clubId,
    name,
    ended: false,
    canSend: !off,
    people,
    todayLine: crewTodayLine(people.filter((p) => p.trainedToday).length, people.length),
    goal: {
      minutes: goalMinutes,
      weekMinutes,
      share: goalShare(weekMinutes, goalMinutes),
      line: crewGoalLine(weekMinutes, goalMinutes),
      hit: Boolean(goalMinutes && weekMinutes >= goalMinutes),
      canSet: opts.captain && !off,
    },
    items: opts.all ? shown : shown.slice(-30),
    canRollCall: !off && !live.rolled,
    raceLine: crewRaceLine(2, "Silver"),
  };
}

// What a member does in the example crew.
export function fixtureCrewPost(body: Record<string, unknown>): { ok: boolean; error?: string } {
  switch (body.do) {
    case "send": {
      const text = String(body.body ?? "").replace(/\s+/g, " ").trim();
      if (!text) return { ok: false, error: "Write something first." };
      live.sent.push({ id: `cm-me-${live.sent.length + 1}`, body: text, at: new Date().toISOString() });
      return { ok: true };
    }
    case "props":
      if (body.on) live.props.add(String(body.id));
      else live.props.delete(String(body.id));
      return { ok: true };
    case "delete":
      live.deleted.add(String(body.id));
      return { ok: true };
    case "roll_call":
      live.rolled = true;
      return { ok: true };
    case "goal": {
      const h = body.hours;
      live.goalHours = typeof h === "number" && h >= 1 && h <= CREW_GOAL_HOURS_MAX ? h : null;
      return { ok: true };
    }
    default:
      return { ok: true };
  }
}
