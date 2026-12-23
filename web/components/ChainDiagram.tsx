"use client";

import { useEffect, useRef, useState } from "react";
import type { ChainEntry, SystemReport, LinkReport, Verdict } from "@/types";
import { CATEGORY_LABELS } from "@/types";

const GAP_PX = 18;

const AMP_CATEGORIES = new Set(["power_amp", "tube_amp_se", "tube_amp_pp", "integrated", "headphone_amp"]);

/** Compact monospace port summary, e.g. "USB, COAX → RCA". */
function portSummary(entry: ChainEntry): string {
  const ins = [...new Set(entry.component.inputs.map((p) => p.connector.toUpperCase()))].slice(0, 3);
  const outs = [...new Set(entry.component.outputs.map((p) => p.connector.toUpperCase()))].slice(0, 3);
  if (ins.length && outs.length) return `${ins.join(", ")} → ${outs.join(", ")}`;
  if (outs.length) return `Out: ${outs.join(", ")}`;
  if (ins.length) return `In: ${ins.join(", ")}`;
  return "—";
}

/** The link whose status this node should display: outgoing, else incoming for the last node. */
function linkForNode(report: SystemReport | null, idx: number, total: number): LinkReport | null {
  if (!report) return null;
  if (idx < report.links.length) return report.links[idx];
  if (total >= 2 && report.links.length > 0) return report.links[report.links.length - 1];
  return null;
}

function statusText(link: LinkReport): string {
  if (link.verdict === "pass" || link.verdict === "info") return "Link verified";
  const order: Record<Verdict, number> = { fail: 0, warn: 1, info: 2, pass: 3 };
  const worst = [...link.results].sort((a, b) => order[a.verdict] - order[b.verdict])[0];
  if (!worst) return link.verdict === "fail" ? "Check failed" : "Caution";
  const value = worst.value != null && worst.unit ? ` ${worst.value.toFixed(1)}${worst.unit}` : "";
  return `${worst.label}${value}`;
}

