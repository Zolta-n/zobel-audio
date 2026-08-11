# Launch checklist: Google Search Console + Amazon Associates

Two external setup jobs, neither blocked by code. Both have long lead times —
indexing takes weeks, and Amazon's approval carries a 180-day sales deadline —
so start them early and let them run in the background.

**Do Search Console first.** Amazon approval needs roughly three qualifying
sales within 180 days, and organic search traffic is the realistic way to get
them. Starting the indexing clock first gives that deadline a chance.

## Already done (nothing to fix before starting)

- `robots.txt` allows indexing and points at the sitemap on the right domain.
- `/sitemap.xml` is live with 192 URLs, all on `https://zobel.audio`.
- The Associates-required sentence — *"As an Amazon Associate I earn from
  qualifying purchases."* — renders site-wide in the footer
  (`web/components/SiteFooter.tsx`, from `AMAZON_DISCLOSURE` in
  `web/lib/legal.ts`). **Do not reword it**; the wording is prescribed.
- `/disclosure` explains which links pay commission and why it doesn't affect
  the engine's verdicts.
- DNS is on Cloudflare, so domain verification is a record you can add
  yourself.

---

# A. Google Search Console

## A1. Add the property

1. Go to <https://search.google.com/search-console>, sign in.
2. **Add property** → choose the **Domain** option on the left, not "URL
   prefix". Domain covers every subdomain and both protocols at once, and
   since you control Cloudflare DNS it's no harder to verify.
3. Enter `zobel.audio` — bare, no `https://`, no `www`.
4. Google shows a TXT record like `google-site-verification=<random-string>`.
   Copy it.

## A2. Add the verification record in Cloudflare

5. Cloudflare → `zobel.audio` → **DNS → Records → Add record**:
   - **Type**: `TXT`
   - **Name**: `@`
   - **Content**: the full `google-site-verification=…` string
   - **TTL**: Auto

> ⚠️ **Add this record — do not edit or replace an existing one.**
> The apex already carries two TXT records that must survive untouched:
> `v=spf1 include:zohomail.com ~all` (sign-in email) and
> `zoho-verification=…` (Zoho domain ownership). Overwriting either breaks
> auth email delivery. Multiple TXT records at the same name are normal and
> valid — you're adding a third.

6. Save, then back in Search Console click **Verify**. If it fails, wait a few
   minutes for propagation and retry — the record is usually visible quickly
   but isn't instant.

## A3. Submit the sitemap

7. In Search Console, open the new property → **Sitemaps** (left nav).
8. Enter the **full URL** — `https://zobel.audio/sitemap.xml` — and **Submit**.

> A **Domain** property (the one set up in A1) shows an empty "Enter sitemap
> URL" box and needs the complete URL. Only *URL-prefix* properties prefill the
> domain and accept a bare `sitemap.xml`. A domain property spans every
> subdomain and both protocols, so Google can't infer which one you mean.
9. Status should become **Success** with ~192 discovered URLs. "Couldn't
   fetch" immediately after submitting is often just Google not having
   retried yet — check again the next day before investigating.

## A4. What to expect, and when

10. **Nothing happens for days. This is normal.** Coverage typically starts
    appearing within roughly a week and builds over several weeks. Do not
    resubmit the sitemap repeatedly or change `robots.txt` in response to
    early silence.
11. Optionally use **URL Inspection** → *Request indexing* on the handful of
    pages you most want crawled first (`/`, `/builder`, `/components`). This
    is a nudge, not a queue jump, and is rate-limited.
12. Check back after ~2 weeks: **Pages** should show indexed URLs climbing off
    zero, and **Performance** should start recording impressions.

## Search Console troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Verification fails | DNS not propagated yet | Wait a few minutes, retry. Confirm with `dig TXT zobel.audio` that the Google record appears alongside the SPF and Zoho ones |
| Auth emails suddenly land in spam or stop arriving | The SPF TXT record was replaced instead of added | Restore `v=spf1 include:zohomail.com ~all` at the apex immediately |
| Sitemap "Couldn't fetch" | Checked before Google retried | Confirm `https://zobel.audio/sitemap.xml` loads in a browser, then wait a day |
| Pages "Discovered – currently not indexed" | Normal for a new site | No action. Google indexes gradually; thin or duplicate pages may never index, which is fine |

