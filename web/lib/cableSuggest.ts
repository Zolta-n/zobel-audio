import type { Port } from "../types";
import { CABLE_BY_ID, CABLE_SUGGESTION, CONNECTOR_TO_CABLE_ID } from "../types";

interface HasPorts {
  category: string;
  inputs?: Port[];
  outputs?: Port[];
}

/** Connectors both sides offer in one signal domain. */
function sharedConnectors(from: HasPorts, to: HasPorts, domain: Port["domain"]): string[] {
  const ins = new Set((to.inputs ?? []).filter((p) => p.domain === domain).map((p) => p.connector));
  return (from.outputs ?? []).filter((p) => p.domain === domain).map((p) => p.connector).filter((c) => ins.has(c));
}

function hasPath(from: HasPorts, to: HasPorts, domain: Port["domain"]): boolean {
  return (from.outputs ?? []).some((p) => p.domain === domain) && (to.inputs ?? []).some((p) => p.domain === domain);
}

function digitalCableId(from: HasPorts, to: HasPorts, preferred?: string): string | undefined {
  const shared = sharedConnectors(from, to, "digital");
  const pick = [preferred, "usb", "coax", "optical", "aes"].find((c) => c && shared.includes(c));
  return pick ? CONNECTOR_TO_CABLE_ID[pick] : undefined;
}

function lineCableId(from: HasPorts, to: HasPorts, preferred: string): string | undefined {
  if (!hasPath(from, to, "line")) return undefined;
  const shared = sharedConnectors(from, to, "line");
  if (preferred === "xlr-1m" && !shared.includes("xlr")) return "rca-1m";
  return preferred;
}

/**
 * Cable the builder pre-selects between two components. Starts from the
 * category rule of thumb (CABLE_SUGGESTION), then checks it against the ports
 * the two devices really have — the engine evaluates the connection the cable
 * selects, so suggesting coax to an amp with no coax input would evaluate (and
 * flag) a connection that can't be made.
 */
export function suggestCableId(from: HasPorts, to: HasPorts): string {
  const base = CABLE_SUGGESTION[`${from.category}->${to.category}`] ?? "xlr-1m";
  const cable = CABLE_BY_ID[base]?.cable;
  if (!cable) return base;
  if (cable.kind === "digital") {
    return digitalCableId(from, to, cable.connector) ?? lineCableId(from, to, "rca-1m") ?? base;
  }
  if (cable.kind === "interconnect" && !base.startsWith("phono")) {
    if (hasPath(from, to, "headphone")) return base;
    return lineCableId(from, to, base) ?? digitalCableId(from, to) ?? base;
  }
  return base;
}
