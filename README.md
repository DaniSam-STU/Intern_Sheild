# 🛡️ InternShield

**Protect yourself from fake internships, certificate mills, and stipend fraud — before you pay a fee or share your data.**

InternShield analyzes a company's website, domain, SSL certificate, contact details, internship offer text, and offer letters to generate a transparent **Trust Score** and a plain-language verdict. It also runs a community-sourced scam-report database so students can check (and add to) real experiences from other students.

Built with **Next.js 16 (App Router) + TypeScript + Tailwind CSS**, deployable to **Vercel** with zero configuration.

---

## Live Demo Flow

1. Paste a company / internship website URL (optionally paste the offer letter text too)
2. InternShield runs 9 analysis modules in parallel and aggregates them into one score
3. Get a 0–100 Trust Score, a risk verdict, a full breakdown, and a downloadable PDF report
4. Check or submit community reports about the same company

---

## Project Structure

```
internshield/
├── app/
│   ├── page.tsx                  # Home — hero + analyzer (Phase 1-3 entry point)
│   ├── layout.tsx                # Root layout, nav, metadata
│   ├── globals.css               # Design tokens (colors, animations)
│   ├── community/page.tsx        # Module 10/11 — community reports browser
│   ├── submit/page.tsx           # Module 11 — scam reporting portal
│   └── api/
│       ├── analyze/route.ts          # Orchestrates Modules 1-9 + 14 + known-entities lookup
│       ├── reports/route.ts          # Module 10/11 — report CRUD (GET/POST)
│       ├── known-entities/route.ts   # Lists the curated knowledge base
│       └── entity-reviews/route.ts   # Reviews tied to a known entity (GET/POST)
│
├── lib/
│   ├── modules/                  # ── Core verification engine ──
│   │   ├── website-analyzer.ts       # Module 1 (+ same-origin scam-relevant page crawling)
│   │   ├── domain-intelligence.ts    # Module 2
│   │   ├── ssl-checker.ts            # Module 3
│   │   ├── contact-checker.ts        # Module 4
│   │   ├── offer-letter-analyzer.ts  # Module 6
│   │   ├── keyword-detector.ts       # Module 7
│   │   ├── trust-scoring.ts          # Module 8 + 9 (+ known-entity override)
│   │   └── scam-predictor.ts         # Module 14 (Phase 6, optional; + known-entity override)
│   └── utils/
│       ├── pdf-generator.ts          # Module 13 — client-side PDF report
│       ├── pdf-text-extractor.ts     # Client-side PDF text extraction for offer-letter uploads (+ page-to-image rendering for OCR fallback)
│       ├── ocr-extractor.ts          # Client-side OCR (tesseract.js) for image/scanned-PDF offer letters
│       ├── reports-store.ts          # Postgres + in-memory-fallback data layer for /api/reports
│       ├── known-entities-store.ts   # Postgres + in-memory-fallback data layer for the knowledge base
│       └── reviewer-handle.ts        # Generates anonymized, non-identifying review handles
│
├── components/
│   ├── modules/                  # Page-level feature components
│   │   ├── HeroSection.tsx
│   │   ├── AnalyzerForm.tsx
│   │   ├── ResultsDashboard.tsx      # Module 12 — interactive dashboard
│   │   ├── SubmitEntityReview.tsx    # Review form shown on a known-entity match
│   │   ├── CommunityReports.tsx
│   │   └── SubmitReportForm.tsx
│   └── ui/                       # Reusable primitives
│       ├── TrustScoreRing.tsx
│       ├── RiskBadge.tsx
│       ├── ScoreBar.tsx
│       └── Navbar.tsx
│
├── database/
│   ├── schema.sql                # Full Postgres schema (reports, known_entities, entity_reviews)
│   └── known-entities.json       # Source of truth for the curated knowledge base (human-edited)
│
├── scripts/
│   ├── copy-pdf-worker.mjs           # postinstall: copies + patches the pdf.js worker into public/
│   ├── copy-ocr-assets.mjs           # postinstall: copies tesseract.js worker/WASM/eng training data into public/ocr/
│   └── sync-known-entities.mjs       # Loads known-entities.json into Postgres (run after editing it)
│
├── types/index.ts                # Shared TypeScript types for every module
├── tests/unit/                   # Unit tests (Node's built-in test runner + tsx) for the pure-logic
│                                  # modules: keyword-detector, offer-letter-analyzer, trust-scoring,
│                                  # scam-predictor. Network-dependent modules (website/domain/SSL
│                                  # checkers) aren't unit-tested here — see "Known Limitations".
└── package.json
```

