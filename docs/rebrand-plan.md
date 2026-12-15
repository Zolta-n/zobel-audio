# Rebrand: retire Phon.Audio / phon.audio

## Context

A trademark conflict forces a change of brand name and domain. The new name is not chosen yet, so this plan is written to be name-agnostic: everywhere the new values appear it uses `NEWNAME` (display name, e.g. "Foo.Audio") and `newdomain.tld`.

Decisions taken:

- **Hard cutover.** `phon.audio` is dropped entirely — no 301 redirects, no retained domain serving the old mark.
- **Email** is Cloudflare Email Routing, so `zoltan.nemeth@phon.audio` dies with the domain. It is both the published legal contact address and an admin identity.
- **Rename depth**: everything user-facing, plus identifiers sent to third parties (scraper user-agents, package names). Internal CSS tokens are left alone.
- **Infra names**: GitHub repo, Supabase project and Vercel project all renamed.

Intended outcome: the new domain is fully live and self-sufficient *before* `phon.audio` is switched off, with no window in which users cannot log in and no window in which the operator is locked out of admin.

## The dominant risk is ordering, not editing

The code changes are easy. The failure modes are all sequencing:

| Risk | Why | Mitigation |
|---|---|---|
| **Auth email blackout** | Sign-in is magic-link/OTP only — no passwords — so Supabase's SMTP relay must work on the new domain before cutover, or **nobody can log in at all.** Largely already defused: `zobel.audio` has Zoho Mail's MX/DKIM/SPF live in Cloudflare DNS ahead of the code cutover (see `docs/zoho-smtp-setup.md`), unlike the original plan for a separately-authenticated relay. | Wire Supabase's custom SMTP to Zoho and send a real test email *before* cutover. |
| **Lost admin identity** | `zoltan.nemeth@phon.audio` is in `ADMIN_EMAILS` (local + Vercel) and exists as a Supabase auth account. It becomes unreachable. | `zn.ponty@yahoo.com` is also an admin and is unaffected — **verify this before starting.** Add the new-domain admin address and confirm it works before removing the old. |
| **Broken login redirects** | Supabase Site URL and redirect URLs point at `phon.audio`. | Add the new domain's callback URLs before cutover; remove the old only after. |
| **Indexing the wrong domain** | Commit `7bbe4bd` (SEO: sitemap, robots, canonicals) is committed locally but **not pushed**. Shipping it now would actively drive Google to index `phon.audio` canonical URLs. | **Do not push `7bbe4bd` until the new domain is live.** Rebase the rename onto it and ship them together. |

Even under a hard cutover, the new domain must be fully working *in parallel* before the old is dropped. If legal advice forbids any overlap at all, the flip must happen in a single rehearsed session — flag that early, because it changes the plan from "comfortable" to "tight".

## Phase 0 — Before committing to a name

Run these checks on the shortlist, given how the current conflict arose:

- EUIPO and USPTO trademark searches, plus the national register where you are established, in the relevant Nice classes (software / audio).
- Domain availability for the exact name, and for the obvious defensive variants.
- Existing audio-industry products, app-store listings and GitHub/npm names.

Nothing below can start until the name and domain are secured.

## Phase 1 — Codebase

### 1a. The three constants that do most of the work

`web/lib/legal.ts` already centralises identity, and seven files consume it (`app/layout.tsx`, `app/robots.ts`, `app/sitemap.ts`, `components/SiteFooter.tsx`, and the three legal pages). Updating these three propagates automatically:

```ts
export const SITE_NAME  = "NEWNAME";
export const SITE_URL   = "https://newdomain.tld";
export const CONTACT_EMAIL = "contact@newdomain.tld";
```

Also set `POSTAL_ADDRESS` while here — it is still empty, and GDPR Art. 13 expects it.

### 1b. Files that hardcode the brand instead of importing it

These bypass `legal.ts` and must be changed by hand. Prefer importing `SITE_NAME` so this never fragments again.

