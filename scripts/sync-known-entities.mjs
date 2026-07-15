#!/usr/bin/env node
// ============================================================
// Sync database/known-entities.json -> Postgres `known_entities` table
// ============================================================
// Run this whenever known-entities.json is edited/replaced:
//   npm run sync-known-entities
//
// Requires POSTGRES_URL to be set (the same env var Vercel injects
// automatically once a Postgres database is attached — see README.md
// -> "Persisting Community Reports"). Without it, this script exits
// with an explanation rather than silently doing nothing.
//
// This is an upsert: existing entities (matched by id) are updated in
// place, new ids are inserted. It does NOT delete entities that were
// removed from the JSON file — to retire an entity, either delete its
// row manually in the Vercel dashboard's Query tab, or extend this
// script if you want hard-delete-on-sync behavior.

import { readFileSync } from 'fs';
import { dirname, join } from 'path';

// ------------------------------------------------------------
// Load .env.local manually.
//
// `.env.local` is a Next.js convention — `next dev`/`next build` load it
// automatically, but this script is run directly via plain `node`, which
// has no built-in knowledge of that file. Without this, `vercel env pull
// .env.local` can succeed and produce a perfectly valid file, and this
// script will still report "not set" because nothing ever read it into
// process.env. This loader is intentionally dependency-free (no dotenv
// package) — it's a few lines, so it isn't worth a new dependency just
// for this one script.
// ------------------------------------------------------------
function loadEnvLocal() {
  const envPath = join(dirname(fileURLToPath(import.meta.url)), '..', '.env.local');
  let contents;
  try {
    contents = readFileSync(envPath, 'utf8');
  } catch {
    return; // no .env.local — fine if real env vars are already set another way
  }

  for (const rawLine of contents.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    // Strip matching surrounding quotes, e.g. KEY="some value"
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    // Don't override a real env var that's already set (e.g. from the
    // shell, CI, or a previous `.env.local` load) — .env.local is a
    // supplement, not an override.
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const jsonPath = join(projectRoot, 'database', 'known-entities.json');

async function main() {
  // Accept DATABASE_URL as a fallback for POSTGRES_URL: Vercel's current
  // default Postgres integration (Neon-Managed) sets DATABASE_URL as the
  // primary variable, and @vercel/postgres (used below) only reads
  // POSTGRES_URL. Without this, the script would refuse to run for anyone
  // who attached their database via the newer integration path, even
  // though a perfectly good connection string is available.
  if (!process.env.POSTGRES_URL && process.env.DATABASE_URL) {
    process.env.POSTGRES_URL = process.env.DATABASE_URL;
  }

  if (!process.env.POSTGRES_URL) {
    console.error(
      '[sync-known-entities] Neither POSTGRES_URL nor DATABASE_URL is set. This script needs a real ' +
      'Postgres connection to sync into — nothing to do locally without one.\n' +
      'Copy the connection string from the Vercel dashboard (Storage → your database → .env.local tab) ' +
      'into .env.local and re-run.'
    );
    process.exit(1);
  }

  const raw = readFileSync(jsonPath, 'utf8');
  const data = JSON.parse(raw);
  const entities = data.entities;

  if (!Array.isArray(entities)) {
    console.error('[sync-known-entities] database/known-entities.json has no "entities" array — nothing to sync.');
    process.exit(1);
  }

  const VALID_VERDICTS = ['verified_legitimate', 'certification_mill', 'known_scam', 'caution'];
  const VALID_CATEGORIES = ['internship_provider', 'certification_body', 'training_institute', 'other'];

  // Validate every entry up front so a single bad entry doesn't half-sync.
  const errors = [];
  const seenIds = new Set();
  for (const [i, e] of entities.entries()) {
    const where = `entities[${i}]${e.id ? ` (id: "${e.id}")` : ''}`;
    if (!e.id || typeof e.id !== 'string') errors.push(`${where}: missing or invalid "id"`);
    else if (seenIds.has(e.id)) errors.push(`${where}: duplicate id "${e.id}"`);
    else seenIds.add(e.id);
    if (!e.companyName) errors.push(`${where}: missing "companyName"`);
    if (!Array.isArray(e.domains)) errors.push(`${where}: "domains" must be an array (can be empty)`);
    if (!Array.isArray(e.aliases)) errors.push(`${where}: "aliases" must be an array (can be empty)`);
    if (!VALID_VERDICTS.includes(e.verdict)) errors.push(`${where}: "verdict" must be one of ${VALID_VERDICTS.join(', ')}`);
    if (!VALID_CATEGORIES.includes(e.category)) errors.push(`${where}: "category" must be one of ${VALID_CATEGORIES.join(', ')}`);
    if (!e.summary) errors.push(`${where}: missing "summary"`);
    if ((e.verdict === 'certification_mill' || e.verdict === 'known_scam') && (!e.sources || e.sources.length === 0)) {
      errors.push(`${where}: verdict "${e.verdict}" is a reputational claim — add at least one source, or use "caution" instead`);
    }
  }

  if (errors.length > 0) {
    console.error('[sync-known-entities] Validation failed, nothing was synced:\n');
    errors.forEach((e) => console.error('  - ' + e));
    process.exit(1);
  }

  const { sql } = await import('@vercel/postgres');

  let inserted = 0;
  let updated = 0;

  for (const e of entities) {
    const addedAt = e.addedAt ? new Date(e.addedAt).toISOString() : new Date().toISOString();
    const updatedAt = e.updatedAt ? new Date(e.updatedAt).toISOString() : new Date().toISOString();

    const existing = await sql`SELECT id FROM known_entities WHERE id = ${e.id}`;
    const domainsLower = e.domains.map((d) => String(d).toLowerCase());
    const aliasesLower = e.aliases.map((a) => String(a).toLowerCase());

    await sql`
      INSERT INTO known_entities (id, company_name, domains, aliases, verdict, category, summary, sources, added_at, updated_at)
      VALUES (
        ${e.id}, ${e.companyName}, ${domainsLower}, ${aliasesLower},
        ${e.verdict}, ${e.category}, ${e.summary}, ${e.sources ?? []},
        ${addedAt}, ${updatedAt}
      )
      ON CONFLICT (id) DO UPDATE SET
        company_name = EXCLUDED.company_name,
        domains      = EXCLUDED.domains,
        aliases      = EXCLUDED.aliases,
        verdict      = EXCLUDED.verdict,
        category     = EXCLUDED.category,
        summary      = EXCLUDED.summary,
        sources      = EXCLUDED.sources,
        updated_at   = EXCLUDED.updated_at
    `;

    if (existing.rows.length > 0) updated++;
    else inserted++;
  }

  console.log(`[sync-known-entities] Done. ${inserted} inserted, ${updated} updated, ${entities.length} total in file.`);
}

main().catch((err) => {
  console.error('[sync-known-entities] Failed:', err);
  process.exit(1);
});
