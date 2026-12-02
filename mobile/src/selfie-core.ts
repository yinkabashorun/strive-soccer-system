// FRONT CAMERA PHOTOS COME OUT THE WAY YOU SAW THEM (Coach Yinka, Dec 2
// 2026: "can the front facing camera be like snapchats where its flipped").
// The iPhone camera shows a selfie like a mirror but saves it the other way
// round, which is why a selfie looks "off" afterwards. Snapchat keeps the
// mirror. We do the same: a photo the front camera took is flipped once,
// left to right, before it is used anywhere. The front camera is known from
// the photo's own details (its lens name says "front camera"); a photo
// with no details, or from the back camera or the library, is left alone.
export function tookWithFrontCamera(exif: Record<string, unknown> | null | undefined): boolean {
  if (!exif) return false;
  const lens = exif.LensModel ?? exif.LensMake;
  return typeof lens === "string" && /front/i.test(lens);
}
