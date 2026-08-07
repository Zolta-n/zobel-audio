import { ImageResponse } from "next/og";

export const alt = "Phon.Audio — Signal Chain Compatibility Engine";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/**
 * Default social card, generated at build time so there is no binary asset to
 * keep in sync with the brand. Colours mirror the --pa-* tokens in globals.css.
 *
 * Uses ImageResponse's built-in font rather than the brand faces: loading
 * Playfair would mean committing a .ttf and reading it at build time, which is
 * not worth it for one image. The amber rule, gradient and wordmark carry the
 * brand instead.
 */
export default function Image() {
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
          background: "linear-gradient(135deg, #140b00 0%, #2a1705 55%, #3d2208 100%)",
          color: "#fdf6ec",
          fontFamily: "serif",
        }}
      >
        {/* Amber rule + kicker, echoing .pa-kicker */}
        <div style={{ display: "flex", alignItems: "center", gap: "18px", marginBottom: "34px" }}>
          <div style={{ width: "72px", height: "3px", background: "#d97706" }} />
          <div
            style={{
              fontSize: "22px",
              letterSpacing: "8px",
              textTransform: "uppercase",
              color: "#d97706",
              fontFamily: "sans-serif",
            }}
          >
            Phon.Audio
          </div>
        </div>

        <div style={{ fontSize: "82px", lineHeight: 1.1, maxWidth: "900px" }}>
          Every connection, every impedance, every watt.
        </div>

        <div
          style={{
            fontSize: "32px",
            lineHeight: 1.45,
            color: "rgba(253,246,236,0.72)",
            marginTop: "30px",
            maxWidth: "860px",
            fontStyle: "italic",
          }}
        >
          Check impedance, power, gain staging and damping across your full
          signal chain — source to speaker.
        </div>
      </div>
    ),
    size,
  );
}
