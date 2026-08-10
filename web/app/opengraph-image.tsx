import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SITE_NAME } from "@/lib/legal";

export const alt = `${SITE_NAME} — Signal Chain Compatibility Engine`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Default social card, generated at build time so there is no binary asset to
 * keep in sync with the brand.
 *
 * The brand faces are read from disk rather than pulled through
 * next/font/google: Satori needs raw font bytes, and the handoff calls out OG
 * images specifically as a context where the webfonts are not loaded. The two
 * TTFs in assets/ are subset to latin (~48 KB together) for that reason. Only
 * ttf/otf/woff are supported here — woff2 is rejected.
 *
 * The mark is inlined as a data-URI SVG because Satori renders <img> reliably
 * where support for inline <svg> children is patchier.
 */

const BG = "#14110f";
const FG = "#efe9df";
const FG_2 = "#c9bfb1";
const FG_3 = "#8a7f72";
const LINE = "#2b2521";
const ACCENT = "#F4A261";

const MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88" viewBox="0 0 44 44" fill="none">
  <circle cx="22" cy="22" r="20.5" stroke="${ACCENT}" stroke-width="1" opacity="0.5"/>
  <path d="M8 27 C13 27 14 13 20 13 C26 13 27 27 36 27" stroke="${FG}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
  <path d="M8 27 H36" stroke="${ACCENT}" stroke-width="1.4" stroke-linecap="round"/>
  <circle cx="36" cy="27" r="2.6" fill="${ACCENT}"/>
</svg>`;

const MARK_DATA_URI = `data:image/svg+xml;base64,${Buffer.from(MARK_SVG).toString("base64")}`;

export default async function Image() {
  const [garamond, plexMono] = await Promise.all([
    readFile(join(process.cwd(), "assets/EBGaramond-Medium.ttf")),
    readFile(join(process.cwd(), "assets/IBMPlexMono-Medium.ttf")),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "88px",
          background: BG,
          color: FG,
          fontFamily: "EB Garamond",
        }}
      >
        {/* Horizontal lockup: mark · gap · Zobel· · AUDIO */}
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <img src={MARK_DATA_URI} width={88} height={88} alt="" />
          <div style={{ display: "flex", alignItems: "baseline" }}>
            <div style={{ fontSize: "68px", letterSpacing: "0.01em" }}>Zobel</div>
            <div style={{ fontSize: "68px", color: ACCENT }}>.</div>
            <div
              style={{
                fontSize: "24px",
                fontFamily: "IBM Plex Mono",
                letterSpacing: "5px",
                color: FG_3,
                paddingLeft: "6px",
              }}
            >
              AUDIO
            </div>
          </div>
        </div>

        {/* Hairline, not elevation — the rule the whole system leans on. */}
        <div style={{ height: "1px", background: LINE, margin: "52px 0" }} />

        <div style={{ fontSize: "76px", lineHeight: 1.1, maxWidth: "940px" }}>
          Every connection, every impedance, every watt.
        </div>

        <div
          style={{
            display: "flex",
            fontSize: "30px",
            lineHeight: 1.45,
            color: FG_2,
            marginTop: "28px",
            maxWidth: "880px",
          }}
        >
          Signal chain compatibility, <span style={{ color: ACCENT }}>by the numbers</span>.
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "EB Garamond", data: garamond, style: "normal", weight: 500 },
        { name: "IBM Plex Mono", data: plexMono, style: "normal", weight: 500 },
      ],
    },
  );
}
