"use client";

import { useEffect, useRef } from "react";
import { track, type TrackEvent, type TrackProps } from "@/lib/track";

/** Fires one event when the page mounts (e.g. component_viewed). */
export function TrackOnMount({ event, props }: { event: TrackEvent; props?: TrackProps }) {
  const key = JSON.stringify([event, props ?? null]);
  useEffect(() => {
    const [e, p] = JSON.parse(key) as [TrackEvent, TrackProps | null];
    track(e, p ?? undefined);
  }, [key]);
  return null;
}

/**
 * Invisible sentinel: fires `learn_read` once when the reader scrolls it into
 * view. Place it at the end of the article.
 */
export function LearnReadSentinel({ slug }: { slug: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        track("learn_read", { slug });
        obs.disconnect();
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [slug]);
  return <div ref={ref} aria-hidden="true" style={{ height: 1 }} />;
}

/**
 * The auth callback appends `?signup=1` after a new account's first sign-in.
 * Fire the event, then strip the flag from the address bar so a reload or a
 * shared link doesn't count again.
 */
export function SignupTracker() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("signup") !== "1") return;
    track("signup");
    url.searchParams.delete("signup");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, []);
  return null;
}
