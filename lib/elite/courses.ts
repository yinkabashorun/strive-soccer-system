// Courses (offer stack item 9, Oct 26 2026): the pure rules behind the
// Courses tab and the coach's course editor. No I/O here; data.ts reads
// the rows and course-actions.ts writes them.
//
// A course is a named, ordered ladder of steps grouped into levels. A
// DRILL course's steps are bank drills by id (the video, the bank title
// and the reps live on the drill row and follow it); a LESSON course's
// steps are pages. The tab is a library: every member sees every active
// course, nothing is ticked or tracked (Coach Yinka, Oct 23 2026).

import type { Course, CourseKind, CourseStep, CourseTag } from "./types";
import { drillPoster } from "./drill-poster";

export const COURSE_TAGS: CourseTag[] = ["beginner", "advanced"];

export function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

// Bank titles carry a label prefix so the player app can badge them from
// the title alone ("Juggling: one touch, catch", "Strength: Front plank",
// "Plyo warm-up: Pogo jumps"). Inside a course the course IS the label,
// so a step shows the drill's own name, capitalised.
export function stripLabel(title: string): string {
  const rest = title.replace(/^[^:]{1,40}:\s*/, "").trim();
  if (!rest) return title.trim();
  return rest[0].toUpperCase() + rest.slice(1);
}

export function stepTitle(step: Pick<CourseStep, "drill" | "title">): string {
  if (step.drill?.title) return stripLabel(step.drill.title);
  return (step.title ?? "").trim();
}

export function stepVideo(step: Pick<CourseStep, "drill" | "video_url">): string | null {
  return step.drill?.video_url || step.video_url || null;
}

// A tutorial is a coach talking, so it plays with sound; every drill clip
// is silent (Oct 25 2026, and Jan 2 2027: "make sure only those tutorials
// have sound"). Known by its file name, so nothing else can turn sound on.
// tests/shooting-course.test.ts reads every file and holds both halves.
export function hasVoice(video: string | null | undefined): boolean {
  return /\/drills\/tutorial-[a-z0-9-]+\.mp4$/.test(video ?? "");
}

// A part that is only tutorials (the bottom of the shooting course): it is
// not a level, so it carries no number.
export function isTutorials(level: { steps: Pick<CourseStep, "drill" | "video_url">[] }): boolean {
  return level.steps.length > 0 && level.steps.every((s) => hasVoice(stepVideo(s)));
}

// The picture on a course's card (the Courses shelf, Nov 21 2026): the
// still of its first step's clip in ladder order, when that clip is one of
// Strive's own (lib/elite/drill-poster.ts); none for a course of written
// pages, which shows as type on black.
export function courseCover(course: Pick<Course, "steps"> & Partial<Pick<Course, "cover_url">>): string | null {
  // The picture the coach picked comes first (080).
  const picked = cleanCoverUrl(course.cover_url);
  if (picked) return picked;
  const ordered = [...course.steps].sort((a, b) => a.level_no - b.level_no || a.sort - b.sort);
  for (const s of ordered) {
    const p = drillPoster(stepVideo(s));
    if (p) return p;
  }
  return null;
}

// A course's own cover picture (080): only a path to an image on our own
// site, the same rule as the database's check, so nothing from another
// host and nothing that is not a picture can become a card's image.
export function cleanCoverUrl(raw: string | null | undefined): string | null {
  const t = (raw ?? "").trim();
  if (t.length === 0 || t.length > 200) return null;
  return /^\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*\.(jpg|jpeg|png|webp)$/.test(t) ? t : null;
}

export type CourseLevel = { no: number; name: string | null; steps: CourseStep[] };

// Levels in ladder order, each with its steps in the coach's order.
export function levelsOf(steps: CourseStep[]): CourseLevel[] {
  const sorted = [...steps].sort((a, b) => a.level_no - b.level_no || a.sort - b.sort);
  const out: CourseLevel[] = [];
  for (const s of sorted) {
    const last = out[out.length - 1];
    if (last && last.no === s.level_no) {
      last.steps.push(s);
      if (!last.name && s.level_name) last.name = s.level_name;
    } else {
      out.push({ no: s.level_no, name: s.level_name ?? null, steps: [s] });
    }
  }
  return out;
}

// What the coach editor sends for one step. Validated here so the
// database's shape constraint (drill XOR lesson) is never the first thing
// to say no.
export type StepInput = {
  id?: string;
  course_id: string;
  level_no: number;
  level_name?: string | null;
  tag?: CourseTag | null;
  drill_id?: string | null;
  title?: string | null;
  body?: string | null;
  video_url?: string | null;
  download_url?: string | null;
  cue?: string | null;
  pass_mark?: string | null;
};

export type StepRow = {
  course_id: string;
  level_no: number;
  level_name: string | null;
  tag: CourseTag | null;
  drill_id: string | null;
  title: string | null;
  body: string | null;
  video_url: string | null;
  download_url: string | null;
  cue: string | null;
  pass_mark: string | null;
};

const clean = (s: string | null | undefined, max: number) => {
  const t = (s ?? "").trim().slice(0, max);
  return t ? t : null;
};

const isHttp = (s: string) => /^https?:\/\/\S+$/i.test(s) || s.startsWith("/");

