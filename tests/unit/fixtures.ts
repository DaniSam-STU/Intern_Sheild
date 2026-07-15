// ============================================================
// Shared test fixtures — baseline "clean" module outputs that
// individual tests can override fields on.
// ============================================================
import {
  WebsiteInfo,
  DomainIntelligence,
  SSLInfo,
  ContactInfo,
  KeywordAnalysis,
} from '../../types';

export function cleanWebsite(overrides: Partial<WebsiteInfo> = {}): WebsiteInfo {
  return {
    url: 'https://example.com',
    domain: 'example.com',
    isAccessible: true,
    httpsEnabled: true,
    companyName: 'Example Corp',
    contactEmail: 'hr@example.com',
    contactPhone: '+91 9876543210',
    hasContactPage: true,
    hasPhysicalAddress: true,
    responseTime: 500,
    statusCode: 200,
    ...overrides,
  };
}

export function oldDomain(overrides: Partial<DomainIntelligence> = {}): DomainIntelligence {
  return {
    domain: 'example.com',
    registrationDate: '2015-01-01T00:00:00.000Z',
    expiryDate: '2030-01-01T00:00:00.000Z',
    ageInDays: 4000,
    registrar: 'Example Registrar Inc.',
    domainLifetimeDays: 5000,
    riskLevel: 'safe',
    riskReasons: [],
    ...overrides,
  };
}

export function newDomain(overrides: Partial<DomainIntelligence> = {}): DomainIntelligence {
  return {
    domain: 'example.com',
    registrationDate: new Date().toISOString(),
    expiryDate: new Date(Date.now() + 90 * 86400000).toISOString(),
    ageInDays: 10,
    registrar: 'Cheap Registrar LLC',
    domainLifetimeDays: 90,
    riskLevel: 'high_risk',
    riskReasons: ['Domain is only 10 days old – very new'],
    ...overrides,
  };
}

export function validSSL(overrides: Partial<SSLInfo> = {}): SSLInfo {
  return {
    hasSSL: true,
    isValid: true,
    expiryDate: '2027-03-12T00:00:00.000Z',
    issuer: "Let's Encrypt",
    daysUntilExpiry: 200,
    riskLevel: 'safe',
    ...overrides,
  };
}

export function noSSL(overrides: Partial<SSLInfo> = {}): SSLInfo {
  return {
    hasSSL: false,
    isValid: false,
    expiryDate: null,
    issuer: null,
    daysUntilExpiry: null,
    riskLevel: 'high_risk',
    error: 'Site uses HTTP – no SSL/TLS encryption',
    ...overrides,
  };
}

export function corporateContact(overrides: Partial<ContactInfo> = {}): ContactInfo {
  return {
    emails: ['hr@example.com'],
    corporateEmails: ['hr@example.com'],
    genericEmails: [],
    hasContactPage: true,
    hasPhysicalAddress: true,
    trustScore: 90,
    flags: [],
    ...overrides,
  };
}

export function genericContact(overrides: Partial<ContactInfo> = {}): ContactInfo {
  return {
    emails: ['internshipscompany@gmail.com'],
    corporateEmails: [],
    genericEmails: ['internshipscompany@gmail.com'],
    hasContactPage: false,
    hasPhysicalAddress: false,
    trustScore: 15,
    flags: ['Generic email detected: internshipscompany@gmail.com (unprofessional for a company)'],
    ...overrides,
  };
}

export function noKeywords(overrides: Partial<KeywordAnalysis> = {}): KeywordAnalysis {
  return {
    foundKeywords: [],
    riskScore: 0,
    riskLevel: 'safe',
    categoryCounts: {},
    ...overrides,
  };
}

export function scamKeywords(overrides: Partial<KeywordAnalysis> = {}): KeywordAnalysis {
  return {
    foundKeywords: [
      { keyword: 'Registration Fee', category: 'fee_related', severity: 'high', occurrences: 1, weight: 30 },
      { keyword: '100% Placement', category: 'placement_guarantee', severity: 'high', occurrences: 1, weight: 25 },
    ],
    riskScore: 55,
    riskLevel: 'suspicious',
    categoryCounts: { fee_related: 1, placement_guarantee: 1 },
    ...overrides,
  };
}
