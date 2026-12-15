"use client";

import Link from "next/link";
import { track } from "@/lib/track";

/** "Check your own setup": opens the builder pre-filled with this pair. */
export default function BuilderButton({ slug, verdict }: { slug: string; verdict: string }) {
  return (
    <Link
      href={`/builder?pair=${encodeURIComponent(slug)}`}
      className="pa-btn pa-btn-primary"
      onClick={() => track("pairing_to_builder", { verdict })}
    >
      Check your own setup &rarr;
    </Link>
  );
}
