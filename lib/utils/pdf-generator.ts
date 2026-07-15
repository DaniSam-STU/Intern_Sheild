// ============================================================
// Module 13: PDF Report Generator
// Purpose: Generate a downloadable PDF report of the analysis
// Runs client-side in the deployed Vercel app via jsPDF
// ============================================================

import { AnalysisResult } from '@/types';

export async function generatePDF(result: AnalysisResult) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 50;

  const NAVY = [13, 27, 42] as const;
  const TEAL = [0, 201, 167] as const;
  const RED = [230, 57, 70] as const;
  const SLATE = [100, 116, 139] as const;
  const GREEN = [45, 198, 83] as const;

  function checkPageBreak(needed: number) {
    if (y + needed > 780) {
      doc.addPage();
      y = 50;
    }
  }

  function heading(text: string, size = 16, color: readonly [number, number, number] = NAVY) {
    checkPageBreak(30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    doc.text(text, margin, y);
    y += size * 0.9;
  }

  function body(text: string, size = 10, color: readonly [number, number, number] = [30, 41, 59]) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, pageWidth - margin * 2);
    lines.forEach((line: string) => {
      checkPageBreak(size * 1.4);
      doc.text(line, margin, y);
      y += size * 1.4;
    });
  }

  function row(label: string, value: string) {
    checkPageBreak(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...SLATE);
    doc.text(label, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    doc.text(value || 'N/A', margin + 150, y);
    y += 15;
  }

  function divider() {
    checkPageBreak(15);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;
  }

  function bulletList(items: string[], color: readonly [number, number, number]) {
    items.forEach((item) => {
      checkPageBreak(16);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...color);
      const lines = doc.splitTextToSize(`•  ${item}`, pageWidth - margin * 2 - 10);
      lines.forEach((l: string) => {
        checkPageBreak(13);
        doc.text(l, margin + 4, y);
        y += 13;
      });
    });
  }

  // ── HEADER ──────────────────────────────────────────────
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 70, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...TEAL);
  doc.text('InternShield', margin, 35);
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text('Company Trust & Internship Verification Report', margin, 52);
  doc.setFontSize(8);
  doc.setTextColor(200, 200, 200);
  doc.text(new Date(result.analyzedAt).toLocaleString('en-IN'), pageWidth - margin - 120, 52);

  y = 95;

  // ── KNOWN-ENTITY BANNER (curated knowledge base match) ──
  if (result.knownEntity) {
    const ke = result.knownEntity;
    const keColor: readonly [number, number, number] =
      ke.entity.verdict === 'verified_legitimate' ? GREEN :
      ke.entity.verdict === 'caution' ? [244, 162, 97] : RED;
    const keLabel =
      ke.entity.verdict === 'verified_legitimate' ? 'VERIFIED LEGITIMATE (Curated List)' :
      ke.entity.verdict === 'certification_mill' ? 'KNOWN CERTIFICATION MILL (Curated List)' :
      ke.entity.verdict === 'known_scam' ? 'KNOWN SCAM (Curated List)' :
      'FLAGGED FOR CAUTION (Curated List)';

    doc.setDrawColor(...keColor);
    doc.setLineWidth(1.5);
    const keBoxHeight = ke.averageRating !== null ? 56 : 44;
    doc.roundedRect(margin, y, pageWidth - margin * 2, keBoxHeight, 6, 6, 'S');
    doc.setLineWidth(0.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...keColor);
    doc.text(keLabel, margin + 12, y + 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    const summaryLines = doc.splitTextToSize(ke.entity.summary, pageWidth - margin * 2 - 24);
    doc.text(summaryLines, margin + 12, y + 28);

    if (ke.averageRating !== null) {
      doc.setFontSize(8.5);
      doc.setTextColor(...SLATE);
      doc.text(
        `Community rating: ${ke.averageRating}/5 from ${ke.reviews.length} review(s)`,
        margin + 12,
        y + 28 + summaryLines.length * 11 + 8
      );
    }

    y += keBoxHeight + 16;
  }

  // ── TRUST SCORE BANNER ─────────────────────────────────
  const ts = result.trustScore;
  const scoreColor: readonly [number, number, number] =
    ts.riskLevel === 'safe' ? GREEN :
    ts.riskLevel === 'low_risk' ? [244, 162, 97] :
    ts.riskLevel === 'suspicious' ? [249, 115, 22] : RED;

  doc.setFillColor(...scoreColor, );
  doc.setDrawColor(...scoreColor);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 60, 6, 6, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(...scoreColor);
  doc.text(`${ts.overall}/100`, margin + 16, y + 38);

  doc.setFontSize(13);
  doc.setTextColor(30, 41, 59);
  doc.text(ts.label.toUpperCase(), margin + 110, y + 25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...SLATE);
  const recLines = doc.splitTextToSize(ts.recommendation, pageWidth - margin * 2 - 130);
  doc.text(recLines, margin + 110, y + 40);

  y += 80;

  // ── COMPANY INFO ───────────────────────────────────────
  heading('Company Information');
  divider();
  row('Website URL', result.url);
  row('Domain', result.website.domain);
  row('Company Name', result.website.companyName ?? 'Not detected');
  row('Status',
    !result.website.isAccessible || result.website.statusCode === null
      ? 'Inaccessible'
      : result.website.statusCode < 400
      ? `Active (HTTP ${result.website.statusCode})`
      : `Blocked automated scan (HTTP ${result.website.statusCode}) - verify manually`
  );
  y += 8;

  // ── MODULE BREAKDOWN ────────────────────────────────────
  heading('Trust Score Breakdown');
  divider();
  Object.entries(ts.breakdown).forEach(([key, val]) => {
    const label =
      key === 'offerLetter' ? 'Offer Letter' :
      key === 'ssl' ? 'SSL' :
      key.charAt(0).toUpperCase() + key.slice(1);
    row(label, `${val} / 100`);
  });
  y += 8;

  // ── WEBSITE ANALYSIS ────────────────────────────────────
  heading('Module 1: Website Analysis');
  divider();
  row('HTTPS Enabled', result.website.httpsEnabled ? 'Yes' : 'No');
  row('Contact Email', result.website.contactEmail ?? 'Not found');
  row('Contact Page', result.website.hasContactPage ? 'Found' : 'Missing');
  row('Physical Address', result.website.hasPhysicalAddress ? 'Found' : 'Not listed');
  row('Response Time', `${result.website.responseTime}ms`);
  y += 8;

  // ── DOMAIN INTELLIGENCE ─────────────────────────────────
  heading('Module 2: Domain Intelligence');
  divider();
  row('Domain Age', result.domain.ageInDays !== null ? `${result.domain.ageInDays} days` : 'Unknown');
  row('Registered On', formatDate(result.domain.registrationDate));
  row('Expires On', formatDate(result.domain.expiryDate));
  row('Registrar', result.domain.registrar ?? 'Unknown');
  row('Risk Level', result.domain.riskLevel.replace('_', ' ').toUpperCase());
  if (result.domain.riskReasons.length) {
    y += 4;
    bulletList(result.domain.riskReasons, [180, 83, 9]);
  }
  y += 8;

  // ── SSL ──────────────────────────────────────────────────
  heading('Module 3: SSL Security Verification');
  divider();
  row('SSL Present', result.ssl.hasSSL ? 'Yes' : 'No');
  row('Valid', result.ssl.isValid ? 'Yes' : 'No');
  row('Issuer', result.ssl.issuer ?? 'Unknown');
  row('Expiry Date', formatDate(result.ssl.expiryDate));
  y += 8;

  // ── CONTACT ──────────────────────────────────────────────
  heading('Module 4: Contact Authenticity');
  divider();
  row('Corporate Emails', result.contact.corporateEmails.join(', ') || 'None');
  row('Generic Emails', result.contact.genericEmails.join(', ') || 'None');
  row('Trust Score', `${result.contact.trustScore}/100`);
  if (result.contact.flags.length) {
    y += 4;
    bulletList(result.contact.flags, [180, 83, 9]);
  }
  y += 8;

  // ── KEYWORDS ─────────────────────────────────────────────
  heading('Module 7: Scam Keyword Detection');
  divider();
  row('Pages Scanned', result.pagesScanned.length > 0 ? String(result.pagesScanned.length) : '0 (site blocked scan)');
  y += 4;
  if (result.pagesScanned.length === 0) {
    body(
      'The website could not be read, so no content was checked for scam language. ' +
      'This is NOT evidence the site is safe — verify manually.',
      9.5,
      [180, 83, 9]
    );
  } else if (result.keywords.foundKeywords.length === 0) {
    body('No scam keywords detected on the page(s) scanned.', 9.5, GREEN);
  } else {
    row('Keyword Risk Score', `${result.keywords.riskScore}/100`);
    y += 4;
    bulletList(
      result.keywords.foundKeywords.map(
        (k) => `${k.keyword} (${k.severity} severity, found ${k.occurrences}x)`
      ),
      RED
    );
  }
  y += 8;

  // ── OFFER LETTER ─────────────────────────────────────────
  if (result.offerLetter) {
    heading('Module 6: Offer Letter Analysis');
    divider();
    row('Offer Letter Score', `${result.offerLetter.score}/100`);
    row('Fee Requested', result.offerLetter.hasFeeRequest ? 'YES – Red Flag' : 'No');
    if (result.offerLetter.detectedIssues.length) {
      y += 4;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...RED);
      checkPageBreak(14);
      doc.text('Issues Detected:', margin, y);
      y += 14;
      bulletList(result.offerLetter.detectedIssues, RED);
    }
    y += 8;
  }

  // ── RISK FACTORS ─────────────────────────────────────────
  heading('Module 9: Decision Engine – Risk Factors');
  divider();
  if (ts.riskFactors.length === 0) {
    body('No significant risk factors identified.', 9.5, GREEN);
  } else {
    bulletList(ts.riskFactors.map((rf) => `${rf.factor} — ${rf.detail}`), RED);
  }
  y += 8;

  heading('Trust Signals');
  divider();
  if (ts.positiveFactors.length === 0) {
    body('No trust signals identified.', 9.5, SLATE);
  } else {
    bulletList(ts.positiveFactors, GREEN);
  }
  y += 8;

  // ── SCAM PREDICTION (Phase 6, Optional) ──────────────────
  const pred = result.prediction;
  const predColor: readonly [number, number, number] =
    pred.label === 'safe' ? GREEN : pred.label === 'suspicious' ? [244, 162, 97] : RED;
  heading('Module 14: Scam Prediction Model (Experimental)');
  divider();
  row('Prediction', pred.label.replace('_', ' ').toUpperCase());
  row('Confidence', `${pred.confidence}%`);
  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...predColor);
  checkPageBreak(12);
  y += 2;
  bulletList(
    pred.featureContributions.map(
      (fc) => `${fc.feature}: ${fc.value} (points toward ${fc.pointsToward})`
    ),
    SLATE
  );
  y += 4;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE);
  const noteLines = doc.splitTextToSize(pred.modelNote, pageWidth - margin * 2);
  noteLines.forEach((l: string) => { checkPageBreak(11); doc.text(l, margin, y); y += 11; });

  // ── FOOTER on every page ────────────────────────────────
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(
      `InternShield Trust Report  |  Page ${i} of ${pageCount}  |  Generated for informational purposes only`,
      margin,
      820
    );
  }

  const filename = `InternShield_Report_${result.website.domain.replace(/\./g, '_')}.pdf`;
  doc.save(filename);
}

function formatDate(d: string | null): string {
  if (!d) return 'N/A';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
