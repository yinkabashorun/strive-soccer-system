import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { createVideoPlayer } from "expo-video";
import { router } from "expo-router";
import { POST_VIDEO_MAX_BYTES, POST_VIDEO_MAX_SECONDS, VIDEO_WORDS, videoLengthOk } from "@shared/social-batch";
import { ApiError } from "./api/client";
import { startVideoUpload } from "./api/social";
import { FIXTURES } from "./config";
import type { PickedPhoto } from "./post-api";
import type { ShotVideo } from "./clock-core";

// A FINISH VIDEO (122, lib/elite/social-batch.ts): up to 15 seconds, filmed
// in the app's own video camera (app/video-camera.tsx) or picked from the
// phone's videos. The start photo still starts the clock; the video is the
// finish, and the clock stops the moment the recording starts (or, for a
// picked video, the moment it is picked).
//
// What a post needs from it: the clip, and ONE STILL from its first frame,
// which stands in everywhere a post's photo is read (the card, the grid,
// the week). The still is made on the phone: expo-video reads the frame
// and expo-image-manipulator saves it as a JPEG.
//
// The clip is sent straight to the player's own folder of the private
// bucket at a one-time address (app/api/app/free/video), because a clip is
// too big for one request to our server; the post then names where it is.
//
// NOT PROVEN ON A PHONE: the recording, the still and the upload are built
// to the libraries' own documentation and have only run in the example
// build, which records and sends nothing.
export type PickedVideo = Omit<ShotVideo, "path"> & { atMs: number; still: PickedPhoto };
export type VideoPick = { video: PickedVideo } | { off: true } | { failed: string } | null;

// The app's own video camera waits for its clip here.
type Recorded = { uri: string; ms: number; atMs: number } | null;
let waiting: ((r: Recorded) => void) | null = null;

export function openVideoCamera(): Promise<Recorded> {
  settleVideoCamera(null);
  return new Promise((resolve) => {
    waiting = resolve;
    router.push("/video-camera");
  });
}
export function settleVideoCamera(r: Recorded): void {
  const w = waiting;
  waiting = null;
  w?.(r);
}

// The first frame of the clip, as a JPEG the clock can shrink like a photo.
export async function videoStill(uri: string): Promise<PickedPhoto> {
  const player = createVideoPlayer({ uri });
  try {
    const [thumb] = await player.generateThumbnailsAsync(0.1);
    if (!thumb) throw new Error("no frame");
    const image = await ImageManipulator.ImageManipulator.manipulate(thumb).renderAsync();
    const out = await image.saveAsync({ format: ImageManipulator.SaveFormat.JPEG, compress: 0.85 });
    return { uri: out.uri, width: out.width, height: out.height };
  } finally {
    player.release();
  }
}

function typeOf(uri: string, mime?: string | null): "video/mp4" | "video/quicktime" {
  if (mime === "video/quicktime" || /\.mov$/i.test(uri)) return "video/quicktime";
  return "video/mp4";
}

// How big a file on the phone is, read as a blob.
function fileBlob(uri: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onload = () => resolve(xhr.response as Blob);
    xhr.onerror = () => reject(new Error("read"));
    xhr.responseType = "blob";
    xhr.open("GET", uri);
    xhr.send();
  });
}

async function made(uri: string, ms: number, atMs: number, bytes: number | null, mime?: string | null): Promise<VideoPick> {
  if (!videoLengthOk(ms)) return { failed: VIDEO_WORDS.tooLong };
  const size = bytes ?? (await fileBlob(uri).then((b) => b.size).catch(() => 0));
  if (size > POST_VIDEO_MAX_BYTES) return { failed: VIDEO_WORDS.tooBig };
  try {
    const still = await videoStill(uri);
    return { video: { uri, type: typeOf(uri, mime), bytes: size, ms, atMs, still } };
  } catch {
    return { failed: VIDEO_WORDS.failed };
  }
}

// Record up to 15 seconds in the app's own camera.
export async function recordVideo(): Promise<VideoPick> {
  try {
    const asked = await ImagePicker.requestCameraPermissionsAsync();
    if (!asked.granted) return { off: true };
    const got = await openVideoCamera();
    if (!got) return null;
    return made(got.uri, got.ms, got.atMs, null);
  } catch {
    return { failed: VIDEO_WORDS.failed };
  }
}

// Pick a clip from the phone's videos, trimmed to 15 seconds by the
// phone's own editor and shrunk to 720p on the way out.
export async function chooseVideo(): Promise<VideoPick> {
  try {
    const atMs = Date.now();
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["videos"],
      allowsEditing: true,
      videoMaxDuration: POST_VIDEO_MAX_SECONDS,
      videoExportPreset: ImagePicker.VideoExportPreset.H264_1280x720,
      quality: 0.8,
    });
    const a = res.canceled ? null : res.assets[0];
    if (!a) return null;
    if (FIXTURES) {
      return { video: { uri: a.uri, type: "video/mp4", bytes: a.fileSize ?? 1, ms: a.duration ?? 8_000, atMs, still: { uri: a.uri, width: a.width, height: a.height } } };
    }
    return made(a.uri, a.duration ?? 0, atMs, a.fileSize ?? null, a.mimeType);
  } catch {
    return { failed: VIDEO_WORDS.failed };
  }
}

// Send the clip to its one-time address. offline: no signal, try again
// later; any other failure means the post goes up with the still alone.
export async function sendVideoFile(clip: ShotVideo): Promise<{ ok: true; path: string } | { ok: false; offline: boolean }> {
  let start;
  try {
    start = await startVideoUpload(clip.type, clip.bytes || 1);
  } catch (e) {
    return { ok: false, offline: e instanceof ApiError && e.status === 0 };
  }
  if (!start.ok) return { ok: false, offline: false };
  try {
    const blob = await fileBlob(clip.uri);
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(String(xhr.status))));
      xhr.onerror = () => reject(new Error("offline"));
      xhr.open("PUT", start.url);
      xhr.setRequestHeader("Content-Type", clip.type);
      xhr.send(blob);
    });
    return { ok: true, path: start.path };
  } catch (e) {
    return { ok: false, offline: e instanceof Error && e.message === "offline" };
  }
}
