// ============================================================
// API Route: /api/reports
// Phase 4 – Student Reporting System (Modules 10 + 11)
// ============================================================
// Persists to Vercel Postgres when POSTGRES_URL is set; otherwise
// falls back to an in-memory store for local development.
// See lib/utils/reports-store.ts and README.md → "Persisting
// Community Reports".

import { NextRequest, NextResponse } from 'next/server';
import {
  getAllReports,
  getReportsByCompany,
  createReport,
  buildStats,
} from '@/lib/utils/reports-store';
import { CommunityReport } from '@/types';

const VALID_REPORT_TYPES: CommunityReport['reportType'][] = [
  'fake_internship',
  'certificate_scam',
  'stipend_fraud',
  'ghost_recruiter',
  'general',
];

// Server-side length caps. Without these, a client can POST arbitrarily
// large strings — there's no DB-level limit (schema uses TEXT columns) and
// no auth/moderation in front of this endpoint, so this is the only backstop
// against a single bad request bloating storage or the /api/reports GET
// response for everyone. Mirrors the existing cap on /api/entity-reviews.
const MAX_COMPANY_NAME_LENGTH = 200;
const MAX_INTERNSHIP_ROLE_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 5000;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const company = searchParams.get('company');

    if (company) {
      const companyReports = await getReportsByCompany(company);
      return NextResponse.json(buildStats(company, companyReports));
    }

    const reports = await getAllReports();
    return NextResponse.json(reports);
  } catch (err) {
    console.error('[/api/reports GET]', err);
    return NextResponse.json(
      { error: 'Failed to load reports. Check your database connection.' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { companyName, internshipRole, reportType, wasStipendReceived, description } = body;

    if (!companyName || !internshipRole || !reportType || !description) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }
    if (!VALID_REPORT_TYPES.includes(reportType)) {
      return NextResponse.json({ error: 'Invalid report type' }, { status: 400 });
    }
    if (typeof companyName !== 'string' || typeof internshipRole !== 'string' || typeof description !== 'string') {
      return NextResponse.json({ error: 'Invalid field types' }, { status: 400 });
    }
    if (companyName.trim().length === 0 || description.trim().length === 0) {
      return NextResponse.json({ error: 'Fields cannot be empty' }, { status: 400 });
    }
    if (companyName.length > MAX_COMPANY_NAME_LENGTH) {
      return NextResponse.json(
        { error: `companyName is too long (max ${MAX_COMPANY_NAME_LENGTH} characters)` },
        { status: 400 }
      );
    }
    if (internshipRole.length > MAX_INTERNSHIP_ROLE_LENGTH) {
      return NextResponse.json(
        { error: `internshipRole is too long (max ${MAX_INTERNSHIP_ROLE_LENGTH} characters)` },
        { status: 400 }
      );
    }
    if (description.length > MAX_DESCRIPTION_LENGTH) {
      return NextResponse.json(
        { error: `description is too long (max ${MAX_DESCRIPTION_LENGTH} characters)` },
        { status: 400 }
      );
    }

    const newReport = await createReport({
      companyName,
      internshipRole,
      reportType,
      wasStipendReceived: wasStipendReceived ?? null,
      description,
    });

    return NextResponse.json(newReport, { status: 201 });
  } catch (err) {
    console.error('[/api/reports POST]', err);
    return NextResponse.json(
      { error: 'Failed to submit report. Check your database connection.' },
      { status: 500 }
    );
  }
}
