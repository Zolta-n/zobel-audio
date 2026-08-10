"use client";

import { useState } from "react";

/**
 * Starts hosted Stripe Checkout. Kept as a small client island so the pricing
 * page itself stays a server component.
 */
export default function UpgradeButton({ signedIn }: { signedIn: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!signedIn) {
    return (
      <a href="/login?next=/upgrade" className="pa-btn pa-btn-primary" style={{ padding: "14px 28px" }}>
        Sign in to upgrade
      </a>
    );
  }

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error((json.error as string) ?? `HTTP ${res.status}`);
      // Full navigation, not router.push — Checkout is on Stripe's domain.
      window.location.href = json.url as string;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        className="pa-btn pa-btn-primary"
        style={{ padding: "14px 28px" }}
        onClick={start}
        disabled={busy}
      >
        {busy ? "Starting checkout…" : "Upgrade"}
      </button>
      {error && (
        <p style={{ color: "var(--pa-danger, #9B3B36)", fontSize: "0.85rem", marginTop: "12px" }}>
          {error}
        </p>
      )}
    </div>
  );
}
