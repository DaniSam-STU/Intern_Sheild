import { NextRequest, NextResponse } from 'next/server';
import { deleteKnownEntity } from '@/lib/utils/known-entities-store';

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const deleted = await deleteKnownEntity(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Entity not found' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[/api/admin/entities/[id] DELETE]', err);
    return NextResponse.json({ error: 'Failed to delete entity' }, { status: 500 });
  }
}
