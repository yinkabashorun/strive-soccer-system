import { Alert, Linking } from "react-native";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { asSeen } from "@/selfie";
import { openCamera } from "@/in-app-camera";
import { appClubPath, appClubPhotoPath, type AppClubAnswer } from "@shared/app-contract";
import { CLUB_PHOTO_MAX_BYTES, CLUB_PHOTO_SHRINK, CLUB_PHOTO_WORDS, type ClubImageSlot } from "@shared/club-photo";
import { fitWithin } from "@shared/tracker";
import { base64ToBytes, oneFileForm } from "@shared/upload-body";
import { api, ApiError } from "./api/client";
import { FIXTURES } from "./config";

// The club photo (lib/elite/club-photo.ts): the club's profile picture that
// its captain sets, changes or takes off, and that a member can report.
// Every rule is the server's (who is the captain, who is sent the photo,
// the size, where and when it was taken removed); this file picks the
// photo, shrinks it and carries what was tapped.

export type ClubPhotoPick = { photo: { uri: string; width: number; height: number } } | { off: true } | { failed: string } | null;

// One photo, from the camera or from the phone's photos (the library is
// allowed here: a club picture is not proof of training). The logo is
// drawn round, so it is cut square like a profile photo: the camera's
// centred square, the library's own square crop. The backdrop (100) is a
// wide picture behind the top of the club's page: the library crops it
// wide, the camera keeps the whole photo. The camera opens only once the
// phone has said yes to it.
export async function pickClubPhoto(camera: boolean, slot: ClubImageSlot = "logo"): Promise<ClubPhotoPick> {
  const square = slot === "logo";
  try {
    let res: ImagePicker.ImagePickerResult;
    // the simulator has no camera: its own photos stand in, there only
    if (!camera || FIXTURES) {
      res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.9, allowsEditing: true, aspect: square ? [1, 1] : [16, 9] });
    } else {
      const asked = await ImagePicker.requestCameraPermissionsAsync();
      if (!asked.granted) return { off: true };
      // the app's own camera (src/in-app-camera.ts)
      const got = await openCamera({ facing: "back", square });
      return got ? { photo: got.shot } : null;
    }
    const a = res.canceled ? null : res.assets[0];
    return a ? { photo: await asSeen(a) } : null;
  } catch {
    return { failed: camera ? CLUB_PHOTO_WORDS.cameraFailed : CLUB_PHOTO_WORDS.libraryFailed };
  }
}

// A no to the camera is said plainly, with the way to change it. Choosing
// from photos still works without it.
export function sayCameraOff() {
  Alert.alert("", CLUB_PHOTO_WORDS.cameraOff, [
    { text: "Open Settings", onPress: () => void Linking.openSettings() },
    { text: "OK", style: "cancel" },
  ]);
}

// Shrunk on the phone until its longest side and its size are what the
// server takes, saved as a JPEG, and sent as plain bytes
// (lib/elite/upload-body.ts says why it is never a FormData or a fetch of
// the file). The server checks all of it again and deletes the photo this
// one replaces.
export function saveClubPhoto(clubId: string, photo: { uri: string; width: number; height: number }, slot: ClubImageSlot = "logo"): Promise<AppClubAnswer> {
  return saveImageTo(appClubPhotoPath(clubId, slot), photo);
}

// The same shrink and send for any club picture's own route (a club's
// crest, 103, goes to app/api/app/free/official/crest).
export async function saveImageTo(path: string, photo: { uri: string; width: number; height: number }): Promise<AppClubAnswer> {
  // The example build sends nothing anywhere: the picked photo is not read.
  if (FIXTURES) return api<AppClubAnswer>(path, { method: "POST" });
  let bytes: Uint8Array | null = null;
  for (const step of CLUB_PHOTO_SHRINK) {
    const size = fitWithin(photo.width, photo.height, step.edge);
    const out = await ImageManipulator.manipulateAsync(photo.uri, [{ resize: size }], {
      compress: step.compress,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    });
    if (!out.base64) throw new ApiError(0, "photo", CLUB_PHOTO_WORDS.refused);
    bytes = base64ToBytes(out.base64);
    if (bytes.length <= CLUB_PHOTO_MAX_BYTES) break;
  }
  if (!bytes || bytes.length === 0 || bytes.length > CLUB_PHOTO_MAX_BYTES) throw new ApiError(0, "photo", CLUB_PHOTO_WORDS.refused);
  return api<AppClubAnswer>(path, {
    method: "POST",
    upload: oneFileForm("photo", "club.jpg", "image/jpeg", bytes),
    timeoutMs: 60_000,
  });
}

// The captain takes the club logo, or the backdrop, off.
export const removeClubPhoto = (clubId: string, slot: ClubImageSlot = "logo") => api<AppClubAnswer>(appClubPhotoPath(clubId, slot), { method: "DELETE" });

// A member who is not the captain reports the club photo to the coaches.
export const reportClubPhoto = (clubId: string) => api<AppClubAnswer>(appClubPath(clubId), { method: "POST", body: { do: "report_photo" } });