---

# B. Amazon Associates

## Order matters

Affiliate links **cannot** be added before approval: the associate tag only
exists once you have an account, and the catalog editor rejects an Amazon URL
without a `tag=` parameter (`admin/lib/affiliate.ts`). That rejection is
deliberate — an untagged link works for the visitor but earns nothing, and the
mistake is invisible once saved. So the sequence is:

**apply → get your tag → add links via the admin catalog → drive traffic.**

## B1. Apply

1. Go to <https://affiliate-program.amazon.com> (or your target marketplace —
   `amazon.de` / `amazon.co.uk` may suit a European audience better than
   `.com`; each marketplace is a **separate** programme with its own tag).
2. Sign in with an Amazon account and start the application.
3. **Website list**: enter `https://zobel.audio`.
4. **Describe your site**: explain it plainly — a deterministic compatibility
   engine for audio signal chains, with a catalog of components and
   explanatory articles. Say that links will point to gear listed in the
   catalog. Accuracy matters more than salesmanship; reviewers check that the
   site matches the description.
5. **Traffic and monetization questions**: answer honestly, including that the
   site is new and traffic is currently low. Overstating is a rejection risk.
6. **Payment and tax**: as an individual you'll complete a tax interview. This
   is where the Hungarian tax position matters — see the caveat below.
7. Submit. You receive a **provisional associate tag** (like `something-21`
   for EU marketplaces, `something-20` for `.com`) and can start using it
   immediately, before final approval.

## B2. Add affiliate links

8. Sign in to the admin app → **Catalog**.
9. For a component, build its Amazon URL with your tag appended, e.g.
   `https://www.amazon.de/dp/B0XXXXXXX?tag=yourtag-21`, and paste it into the
   **Affiliate link** field. Press Enter or click **Save**.
   - The editor will reject the URL if the `tag=` parameter is missing.
   - `amzn.to` short links from Amazon's own link tool are accepted; their tag
     is inside the redirect.
10. Confirm the **Buy** button now appears on that component's public page.
11. Start with the components most likely to convert rather than all 166 —
    popular, currently-available gear.

## B3. The 180-day clock

12. Amazon requires **at least three qualifying sales within 180 days** of
    applying, or the account is closed. You may reapply afterwards.
13. This is the real deadline, and it's why Search Console comes first: the
    account is only worth keeping if there's traffic to convert.
14. **You cannot buy through your own links to satisfy this** — self-referrals
    are an Operating Agreement violation and grounds for termination and
    withheld earnings.

## B4. After approval

15. Re-read the Operating Agreement's disclosure requirements. The required
    sentence is already live site-wide, but the obligation is ongoing — if the
    footer ever changes, that sentence has to survive.
16. Amazon prohibits quoting live prices unless pulled through their API. The
    catalog doesn't display prices, so there's nothing to fix — just don't add
    them later without using the Product Advertising API.

## Amazon troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Application rejected | Site described inaccurately, or judged thin | Reapply once the catalog is broader and there's some organic traffic; describe the site plainly |
| Buy button doesn't appear | `affiliate_url` empty for that component | Set it in admin → Catalog; the button is conditional on the field |
| Editor rejects the URL | No `tag=` parameter | Copy the link from Amazon SiteStripe while signed in, which appends the tag |
| Clicks recorded, no commission | Wrong or missing tag, or wrong marketplace | Check the tag matches the marketplace the link points at — a `.de` tag on a `.com` link earns nothing |

---

## Caveat: tax and legal

Both programmes pay real money, which makes the income taxable and, once you
also sell subscriptions, brings e-commerce and VAT obligations into play. See
the note on `POSTAL_ADDRESS` in `web/lib/legal.ts` for why the site's legal
pages currently omit a postal address, and settle the *egyéni vállalkozó* /
VAT question with an accountant before turning on Stripe. Affiliate income
alone is lower-stakes than selling a service, but it is still income.
