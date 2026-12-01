import type { Metadata } from "next";
import { AffiliatePageFor } from "@/components/elite/AffiliatePageFor";
import { linkMetadata, linkPreview, linkPreviewImage } from "@/lib/elite/link-preview";

// An affiliate's own link: thestriveapp.com/a/MIKE (lib/elite/affiliate.ts).
// FirstPromoter's links (/a?fpr=MIKE) land on the same page (../page.tsx).
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { ...linkMetadata(linkPreview("pro", null), linkPreviewImage("pro", null)), robots: { index: false } };
}

export default async function AffiliatePage({ params }: { params: { code: string } }) {
  return <AffiliatePageFor raw={params.code} />;
}
