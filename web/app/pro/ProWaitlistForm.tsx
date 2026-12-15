"use client";

import { useState } from "react";
import { track } from "@/lib/track";
import { PRICE_ANSWERS, PRICE_LABELS, type PriceAnswer, type WaitlistSource } from "@/lib/waitlist";

const THANKS = "Thanks — you're on the list. We'll email you once when Pro is ready.";

export default function ProWaitlistForm({
  defaultEmail,
  source,
}: {
  defaultEmail: string;
  source: WaitlistSource;
}) {
  const [email, setEmail] = useState(defaultEmail);
  const [price, setPrice] = useState<PriceAnswer | "">("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!price) {
      setError("Please choose what you would pay.");
      return;
    }
    setState("sending");
    setError(null);
    try {
      const res = await fetch("/api/pro-waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, price, source }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((json as { error?: string }).error ?? "Something went wrong.");
      if ((json as { stored?: boolean }).stored) track("pro_waitlist", { price: PRICE_LABELS[price] });
      setState("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setState("idle");
    }
  }

  if (state === "done") {
    return (
      <div className="pa-notice" role="status">
        <strong>{THANKS}</strong>
      </div>
    );
  }

  return (
    <form onSubmit={submit} style={{ display: "grid", gap: "18px", maxWidth: "460px" }}>
      <label style={{ display: "grid", gap: "6px" }}>
        <span style={{ fontWeight: 600 }}>Email</span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="pa-input"
          style={{ padding: "10px 12px", border: "1px solid var(--pa-border)", borderRadius: "var(--pa-radius-sm)" }}
        />
      </label>

      <fieldset style={{ border: "none", padding: 0, margin: 0, display: "grid", gap: "8px" }}>
        <legend style={{ fontWeight: 600, marginBottom: "6px" }}>What would you pay per month?</legend>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
          {PRICE_ANSWERS.map((p) => (
            <label
              key={p}
              className={price === p ? "pa-chip pa-chip--active" : "pa-chip"}
              style={{ cursor: "pointer", position: "relative" }}
            >
              <input
                type="radio"
                name="price"
                value={p}
                checked={price === p}
                onChange={() => setPrice(p)}
                style={{ position: "absolute", opacity: 0, pointerEvents: "none" }}
              />
              {PRICE_LABELS[p]}
            </label>
          ))}
        </div>
      </fieldset>

      {error && <p role="alert" style={{ color: "var(--pa-status-fail-text, #9b1c1c)", margin: 0 }}>{error}</p>}

      <div>
        <button type="submit" className="pa-btn pa-btn-primary" disabled={state === "sending"}>
          {state === "sending" ? "Joining…" : "Join the waitlist"}
        </button>
      </div>
      <p style={{ fontSize: "0.82rem", color: "var(--pa-muted)", margin: 0 }}>
        We use your address only to tell you when Pro launches. No newsletter.
      </p>
    </form>
  );
}
