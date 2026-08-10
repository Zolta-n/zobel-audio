/**
 * Zobel.Audio — the mark and the horizontal lockup, as the single source both
 * the site chrome and the admin app render.
 *
 * The mark is a Zobel network drawn literally: a rising impedance curve
 * resolving into a flat line that terminates in a node, inside a thin ring.
 * The geometry is authoritative and comes from the brand SVGs in
 * public/brand/ — reproduce it, never redraw it by eye.
 *
 * Inline SVG rather than <img src="/brand/…"> so the mark inherits colour from
 * props and works in a server component without a network round-trip.
 */

/** Ring/flat-line/node colour. The only colour the wordmark's period takes. */
const ACCENT = "var(--z-accent, #F4A261)";
/** Curve colour on a dark ground; pass `fg` to invert it onto bone. */
const FG = "var(--z-fg, #efe9df)";
/** The muted tone the mono "AUDIO" is set in. */
const FG_3 = "var(--z-fg-3, #8a7f72)";

export function ZobelMark({
  size = 44,
  fg = FG,
  accent = ACCENT,
  title,
}: {
  size?: number;
  fg?: string;
  accent?: string;
  title?: string;
}) {
  // Below ~28px the 1.4px hairlines disappear, so the favicon variant doubles
  // the strokes and fattens the node. Same geometry, heavier ink.
  const heavy = size < 28;
  const curveW = heavy ? 2.8 : 1.4;
  const ringW = heavy ? 2 : 1;
  const nodeR = heavy ? 5.2 : 2.6;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      role={title ? "img" : "presentation"}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      style={{ flexShrink: 0 }}
    >
      <circle cx="22" cy="22" r="20.5" stroke={accent} strokeWidth={ringW} opacity="0.5" />
      <path
        d="M8 27 C13 27 14 13 20 13 C26 13 27 27 36 27"
        stroke={fg}
        strokeWidth={curveW}
        fill="none"
        strokeLinecap="round"
      />
      <path d="M8 27 H36" stroke={accent} strokeWidth={curveW} strokeLinecap="round" />
      <circle cx="36" cy="27" r={nodeR} fill={accent} />
    </svg>
  );
}

/**
 * The horizontal lockup: mark · gap · `Zobel` · accent period · `AUDIO`.
 *
 * `size` is the serif cap size in px and drives everything else, holding the
 * proportions from the brand SVG (34px serif → 44px mark, 18px gap, 12px mono).
 * Set `showMark={false}` for running-text contexts like the footer copyright
 * line, where the lockup would fall under its 130px minimum width.
 */
export function ZobelWordmark({
  size = 34,
  showMark = true,
  fg = FG,
  accent = ACCENT,
  meta = FG_3,
}: {
  size?: number;
  showMark?: boolean;
  fg?: string;
  accent?: string;
  meta?: string;
}) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: `${size * 0.53}px` }}>
      {showMark && <ZobelMark size={Math.round(size * 1.29)} fg={fg} accent={accent} />}
      <span style={{ display: "inline-flex", alignItems: "baseline" }}>
        <span
          style={{
            fontFamily: "var(--font-eb-garamond), Georgia, serif",
            fontSize: `${size}px`,
            fontWeight: 500,
            lineHeight: 1,
            letterSpacing: "0.01em",
            color: fg,
          }}
        >
          Zobel
        </span>
        <span
          style={{
            fontFamily: "var(--font-eb-garamond), Georgia, serif",
            fontSize: `${size}px`,
            fontWeight: 500,
            lineHeight: 1,
            color: accent,
          }}
        >
          .
        </span>
        <span
          style={{
            fontFamily: "var(--font-plex-mono), ui-monospace, monospace",
            // The mono "AUDIO" sits at ~35% of the serif size.
            fontSize: `${Math.max(8, size * 0.35)}px`,
            fontWeight: 500,
            lineHeight: 1,
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: meta,
            paddingLeft: "3px",
          }}
        >
          Audio
        </span>
      </span>
    </span>
  );
}
