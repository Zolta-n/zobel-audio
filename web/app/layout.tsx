import type { Metadata } from "next";
import Script from "next/script";
import { Playfair_Display, Lora, EB_Garamond, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import { SignupTracker } from "@/components/Tracking";
import { SITE_NAME, SITE_URL } from "@/lib/legal";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});
const lora = Lora({
  subsets: ["latin"],
  weight: ["400", "500"],
  style: ["normal", "italic"],
  variable: "--font-lora",
  display: "swap",
});

// Zobel brand faces. Currently used by the wordmark only; the wider UI still
// runs on Playfair/Lora until the visual redesign lands, at which point those
// two come out and these carry everything.
const ebGaramond = EB_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-eb-garamond",
  display: "swap",
});
const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

const TITLE = `${SITE_NAME} — Signal Chain Compatibility Engine`;
const DESCRIPTION =
  "Find perfect gear pairings. Check impedance, power, gain staging, and damping across your full audio signal chain — source to speaker.";

export const metadata: Metadata = {
  // Required for OG/canonical URLs to resolve absolutely from relative paths.
  metadataBase: new URL(SITE_URL),
  title: {
    default: TITLE,
    // Pages set a bare title; this appends the brand consistently.
    template: `%s | ${SITE_NAME}`,
  },
  description: DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
    locale: "en_GB",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
};

// Plausible (cookie-free analytics), per-site script. Set only in Vercel
// Production, so local and preview builds load nothing (track() logs to the
// console there instead). Outbound-link tracking is switched on in the
// Plausible site settings, not here.
const PLAUSIBLE_SCRIPT_URL = process.env.NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL;

// Plausible's documented queue stub: calls made before the script loads are
// queued (plausible.q) and init options kept (plausible.o) until it does.
const PLAUSIBLE_STUB =
  "window.plausible=window.plausible||function(){(plausible.q=plausible.q||[]).push(arguments)}," +
  "plausible.init=plausible.init||function(i){plausible.o=i||{}};plausible.init()";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${playfair.variable} ${lora.variable} ${ebGaramond.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Navbar />
        <main className="flex-1">{children}</main>
        <SiteFooter />
        <SignupTracker />
        {PLAUSIBLE_SCRIPT_URL && (
          <>
            <Script id="plausible-init" strategy="afterInteractive">
              {PLAUSIBLE_STUB}
            </Script>
            <Script id="plausible-script" src={PLAUSIBLE_SCRIPT_URL} strategy="afterInteractive" />
          </>
        )}
      </body>
    </html>
  );
}
