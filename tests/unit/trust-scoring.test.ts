// ============================================================
// Tests: Module 8 + 9 – Risk Assessment Engine & Decision Engine
// ============================================================
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { calculateTrustScore } from '../../lib/modules/trust-scoring';
import {
  cleanWebsite,
  oldDomain,
  newDomain,
  validSSL,
  noSSL,
  corporateContact,
  genericContact,
  noKeywords,
  scamKeywords,
} from './fixtures';
import { KnownEntityLookupResult } from '../../types';

describe('calculateTrustScore', () => {
  test('a clean, well-established site with full page coverage scores Safe/Low-Risk', () => {
    const result = calculateTrustScore({
      website: cleanWebsite(),
      domain: oldDomain(),
      ssl: validSSL(),
      contact: corporateContact(),
      keywords: noKeywords(),
      pagesScannedCount: 3,
      knownEntity: null,
    });
    assert.ok(result.overall >= 60, `expected overall >= 60, got ${result.overall}`);
    assert.ok(['safe', 'low_risk'].includes(result.riskLevel));
  });

  test('a brand-new domain with generic email and scam keywords scores High Risk', () => {
    const result = calculateTrustScore({
      website: cleanWebsite({ contactEmail: 'internshipscompany@gmail.com' }),
      domain: newDomain(),
      ssl: noSSL(),
      contact: genericContact(),
      keywords: scamKeywords(),
      pagesScannedCount: 2,
      knownEntity: null,
    });
    assert.ok(result.overall < 40, `expected overall < 40, got ${result.overall}`);
    assert.equal(result.riskLevel, 'high_risk');
    assert.ok(['likely_scam', 'scam'].includes(result.verdict));
  });

  // Regression test for the "false safe" bug described in project notes:
  // a site that blocked our scanner entirely (0 pages read) must never be
  // labeled Safe/Verified, no matter how clean the other signals look —
  // "no keywords found" only means something if content was actually read.
  test('zero page coverage caps the verdict below Safe/Verified even with otherwise clean signals', () => {
    const result = calculateTrustScore({
      website: cleanWebsite({ statusCode: 403, isAccessible: true }),
      domain: oldDomain(),
      ssl: validSSL(),
      contact: corporateContact(),
      keywords: noKeywords(),
      pagesScannedCount: 0,
      knownEntity: null,
    });
    assert.notEqual(result.riskLevel, 'safe');
    assert.notEqual(result.verdict, 'verified');
    assert.notEqual(result.verdict, 'likely_safe');
    assert.ok(
      result.riskFactors.some((f) => f.factor === 'Unable to Verify Content'),
      'expected an explicit "Unable to Verify Content" risk factor'
    );
  });

  test('a known_scam curated entity caps the score at 10 and forces a "scam" verdict', () => {
    const knownEntity: KnownEntityLookupResult = {
      entity: {
        id: 'fake-co',
        companyName: 'Fake Co',
        domains: ['fakeco.example'],
        aliases: [],
        verdict: 'known_scam',
        category: 'internship_provider',
        summary: 'Confirmed scam per multiple student reports and news coverage.',
        sources: ['https://example.com/news'],
        addedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      reviews: [],
      averageRating: null,
    };

    // Even with clean live signals, the curated verdict must win.
    const result = calculateTrustScore({
      website: cleanWebsite(),
      domain: oldDomain(),
      ssl: validSSL(),
      contact: corporateContact(),
      keywords: noKeywords(),
      pagesScannedCount: 3,
      knownEntity,
    });
    assert.ok(result.overall <= 10);
    assert.equal(result.verdict, 'scam');
    assert.equal(result.riskLevel, 'high_risk');
  });

  test('a verified_legitimate curated entity raises the score to a floor of 75 without forcing "verified"', () => {
    const knownEntity: KnownEntityLookupResult = {
      entity: {
        id: 'good-co',
        companyName: 'Good Co',
        domains: ['goodco.example'],
        aliases: [],
        verdict: 'verified_legitimate',
        category: 'internship_provider',
        summary: 'UGC-recognized institute with a long track record.',
        sources: ['https://example.com/accreditation'],
        addedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      reviews: [],
      averageRating: null,
    };

    // Deliberately weak live signals (new-ish domain, no SSL detail) — the
    // floor should still lift the score to >= 75 without needing to force
    // the "verified" label if live signals alone wouldn't support it.
    const result = calculateTrustScore({
      website: cleanWebsite(),
      domain: newDomain({ ageInDays: 200, riskLevel: 'low_risk' }),
      ssl: validSSL(),
      contact: corporateContact(),
      keywords: noKeywords(),
      pagesScannedCount: 2,
      knownEntity,
    });
    assert.ok(result.overall >= 75, `expected overall >= 75, got ${result.overall}`);
  });

  test('overall score is always within [0, 100]', () => {
    const worst = calculateTrustScore({
      website: cleanWebsite({ isAccessible: false, statusCode: null, httpsEnabled: false }),
      domain: newDomain({ ageInDays: 1 }),
      ssl: noSSL(),
      contact: genericContact({ trustScore: 0 }),
      keywords: scamKeywords({ riskScore: 100 }),
      pagesScannedCount: 0,
      knownEntity: null,
    });
    assert.ok(worst.overall >= 0 && worst.overall <= 100);
  });
});