---

## Phase-by-Phase Implementation

### Phase 1 — Foundation & Core Verification Engine

| Module | File | What it does |
|---|---|---|
| 1. Website Information Analyzer | `lib/modules/website-analyzer.ts` | Fetches the site, extracts domain, company name (from `<title>`/`og:site_name`), contact email/phone, checks for a contact page and physical address, detects HTTPS |
| 2. Domain Intelligence | `lib/modules/domain-intelligence.ts` | RDAP lookup (via `rdap.org`, with an IANA-bootstrap fallback to the registry's own RDAP server) for registration/expiry date, domain age, registration lifetime, registrar |
| 3. SSL Security Verification | `lib/modules/ssl-checker.ts` | Confirms HTTPS, looks up the live certificate via `crt.sh`, checks validity and days-until-expiry |
| 4. Contact Authenticity Checker | `lib/modules/contact-checker.ts` | Flags generic webmail (Gmail/Yahoo/etc.) vs. corporate domain email, checks for a contact page and a physical address, produces a 0–100 contact trust score |

### Phase 2 — Internship Scam Detection

| Module | File | What it does |
|---|---|---|
| 5/7. Description & Keyword Detection | `lib/modules/keyword-detector.ts` | Regex-pattern library across 5 categories (fee-related, placement guarantees, certificate scams, urgency tactics, advance payment) with severity-weighted scoring |
| 6. Offer Letter Analyzer | `lib/modules/offer-letter-analyzer.ts`, `lib/utils/pdf-text-extractor.ts`, `lib/utils/ocr-extractor.ts` | Accepts pasted text, uploaded `.txt`, `.pdf`, or a photo/screenshot (`.jpg`/`.png`/`.webp`). Born-digital PDFs use real text extraction (pdfjs-dist); scanned PDFs and images fall back to client-side OCR (tesseract.js, self-hosted assets) so a photographed offer letter — the most common real-world case — doesn't require retyping. Low-confidence OCR results are flagged rather than silently analyzed. Checks for company legal details, official email, contact info, fee requests, legal/terms language, and an authorized signature |

### Phase 3 — Trust Scoring System

| Module | File | What it does |
|---|---|---|
| 8. Risk Assessment Engine | `lib/modules/trust-scoring.ts` | Weighted aggregation of all module scores into one 0–100 Trust Score with a Safe / Low Risk / Suspicious / High Risk band |
| 9. Decision Engine | `lib/modules/trust-scoring.ts` | Produces a verdict (`verified` → `scam`), a human-readable recommendation, and itemized risk factors + positive trust signals |

### Phase 4 — Student Reporting System

| Module | Route / Page | What it does |
|---|---|---|
| 10. Community Review Database | `app/api/reports/route.ts`, `app/community/page.tsx` | Stores and serves community-submitted reports; per-company stats (stipend received vs. not) |
| 11. Scam Reporting Portal | `app/submit/page.tsx` | Structured form for Fake Internship / Certificate Scam / Stipend Fraud / Ghost Recruiter / Other, feeding the same searchable database |

### Phase 5 — Reporting & Dashboard

| Module | File | What it does |
|---|---|---|
| 12. Interactive Dashboard | `components/modules/ResultsDashboard.tsx` | Trust score ring, per-module score bars, risk factor / trust signal columns, keyword grid — built with React + Tailwind (no external charting library needed at this data scale) |
| 13. PDF Report Generator | `lib/utils/pdf-generator.ts` | Client-side, multi-page PDF via `jsPDF` — every module's findings, downloadable with one click |

### Phase 6 — AI Enhancement (Optional)

| Module | File | What it does |
|---|---|---|
| 14. Scam Prediction Model | `lib/modules/scam-predictor.ts` | **Read this one before assuming it's a trained ML model** — see the note below |

> **Honesty note on Module 14:** the original brief describes training a classifier on labeled scam/genuine datasets. This repo doesn't ship with such a dataset, and a Vercel serverless deployment has no persistent storage or training pipeline to host one. Rather than fake a "trained model," Module 14 is a transparent **weighted-feature heuristic** (logistic-regression-*shaped*: weighted sum → sigmoid → label) over exactly the features the brief lists — domain age, email type, fee keywords, SSL status, offer letter score. It's structured so the hand-set weights can be swapped for real fitted coefficients later, e.g. once the community-reports table in Phase 4 has enough labeled outcomes to train on. The UI labels it "Experimental" for this reason.

---

## Trust Score Model

```
Overall = 0.20·Website + 0.25·Domain + 0.15·SSL + 0.20·Contact + 0.20·Keywords
          (re-weighted to include Offer Letter at 20% when one is provided)

80–100  Safe
60–79   Low Risk
40–59   Suspicious
0–39    High Risk
```

A match in the curated knowledge base (below) overrides this computed score rather than just nudging it — see "Curated Knowledge Base" for why.

## Curated Knowledge Base (Known-Entities List)

Live heuristics (domain age, SSL, keywords) have a real ceiling: a competently-built fake internship or a certification mill that avoids obvious red-flag phrasing can score well on every live check, because nothing in those checks actually verifies the company is real or the accreditation is genuine. The curated knowledge base exists specifically to close that gap for companies someone has already manually verified — it's a complement to the live heuristics, not a replacement; anything not yet in the list still relies on the heuristics alone.

**Source of truth**: [`database/known-entities.json`](database/known-entities.json) — human-edited, git-tracked. Each entry has a `verdict` (`verified_legitimate` | `certification_mill` | `known_scam` | `caution`), a sourced `summary`, and `sources` (URLs backing the claim). The file's own `_readme` block has the full field reference and an important editorial rule: **`certification_mill` and `known_scam` are reputational claims** — the sync script refuses to load an entry under either verdict unless it has at least one source. Use `caution` instead for anything you can't fully back up; it's a softer, still-useful signal.

**To update the list:**
1. Edit or replace `database/known-entities.json` directly.
2. Run `npm run sync-known-entities` (requires `POSTGRES_URL` — see the next section). This validates every entry and upserts it into the `known_entities` Postgres table, which is what the live app actually queries — the JSON file itself is not read at request time, only at sync time.
3. Changes are live immediately, no app redeploy needed (only the JSON file needs a redeploy if you want it reflected in version control history — the data itself is live the moment the sync script finishes).

**How a match affects scoring** (`lib/modules/trust-scoring.ts`, `lib/modules/scam-predictor.ts`): `known_scam` and `certification_mill` cap the Trust Score at 10 and 20 respectively and force the worst verdict band, regardless of how clean the live signals look. `verified_legitimate` raises the score to a floor of 75 (a "floor," not a forced ceiling — it won't pull down an already-higher score, and it won't force a "Verified" verdict if the live scan itself came back empty/blocked). `caution` caps at 55. All three keep the Trust Score, risk level, and verdict label internally consistent by re-deriving the verdict/label from the post-override score rather than leaving a stale value in place.

**Student reviews**: a separate `entity_reviews` table holds full reviews (1–5 star rating, free text, optional stipend/certificate-value outcome) tied to a specific known entity — submitted via `/api/entity-reviews`, surfaced automatically in `/api/analyze` results and the dashboard's known-entity banner. Reviewers are shown only as a generated, non-identifying handle (e.g. "Cautious Student #4f2a") — no name, email, or contact info is collected or stored, by design, since exposing a student's identity next to a negative review of a company they may still be dealing with is a real harm vector.

### Admin panel (`/admin`) — an alternative to the JSON+sync workflow

For quick single-entry edits, there's a password-protected admin UI at `/admin` that writes straight to Postgres — no local `.env.local`, no CLI, no sync script, no redeploy. Add/edit/remove a company, and it's live immediately.

**Setup**: set an `ADMIN_PASSWORD` environment variable (Vercel → Settings → Environment Variables → Production). Without it, `/admin/login` returns a 503 rather than silently failing open. Then visit `/admin/login`, sign in, and use the "+ Add Company" button or each row's Edit/Remove actions. The same field validation as the sync script applies (bare-hostname domains, valid verdict/category enums, sources required for `certification_mill`/`known_scam`).

**How auth works**: a single shared password (not per-user accounts — this is a single-curator tool, not a multi-user product) issues a signed, httpOnly session cookie (`lib/utils/admin-auth.ts`, HMAC-SHA256, 7-day expiry). `proxy.ts` (Next.js 16's renamed `middleware.ts` convention — see below) checks this cookie on every request under `/admin` and `/api/admin` and redirects/401s if it's missing or invalid.

**Tradeoff vs. the JSON+sync workflow**: admin-panel edits go directly to Postgres and do **not** update `database/known-entities.json`, so the two can drift apart if you mix both workflows. The JSON file stays the better choice if you want every change version-controlled and reviewable (e.g. via a pull request); the admin panel is better for a fast one-off correction. Pick one as your primary workflow and use the other only occasionally, or periodically reconcile the JSON file by hand against whatever's live in Postgres.

**A note on Next.js 16**: this project's `proxy.ts` (at the project root) is what protects `/admin`/`/api/admin` — it replaces what used to be called `middleware.ts` in older Next.js versions (the file convention was renamed and the old name is deprecated as of Next.js 16). It defaults to the Node.js runtime, which is why `lib/utils/admin-auth.ts` can safely use Node's `crypto` module.

## Persisting Community Reports & Known Entities (Vercel Postgres)

By default — with no database attached — both the reports API (`/api/reports`) and the known-entities lookup (`/api/analyze`, `/api/known-entities`) fall back to small **in-memory datasets** (`lib/utils/reports-store.ts`, `lib/utils/known-entities-store.ts`). That's enough for local development, but on Vercel it means data can vanish between requests, since serverless functions don't share memory and routinely cold-start in a fresh container.

Attaching a Vercel Postgres database from the dashboard does **not** automatically wire it up — the database has to exist and your code has to query it. This project already includes that wiring; you just need to create the database and run the schema once:

1. **Create the database** — In the Vercel dashboard, open your project → **Storage** tab → **Create Database** → **Postgres**. Connect it to this project. Vercel automatically adds `POSTGRES_URL` (and a few related env vars) to your project's environment variables — you don't set these by hand.
2. **Run the schema once** — Open the new database in the Vercel dashboard → **Query** tab, paste the contents of [`database/schema.sql`](database/schema.sql), and run it. This creates the `reports`, `known_entities`, and `entity_reviews` tables, their indexes, and a few seed rows so the Community Reports page isn't empty on first load. (Alternatively, run it from your machine: `psql "$POSTGRES_URL" -f database/schema.sql`.)
3. **Sync the known-entities list** — `npm run sync-known-entities` loads [`database/known-entities.json`](database/known-entities.json) into the `known_entities` table. Re-run this any time you edit that file. (The schema's `INSERT` for `reports` already seeds demo data; `known_entities` is synced separately because it's meant to be edited and re-synced repeatedly, not seeded once.)
4. **Redeploy** — As soon as `POSTGRES_URL` exists (automatic once the database is connected), every report and review write goes to Postgres, and every known-entity lookup reads from it — all already implemented in the relevant API routes.

To confirm it's actually using the database and not an in-memory fallback, check `isUsingDatabase` / `isUsingDatabaseForEntities` exported from the respective store files, or simply submit a report, then trigger a redeploy (or wait for a cold start) and confirm it's still there.

**Local development with the real database:** copy the connection string from the Vercel dashboard's `.env.local` tab into a `.env.local` file in the project root (already in `.gitignore`) as `POSTGRES_URL=...`, then restart `npm run dev` and re-run `npm run sync-known-entities`.

---

## Known Limitations

- **No database attached out of the box** — see "Persisting Community Reports & Known Entities" above. Without it, both the report store and the known-entities list are in-memory and reset on every cold start / redeploy — and the in-memory known-entities fallback is intentionally minimal (one seed entry), not a full mirror of the JSON file.
- **The curated knowledge base only helps for companies already in it** — it's a strong signal for known repeat offenders and known-good providers, but it does nothing for a scam or mill that's never been added. New/unlisted companies still rely entirely on the live heuristics below, which have their own real gaps (see the next two points). Treat "no match in the knowledge base" as "not yet checked," not "checked and found clean."
- **Server-side fetch and bot protection** — some sites return `403` to any server-side fetch, including this one, regardless of headers. When that happens with **no readable content at all**, InternShield no longer treats it as a clean result: the Trust Score, Decision Engine, and Scam Prediction Model all explicitly cap out at "Suspicious" (never "Safe"/"Verified"), and the UI shows a dedicated warning that the result is unverified rather than confirmed-safe. This was a real bug in earlier versions — a scam site that happened to block the scanner used to score as cleanly as one that was genuinely checked and found clean. It's fixed, but it means some legitimate sites will also show as "Suspicious — unverified" rather than "Safe" if they block automated requests; that's an intentional tradeoff (false "needs manual check" beats false "confirmed safe").
- **Homepage-only scanning was a real gap, now partially addressed** — internship scam fee/payment language is very often placed on an internal page ("/apply", "/internship", "/form") rather than the homepage. InternShield now does a best-effort crawl of same-origin links matching scam-relevant path patterns (capped at 4 extra pages) and scans those too — but it's still not a full site crawl, won't follow JS-rendered links on heavy SPAs, and can't see content gated behind a login, a chatbot, or an off-platform channel (WhatsApp/Telegram/DM), which is exactly where some scammers move the actual transaction.
- **Keyword library is necessarily incomplete, and format ≠ legitimacy** — a fabricated but well-formatted offer letter (real-looking CIN, address, signature block) for a company that doesn't exist scores well, because the offer-letter analyzer checks structure, not facts — it can't verify a CIN is real or that the company exists. Likewise, the keyword library catches known scam *phrasing*, not the underlying *intent* — a certification mill that avoids flagged words (or invents a plausible-sounding but fake accreditor name) won't trip anything. This is exactly why the curated knowledge base above exists, but it only covers entities someone has already added.
- **OCR (image/scanned-PDF offer letters) is real but imperfect** — tesseract.js handles clean photos and screenshots of printed text well, but accuracy drops on blurry/low-resolution images, skewed angles, unusual fonts, or handwriting (which Tesseract's underlying model isn't designed to read at all). Low-confidence results are flagged in the UI rather than silently analyzed, but a borderline-quality image could still produce partially-wrong text that passes the confidence threshold. The first OCR run in a session is also slow (10–30+ seconds) while it downloads and initializes the recognition model; subsequent runs in the same session are faster.
- **RDAP coverage varies by TLD** — some registries don't expose full RDAP records publicly; when that happens, Domain Intelligence reports `Unknown` rather than guessing.
- **No authentication on public-facing submissions** — community reports and entity reviews are anonymous and unmoderated, by design for an MVP. Add a moderation queue / rate limiting before a public launch to prevent abuse. (The curated known-entities list itself now has authenticated write access via the `/admin` panel — see above — but that's separate from the public reporting/review endpoints, which remain open.)
- **Admin panel is single-password, not per-user** — fine for one curator or a small trusted team sharing one password; if multiple people need individually-revocable access or an audit trail of who changed what, this would need real accounts instead.
- **Test coverage is limited to pure-logic modules** — `tests/unit/` covers keyword detection, offer-letter analysis, trust scoring, and the scam-prediction model with fixture-based assertions (including regression tests for the zero-coverage "false safe" bug and the known-entity override behavior). It does not cover `website-analyzer.ts`, `domain-intelligence.ts`, or `ssl-checker.ts`, since those make live network calls (RDAP, crt.sh, the target site itself) that would need HTTP mocking to test reliably — a reasonable next step if the project grows.

## Local Development

```bash
npm install
npm run dev       # http://localhost:3000
npm run build     # production build check
npm run lint      # eslint
npm test          # unit tests for the pure-logic modules (keyword detection, offer-letter analysis, trust scoring, scam prediction)
```

No environment variables or API keys are required to run the app — every external lookup (RDAP, crt.sh) is a free, public, keyless API. `POSTGRES_URL` is optional and only needed if you want community reports to persist (see above); without it, the app runs fine with an in-memory fallback.

## Deploying to Vercel

Push to a Git repo and import it in Vercel — it auto-detects Next.js and deploys with no extra configuration. The `/api/analyze` route is configured for a 60-second max duration (`app/api/analyze/route.ts`) to comfortably cover the RDAP + SSL + page-fetch chain on slower targets.

A `postinstall` script (`scripts/copy-pdf-worker.mjs` + `scripts/copy-ocr-assets.mjs`) automatically copies the pdf.js worker and the tesseract.js OCR assets (worker, WASM core, English training data — about 18MB total) into `public/` on every `npm install`, including Vercel's build step — no manual setup needed for PDF or image offer-letter upload to work after deploying.
