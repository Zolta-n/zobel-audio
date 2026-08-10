# Zoho SMTP setup (Supabase auth emails)

Zobel.Audio uses **Supabase** for authentication. Transactional auth emails
(sign-up confirmation, magic link, password reset) are delivered through
**Zoho Mail** as Supabase's custom SMTP relay. This is **configuration
only** — no application code is required. The privacy policy already names
Zoho as the auth-email provider.

`zobel.audio` already has Zoho Mail fully set up: MX records, DKIM
(`zmail._domainkey`), SPF, and domain verification are all live in
Cloudflare DNS today. There's no separate email provider to sign up for or
authenticate — this doc is just wiring Supabase to the mailbox that already
exists.

## Address used

- **Sending + contact address:** `contact@zobel.audio` — the same real
  mailbox shown on the legal pages (set in `web/lib/legal.ts`) also sends the
  auth emails. One mailbox, one credential, nothing extra to provision.

---

## A. Get SMTP credentials from Zoho

1. Sign in to the [Zoho Mail Admin Console](https://mailadmin.zoho.com).
2. Zoho requires an **app-specific password** for SMTP/IMAP access rather
   than the account password — go to your account's **Security** settings
   → **App Passwords** (sometimes under **My Account → Security**) and
   generate one scoped to `contact@zobel.audio`. Copy it now; like most
   app-password flows, it's shown only once.
3. Note the SMTP connection details:
   - **Host:** `smtp.zoho.com`
   - **Port:** `465` (SSL) or `587` (TLS/STARTTLS) — either works, pick
     whichever Supabase's SMTP form expects for its "secure" toggle.
   - **Username:** `contact@zobel.audio`
   - **Password:** the app-specific password from step 2

## B. Point Supabase Auth at Zoho

4. Supabase Dashboard → **Authentication → Emails → SMTP Settings** →
   enable **Custom SMTP**:
   - **Sender email:** `contact@zobel.audio`
   - **Sender name:** `Zobel.Audio`
   - **Host:** `smtp.zoho.com`
   - **Port:** `465` or `587` (match step 3)
   - **Username:** `contact@zobel.audio`
   - **Password:** the app-specific password
   - Save.
5. Supabase → **Authentication → URL Configuration**:
   - **Site URL:** `https://zobel.audio`
   - **Redirect URLs:** add any Vercel preview URLs you use.
   - This must match the app's `NEXT_PUBLIC_APP_URL`. Update that env var to
     `https://zobel.audio` in Vercel (Project Settings → Environment Variables)
     and in your local `.env.local`.
6. Supabase → **Authentication → Emails → Templates**: update the confirmation,
   magic-link, and password-reset templates so the copy says **Zobel.Audio**.
   Leave the `{{ .ConfirmationURL }}` token in place — it is what makes the link
   work.

## C. Add a DMARC record

`zobel.audio` already has SPF and DKIM from the existing Zoho setup, but no
`_dmarc` TXT record yet. Add one in Cloudflare DNS to close the last gap in
email authentication — this is independent of Supabase and worth doing
regardless:

```
Type: TXT
Name: _dmarc
Content: v=DMARC1; p=none; rua=mailto:contact@zobel.audio
```

`p=none` is monitor-only (nothing gets rejected, you just start collecting
reports) — a safe starting point that can be tightened to `p=quarantine` or
`p=reject` later once you've confirmed legitimate mail isn't affected.

## D. Test

7. Trigger a real sign-up or magic-link to an inbox you control. Confirm the
   email:
   - arrives **from** `contact@zobel.audio`,
   - is **not** in spam (proves SPF/DKIM are being honored),
   - and its confirmation link lands back on `https://zobel.audio`.
8. In the Zoho Mail Admin Console, check the sent/outbound log for the
   corresponding message to confirm the send went through.

---

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Emails land in spam | DMARC not yet added, or DNS not propagated | Add the `_dmarc` record above; recheck SPF/DKIM in Cloudflare |
| Confirmation link 404s | Site URL / redirect URLs don't match the domain | Set Supabase **Site URL** to `https://zobel.audio` and update `NEXT_PUBLIC_APP_URL` |
| "Rate limit exceeded" on sign-up | Still on Supabase's built-in email (test-only limits) | Confirm **Custom SMTP** is enabled and saved in Supabase |
| SMTP auth fails | Using the account password instead of an app-specific password | Regenerate an app password in Zoho's Security settings and re-enter it in Supabase |
| No email at all, no error | Zoho plan's daily sending limit reached | Check the plan's outbound limits in the Zoho admin console; if auth-email volume grows past what the plan allows, that's the point to move Supabase's SMTP settings to a dedicated transactional provider — a credential swap, not an architecture change |

## Notes

- Supabase's built-in email service is rate-limited and intended for testing
  only. Enabling custom SMTP (Zoho) removes that limit for production, up to
  whatever Zoho's own plan allows.
- The app-specific password is a secret. Keep it in Supabase's SMTP settings
  only — it does not belong in the repo or in any `NEXT_PUBLIC_*` variable.
- If auth-email volume ever outgrows Zoho's sending limits, Supabase's custom
  SMTP is provider-agnostic — swapping in a dedicated transactional-email
  service later is a five-field credential change here, not a redesign.
