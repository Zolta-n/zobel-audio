# Launch checklist: Google Search Console

One external setup job, not blocked by code. Indexing takes weeks, so start it
early and let it run in the background.

## Already done (nothing to fix before starting)

- `robots.txt` allows indexing (`Allow: /`, only account and API routes are
  disallowed) and points at the sitemap on the right domain.
- `/sitemap.xml` is live on `https://zobel.audio`. On 2026-12-15 it listed
  **1,071 URLs**: 7 static pages, 19 `/learn` explainers and 1,045 component
  pages. Component pages cover the public catalog: curated rows, which the
  nightly sync imports only once `spec_status` is `checked`, plus approved user
  submissions. The catalog branch had 1,114 `checked` rows (of 1,911) that
  day, so the count grows as the sync catches up. Regenerate the number with:

  ```sh
  curl -s https://zobel.audio/sitemap.xml | grep -o '<loc>' | wc -l
  ```

- There is no disclosure page: the site carries no affiliate links. Old
  `/disclosure` links redirect (308) to `/about`, which explains how the site
  is funded.
- DNS is on Cloudflare, so you can add the domain verification record
  yourself.

---

# A. Google Search Console

## A1. Add the property

1. Go to <https://search.google.com/search-console>, sign in.
2. **Add property** → choose the **Domain** option on the left, not "URL
   prefix". Domain covers every subdomain and both protocols at once, and
   since you control Cloudflare DNS it's no harder to verify.
3. Enter `zobel.audio`: bare, no `https://`, no `www`.
4. Google shows a TXT record like `google-site-verification=<random-string>`.
   Copy it.

## A2. Add the verification record in Cloudflare

5. Cloudflare → `zobel.audio` → **DNS → Records → Add record**:
   - **Type**: `TXT`
   - **Name**: `@`
   - **Content**: the full `google-site-verification=…` string
   - **TTL**: Auto

> ⚠️ **Add this record. Do not edit or replace an existing one.**
> The apex already carries two TXT records that must stay as they are:
> `v=spf1 include:zohomail.com ~all` (sign-in email) and
> `zoho-verification=…` (Zoho domain ownership). Overwriting either breaks
> auth email delivery. Several TXT records with the same name are normal and
> valid, so you're adding a third.

6. Save, then back in Search Console click **Verify**. If it fails, wait a few
   minutes for propagation and retry. The record usually shows up quickly,
   but not instantly.

## A3. Submit the sitemap

7. In Search Console, open the new property → **Sitemaps** (left nav).
8. Enter the **full URL**, `https://zobel.audio/sitemap.xml`, and click **Submit**.

> A **Domain** property (the one set up in A1) shows an empty "Enter sitemap
> URL" box and needs the complete URL. Only *URL-prefix* properties prefill the
> domain and accept a bare `sitemap.xml`. A domain property spans every
> subdomain and both protocols, so Google can't infer which one you mean.

9. Status should become **Success**, with the discovered-URL count matching
   the number from the command above (about 1,070 or more). "Couldn't fetch"
   right after submitting usually just means Google hasn't retried yet. Check
   again the next day before investigating.

## A4. What to expect, and when

10. **Nothing happens for days. This is normal.** Coverage typically starts
    appearing within about a week and builds over several weeks. Don't
    resubmit the sitemap again and again or change `robots.txt` because of
    early silence.
11. Optionally use **URL Inspection** → *Request indexing* on the few pages
    you most want crawled first (`/`, `/builder`, `/components`). This only
    nudges Google; it doesn't skip the queue, and it is rate-limited.
12. Check back after ~2 weeks: **Pages** should show indexed URLs climbing off
    zero, and **Performance** should start recording impressions.

## Search Console troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Verification fails | DNS not propagated yet | Wait a few minutes, retry. Run `dig TXT zobel.audio` to confirm the Google record appears alongside the SPF and Zoho ones |
| Auth emails suddenly land in spam or stop arriving | The SPF TXT record was replaced instead of added | Restore `v=spf1 include:zohomail.com ~all` at the apex immediately |
| Sitemap "Couldn't fetch" | Checked before Google retried | Confirm `https://zobel.audio/sitemap.xml` loads in a browser, then wait a day |
| Pages "Discovered – currently not indexed" | Normal for a new site | No action. Google indexes gradually. Thin or duplicate pages may never be indexed, which is fine |