| File | What |
|---|---|
| `web/app/layout.tsx` | `TITLE` constant and the `"%s \| Phon.Audio"` title template |
| `web/app/opengraph-image.tsx` | `alt` export and the wordmark rendered in the card |
| `web/app/login/page.tsx` | "Sign in to Phon.Audio" heading |
| `web/app/{privacy,terms,about}/page.tsx` | brand inside the `description` metadata strings |
| `web/app/learn/[id]/page.tsx` | see below — also a live bug |
| `admin/app/layout.tsx` | page title and the `Ω phon.audio admin` wordmark |

**Fold in a bug fix:** `learn/[id]/page.tsx` sets `title: "${entry.label} — Phon.Audio"` while the new root template appends `" | Phon.Audio"`, rendering *"Damping Factor — Phon.Audio | Phon.Audio"*. The fix is to drop the brand from the page title entirely and let the template supply it — matching what `learn/page.tsx` already does.

### 1c. Identifiers sent to third parties

| File | Current | Note |
|---|---|---|
| `web/lib/scrape-shared.ts:15` | `Mozilla/5.0 (compatible; PhonAudioBot/1.0; +https://phon-audio.com/bot)` | **Points at `phon-audio.com`, a domain never owned.** Replace with the new bot name and either a real URL on the new domain or no `+url` at all. |
| `web/lib/scrape-shared.ts:263` | `isAllowedByRobots(rawUrl, botToken = "phonaudiobot")` | Must stay consistent with the UA token above, or robots.txt matching silently stops working. |
| `admin/scripts/discover/reddit.ts:7` | `PhonAudioBot/1.0 (component discovery; contact via phon-audio.com)` | Same dead domain. Reddit's API rules expect a contactable UA. |

### 1d. Package and repo identifiers

- `package.json` — `name` and `description`
- `.devcontainer/devcontainer.json` — `name`
- `README.md`, `admin/README.md`, `docs/data-collection-plan.md`

### 1e. Comment headers (cosmetic sweep)

`src/types.ts`, `web/lib/engine.ts`, `web/lib/explainers.ts`, `web/components/Equation.tsx`, `web/components/figures/index.tsx`, `web/components/figures/shared.tsx` — one-line `// Phon.Audio — …` banners.

### 1f. Delete rather than rebrand

`web/public/mockups/*.html` (6 files) are stale design mockups carrying the old brand and are **publicly reachable in production** (`/mockups/option-a.html` returns 200). They serve no purpose, are indexable, and are preserved in git history. Delete them.

### 1g. Environment files

| File | Change |
|---|---|
| `web/.env.local` | `ADMIN_EMAILS` — replace the `@phon.audio` address; `NEXT_PUBLIC_APP_URL` if used locally |
| `web/.env.example` | comment references `phon-audio.vercel.app` |
| `admin/.env.local` | `ADMIN_EMAILS` (currently only the yahoo address) |

### 1h. Explicitly NOT changing

- **`--pa-*` CSS tokens and `pa-*` classes** — 105 distinct identifiers across 1,709 occurrences. Entirely internal, invisible to users, large diff, real regression risk, zero benefit. `pa` also reads as generic.
- **Supabase project ref, table and column names** — the ref (`ovdzfalvzofylhovmyxs`) is opaque and appears in every connection string. Renaming would be a migration for no gain.

## Phase 2 — Platform settings, in dependency order

1. **Cloudflare — register the new domain.** Nothing else can proceed.
2. **Mailbox on the new domain.** No separate email-routing step needed if a
   real mailbox provider (e.g. Zoho Mail) is already handling MX/DKIM/SPF for
   the domain — verify the published contact address actually receives mail.
3. **Zoho SMTP → Supabase.** See `docs/zoho-smtp-setup.md`. **Send a test auth
   email end-to-end before going further** — this is the single most likely
   thing to break the site.
