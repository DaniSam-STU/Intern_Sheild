// ============================================================
// Known-Entities Data Access Layer
// ============================================================
// The curated knowledge base lives in Postgres (table `known_entities`,
// populated from database/known-entities.json via scripts/sync-known-
// entities.mjs — see that script and the JSON file's "_readme" block).
//
// Like reports-store.ts, this falls back to a tiny in-memory dataset when
// no database connection is configured, so local dev works without a
// database attached. The in-memory fallback is intentionally minimal (not
// a full mirror of the JSON file) — it exists so `npm run dev` doesn't
// crash, not as a substitute for actually syncing the real list.

import './db-env';
import { KnownEntity, EntityReview, KnownEntityLookupResult } from '@/types';
import { generateReviewerHandle } from './reviewer-handle';

const hasDatabase = Boolean(process.env.POSTGRES_URL);

// ── In-memory fallback (local dev only) ──────────────────────
const memoryEntities: KnownEntity[] = [
  {
    id: 'niit-university',
    companyName: 'NIIT University',
    domains: ['niituniversity.in', 'niit.com'],
    aliases: ['niit', 'nu alwar'],
    verdict: 'verified_legitimate',
    category: 'internship_provider',
    summary:
      'UGC-recognized university with NBA and NIRF accreditation. Offers structured summer internships and a 6-month Industry Practice program with 700+ industry partners.',
    sources: ['https://niituniversity.in/advantage-nu/internships-industry-practice'],
    addedAt: '2026-06-22T00:00:00.000Z',
    updatedAt: '2026-06-22T00:00:00.000Z',
  },
];
const memoryReviews: EntityReview[] = [];

// ── Lookup ──────────────────────────────────────────────────

export async function findKnownEntity(
  domain: string,
  companyName: string | null
): Promise<KnownEntityLookupResult | null> {
  const domainLower = domain.toLowerCase().replace(/^www\./, '');
  const nameLower = companyName?.toLowerCase().trim() ?? '';

  let entity: KnownEntity | null = null;

  if (!hasDatabase) {
    entity =
      memoryEntities.find((e) => e.domains.includes(domainLower)) ??
      (nameLower
        ? memoryEntities.find(
            (e) => e.companyName.toLowerCase() === nameLower || e.aliases.includes(nameLower)
          )
        : null) ??
      null;
  } else {
    const { sql } = await import('@vercel/postgres');
    // Try domain match first (more reliable than name matching), then fall
    // back to an exact company-name/alias match if a name was extracted.
    const byDomain = await sql<DbEntityRow>`
      SELECT * FROM known_entities WHERE ${domainLower} = ANY(domains) LIMIT 1
    `;
    if (byDomain.rows.length > 0) {
      entity = fromDbEntityRow(byDomain.rows[0]);
    } else if (nameLower) {
      const byName = await sql<DbEntityRow>`
        SELECT * FROM known_entities
        WHERE lower(company_name) = ${nameLower} OR ${nameLower} = ANY(aliases)
        LIMIT 1
      `;
      if (byName.rows.length > 0) entity = fromDbEntityRow(byName.rows[0]);
    }
  }

  if (!entity) return null;

  const reviews = await getReviewsForEntity(entity.id);
  const averageRating =
    reviews.length > 0
      ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10) / 10
      : null;

  return { entity, reviews, averageRating };
}

