import { NextRequest, NextResponse } from 'next/server';
import {
  listAllKnownEntities,
  upsertKnownEntity,
  validateEntityInput,
  UpsertEntityInput,
} from '@/lib/utils/known-entities-store';

// Auth is enforced by middleware.ts for everything under /api/admin/*,
// so route handlers here don't need to re-check the session cookie.

export async function GET() {
  try {
    const entities = await listAllKnownEntities();
    return NextResponse.json(entities);
  } catch (err) {
    console.error('[/api/admin/entities GET]', err);
    return NextResponse.json({ error: 'Failed to load entities' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  let body: Partial<UpsertEntityInput>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const input: Partial<UpsertEntityInput> = {
    id: typeof body.id === 'string' ? body.id.trim().toLowerCase() : undefined,
    companyName: body.companyName,
    domains: Array.isArray(body.domains) ? body.domains : [],
    aliases: Array.isArray(body.aliases) ? body.aliases : [],
    verdict: body.verdict,
    category: body.category,
    summary: body.summary,
    sources: Array.isArray(body.sources) ? body.sources : [],
  };

  const errors = validateEntityInput(input);
  if (errors.length > 0) {
    return NextResponse.json({ error: 'Validation failed', details: errors }, { status: 400 });
  }

  try {
    const entity = await upsertKnownEntity(input as UpsertEntityInput);
    return NextResponse.json(entity);
  } catch (err) {
    console.error('[/api/admin/entities POST]', err);
    return NextResponse.json({ error: 'Failed to save entity' }, { status: 500 });
  }
}
