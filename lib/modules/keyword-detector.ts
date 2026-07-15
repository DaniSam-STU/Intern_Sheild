// ============================================================
// Module 7: Scam Keyword Detection Engine
// Purpose: Detect common scam patterns in text
// ============================================================

import { KeywordAnalysis, ScamKeyword, KeywordCategory, RiskLevel } from '@/types';

interface KeywordDef {
  pattern: RegExp;
  category: KeywordCategory;
  severity: 'low' | 'medium' | 'high';
  weight: number;
  displayName: string;
}

const SCAM_KEYWORDS: KeywordDef[] = [
  // Fee-related (highest risk)
  { pattern: /registration\s*fee/gi, category: 'fee_related', severity: 'high', weight: 30, displayName: 'Registration Fee' },
  { pattern: /training\s*fee/gi, category: 'fee_related', severity: 'high', weight: 30, displayName: 'Training Fee' },
  { pattern: /processing\s*fee/gi, category: 'fee_related', severity: 'high', weight: 25, displayName: 'Processing Fee' },
  { pattern: /certificate\s*fee/gi, category: 'certificate_scam', severity: 'high', weight: 25, displayName: 'Certificate Fee' },
  { pattern: /security\s*deposit/gi, category: 'fee_related', severity: 'high', weight: 25, displayName: 'Security Deposit' },
  { pattern: /refundable\s*deposit/gi, category: 'fee_related', severity: 'medium', weight: 20, displayName: 'Refundable Deposit' },
  { pattern: /pay\s+(?:rs|₹|inr)\.?\s*\d+/gi, category: 'advance_payment', severity: 'high', weight: 35, displayName: 'Pay Amount Request' },
  { pattern: /₹\s*\d+\s*(?:to confirm|to register|to enroll|to apply)/gi, category: 'advance_payment', severity: 'high', weight: 35, displayName: 'Pay to Confirm' },
  { pattern: /advance\s*payment/gi, category: 'advance_payment', severity: 'high', weight: 28, displayName: 'Advance Payment' },
  { pattern: /kit\s*(?:charges?|fee)/gi, category: 'fee_related', severity: 'medium', weight: 20, displayName: 'Kit Charges' },
  // Softer-sounding synonyms for the same fee-before-access pattern — scammers
  // often avoid the word "fee" entirely in favor of more official-sounding
  // terms like "enrollment"/"enrolment" or course/program "charges".
  { pattern: /enroll?ment\s*(?:fee|charges?|amount|payment)/gi, category: 'fee_related', severity: 'high', weight: 30, displayName: 'Enrollment Fee' },
  { pattern: /(?:course|program(?:me)?|internship)\s*(?:fee|charges?)/gi, category: 'fee_related', severity: 'high', weight: 28, displayName: 'Program/Course Fee' },
  { pattern: /onboarding\s*(?:fee|charges?)/gi, category: 'fee_related', severity: 'high', weight: 28, displayName: 'Onboarding Fee' },
  { pattern: /joining\s*(?:fee|charges?|amount)/gi, category: 'fee_related', severity: 'high', weight: 28, displayName: 'Joining Fee' },
  { pattern: /welcome\s*letter/gi, category: 'fee_related', severity: 'medium', weight: 18, displayName: 'Welcome Letter (fee gating)' },
  { pattern: /payment\s*screenshot/gi, category: 'advance_payment', severity: 'high', weight: 30, displayName: 'Payment Screenshot Request' },
  { pattern: /(?:send|share|submit)\s*(?:the\s*)?(?:payment|transaction)\s*(?:proof|screenshot|receipt)/gi, category: 'advance_payment', severity: 'high', weight: 30, displayName: 'Payment Proof Request' },
  { pattern: /scan\s*(?:the\s*)?qr\s*code\s*to\s*pay/gi, category: 'advance_payment', severity: 'high', weight: 30, displayName: 'QR Code Payment' },
  { pattern: /(?:upi|gpay|google\s*pay|phonepe|paytm)\s*(?:id|number|payment)/gi, category: 'advance_payment', severity: 'medium', weight: 20, displayName: 'Personal UPI/Wallet Payment' },
  { pattern: /pay\s*(?:via|through|using)\s*(?:upi|gpay|phonepe|paytm)/gi, category: 'advance_payment', severity: 'high', weight: 28, displayName: 'Pay via Personal Wallet' },
  { pattern: /credentials?\s*(?:will\s*be\s*)?(?:shared|sent|provided)\s*(?:only\s*)?after\s*payment/gi, category: 'advance_payment', severity: 'high', weight: 32, displayName: 'Access Gated Behind Payment' },
  { pattern: /login\s*(?:details|credentials)\s*(?:will\s*be\s*)?(?:shared|sent|provided)\s*(?:after|once)/gi, category: 'advance_payment', severity: 'medium', weight: 20, displayName: 'Credentials Gated on Action' },

  // Off-platform / hard-to-trace communication channels — a very common
  // pattern is moving the actual transaction to WhatsApp/Telegram/personal
  // numbers, away from anything that shows up on the public website.
  { pattern: /whatsapp\s*(?:support\s*team|number|on)?\s*[:\-]?\s*(?:\+?\d[\d\s-]{8,})/gi, category: 'advance_payment', severity: 'medium', weight: 15, displayName: 'WhatsApp Number for Transactions' },
  { pattern: /(?:dedicated\s*)?mentor'?s?\s*whatsapp/gi, category: 'advance_payment', severity: 'low', weight: 10, displayName: 'Off-Platform Mentor Contact' },
  { pattern: /(?:sending\s*this\s*email|this\s*step)\s*is\s*mandatory/gi, category: 'urgency', severity: 'medium', weight: 14, displayName: 'Mandatory Compliance Step' },

  // Placement guarantees
  { pattern: /100\s*%\s*placement/gi, category: 'placement_guarantee', severity: 'high', weight: 25, displayName: '100% Placement' },
  { pattern: /guaranteed\s*(?:job|placement|offer)/gi, category: 'placement_guarantee', severity: 'high', weight: 25, displayName: 'Guaranteed Job' },
  { pattern: /guaranteed\s*stipend/gi, category: 'placement_guarantee', severity: 'medium', weight: 15, displayName: 'Guaranteed Stipend' },
  { pattern: /job\s*guarantee/gi, category: 'placement_guarantee', severity: 'high', weight: 25, displayName: 'Job Guarantee' },
  { pattern: /assured\s*(?:internship|placement|job|offer)/gi, category: 'placement_guarantee', severity: 'high', weight: 22, displayName: 'Assured Placement' },

  // Certificate scams
  { pattern: /paid\s*certificate/gi, category: 'certificate_scam', severity: 'medium', weight: 20, displayName: 'Paid Certificate' },
  { pattern: /iso\s*certified\s*certificate/gi, category: 'certificate_scam', severity: 'medium', weight: 15, displayName: 'ISO Certified Certificate' },
  { pattern: /government\s*(?:recognised|recognized)\s*certificate/gi, category: 'certificate_scam', severity: 'medium', weight: 15, displayName: 'Govt. Recognised Cert.' },
  { pattern: /world\s*recognised\s*certificate/gi, category: 'certificate_scam', severity: 'high', weight: 20, displayName: 'World Recognised Cert.' },

  // Urgency tactics
  { pattern: /limited\s*seats/gi, category: 'urgency', severity: 'low', weight: 8, displayName: 'Limited Seats' },
  { pattern: /hurry\s*up/gi, category: 'urgency', severity: 'low', weight: 8, displayName: 'Hurry Up' },
  { pattern: /last\s*(?:\d+\s*)?(?:seats?|slots?|spots?)/gi, category: 'urgency', severity: 'low', weight: 8, displayName: 'Last Seats' },
  { pattern: /offer\s*valid\s*for\s*(?:24|48|72)\s*hours?/gi, category: 'urgency', severity: 'medium', weight: 12, displayName: 'Time-Limited Offer' },
  { pattern: /first\s*come\s*first\s*(?:serve|served)/gi, category: 'urgency', severity: 'low', weight: 5, displayName: 'First Come First Served' },
  { pattern: /within\s*24\s*hours?\s*(?:of\s*receiving|to\s*confirm|to\s*secure)/gi, category: 'urgency', severity: 'medium', weight: 14, displayName: '24-Hour Confirmation Pressure' },
];

export function analyzeKeywords(text: string): KeywordAnalysis {
  const found: ScamKeyword[] = [];
  const categoryCounts: Record<string, number> = {};

  for (const kw of SCAM_KEYWORDS) {
    const matches = text.match(kw.pattern);
    if (matches && matches.length > 0) {
      found.push({
        keyword: kw.displayName,
        category: kw.category,
        severity: kw.severity,
        occurrences: matches.length,
        weight: kw.weight,
      });
      categoryCounts[kw.category] = (categoryCounts[kw.category] ?? 0) + matches.length;
    }
  }

  // Calculate risk score (capped at 100)
  const rawScore = found.reduce(
    (sum, kw) => sum + kw.weight * Math.min(kw.occurrences, 3),
    0
  );
  const riskScore = Math.min(100, rawScore);

  const riskLevel: RiskLevel =
    riskScore >= 60
      ? 'high_risk'
      : riskScore >= 35
      ? 'suspicious'
      : riskScore >= 15
      ? 'low_risk'
      : 'safe';

  return { foundKeywords: found, riskScore, riskLevel, categoryCounts };
}
