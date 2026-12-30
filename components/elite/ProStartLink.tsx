"use client";

// The Strive Elite page's button. It tells Meta the visitor went for the
// free days, then opens the sign-up as a FULL page load, on purpose: the
// sign-up asks for a name, an email and a birthday, and Meta's script must
// not still be running when it does (tests/ad-tracking.test.ts).
export function ProStartLink({ id, href, className, children }: { id: string; href: string; className?: string; children: React.ReactNode }) {
  return (
    <a id={id} href={href} className={className} onClick={() => window.fbq?.("track", "InitiateCheckout")}>
      {children}
    </a>
  );
}
