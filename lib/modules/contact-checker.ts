// ============================================================
// Module 4: Contact Authenticity Checker
// Purpose: Evaluate company contact information
// ============================================================

import { ContactInfo } from '@/types';

const GENERIC_PROVIDERS = [
  'gmail.com',
  'yahoo.com',
  'yahoo.in',
  'hotmail.com',
  'outlook.com',
  'rediffmail.com',
  'ymail.com',
  'aol.com',
  'protonmail.com',
  'icloud.com',
];

const SUSPICIOUS_EMAIL_PATTERNS = [
  /internship[s]?company/i,
  /hr\.jobs/i,
  /recruit\d+/i,
  /hiring\d+/i,
  /freejobalert/i,
  /naukri\d+/i,
];

export function checkContactAuthenticity(
  emails: string[],
  domain: string,
  html: string
): ContactInfo {
  const allEmails = [
    ...emails,
    ...extractEmailsFromHtml(html),
  ].map((e) => e.toLowerCase());

  const uniqueEmails = [...new Set(allEmails)].filter(
    (e) => !isPlaceholderEmail(e)
  );

  const corporateEmails = uniqueEmails.filter(
    (e) =>
      !isGenericEmail(e) &&
      !SUSPICIOUS_EMAIL_PATTERNS.some((p) => p.test(e))
  );

  const genericEmails = uniqueEmails.filter(isGenericEmail);

  const hasContactPage = checkHasContactPage(html);
  const hasPhysicalAddress = checkHasPhysicalAddress(html);

  const flags: string[] = [];
  let score = 50;

  // Scoring logic
  if (corporateEmails.length > 0) {
    score += 30;
    // Bonus if email matches domain
    const domainMatch = corporateEmails.some((e) =>
      e.endsWith(`@${domain.replace(/^www\./, '')}`)
    );
    if (domainMatch) score += 15;
  }

  if (genericEmails.length > 0) {
    score -= 20;
    flags.push(
      `Generic email detected: ${genericEmails[0]} (unprofessional for a company)`
    );
  }

  if (genericEmails.some((e) => SUSPICIOUS_EMAIL_PATTERNS.some((p) => p.test(e)))) {
    score -= 15;
    flags.push('Email matches known scam patterns');
  }

  if (hasContactPage) {
    score += 10;
  } else {
    flags.push('No dedicated contact page found');
    score -= 5;
  }

  if (hasPhysicalAddress) {
    score += 15;
  } else {
    flags.push('No physical address found on website');
    score -= 10;
  }

  if (uniqueEmails.length === 0) {
    flags.push('No contact email found on website');
    score -= 20;
  }

  score = Math.max(0, Math.min(100, score));

  return {
    emails: uniqueEmails,
    corporateEmails,
    genericEmails,
    hasContactPage,
    hasPhysicalAddress,
    trustScore: score,
    flags,
  };
}

// ── Helpers ──────────────────────────────────────────────────

function isGenericEmail(email: string): boolean {
  const domain = email.split('@')[1] ?? '';
  return GENERIC_PROVIDERS.includes(domain);
}

function isPlaceholderEmail(email: string): boolean {
  return /^(you|your[-_]?name|example|user|test|john\.?doe|jane\.?doe|name|email|sample|placeholder|someone|info)@(domain|example|yourcompany|company|email|test|sample)\.(com|org|net)$/i.test(
    email
  );
}

function extractEmailsFromHtml(html: string): string[] {
  const regex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  return html.match(regex) ?? [];
}

function checkHasContactPage(html: string): boolean {
  return /href=["'][^"']*contact[^"']*["']/i.test(html);
}

function checkHasPhysicalAddress(html: string): boolean {
  const patterns = [
    /\d+[,\s]+[A-Z][a-z]+\s+(?:Street|St\.?|Road|Rd\.?|Avenue|Ave\.?|Lane|Ln\.?|Nagar|Colony|Block|Sector)/i,
    /(?:Mumbai|Delhi|Bangalore|Bengaluru|Chennai|Hyderabad|Pune|Kolkata|Noida|Gurugram|Gurgaon|Ahmedabad)/i,
    /PIN\s*[-:]?\s*\d{6}/i,
    /\b[1-9]\d{5}\b/,
  ];
  return patterns.some((p) => p.test(html));
}