export async function getReviewsForEntity(entityId: string): Promise<EntityReview[]> {
  if (!hasDatabase) {
    return memoryReviews
      .filter((r) => r.entityId === entityId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  const { sql } = await import('@vercel/postgres');
  const { rows } = await sql<DbReviewRow>`
    SELECT * FROM entity_reviews WHERE entity_id = ${entityId} ORDER BY created_at DESC
  `;
  return rows.map(fromDbReviewRow);
}

export async function createReview(input: {
  entityId: string;
  rating: 1 | 2 | 3 | 4 | 5;
  reviewText: string;
  stipendReceived: boolean | null;
  receivedValidCertificate: boolean | null;
}): Promise<EntityReview> {
  const newReview: EntityReview = {
    id: crypto.randomUUID(),
    entityId: input.entityId,
    reviewerHandle: generateReviewerHandle(),
    rating: input.rating,
    reviewText: input.reviewText.trim(),
    wasStipendReceived: input.stipendReceived,
    receivedValidCertificate: input.receivedValidCertificate,
    createdAt: new Date().toISOString(),
    upvotes: 0,
  };

  if (!hasDatabase) {
    memoryReviews.push(newReview);
    return newReview;
  }

  const { sql } = await import('@vercel/postgres');
  await sql`
    INSERT INTO entity_reviews
      (id, entity_id, reviewer_handle, rating, review_text, stipend_received, received_valid_certificate, created_at, upvotes)
    VALUES (
      ${newReview.id}, ${newReview.entityId}, ${newReview.reviewerHandle}, ${newReview.rating},
      ${newReview.reviewText}, ${newReview.wasStipendReceived}, ${newReview.receivedValidCertificate},
      ${newReview.createdAt}, ${newReview.upvotes}
    )
  `;
  return newReview;
}

export async function getEntityById(entityId: string): Promise<KnownEntity | null> {
  if (!hasDatabase) {
    return memoryEntities.find((e) => e.id === entityId) ?? null;
  }
  const { sql } = await import('@vercel/postgres');
  const { rows } = await sql<DbEntityRow>`SELECT * FROM known_entities WHERE id = ${entityId} LIMIT 1`;
  return rows.length > 0 ? fromDbEntityRow(rows[0]) : null;
}

export async function listAllKnownEntities(): Promise<KnownEntity[]> {
  if (!hasDatabase) return [...memoryEntities];
  const { sql } = await import('@vercel/postgres');
  const { rows } = await sql<DbEntityRow>`SELECT * FROM known_entities ORDER BY company_name ASC`;
  return rows.map(fromDbEntityRow);
}

// ── Admin panel writes ────────────────────────────────────────
// Used by /api/admin/entities. These write straight to Postgres (or the
// in-memory list in DB-less local dev) — they intentionally do NOT touch
// database/known-entities.json, so that file and the live database can
// drift apart if you mix admin-panel edits with the JSON+sync workflow.
// That's an acceptable tradeoff for quick single-entry edits; if you want
// the JSON file to stay the long-term source of truth, periodically pull
// changes back into it by hand, or stick to the JSON+sync workflow instead
// of the admin panel for anything you want version-controlled.

const VALID_VERDICTS: KnownEntity['verdict'][] = [
  'verified_legitimate',
  'certification_mill',
  'known_scam',
  'caution',
];
const VALID_CATEGORIES: KnownEntity['category'][] = [
  'internship_provider',
  'certification_body',
  'training_institute',
  'other',
];

export interface UpsertEntityInput {
  id: string;
  companyName: string;
  domains: string[];
  aliases: string[];
  verdict: KnownEntity['verdict'];
  category: KnownEntity['category'];
  summary: string;
  sources: string[];
}

export function validateEntityInput(input: Partial<UpsertEntityInput>): string[] {
  const errors: string[] = [];
  if (!input.id || !/^[a-z0-9-]+$/.test(input.id)) {
    errors.push('id is required and must be lowercase letters, numbers, and hyphens only');
  }
  if (!input.companyName || input.companyName.trim().length === 0) {
    errors.push('companyName is required');
  }
  if (!input.domains || input.domains.length === 0) {
    errors.push('At least one domain is required');
  } else if (input.domains.some((d) => d.includes('://') || d.startsWith('www.') || d.includes('/'))) {
    errors.push('Domains must be bare hostnames (no protocol, no "www.", no path) — e.g. "example.com"');
  }
  if (!input.verdict || !VALID_VERDICTS.includes(input.verdict)) {
    errors.push(`verdict must be one of: ${VALID_VERDICTS.join(', ')}`);
  }
  if (!input.category || !VALID_CATEGORIES.includes(input.category)) {
    errors.push(`category must be one of: ${VALID_CATEGORIES.join(', ')}`);
  }
  if (!input.summary || input.summary.trim().length === 0) {
    errors.push('summary is required');
  }
  if (
    (input.verdict === 'certification_mill' || input.verdict === 'known_scam') &&
    (!input.sources || input.sources.length === 0)
  ) {
    errors.push('"certification_mill" and "known_scam" verdicts need at least one source');
  }
  return errors;
}

export async function upsertKnownEntity(input: UpsertEntityInput): Promise<KnownEntity> {
  const domains = input.domains.map((d) => d.toLowerCase().trim()).filter(Boolean);
  const aliases = input.aliases.map((a) => a.toLowerCase().trim()).filter(Boolean);
  const sources = input.sources.map((s) => s.trim()).filter(Boolean);
  const now = new Date().toISOString();

  if (!hasDatabase) {
    const existingIndex = memoryEntities.findIndex((e) => e.id === input.id);
    const entity: KnownEntity = {
      id: input.id,
      companyName: input.companyName.trim(),
      domains,
      aliases,
      verdict: input.verdict,
      category: input.category,
      summary: input.summary.trim(),
      sources,
      addedAt: existingIndex >= 0 ? memoryEntities[existingIndex].addedAt : now,
      updatedAt: now,
    };
    if (existingIndex >= 0) memoryEntities[existingIndex] = entity;
    else memoryEntities.push(entity);
    return entity;
  }

  const { sql } = await import('@vercel/postgres');
  // @vercel/postgres's TS types only declare `Primitive` (string | number |
  // boolean | undefined | null) for template values, but the underlying
  // Postgres array columns accept plain JS arrays fine at runtime — the
  // sync script (an untyped .mjs file) already relies on this same
  // behavior. Casting here just satisfies the overly narrow type.
  const domainsParam = domains as unknown as string;
  const aliasesParam = aliases as unknown as string;
  const sourcesParam = sources as unknown as string;
  const { rows } = await sql<DbEntityRow>`
    INSERT INTO known_entities (id, company_name, domains, aliases, verdict, category, summary, sources, added_at, updated_at)
    VALUES (
      ${input.id}, ${input.companyName.trim()}, ${domainsParam}, ${aliasesParam},
      ${input.verdict}, ${input.category}, ${input.summary.trim()}, ${sourcesParam},
      ${now}, ${now}
    )
    ON CONFLICT (id) DO UPDATE SET
      company_name = EXCLUDED.company_name,
      domains = EXCLUDED.domains,
      aliases = EXCLUDED.aliases,
      verdict = EXCLUDED.verdict,
      category = EXCLUDED.category,
      summary = EXCLUDED.summary,
      sources = EXCLUDED.sources,
      updated_at = EXCLUDED.updated_at
    RETURNING *
  `;
  return fromDbEntityRow(rows[0]);
}

export async function deleteKnownEntity(id: string): Promise<boolean> {
  if (!hasDatabase) {
    const index = memoryEntities.findIndex((e) => e.id === id);
    if (index === -1) return false;
    memoryEntities.splice(index, 1);
    return true;
  }
  const { sql } = await import('@vercel/postgres');
  const { rowCount } = await sql`DELETE FROM known_entities WHERE id = ${id}`;
  return (rowCount ?? 0) > 0;
}


// ── Postgres row mapping ──────────────────────────────────────

interface DbEntityRow {
  id: string;
  company_name: string;
  domains: string[];
  aliases: string[];
  verdict: string;
  category: string;
  summary: string;
  sources: string[];
  added_at: string;
  updated_at: string;
}

function fromDbEntityRow(row: DbEntityRow): KnownEntity {
  return {
    id: row.id,
    companyName: row.company_name,
    domains: row.domains,
    aliases: row.aliases,
    verdict: row.verdict as KnownEntity['verdict'],
    category: row.category as KnownEntity['category'],
    summary: row.summary,
    sources: row.sources,
    addedAt: new Date(row.added_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

interface DbReviewRow {
  id: string;
  entity_id: string;
  reviewer_handle: string;
  rating: number;
  review_text: string;
  stipend_received: boolean | null;
  received_valid_certificate: boolean | null;
  created_at: string;
  upvotes: number;
}

function fromDbReviewRow(row: DbReviewRow): EntityReview {
  return {
    id: row.id,
    entityId: row.entity_id,
    reviewerHandle: row.reviewer_handle,
    rating: row.rating as EntityReview['rating'],
    reviewText: row.review_text,
    wasStipendReceived: row.stipend_received,
    receivedValidCertificate: row.received_valid_certificate,
    createdAt: new Date(row.created_at).toISOString(),
    upvotes: row.upvotes,
  };
}

export const isUsingDatabaseForEntities = hasDatabase;
