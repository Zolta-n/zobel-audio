import type { Metadata } from "next";
import Link from "next/link";
import { PAIRINGS, snapshotBrand, snapshotName } from "@/lib/pairingData";
import type { PairingEntry } from "@/lib/pairings";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Pairings – will this amp drive these speakers?",
  description:
    "Amplifier and speaker or headphone pairings checked by the compatibility engine: power headroom, impedance, damping and drive, with the numbers behind each verdict.",
  alternates: { canonical: "/pairings" },
};

/** Grouped by the speaker's or headphone's brand, as plain links. */
function groups(kind: PairingEntry["kind"]) {
  const map = new Map<string, PairingEntry[]>();
  for (const p of PAIRINGS.pairs.filter((x) => x.kind === kind)) {
    const brand = snapshotBrand(p.loadId) ?? "Other";
    map.set(brand, [...(map.get(brand) ?? []), p]);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export default function PairingsIndex() {
  return (
    <div style={{ minHeight: "calc(100vh - var(--pa-nav-h))" }}>
      <div className="pa-page-header pa-page-header--glow-left" style={{ padding: "44px 56px" }}>
        <div className="pa-container" style={{ position: "relative" }}>
          <div className="pa-kicker" style={{ marginBottom: "14px" }}><span>Pairings</span></div>
          <h1 style={{ fontFamily: "var(--pa-font-display)", fontSize: "2.6rem", fontWeight: 500, color: "var(--pa-text-on-dark)", margin: "0 0 10px" }}>
            Will this amp drive these speakers?
          </h1>
          <p style={{ fontSize: "1.02rem", color: "var(--pa-lede)", margin: 0, fontStyle: "italic" }}>
            {PAIRINGS.pairs.length} pairings checked by the engine, with the numbers behind each verdict.
          </p>
        </div>
      </div>

      <div className="pa-container" style={{ padding: "36px 56px 64px", boxSizing: "border-box" }}>
        {(["speaker", "headphone"] as const).map((kind) => (
          <section key={kind} style={{ marginBottom: "40px" }}>
            <h2 style={{ fontFamily: "var(--pa-font-display)", fontSize: "1.6rem", color: "var(--pa-text)", margin: "0 0 18px" }}>
              {kind === "speaker" ? "Amplifiers and speakers" : "Amplifiers and headphones"}
            </h2>
            {groups(kind).map(([brand, list]) => (
              <div key={brand} style={{ marginBottom: "22px" }}>
                <h3 style={{ fontSize: "0.72rem", letterSpacing: "0.16em", textTransform: "uppercase", color: "var(--pa-muted)", margin: "0 0 8px" }}>
                  {brand}
                </h3>
                <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: "6px" }}>
                  {list.map((p) => (
                    <li key={p.slug}>
                      <Link href={`/pairings/${p.slug}`} style={{ color: "var(--pa-accent2)" }}>
                        {snapshotName(p.sourceId)} with {snapshotName(p.loadId)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ))}
        <p>
          Have a different combination? <Link href="/builder" style={{ color: "var(--pa-accent2)" }}>Check it in the builder &rarr;</Link>
        </p>
      </div>
    </div>
  );
}
