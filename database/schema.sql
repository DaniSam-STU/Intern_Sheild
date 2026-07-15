-- ============================================================
-- InternShield — Database Schema
-- Phase 4: Student Reporting System (Modules 10 + 11)
-- ============================================================
-- Run this once against your Vercel Postgres database before the
-- app's first request. See README.md → "Persisting Community
-- Reports" for how to run this (Vercel dashboard Query tab, or
-- `psql "$POSTGRES_URL" -f database/schema.sql`).

CREATE TABLE IF NOT EXISTS reports (
  id              TEXT PRIMARY KEY,
  company_name    TEXT NOT NULL,
  internship_role TEXT NOT NULL,
  report_type     TEXT NOT NULL CHECK (
                    report_type IN (
                      'fake_internship',
                      'certificate_scam',
                      'stipend_fraud',
                      'ghost_recruiter',
                      'general'
                    )
                  ),
  stipend_received BOOLEAN,              -- NULL = not applicable / unknown
  description       TEXT NOT NULL,
  reported_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  upvotes             INTEGER NOT NULL DEFAULT 0
);

-- Speeds up the "search by company" lookup used on the Community
-- Reports page and in the per-company stats endpoint.
CREATE INDEX IF NOT EXISTS idx_reports_company_name
  ON reports (lower(company_name));

CREATE INDEX IF NOT EXISTS idx_reports_reported_at
  ON reports (reported_at DESC);

-- Seed data so the Community Reports page isn't empty on first launch.
-- Safe to delete once you have real submissions.
INSERT INTO reports (id, company_name, internship_role, report_type, stipend_received, description, reported_at, upvotes)
VALUES
  ('seed-1', 'TechSkills Pro', 'Web Development Intern', 'stipend_fraud', false,
   'Promised ₹5000/month stipend but never paid after 2 months.', now() - interval '7 days', 14),
  ('seed-2', 'CertifyNow India', 'Data Science Intern', 'certificate_scam', NULL,
   'Charged ₹1999 for a "government approved" certificate that was fake.', now() - interval '14 days', 32),
  ('seed-3', 'InternHub Solutions', 'Marketing Intern', 'ghost_recruiter', false,
   'After paying ₹999 registration fee, recruiter became unreachable.', now() - interval '3 days', 27)
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- Curated Known-Entities Knowledge Base
-- ============================================================
-- Source of truth lives in database/known-entities.json (human-edited).
-- This table is populated/refreshed by scripts/sync-known-entities.mjs,
-- not edited directly — but the table (not the JSON file) is what the
-- live app actually queries at request time, for speed.

CREATE TABLE IF NOT EXISTS known_entities (
  id            TEXT PRIMARY KEY,
  company_name  TEXT NOT NULL,
  domains       TEXT[] NOT NULL DEFAULT '{}',
  aliases       TEXT[] NOT NULL DEFAULT '{}',
  verdict       TEXT NOT NULL CHECK (
                  verdict IN ('verified_legitimate', 'certification_mill', 'known_scam', 'caution')
                ),
  category      TEXT NOT NULL CHECK (
                  category IN ('internship_provider', 'certification_body', 'training_institute', 'other')
                ),
  summary       TEXT NOT NULL,
  sources       TEXT[] NOT NULL DEFAULT '{}',
  added_at      TIMESTAMPTZ NOT NULL,
  updated_at    TIMESTAMPTZ NOT NULL
);

-- GIN indexes make "does any domain in this array match?" lookups fast,
-- since a single entity can have multiple known domains/aliases.
CREATE INDEX IF NOT EXISTS idx_known_entities_domains
  ON known_entities USING GIN (domains);

CREATE INDEX IF NOT EXISTS idx_known_entities_aliases
  ON known_entities USING GIN (aliases);

CREATE INDEX IF NOT EXISTS idx_known_entities_company_name
  ON known_entities (lower(company_name));

-- ============================================================
-- Entity Reviews
-- ============================================================
-- Full student reviews tied to a known entity. Distinct from the generic
-- `reports` table above (which is a flat, unstructured scam report) — these
-- are structured reviews (rating + stipend/certificate outcome) attached
-- to a specific curated entity, editable only via the review submission
-- API, never via the JSON file.

CREATE TABLE IF NOT EXISTS entity_reviews (
  id                        TEXT PRIMARY KEY,
  entity_id                 TEXT NOT NULL REFERENCES known_entities(id) ON DELETE CASCADE,
  -- Reviewer is shown only as a generated, non-identifying handle
  -- (see lib/utils/reviewer-handle.ts) — never a real name, email, or
  -- other contact detail. We deliberately do not collect or store those.
  reviewer_handle            TEXT NOT NULL,
  rating                     SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text                TEXT NOT NULL,
  stipend_received           BOOLEAN,        -- NULL = not applicable / unknown
  received_valid_certificate BOOLEAN,        -- NULL = not applicable / unknown
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  upvotes                    INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_entity_reviews_entity_id
  ON entity_reviews (entity_id, created_at DESC);
