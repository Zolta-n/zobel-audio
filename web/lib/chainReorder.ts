import type { ChainEntry } from "../types";
import { suggestCableId } from "./cableSuggest";

/**
 * Move the component at `from` to position `to`. A cable belongs to the link
 * between two neighbours, so links that survive the move (same two components,
 * same order) keep the cable the user chose; links the move creates get a
 * fresh suggestion for their new pair.
 */
export function moveChainEntry(chain: ChainEntry[], from: number, to: number): ChainEntry[] {
  if (from === to || from < 0 || to < 0 || from >= chain.length || to >= chain.length) return chain;
  // Entries are compared by identity so two copies of one component stay distinct.
  const cableAfter = new Map<ChainEntry, { next: ChainEntry; cableId: string }>();
  chain.forEach((entry, i) => {
    const next = chain[i + 1];
    if (next) cableAfter.set(entry, { next, cableId: entry.cableId });
  });
  const order = [...chain];
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved!);
  return order.map((entry, i) => {
    const next = order[i + 1];
    if (!next) return { ...entry, cableId: "none" };
    const kept = cableAfter.get(entry);
    return {
      ...entry,
      cableId: kept && kept.next === next ? kept.cableId : suggestCableId(entry.component, next.component),
    };
  });
}