4. **Supabase**
   - Auth → URL Configuration: add the new Site URL and `/auth/callback` redirect URLs. Keep the old entries until cutover.
   - Auth → SMTP: sender address on the new domain.
   - Auth → Email templates: both **Magic Link** and **Confirm signup** were hand-edited previously; check both for brand text.
   - Create the new admin auth account and confirm sign-in works.
   - Rename the project (cosmetic; ref unchanged).
5. **Vercel**
   - Add the new domain and `www`, confirm certificates issue. `SITE_URL` in
     `web/lib/legal.ts` is the bare apex (no `www`) — set the apex as the
     primary/production domain and redirect `www` → apex, the *opposite* of
     `phon.audio`'s current apex→`www` redirect. Confirm that redirect
     direction, not the old one, is what's actually configured.
   - Env vars: `NEXT_PUBLIC_APP_URL` → new domain; `ADMIN_EMAILS` → drop the `@phon.audio` address, add the replacement.
   - **Redeploy** — env changes do not apply to existing deployments.
   - Rename the project (changes the `*.vercel.app` URL).
6. **GitHub** — rename the repo, then `git remote set-url origin <new>` locally. GitHub redirects the old URL, but the local remote should not rely on that.
7. **Google Search Console** — never set up, so there is nothing to migrate and no Change-of-Address needed. Add the new domain as a fresh property once live. A genuine silver lining of the timing.
8. ~~Affiliate programme~~ — dropped (2026-12 free launch): the site carries no affiliate links.

## Phase 3 — Cutover

1. Merge the rename branch; confirm Vercel deploys.
2. Smoke-test the new domain fully (see Verification).
3. Only once green: remove `phon.audio` from Vercel, remove its Supabase redirect entries, and let the registration lapse or delete the zone.

## Phase 4 — After

- Re-check that no auth email, OG tag, canonical or sitemap entry still references the old domain.
- Add the new property to Search Console and submit the sitemap.
- Ship the held SEO commit as part of this, not before.

## Verification

```bash
# 1. No stray references (expect only deliberate leftovers, e.g. CHANGELOG)
grep -rniE "phon[.-]?audio" . \
  --include="*.ts" --include="*.tsx" --include="*.json" \
  --include="*.md" --include="*.css" --include="*.html" \
  | grep -vE "node_modules|/\.next/|/dist/|package-lock"

# 2. Quality gates (all currently green: 106 tests, 3x tsc, 0 lint errors)
npm test && npx tsc --noEmit
cd web && npx tsc --noEmit && npx eslint . && npm run build
cd ../admin && npx tsc --noEmit && npm run build
```

Then against the live new domain:

- `/`, `/builder`, `/components`, `/learn`, `/privacy`, `/terms`, `/about` all return 200 (`/disclosure` → 308 to `/about`)
- `/sitemap.xml` — 192 URLs, all on the new domain
- `/robots.txt` — `Sitemap:` and `Host:` lines show the new domain
- `<title>`, canonical and `og:url` on a component page use the new domain, with no doubled brand
- `/opengraph-image` returns a 1200×630 PNG showing the new wordmark
- **Magic-link sign-in round-trips** on the new domain — the highest-risk path
- Anonymous `POST /api/components` → 401 and `/components/add` → 307 (governance intact)
- Admin sign-in works with the new allowlist, and the Submissions tab loads
- `/mockups/option-a.html` → 404 (deleted)

## Open items to resolve during execution

- **Does legal allow any overlap window?** The plan assumes the new domain runs in parallel briefly before the old is dropped. If not, Phases 2 and 3 must be compressed into one rehearsed session.
- **New contact address**: `contact@` or `hello@` rather than a personal name, so a future change of person does not require another legal-page edit.
- **Database check**: `image_url` is currently all NULL (the old link column was dropped in 2026-12), so no stored absolute URLs reference the old domain. Re-verify with a query at execution time before assuming.
