// ============================================================
// API Route: /api/entity-reviews
// Reviews tied to a curated known entity (database/known-entities.json).
// Distinct from /api/reports, which is the free-form scam-report portal.
// ============================================================

import { NextRequest, NextResponse } from 'next/server';
import {
  getEntityById,
  getReviewsForEntity,
  createReview,
} from '@/lib/utils/known-entities-store';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const entityId = searchParams.get('entityId');

    if (!entityId) {
      return NextResponse.json({ error: 'entityId query parameter is required' }, { status: 400 });
    }

    const entity = await getEntityById(entityId);
    if (!entity) {
      return NextResponse.json({ error: 'Unknown entity' }, { status: 404 });
    }

    const reviews = await getReviewsForEntity(entityId);
    return NextResponse.json({ entity, reviews });
  } catch (err) {
    console.error('[/api/entity-reviews GET]', err);
    return NextResponse.json(
      { error: 'Failed to load reviews. Check your database connection.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { entityId, rating, reviewText, stipendReceived, receivedValidCertificate } = body;

    if (!entityId || typeof entityId !== 'string') {
      return NextResponse.json({ error: 'entityId is required' }, { status: 400 });
    }
    if (![1, 2, 3, 4, 5].includes(rating)) {
      return NextResponse.json({ error: 'rating must be an integer from 1 to 5' }, { status: 400 });
    }
    if (!reviewText || typeof reviewText !== 'string' || reviewText.trim().length < 10) {
      return NextResponse.json({ error: 'reviewText must be at least 10 characters' }, { status: 400 });
    }
    if (reviewText.length > 5000) {
      return NextResponse.json({ error: 'reviewText is too long (max 5000 characters)' }, { status: 400 });
    }

    const entity = await getEntityById(entityId);
    if (!entity) {
      return NextResponse.json({ error: 'Unknown entity — cannot attach a review to it' }, { status: 404 });
    }

    const review = await createReview({
      entityId,
      rating,
      reviewText,
      stipendReceived: stipendReceived ?? null,
      receivedValidCertificate: receivedValidCertificate ?? null,
    });

    return NextResponse.json(review, { status: 201 });
  } catch (err) {
    console.error('[/api/entity-reviews POST]', err);
    return NextResponse.json(
      { error: 'Failed to submit review. Check your database connection.' },
      { status: 500 }
    );
  }
}
