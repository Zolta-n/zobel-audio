// Plausible custom events. Pure and framework-free, so it is unit-testable
// from the repo-root suite.
//
// The event names are configured as goals in Plausible: keep them exact.

export type TrackEvent =
  | "chain_checked"
  | "component_viewed"
  | "signup"
  | "chain_saved"
  | "pro_waitlist"
  | "learn_read"
  | "pairing_viewed"
  | "pairing_to_builder";

export type TrackProps = Record<string, string | number | boolean>;

type PlausibleFn = (event: string, options?: { props?: TrackProps }) => void;

/**
 * Send a custom event to Plausible. A no-op when the script isn't loaded
 * (NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL unset, ad blocker, server render), and it
 * never throws: analytics must not break the page.
 *
 * Debug log: when the script URL is unset (local, preview) every call is
 * logged to the browser console as "[track] event {props}". On production,
 * run localStorage.setItem("track_debug", "1") to get the same log.
 */
export function track(event: TrackEvent, props?: TrackProps): void {
  try {
    // globalThis.window rather than `window`: also compiles without DOM types
    // (the repo-root tsconfig) and is simply absent during server render.
    const w = (globalThis as { window?: { plausible?: PlausibleFn; localStorage?: StorageLike } }).window;
    if (!w) return;
    if (!scriptConfigured() || debugEnabled(w.localStorage)) console.info("[track]", event, props ?? {});
    if (typeof w.plausible !== "function") return;
    w.plausible(event, props ? { props } : undefined);
  } catch {
    // swallow: tracking is best-effort
  }
}

type StorageLike = { getItem(key: string): string | null };

/** Written out in full so Next inlines the value into the client bundle. */
function scriptConfigured(): boolean {
  try {
    return !!process.env.NEXT_PUBLIC_PLAUSIBLE_SCRIPT_URL;
  } catch {
    return false;
  }
}

function debugEnabled(storage: StorageLike | undefined): boolean {
  try {
    return storage?.getItem("track_debug") === "1";
  } catch {
    return false;
  }
}

/**
 * Worst link verdict of a report, for `chain_checked`. `info` counts as pass:
 * the goal splits on pass / warn / fail only.
 */
export function worstLinkVerdict(links: { verdict: string }[]): "pass" | "warn" | "fail" {
  if (links.some((l) => l.verdict === "fail")) return "fail";
  if (links.some((l) => l.verdict === "warn")) return "warn";
  return "pass";
}

/**
 * True when this sign-in confirmed the user's email just now, i.e. it is the
 * first successful sign-in of a new account. Supabase sets email_confirmed_at
 * once, on the first verified magic link or code.
 */
export function isFirstSignIn(
  user: { email_confirmed_at?: string | null } | null | undefined,
  now: Date = new Date(),
  windowMs = 10 * 60_000,
): boolean {
  const confirmed = user?.email_confirmed_at ? Date.parse(user.email_confirmed_at) : NaN;
  if (Number.isNaN(confirmed)) return false;
  const age = now.getTime() - confirmed;
  return age >= -60_000 && age <= windowMs;
}
