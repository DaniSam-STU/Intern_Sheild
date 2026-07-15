// ============================================================
// Postgres connection env-var normalization
// ============================================================
// @vercel/postgres's `sql` client only ever reads `POSTGRES_URL` (and
// `POSTGRES_URL_NON_POOLING` for the unpooled client) — it has no fallback
// to anything else. But Vercel's current default way of attaching a
// database (the Neon-Managed Integration, which is what most people get
// today when they add Postgres from the Marketplace) sets `DATABASE_URL` /
// `DATABASE_URL_UNPOOLED` as the primary variables. `POSTGRES_URL` is only
// guaranteed if you used the older Vercel-Managed Integration, or had a
// database auto-migrated from the original (now-retired) Vercel Postgres
// product.
//
// Net effect without this shim: a project set up via the newer integration
// path has a perfectly good database attached, `DATABASE_URL` is set, but
// `@vercel/postgres` silently can't see it, `hasDatabase` checks in this
// codebase evaluate to false, and the app quietly runs on the tiny
// in-memory fallback data instead of the real database — including the
// curated known-entities list, so newly added/edited entries never take
// effect no matter how many times you sync or redeploy.
//
// Import this file for its side effect ONLY, before anything that reads
// POSTGRES_URL (including `@vercel/postgres` itself) — i.e. before the
// dynamic `import('@vercel/postgres')` calls in known-entities-store.ts /
// reports-store.ts, and before the sync script's own env check.

if (!process.env.POSTGRES_URL && process.env.DATABASE_URL) {
  process.env.POSTGRES_URL = process.env.DATABASE_URL;
}
if (!process.env.POSTGRES_URL_NON_POOLING && process.env.DATABASE_URL_UNPOOLED) {
  process.env.POSTGRES_URL_NON_POOLING = process.env.DATABASE_URL_UNPOOLED;
}

export {};
