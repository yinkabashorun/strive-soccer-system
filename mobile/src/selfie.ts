import * as ImageManipulator from "expo-image-manipulator";
import type { ImagePickerAsset } from "expo-image-picker";
import { tookWithFrontCamera } from "@/selfie-core";

export type Shot = { uri: string; width: number; height: number };

// The picked photo, flipped left to right when the front camera took it
// (src/selfie-core.ts says why). If the flip fails the photo is used as it
// came, never lost.
export async function asSeen(a: ImagePickerAsset): Promise<Shot> {
  const shot = { uri: a.uri, width: a.width, height: a.height };
  if (!tookWithFrontCamera(a.exif)) return shot;
  try {
    const out = await ImageManipulator.manipulateAsync(a.uri, [{ flip: ImageManipulator.FlipType.Horizontal }], {
      compress: 0.95,
      format: ImageManipulator.SaveFormat.JPEG,
    });
    return { uri: out.uri, width: out.width, height: out.height };
  } catch {
    return shot;
  }
}
