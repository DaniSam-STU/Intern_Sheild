// ============================================================
// Reports Data Access Layer
// Phase 4: Student Reporting System (Modules 10 + 11)
// ============================================================
// Uses Vercel Postgres when POSTGRES_URL or DATABASE_URL is configured
// (production) — see db-env.ts for why both are checked.
// Falls back to an in-memory store when neither is set (local dev without
// a database attached) so `npm run dev` keeps working out of the box.
//
// IMPORTANT: the in-memory fallback does NOT persist across server
// restarts or serverless cold starts. If you see reports "disappearing"
// after deploying to Vercel, it means the DB connection isn't actually
// wired up yet — see README.md → "Persisting Community Reports".

import './db-env';
import { CommunityReport, CommunityStats } from '@/types';

const hasDatabase = Boolean(process.env.POSTGRES_URL);

// ── In-memory fallback (local dev only) ──────────────────────
const memoryStore: CommunityReport[] = [
  {
    id: 'seed-1',
    companyName: 'TechSkills Pro',
    internshipRole: 'Web Development Intern',
    reportType: 'stipend_fraud',
    wasStipendReceived: false,
    description: 'Promised ₹5000/month stipend but never paid after 2 months.',
    reportedAt: new Date(Date.now() - 7 * 86400000).toISOString(),
    upvotes: 14,
  },
  {
    id: 'seed-2',
    companyName: 'CertifyNow India',
    internshipRole: 'Data Science Intern',
    reportType: 'certificate_scam',
    wasStipendReceived: null,
    description: 'Charged ₹1999 for a "government approved" certificate that was fake.',
    reportedAt: new Date(Date.now() - 14 * 86400000).toISOString(),
    upvotes: 32,
  },
  {
    id: 'seed-3',
    companyName: 'InternHub Solutions',
    internshipRole: 'Marketing Intern',
    reportType: 'ghost_recruiter',
    wasStipendReceived: false,
    description: 'After paying ₹999 registration fee, recruiter became unreachable.',
    reportedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
    upvotes: 27,
  },
];

export async function getAllReports(): Promise<CommunityReport[]> {
  if (!hasDatabase) {
    return [...memoryStore].sort(
      (a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime()
    );
  }

  const { sql } = await import('@vercel/postgres');
  const { rows } = await sql<DbReportRow>`
    SELECT id, company_name, internship_role, report_type,
           stipend_received, description, reported_at, upvotes
    FROM reports
    ORDER BY reported_at DESC
  `;
  return rows.map(fromDbRow);
}

export async function getReportsByCompany(company: string): Promise<CommunityReport[]> {
  if (!hasDatabase) {
    return memoryStore.filter((r) =>
      r.companyName.toLowerCase().includes(company.toLowerCase())
    );
  }

  const { sql } = await import('@vercel/postgres');
  const { rows } = await sql<DbReportRow>`
    SELECT id, company_name, internship_role, report_type,
           stipend_received, description, reported_at, upvotes
    FROM reports
    WHERE lower(company_name) LIKE lower(${`%${company}%`})
    ORDER BY reported_at DESC
  `;
  return rows.map(fromDbRow);
}

export async function createReport(input: {
  companyName: string;
  internshipRole: string;
  reportType: CommunityReport['reportType'];
  wasStipendReceived: boolean | null;
  description: string;
}): Promise<CommunityReport> {
  const newReport: CommunityReport = {
    id: crypto.randomUUID(),
    companyName: input.companyName.trim(),
    internshipRole: input.internshipRole.trim(),
    reportType: input.reportType,
    wasStipendReceived: input.wasStipendReceived,
    description: input.description.trim(),
    reportedAt: new Date().toISOString(),
    upvotes: 0,
  };

  if (!hasDatabase) {
    memoryStore.push(newReport);
    return newReport;
  }

  const { sql } = await import('@vercel/postgres');
  await sql`
    INSERT INTO reports (id, company_name, internship_role, report_type, stipend_received, description, reported_at, upvotes)
    VALUES (
      ${newReport.id},
      ${newReport.companyName},
      ${newReport.internshipRole},
      ${newReport.reportType},
      ${newReport.wasStipendReceived},
      ${newReport.description},
      ${newReport.reportedAt},
      ${newReport.upvotes}
    )
  `;
  return newReport;
}

export function buildStats(companyName: string, reports: CommunityReport[]): CommunityStats {
  return {
    companyName,
    totalReports: reports.length,
    stipendReceived: reports.filter((r) => r.wasStipendReceived === true).length,
    stipendNotReceived: reports.filter((r) => r.wasStipendReceived === false).length,
    reportTypes: reports.reduce((acc, r) => {
      acc[r.reportType] = (acc[r.reportType] ?? 0) + 1;
      return acc;
    }, {} as Record<string, number>),
    recentReports: reports.slice(0, 5),
  };
}

// ── Postgres row mapping ──────────────────────────────────────
interface DbReportRow {
  id: string;
  company_name: string;
  internship_role: string;
  report_type: string;
  stipend_received: boolean | null;
  description: string;
  reported_at: string;
  upvotes: number;
}

function fromDbRow(row: DbReportRow): CommunityReport {
  return {
    id: row.id,
    companyName: row.company_name,
    internshipRole: row.internship_role,
    reportType: row.report_type as CommunityReport['reportType'],
    wasStipendReceived: row.stipend_received,
    description: row.description,
    reportedAt: new Date(row.reported_at).toISOString(),
    upvotes: row.upvotes,
  };
}

export const isUsingDatabase = hasDatabase;
