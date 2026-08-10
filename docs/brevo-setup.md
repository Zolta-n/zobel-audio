# Brevo email setup (Supabase auth emails)

Zobel.Audio uses **Supabase** for authentication. Transactional auth emails
(sign-up confirmation, magic link, password reset) are delivered through
**Brevo** as Supabase's custom SMTP relay. This is **configuration only** — no
application code is required. The privacy policy already names Brevo as the
auth-email provider.

Do all of this on the **`zobel.audio`** domain.

## Addresses used

- **Sending address:** `no-reply@zobel.audio` (auth emails come from here)
- **Contact address:** `contact@zobel.audio` (shown on the legal pages; set in
  `web/lib/legal.ts`)

---

## A. Brevo account + sender domain

1. Create or sign in to an account at <https://www.brevo.com>.
2. Go to **Senders, Domains & Dedicated IPs → Domains → Add a domain** and enter
   `zobel.audio`.
3. Brevo shows a set of DNS records. Add them at your domain's DNS host:
   - **DKIM** — a `TXT` record (e.g. host `brevo._domainkey`) with the value
     Brevo provides.
   - **SPF** — add `include:spf.brevo.com` to your root domain `TXT` SPF record.
     If you don't have one yet, create: `v=spf1 include:spf.brevo.com ~all`.
     If you already have an SPF record, **merge** the include into it — do not
     create a second SPF record.
   - **DMARC** — a `TXT` record at host `_dmarc` such as
     `v=DMARC1; p=none; rua=mailto:contact@zobel.audio`.
   - **Brevo verification** — the `TXT` record Brevo gives to prove domain
     ownership.
4. Back in Brevo, click **Verify / Authenticate**. DNS propagation can take from
   a few minutes up to a few hours.
5. Create a sender identity for **`no-reply@zobel.audio`**.

## B. Get SMTP credentials

6. In Brevo go to **SMTP & API → SMTP** and note:
   - **Host:** `smtp-relay.brevo.com`
   - **Port:** `587`
   - **Login:** your Brevo SMTP login (an email shown on that page)
   - **Password:** click **Generate a new SMTP key** and copy it now — it is
     shown only once.

## C. Point Supabase Auth at Brevo

7. Supabase Dashboard → **Authentication → Emails → SMTP Settings** →
   enable **Custom SMTP**:
   - **Sender email:** `no-reply@zobel.audio`
   - **Sender name:** `Zobel.Audio`
   - **Host:** `smtp-relay.brevo.com`
   - **Port:** `587`
   - **Username:** your Brevo SMTP login (from step 6)
   - **Password:** the SMTP key (from step 6)
   - Save.
8. Supabase → **Authentication → URL Configuration**:
   - **Site URL:** `https://zobel.audio`
   - **Redirect URLs:** add any Vercel preview URLs you use.
   - This must match the app's `NEXT_PUBLIC_APP_URL`. Update that env var to
     `https://zobel.audio` in Vercel (Project Settings → Environment Variables)
     and in your local `.env.local`.
9. Supabase → **Authentication → Emails → Templates**: update the confirmation,
   magic-link, and password-reset templates so the copy says **Zobel.Audio**.
   Leave the `{{ .ConfirmationURL }}` token in place — it is what makes the link
   work.

## D. Test

10. Trigger a real sign-up or magic-link to an inbox you control. Confirm the
    email:
    - arrives **from** `no-reply@zobel.audio`,
    - is **not** in spam (proves SPF/DKIM/DMARC are verified),
    - and its confirmation link lands back on `https://zobel.audio`.
11. In Brevo → **Transactional → Email → Logs**, confirm the send is recorded.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Emails land in spam | DKIM/SPF/DMARC not yet verified | Recheck DNS records; wait for propagation; re-verify the domain in Brevo |
| Confirmation link 404s | Site URL / redirect URLs don't match the domain | Set Supabase **Site URL** to `https://zobel.audio` and update `NEXT_PUBLIC_APP_URL` |
| "Rate limit exceeded" on sign-up | Still on Supabase's built-in email (test-only limits) | Confirm **Custom SMTP** is enabled and saved in Supabase |
| No email at all | Wrong SMTP key or port | Re-generate the SMTP key in Brevo; use port `587`; re-enter in Supabase |

## Notes

- Supabase's built-in email service is rate-limited and intended for testing
  only. Enabling custom SMTP (Brevo) removes that limit for production.
- The SMTP key is a secret. Keep it in Supabase's SMTP settings only — it does
  not belong in the repo or in any `NEXT_PUBLIC_*` variable.
