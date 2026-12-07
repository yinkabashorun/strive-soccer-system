import type { Metadata } from "next";
import { PartnersLanding } from "@/components/elite/PartnersLanding";
import { linkPreviewImage } from "@/lib/elite/link-preview";
import { PARTNER_WORDS } from "@/lib/elite/partners";

// Recruiting affiliates (lib/elite/partners.ts). Website only.
export const metadata: Metadata = {
  title: "Strive Soccer partners",
  description: PARTNER_WORDS.body,
  openGraph: {
    title: PARTNER_WORDS.title,
    description: PARTNER_WORDS.body,
    siteName: "Strive Soccer",
    images: [{ url: linkPreviewImage("partners", null), width: 1200, height: 630 }],
  },
};

export default function PartnersPage() {
  return <PartnersLanding />;
}
