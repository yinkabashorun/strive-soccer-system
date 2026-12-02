import type { Metadata } from "next";
import { AffiliatePageFor } from "@/components/elite/AffiliatePageFor";
import { linkMetadata, linkPreview, linkPreviewImage } from "@/lib/elite/link-preview";

// FirstPromoter's links: a campaign pointed at thestriveapp.com/a adds
// ?fpr=CODE (each affiliate's ref id there is the code they share).
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { ...linkMetadata(linkPreview("pro", null), linkPreviewImage("pro", null)), robots: { index: false } };
}

export default async function AffiliateFprPage({ searchParams }: { searchParams?: { fpr?: string } }) {
  return <AffiliatePageFor raw={searchParams?.fpr ?? null} />;
}