export function validateStepInput(
  kind: CourseKind,
  input: StepInput
): { ok: true; row: StepRow } | { ok: false; error: string } {
  if (kind === "link") return { ok: false, error: "A link course has no steps. It opens its address." };
  const level_no = Math.floor(Number(input.level_no));
  if (!Number.isFinite(level_no) || level_no < 1 || level_no > 99) {
    return { ok: false, error: "Level must be a number from 1 to 99." };
  }
  const tag = input.tag && COURSE_TAGS.includes(input.tag) ? input.tag : null;
  const video_url = clean(input.video_url, 500);
  const download_url = clean(input.download_url, 500);
  if (video_url && !isHttp(video_url)) return { ok: false, error: "The video link must start with https://." };
  if (download_url && !isHttp(download_url)) return { ok: false, error: "The download link must start with https://." };

  const base = {
    course_id: input.course_id,
    level_no,
    level_name: clean(input.level_name, 80),
    tag,
    cue: clean(input.cue, 400),
    pass_mark: clean(input.pass_mark, 80),
    download_url,
  };

  if (kind === "drill") {
    const drill_id = clean(input.drill_id, 64);
    if (!drill_id) return { ok: false, error: "Pick a drill from the bank." };
    return {
      ok: true,
      row: { ...base, drill_id, title: null, body: null, video_url: null },
    };
  }
  const title = clean(input.title, 120);
  const body = clean(input.body, 8000);
  if (!title) return { ok: false, error: "Give the lesson a title." };
  if (!body) return { ok: false, error: "Write the lesson." };
  return {
    ok: true,
    row: { ...base, drill_id: null, title, body, video_url },
  };
}

// LINK courses (058, Nov 4 2026): a card that opens a page outside the
// course's own page in the app. The address is either https (a site
// elsewhere) or a path on our own domain that starts with a single slash
// (a private course site served behind the login, 059), so nothing else
// (javascript:, data:, http:, //host) can ever become an href.
export function cleanExternalUrl(raw: string | null | undefined): string | null {
  const t = (raw ?? "").trim();
  if (t.length === 0 || t.length > 500) return null;
  if (/^\/[^/\\\s][^\s\\]*$/.test(t)) return t;
  if (!/^https:\/\/[^\s]+$/i.test(t)) return null;
  try {
    return new URL(t).protocol === "https:" ? t : null;
  } catch {
    return null;
  }
}

// True for an address on our own domain: it opens in the same tab.
export function isInternalHref(href: string): boolean {
  return href.startsWith("/");
}

// The address a link course opens, or null when it has none (or a bad one).
export function externalHref(course: Pick<Course, "kind" | "external_url">): string | null {
  return course.kind === "link" ? cleanExternalUrl(course.external_url) : null;
}

// A course is shown on the tab when it is active and has at least one
// step a member can use: a filmed, active drill, or a lesson. A link
// course has no steps; it is shown when it is active and its address is
// good.
export function courseIsUsable(course: Pick<Course, "kind" | "external_url" | "steps">): boolean {
  if (course.kind === "link") return externalHref(course) !== null;
  return course.steps.some(stepIsUsable);
}

export function stepIsUsable(step: CourseStep): boolean {
  if (step.drill_id) return Boolean(step.drill && step.drill.active !== false && step.drill.video_url);
  return Boolean(step.title && step.body);
}

// Inside the App Store app a member is never sent to another website
// (Nov 18 2026; App Review reads an outside site behind a password as
// content unlocked elsewhere). A link course whose address is on another
// domain is shown there through its own pages in the app when it has
// them, and is left out when it has none. Its intro is dropped with the
// address: on a link course the intro is where the coach writes that
// site's password. A link to a path on our own domain is left alone, and
// so is everything outside the App Store app.
export function courseForApp(course: Course, native: boolean): Course | null {
  if (!native || course.kind !== "link") return course;
  const href = externalHref(course);
  if (href && isInternalHref(href)) return course;
  return linkCourseAsPages(course);
}

// A link course as its own pages in the app, or null when it has none:
// without its address and without its intro (that site's password). Also
// what the native iPhone app shows for EVERY link course, a path on our
// own domain included: it has no web page to open one in
// (lib/elite/app-courses.ts).
export function linkCourseAsPages(course: Course): Course | null {
  const steps = course.steps.filter(stepIsUsable);
  if (steps.length === 0) return null;
  return {
    ...course,
    kind: steps.some((s) => s.drill_id) ? "drill" : "lesson",
    external_url: null,
    intro: null,
    steps,
  };
}

export function coursesForApp(courses: Course[], native: boolean): Course[] {
  return courses.flatMap((c) => {
    const shown = courseForApp(c, native);
    return shown ? [shown] : [];
  });
}

export function visibleCourses(courses: Course[]): Course[] {
  return courses
    .filter((c) => c.active)
    .map((c) => ({ ...c, steps: c.steps.filter(stepIsUsable) }))
    .filter(courseIsUsable)
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
}

// What the Courses library lists for a viewer (Oct 29 2026). A member gets
// visibleCourses. Staff (coach or admin, who live in the coach shell and
// never see the player tab) get every course the way a member would see
// it, plus the ones a member cannot see yet, so they can read a course
// before switching it on; courseNotice says why a member would not see it.
export function libraryCourses(courses: Course[], opts: { staff: boolean }): Course[] {
  if (!opts.staff) return visibleCourses(courses);
  return courses
    .map((c) => ({ ...c, steps: c.steps.filter(stepIsUsable) }))
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
}

export function courseNotice(
  course: Pick<Course, "active" | "steps"> & Partial<Pick<Course, "kind" | "external_url">>
): string | null {
  if (!course.active) return "Off. Members cannot see this course until it is switched on in the drill bank.";
  if (course.kind === "link") {
    return externalHref({ kind: "link", external_url: course.external_url ?? null })
      ? null
      : "No address yet. Members see a link course once it has a good address.";
  }
  if (course.steps.filter(stepIsUsable).length === 0) {
    return "Nothing to show yet. Members see a course once it has a filmed drill or a written lesson.";
  }
  return null;
}
