import type { Metadata } from "next";
import { FiveVFiveLanding } from "@/components/events/FiveVFiveLanding";

// The price switches from early bird to standard by the clock, so the page
// is rendered per request, never cached from a build.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Strive Elite 5v5 · $3,000 cash prize",
  description: "Sat, Dec 19, 3 to 8 PM at SoFive Rockville, MD. Maryland vs Virginia. Early bird $450 a team through Dec 4 at 11:59 PM, $550 from Dec 5. Final deadline to register Thu, Dec 10, or when every spot is locked in.",
  openGraph: {
    title: "Strive Elite 5v5 · $3,000 cash prize",
    description: "Sat, Dec 19 at SoFive Rockville, MD. Last year's champs are back. Who knocks them off?",
    type: "website",
  },
};

export default function FiveVFivePage() {
  return <FiveVFiveLanding />;
}
