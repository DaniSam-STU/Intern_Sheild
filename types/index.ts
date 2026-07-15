// ============================================================
// InternShield – Core Types
// ============================================================

export interface WebsiteInfo {
  url: string;
  domain: string;
  isAccessible: boolean;
  httpsEnabled: boolean;
  companyName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  hasContactPage: boolean;
  hasPhysicalAddress: boolean;
  responseTime: number; // ms
  statusCode: number | null;
  error?: string;
}

export interface DomainIntelligence {
  domain: string;
  registrationDate: string | null;
  expiryDate: string | null;
  ageInDays: number | null;
  registrar: string | null;
  domainLifetimeDays: number | null;
  riskLevel: RiskLevel;
  riskReasons: string[];
  error?: string;
}

export interface SSLInfo {
  hasSSL: boolean;
  isValid: boolean;
  expiryDate: string | null;
  issuer: string | null;
  daysUntilExpiry: number | null;
  riskLevel: RiskLevel;
  error?: string;
}

export interface ContactInfo {
  emails: string[];
  corporateEmails: string[];
  genericEmails: string[];
  hasContactPage: boolean;
  hasPhysicalAddress: boolean;
  trustScore: number; // 0-100
  flags: string[];
}

export interface KeywordAnalysis {
  foundKeywords: ScamKeyword[];
  riskScore: number;
  riskLevel: RiskLevel;
  categoryCounts: Record<string, number>;
}

export interface ScamKeyword {
  keyword: string;
  category: KeywordCategory;
  severity: 'low' | 'medium' | 'high';
  occurrences: number;
  weight: number;
}

export type KeywordCategory =
  | 'fee_related'
  | 'placement_guarantee'
  | 'urgency'
  | 'certificate_scam'
  | 'advance_payment';

export interface OfferLetterAnalysis {
  score: number; // 0-100
  hasCompanyDetails: boolean;
  hasOfficialEmail: boolean;
  hasContactInfo: boolean;
  hasFeeRequest: boolean;
  hasLegalInfo: boolean;
  hasSignature: boolean;
  detectedIssues: string[];
  positives: string[];
  extractedText: string;
}

export type RiskLevel = 'safe' | 'low_risk' | 'suspicious' | 'high_risk';

export interface TrustScore {
  overall: number; // 0-100
  riskLevel: RiskLevel;
  label: string;
  breakdown: {
    website: number;
    domain: number;
    ssl: number;
    contact: number;
    keywords: number;
    offerLetter?: number;
  };
  riskFactors: RiskFactor[];
  positiveFactors: string[];
  recommendation: string;
  verdict: 'verified' | 'likely_safe' | 'suspicious' | 'likely_scam' | 'scam';
}

export interface RiskFactor {
  factor: string;
  severity: 'low' | 'medium' | 'high';
  detail: string;
}

export interface AnalysisResult {
  url: string;
  analyzedAt: string;
  website: WebsiteInfo;
  domain: DomainIntelligence;
  ssl: SSLInfo;
  contact: ContactInfo;
  keywords: KeywordAnalysis;
  offerLetter?: OfferLetterAnalysis;
  trustScore: TrustScore;
  prediction: ScamPrediction;
  // URLs actually fetched and scanned for scam keywords — the homepage plus
  // any internal pages found relevant (e.g. "/internship", "/apply", "/form").
  // Surfaced in the UI so users understand what was (and wasn't) checked.
  pagesScanned: string[];
  // Populated only if the analyzed domain/company matches an entry in the
  // curated known-entities knowledge base (database/known-entities.json).
  knownEntity: KnownEntityLookupResult | null;
}

// ── Phase 6 (Optional): Module 14 – Scam Prediction Model ──────
// A transparent, weighted-feature heuristic model (not a trained ML
// classifier — see lib/modules/scam-predictor.ts for the rationale).
export interface ScamPrediction {
  label: 'safe' | 'suspicious' | 'likely_scam';
  confidence: number; // 0-100, how strongly the features agree with the label
  featureContributions: FeatureContribution[];
  modelNote: string;
}

export interface FeatureContribution {
  feature: string;
  value: string;
  pointsToward: 'safe' | 'scam' | 'neutral';
  weight: number; // 0-100, relative influence on this prediction
}

export interface CommunityReport {
  id: string;
  companyName: string;
  internshipRole: string;
  reportType: 'fake_internship' | 'certificate_scam' | 'stipend_fraud' | 'ghost_recruiter' | 'general';
  wasStipendReceived: boolean | null;
  description: string;
  reportedAt: string;
  upvotes: number;
}

export interface CommunityStats {
  companyName: string;
  totalReports: number;
  stipendReceived: number;
  stipendNotReceived: number;
  reportTypes: Record<string, number>;
  recentReports: CommunityReport[];
}

// ============================================================
// Curated Known-Entities Knowledge Base
// ============================================================
// A manually-maintained list of companies/programs with a verdict already
// established — distinct from the live heuristic checks (domain age, SSL,
// keywords) and from anonymous community reports. The source of truth is
// database/known-entities.json (human-edited, git-tracked); it's loaded
// into Postgres via scripts/sync-known-entities.mjs so runtime lookups are
// fast DB queries rather than re-parsing JSON on every request.

export type EntityVerdict =
  | 'verified_legitimate'
  | 'certification_mill'
  | 'known_scam'
  | 'caution';

export interface KnownEntity {
  id: string;
  companyName: string;
  // Domains/aliases this entity is known by — matched case-insensitively
  // against the analyzed URL's domain and extracted company name.
  domains: string[];
  aliases: string[];
  verdict: EntityVerdict;
  category: 'internship_provider' | 'certification_body' | 'training_institute' | 'other';
  summary: string; // short curator note, e.g. "No NSDC/UGC accreditation found; certificate has no recognized value"
  sources: string[]; // URLs/citations backing the verdict, if any
  addedAt: string;
  updatedAt: string;
}

export interface EntityReview {
  id: string;
  entityId: string;
  // Reviewer is shown as a private/anonymized handle, never a real name or
  // contact detail — see lib/utils/reviewer-handle.ts for how this is derived.
  reviewerHandle: string;
  rating: 1 | 2 | 3 | 4 | 5;
  reviewText: string;
  wasStipendReceived: boolean | null;
  receivedValidCertificate: boolean | null;
  createdAt: string;
  upvotes: number;
}

export interface KnownEntityLookupResult {
  entity: KnownEntity;
  reviews: EntityReview[];
  averageRating: number | null;
}
