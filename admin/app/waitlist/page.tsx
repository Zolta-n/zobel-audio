import { requireAdminPage } from "../../lib/adminAuth";
import { createServiceClient } from "../../lib/supabase-admin";

export const dynamic = "force-dynamic";

interface Entry {
  email: string;
  price_answer: string;
  source: string;
  user_id: string | null;
  created_at: string;
}

const PRICE_ORDER = ["3", "5", "8", "nothing"];
const PRICE_LABEL: Record<string, string> = { "3": "€3", "5": "€5", "8": "€8", nothing: "Nothing" };

function countBy(rows: Entry[], key: keyof Entry): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) m.set(String(r[key]), (m.get(String(r[key])) ?? 0) + 1);
  return m;
}

/** Pro waitlist (public.pro_waitlist, written by web /pro). Read with the service key. */
export default async function WaitlistPage() {
  await requireAdminPage();
  const db = createServiceClient();
  const { data, error } = await db
    .from("pro_waitlist")
    .select("email, price_answer, source, user_id, created_at")
    .order("created_at", { ascending: false })
    .limit(5000);
  const rows = (data ?? []) as Entry[];
  const byPrice = countBy(rows, "price_answer");
  const bySource = countBy(rows, "source");
  const pct = (n: number) => (rows.length ? `${Math.round((n / rows.length) * 100)}%` : "–");

  return (
    <div>
      <h1 className="text-xl font-bold mb-1">Pro waitlist</h1>
      <p className="text-sm text-adm-muted mb-6">
        Entries from <code>/pro</code> on the public site. {rows.length} total.
      </p>

      {error && (
        <div className="adm-card p-4 mb-6 text-sm text-adm-err">
          Could not load the waitlist: {error.message}. Has <code>db/migrations/2026-12-15-pro-waitlist.sql</code> been run?
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-4 mb-6">
        <div className="adm-card overflow-x-auto">
          <table className="adm-table">
            <thead><tr><th>Would pay / month</th><th>Entries</th><th>Share</th></tr></thead>
            <tbody>
              {PRICE_ORDER.map((p) => (
                <tr key={p}>
                  <td>{PRICE_LABEL[p]}</td>
                  <td>{byPrice.get(p) ?? 0}</td>
                  <td className="text-adm-muted">{pct(byPrice.get(p) ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="adm-card overflow-x-auto">
          <table className="adm-table">
            <thead><tr><th>Source</th><th>Entries</th><th>Share</th></tr></thead>
            <tbody>
              {[...bySource.entries()].sort((a, b) => b[1] - a[1]).map(([s, n]) => (
                <tr key={s}><td>{s}</td><td>{n}</td><td className="text-adm-muted">{pct(n)}</td></tr>
              ))}
              {bySource.size === 0 && <tr><td colSpan={3} className="text-adm-muted">No entries yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="adm-card overflow-x-auto">
          <table className="adm-table">
            <thead><tr><th>Joined</th><th>Email</th><th>Would pay</th><th>Source</th><th>Account</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.email}>
                  <td className="text-adm-muted">{new Date(r.created_at).toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td>{r.email}</td>
                  <td>{PRICE_LABEL[r.price_answer] ?? r.price_answer}</td>
                  <td>{r.source}</td>
                  <td className="text-adm-muted">{r.user_id ? "signed in" : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
