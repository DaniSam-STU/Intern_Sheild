// ============================================================
// Tests: Module 5/7 – Scam Keyword Detection Engine
// ============================================================
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeKeywords } from '../../lib/modules/keyword-detector';

describe('analyzeKeywords', () => {
  test('clean text with no scam language returns safe / zero score', () => {
    const result = analyzeKeywords(
      'We are a software company offering a 3-month internship to final-year students. No fees required.'
    );
    assert.equal(result.foundKeywords.length, 0);
    assert.equal(result.riskScore, 0);
    assert.equal(result.riskLevel, 'safe');
  });

  test('detects the canonical "pay to confirm" fee-demand phrase', () => {
    const result = analyzeKeywords('Pay ₹999 to confirm internship and secure your seat.');
    const names = result.foundKeywords.map((k) => k.keyword);
    assert.ok(names.includes('Pay to Confirm') || names.includes('Pay Amount Request'));
    assert.ok(result.riskScore > 0);
  });

  test('detects registration fee and training fee as high severity', () => {
    const result = analyzeKeywords('A registration fee and training fee are both required before joining.');
    const highSeverity = result.foundKeywords.filter((k) => k.severity === 'high');
    assert.ok(highSeverity.some((k) => k.keyword === 'Registration Fee'));
    assert.ok(highSeverity.some((k) => k.keyword === 'Training Fee'));
  });

  test('100% placement and guaranteed job trip placement_guarantee category', () => {
    const result = analyzeKeywords('We offer 100% placement and a guaranteed job after the internship.');
    const categories = result.foundKeywords.map((k) => k.category);
    assert.ok(categories.includes('placement_guarantee'));
  });

  test('occurrence counting is capped at 3x weight per keyword (repeated spam does not scale unbounded)', () => {
    const spammed = analyzeKeywords('registration fee registration fee registration fee registration fee registration fee');
    const single = analyzeKeywords('registration fee');
    // 5 repeats should score the same as 3 repeats (capped), not 5x
    assert.equal(spammed.riskScore, single.riskScore * 3);
  });

  test('risk score is capped at 100 even with many severe hits', () => {
    const text = [
      'registration fee', 'training fee', 'processing fee', 'security deposit',
      'pay rs 5000 to confirm', '₹500 to confirm', 'advance payment',
      '100% placement', 'guaranteed job', 'job guarantee',
    ].join('. ');
    const result = analyzeKeywords(text);
    assert.ok(result.riskScore <= 100);
  });

  test('high risk level triggers at score >= 60', () => {
    const result = analyzeKeywords('registration fee training fee processing fee security deposit');
    assert.ok(result.riskScore >= 60);
    assert.equal(result.riskLevel, 'high_risk');
  });
});
