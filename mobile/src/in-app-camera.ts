import { router } from "expo-router";
import * as ImageManipulator from "expo-image-manipulator";
import type { Shot } from "@/selfie";

// THE APP'S OWN CAMERA (Coach Yinka, Dec 2 2026, on build 20: "after they
// take the photo it shows unswapped, but then uploads how we want it").
// The iPhone's own camera (expo-image-picker) shows its "Use Photo" review
// screen after the shutter, and that screen always shows a selfie the
// un-mirrored way. Nothing an app does can flip that screen. So photos are
// taken in a camera screen of our own (app/camera.tsx): the front camera's
// picture is mirrored live, like Snapchat, the shutter goes straight back
// to the app with the photo flipped the same way, and the player never sees
// it the other way round. Retaking is on the app's own screens, as before.

export type Facing = "front" | "back";
export type CameraResult = { shot: Shot } | null;

let pending: ((r: CameraResult) => void) | null = null;

// Opens the camera screen and waits for its photo (null: closed with none).
// The camera permission is asked by the caller first, as before.
export function openCamera(opts: { facing: Facing; square?: boolean }): Promise<CameraResult> {
  settleCamera(null);
  return new Promise((resolve) => {
    pending = resolve;
    router.push({ pathname: "/camera", params: { facing: opts.facing, square: opts.square ? "1" : "0" } });
  });
}

// The camera screen hands its photo back once, then closes itself.
export function settleCamera(r: CameraResult): void {
  const p = pending;
  pending = null;
  p?.(r);
}

// The size the camera takes photos at (an iPhone capture preset). 1920 x
// 1080 is more than a post (shrunk to 1.5 MB), a profile photo or a club
// photo (1280 px) ever keeps, and far quicker to take and save than the
// camera's full size.
export const CAMERA_PICTURE_SIZE = "1920x1080";

// The photo as the player saw it. The front camera's photo already comes
// mirrored from the camera (camera.tsx, mirror), so nothing is flipped here;
// the only edit is the centred square for the profile photo. Every other
// photo goes back untouched, with no second save. If the crop fails the
// photo is used as it came.
export async function asPreviewed(pic: Shot, square: boolean): Promise<Shot> {
  if (!square) return pic;
  const side = Math.min(pic.width, pic.height);
  const actions: ImageManipulator.Action[] = [
    { crop: { originX: Math.round((pic.width - side) / 2), originY: Math.round((pic.height - side) / 2), width: side, height: side } },
  ];
  try {
    const out = await ImageManipulator.manipulateAsync(pic.uri, actions, { compress: 0.9, format: ImageManipulator.SaveFormat.JPEG });
    return { uri: out.uri, width: out.width, height: out.height };
  } catch {
    return pic;
  }
}
