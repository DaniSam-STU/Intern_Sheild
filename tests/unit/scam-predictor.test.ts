// ============================================================
// Tests: Module 14 – Scam Prediction Model
// ============================================================
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { predictScamLikelihood } from '../../lib/modules/scam-predictor';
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

describe('predictScamLikelihood', () => {
  test('strong positive signals across the board predict "safe" with confidence', () => {
    const result = predictScamLikelihood({
      website: cleanWebsite(),
      domain: oldDomain(),
      ssl: validSSL(),
      contact: corporateContact(),
      keywords: noKeywords(),
      pagesScannedCount: 3,
      knownEntity: null,
    });
    assert.equal(result.label, 'safe');
    assert.ok(result.confidence > 0);
  });

  test('a new domain, generic email, and fee keywords predict "likely_scam"', () => {
    const result = predictScamLikelihood({
      website: cleanWebsite({ contactEmail: 'internshipscompany@gmail.com' }),
      domain: newDomain(),
      ssl: noSSL(),
      contact: genericContact(),
      keywords: scamKeywords(),
      pagesScannedCount: 2,
      knownEntity: null,
    });
    assert.equal(result.label, 'likely_scam');
  });

  // Regression test: absence of fee keywords when the scan couldn't read
  // any content at all must not be treated as positive evidence of safety.
  test('zero page coverage cannot produce a "safe" label, and confidence is capped', () => {
    const result = predictScamLikelihood({
      website: cleanWebsite({ statusCode: 403 }),
      domain: oldDomain(),
      ssl: validSSL(),
      contact: corporateContact(),
      keywords: noKeywords(),
      pagesScannedCount: 0,
      knownEntity: null,
    });
    assert.notEqual(result.label, 'safe');
    assert.ok(result.confidence <= 40, `expected confidence <= 40, got ${result.confidence}`);
  });

  test('a known_scam curated entity forces "likely_scam" with high confidence regardless of live signals', () => {
    const knownEntity: KnownEntityLookupResult = {
      entity: {
        id: 'fake-co',
        companyName: 'Fake Co',
        domains: ['fakeco.example'],
        aliases: [],
        verdict: 'known_scam',
        category: 'internship_provider',
        summary: 'Confirmed scam.',
        sources: ['https://example.com/news'],
        addedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      reviews: [],
      averageRating: null,
    };
    const result = predictScamLikelihood({
      website: cleanWebsite(),
      domain: oldDomain(),
      ssl: validSSL(),
      contact: corporateContact(),
      keywords: noKeywords(),
      pagesScannedCount: 3,
      knownEntity,
    });
    assert.equal(result.label, 'likely_scam');
    assert.ok(result.confidence >= 90);
  });

  test('placement-guarantee language is surfaced as a feature contribution pointing toward scam', () => {
    const result = predictScamLikelihood({
      website: cleanWebsite(),
      domain: oldDomain(),
      ssl: validSSL(),
      contact: corporateContact(),
      keywords: scamKeywords({
        foundKeywords: [
          { keyword: '100% Placement', category: 'placement_guarantee', severity: 'high', occurrences: 1, weight: 25 },
        ],
      }),
      pagesScannedCount: 2,
      knownEntity: null,
    });
    const placementFeature = result.featureContributions.find(
      (f) => f.feature === 'Placement Guarantee Claims'
    );
    assert.ok(placementFeature);
    assert.equal(placementFeature?.pointsToward, 'scam');
  });

  test('confidence is always within [0, 100]', () => {
    const result = predictScamLikelihood({
      website: cleanWebsite({ isAccessible: false, statusCode: null }),
      domain: newDomain({ ageInDays: 1 }),
      ssl: noSSL(),
      contact: genericContact(),
      keywords: scamKeywords({ riskScore: 100 }),
      pagesScannedCount: 0,
      knownEntity: null,
    });
    assert.ok(result.confidence >= 0 && result.confidence <= 100);
  });
});
