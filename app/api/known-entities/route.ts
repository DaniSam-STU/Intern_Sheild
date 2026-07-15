// ============================================================
// API Route: /api/known-entities
// Lists the full curated knowledge base (database/known-entities.json,
// synced into Postgres via scripts/sync-known-entities.mjs).
// ============================================================

import { NextResponse } from 'next/server';
import { listAllKnownEntities } from '@/lib/utils/known-entities-store';

export async function GET() {
  try {
    const entities = await listAllKnownEntities();
    return NextResponse.json(entities);
  } catch (err) {
    console.error('[/api/known-entities GET]', err);
    return NextResponse.json(
      { error: 'Failed to load known entities. Check your database connection.' },
      { status: 500 }
    );
  }
}