/** Signal chain rendered as dark rack-unit cards over a traveling-pulse rail. */
export default function ChainDiagram({
  chain,
  report,
  onRemoveAt,
  onMove,
  insertAtIdx,
  onToggleInsertAt,
}: {
  chain: ChainEntry[];
  report: SystemReport | null;
  onRemoveAt?: (idx: number) => void;
  /** Reorder: move the component at `from` to position `to`. */
  onMove?: (from: number, to: number) => void;
  insertAtIdx?: number | null;
  onToggleInsertAt?: (idx: number) => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  // Drag-to-reorder. `step` is one column pitch (card width + gap) in px,
  // `dx` how far the grabbed card has travelled, `to` the slot it would land in.
  const [drag, setDrag] = useState<{ from: number; to: number; dx: number; step: number; startX: number } | null>(null);
  const canMove = Boolean(onMove) && chain.length > 1;
  // A keyboard move re-renders the cards; put focus back on the moved one so
  // repeated arrow presses keep working.
  const refocusIdx = useRef<number | null>(null);
  useEffect(() => {
    if (refocusIdx.current === null) return;
    gridRef.current?.querySelectorAll<HTMLButtonElement>("[data-reorder-handle]")[refocusIdx.current]?.focus();
    refocusIdx.current = null;
  }, [chain]);

  const startDrag = (e: React.PointerEvent<HTMLButtonElement>, i: number) => {
    if (!canMove || !gridRef.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const step = (gridRef.current.getBoundingClientRect().width + GAP_PX) / chain.length;
    setDrag({ from: i, to: i, dx: 0, step, startX: e.clientX });
  };
  const moveDrag = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const to = Math.max(0, Math.min(chain.length - 1, drag.from + Math.round(dx / drag.step)));
    setDrag({ ...drag, dx, to });
  };
  const endDrag = (commit: boolean) => {
    if (!drag) return;
    if (commit && drag.to !== drag.from) onMove?.(drag.from, drag.to);
    setDrag(null);
  };
  /** Horizontal offset of card i while a drag is in progress. */
  const offsetFor = (i: number): number => {
    if (!drag) return 0;
    if (i === drag.from) return drag.dx;
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -drag.step;
    if (drag.to < drag.from && i >= drag.to && i < drag.from) return drag.step;
    return 0;
  };

  return (
    <div ref={gridRef} style={{
      display: "grid",
      gridTemplateColumns: `repeat(${chain.length}, minmax(0, 1fr))`,
      gap: `${GAP_PX}px`,
      position: "relative",
    }}>
      {chain.length > 1 && (
        <>
          <div className="pa-rail" />
          <div className="pa-rail-track">
            <div className="pa-pulse" style={{ width: "8px", height: "8px" }} />
          </div>
        </>
      )}
      {chain.map((entry, i) => {
        const link = linkForNode(report, i, chain.length);
        const tone: Verdict | null = link ? link.verdict : null;
        return (
          <div
            key={`${entry.component.id}-${i}`}
            // The entry animation holds `transform`, so it is dropped while dragging.
            className={drag ? "pa-rack-unit" : "pa-rack-unit pa-fade-up"}
            style={{
              padding: "20px 20px 16px",
              animationDuration: "0.8s",
              animationDelay: `${0.05 + i * 0.1}s`,
              ...(drag
                ? {
                    transform: `translateX(${offsetFor(i)}px)${i === drag.from ? " scale(1.03)" : ""}`,
                    transition: i === drag.from ? "none" : "transform 0.2s ease",
                    zIndex: i === drag.from ? 3 : undefined,
                    opacity: i === drag.from ? 0.92 : undefined,
                  }
                : {}),
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "9px" }}>
              {canMove && (
                <button
                  data-reorder-handle
                  onPointerDown={(e) => startDrag(e, i)}
                  onPointerMove={moveDrag}
                  onPointerUp={() => endDrag(true)}
                  onPointerCancel={() => endDrag(false)}
                  onKeyDown={(e) => {
                    const to = e.key === "ArrowLeft" ? i - 1 : e.key === "ArrowRight" ? i + 1 : -1;
                    if (to < 0 || to >= chain.length) return;
                    e.preventDefault();
                    refocusIdx.current = to;
                    onMove?.(i, to);
                  }}
                  title="Drag to reorder (or focus and use ← →)"
                  aria-label={`Reorder ${entry.component.name}: position ${i + 1} of ${chain.length}. Drag, or use the left and right arrow keys.`}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--pa-navtext)",
                    lineHeight: 1,
                    // Generous touch target without growing the header row.
                    padding: "10px 10px",
                    margin: "-10px -6px -10px -10px",
                    WebkitTouchCallout: "none",
                    WebkitTapHighlightColor: "transparent",
                    cursor: drag?.from === i ? "grabbing" : "grab",
                    touchAction: "none",
                    userSelect: "none",
                    WebkitUserSelect: "none",
                    position: "relative",
                    zIndex: 1,
                    flexShrink: 0,
                  }}
                >
                  {/* Drawn, not a text glyph: the braille dots character is missing from iOS fonts. */}
                  <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true" style={{ display: "block" }}>
                    {[3, 8, 13].flatMap((y) => [2, 8].map((x) => (
                      <circle key={`${x}-${y}`} cx={x} cy={y} r="1.5" fill="currentColor" />
                    )))}
                  </svg>
                </button>
              )}
              <span style={{
                fontSize: "0.54rem",
                letterSpacing: "0.28em",
                color: "var(--pa-accent)",
                fontFamily: "var(--pa-font-ui)",
                textTransform: "uppercase",
                fontWeight: 700,
                flex: 1,
                overflow: "hidden",
                whiteSpace: "nowrap",
                textOverflow: "ellipsis",
              }}>
                {CATEGORY_LABELS[entry.component.category]}
              </span>
              {AMP_CATEGORIES.has(entry.component.category) && (
                <div className="pa-vu" style={{ height: "16px", gap: "2.5px" }}>
                  <i /><i /><i />
                </div>
              )}
              {onRemoveAt && (
                <button
                  onClick={() => onRemoveAt(i)}
                  title="Remove"
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--pa-faint)",
                    fontSize: "1rem",
                    lineHeight: 1,
                    padding: "0 2px",
                    cursor: "pointer",
                    position: "relative",
                    zIndex: 1,
                  }}
                >
                  ×
                </button>
              )}
            </div>
            <div style={{
              fontFamily: "var(--pa-font-display)",
              fontSize: "1.1rem",
              color: "var(--pa-cream)",
              marginBottom: "5px",
              overflow: "hidden",
              whiteSpace: "nowrap",
              textOverflow: "ellipsis",
            }}>
              {entry.component.name}
            </div>
            <div style={{
              fontSize: "0.68rem",
              color: "var(--pa-faint)",
              fontFamily: "monospace",
              overflow: "hidden",
              whiteSpace: "nowrap",
              textOverflow: "ellipsis",
            }}>
              {portSummary(entry)}
            </div>
            <div style={{
              marginTop: "13px",
              paddingTop: "11px",
              borderTop: "1px solid rgba(217,119,6,0.15)",
              display: "flex",
              alignItems: "center",
              gap: "7px",
              minWidth: 0,
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "7px", flex: 1, minWidth: 0 }}>
              {tone ? (
                <>
                  <div className={
                    tone === "fail" ? "pa-led pa-led--err" : tone === "warn" ? "pa-led pa-led--warn" : "pa-led"
                  } />
                  <span style={{
                    fontSize: "0.58rem",
                    color: tone === "fail" ? "#fca5a5" : tone === "warn" ? "var(--pa-warn-text)" : "var(--pa-ok-text)",
                    fontFamily: "var(--pa-font-ui)",
                    textTransform: "uppercase",
                    letterSpacing: "0.12em",
                    overflow: "hidden",
                    whiteSpace: "nowrap",
                    textOverflow: "ellipsis",
                  }}>
                    {statusText(link!)}
                  </span>
                </>
              ) : (
                <>
                  <div style={{
                    width: "7px",
                    height: "7px",
                    borderRadius: "50%",
                    flexShrink: 0,
                    background: "rgba(168,145,109,0.5)",
                  }} />
                  <span style={{
                    fontSize: "0.58rem",
                    color: "var(--pa-faint)",
                    fontFamily: "var(--pa-font-ui)",
                    textTransform: "uppercase",
                    letterSpacing: "0.12em",
                  }}>
                    Ready
                  </span>
                </>
              )}
              </div>
              {canMove && ([-1, 1] as const).map((dir) => {
                const to = i + dir;
                const disabled = to < 0 || to >= chain.length;
                return (
                  <button
                    key={dir}
                    onClick={() => onMove?.(i, to)}
                    disabled={disabled}
                    title={dir < 0 ? "Move left" : "Move right"}
                    aria-label={`Move ${entry.component.name} ${dir < 0 ? "left" : "right"}`}
                    style={{
                      background: "none",
                      border: "1px solid rgba(217,119,6,0.3)",
                      borderRadius: "4px",
                      color: "var(--pa-navtext)",
                      opacity: disabled ? 0.3 : 1,
                      cursor: disabled ? "default" : "pointer",
                      width: "24px",
                      height: "22px",
                      padding: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      position: "relative",
                      zIndex: 1,
                    }}
                  >
                    <svg width="8" height="10" viewBox="0 0 8 10" aria-hidden="true">
                      <path d={dir < 0 ? "M6 1 2 5l4 4" : "M2 1l4 4-4 4"} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {onToggleInsertAt && !drag && chain.length > 1 && chain.slice(0, -1).map((entry, k) => (
        <button
          key={`insert-${entry.component.id}-${k}`}
          onClick={() => onToggleInsertAt(k + 1)}
          title="Insert component here"
          style={{
            position: "absolute",
            // center of gap k in an N-column equal grid: (k+1)(W+gap)/N − gap/2
            left: `calc((100% + 18px) * ${k + 1} / ${chain.length} - 9px)`,
            top: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 2,
            width: "20px",
            height: "20px",
            borderRadius: "50%",
            border: insertAtIdx === k + 1 ? "1px solid var(--pa-accent)" : "1px solid var(--pa-border-2)",
            background: insertAtIdx === k + 1 ? "var(--pa-accent)" : "var(--pa-inset)",
            color: insertAtIdx === k + 1 ? "var(--pa-cream)" : "var(--pa-accent2)",
            fontSize: "0.9rem",
            lineHeight: 1,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          +
        </button>
      ))}
    </div>
  );
}
