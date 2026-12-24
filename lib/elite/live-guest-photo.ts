// THE GUEST PHOTO FOR SUNDAY LIVE, added from the coach's phone (Dec 24
// 2026, Coach Yinka: "let me upload a pic from my phone"). The coach page
// shrinks the picture on the phone to a JPEG, the server cleans it
// (cleanJpeg: a whole JPEG, nothing hidden in it) and stores it in the
// public drill-videos bucket under live-guests/. The call keeps a path on
// our own site, /live-guests/<id>.jpg, served by app/live-guests/[file], so
// the database's own check on guest_photo_url (107: a path on our site)
// holds and every reader of the photo works unchanged. Guests are adults
// who agreed to be on the call; the photo is shown to members and, blurred,
// on the free Train tab.

export const GUEST_BUCKET = "drill-videos";
export const GUEST_DIR = "live-guests";
export const GUEST_PHOTO_MAX_BYTES = 1_500_000;
// The longest side the page shrinks a picture to before sending it.
export const GUEST_PHOTO_SIDE = 1080;

const FILE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.jpg$/;

export function isGuestPhotoFile(file: string): boolean {
  return FILE.test(file);
}

export function guestPhotoPath(id: string): string | null {
  const file = `${id}.jpg`;
  return isGuestPhotoFile(file) ? `/${GUEST_DIR}/${file}` : null;
}

export function guestStorageKey(file: string): string | null {
  return isGuestPhotoFile(file) ? `${GUEST_DIR}/${file}` : null;
}
