import type { Metadata, Viewport } from "next";
import "./globals.css";
import { inter, oswald } from "./fonts";
import { SITE_NAME, linkMetadata, linkPreview, linkPreviewImage } from "@/lib/elite/link-preview";

// THE SITE'S OWN LINK (Dec 1 2026, Coach Yinka: "change the link names from
// strive elite to Strive Soccer"): any page without a card of its own
// previews as the app (lib/elite/link-preview.ts).
const BARLOW =
  "https://fonts.googleapis.com/css2?family=Barlow:wght@300;400;500;600;700&family=Barlow+Condensed:wght@500;600;700;800;900&display=swap";
const SITE = linkPreview("app");
export const metadata: Metadata = {
  ...linkMetadata(SITE, linkPreviewImage("app")),
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "https://thestriveapp.com"
  ),
  // Installed from the home screen it opens as its own app (see
  // app/manifest.ts). "black" keeps the page below the iPhone status bar.
  appleWebApp: {
    capable: true,
    title: SITE_NAME,
    statusBarStyle: "black",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  maximumScale: 1,
};

// Root layout: <html> + <body> + brand fonts (Barlow / Barlow Condensed).
// Strive Elite (player + coach + marketing) and the legacy Strive OS both
// live under this shell.
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // The member app's own type is defined here for every page (the
    // variables only); a screen uses it through the member-ui class.
    <html lang="en" className={`bg-black ${oswald.variable} ${inter.variable}`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* Added by script so no page waits on Google before it draws; the
            brand type swaps in as it did before (display=swap). */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){var l=document.createElement("link");l.rel="stylesheet";l.href="${BARLOW}";document.head.appendChild(l)})()` }} />
        <noscript>
          <link href={BARLOW} rel="stylesheet" />
        </noscript>
      </head>
      <body className="bg-black font-body text-bone antialiased">
        {children}
      </body>
    </html>
  );
}
