// One address for help, used by the Account page, the Support page and the
// legal pages. It is the public contact already printed on the privacy
// policy and the terms. Coach Yinka set it Dec 1 2026.
export const SUPPORT_EMAIL = "strivesoccerdevelop@gmail.com";

// "Report a concern" opens an email with the subject filled in, so a
// report is never mistaken for an ordinary question.
export function concernMailto(name: string): string {
  const subject = `Report a concern${name.trim() ? ` (${name.trim()})` : ""}`;
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;
}
