// ============================================================
// Tests: Module 6 – Offer Letter Analyzer
// ============================================================
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeOfferLetter } from '../../lib/modules/offer-letter-analyzer';

describe('analyzeOfferLetter', () => {
  test('a well-formed, fee-free offer letter scores well above the neutral baseline', () => {
    const text = `
      XYZ Technologies Pvt. Ltd.
      Registered Office: 12 MG Road, Bengaluru, 560001
      CIN: U72900KA2015PTC012345

      Dear Candidate,
      We are pleased to offer you the position of Software Engineering Intern.
      This offer is subject to our standard terms and conditions and confidentiality agreement.
      For any queries, contact hr@xyztechnologies.com or reach us at +91 98765 43210.

      Authorized Signatory
      HR Manager
    `;
    const result = analyzeOfferLetter(text);
    assert.equal(result.hasFeeRequest, false);
    assert.equal(result.hasCompanyDetails, true);
    assert.equal(result.hasOfficialEmail, true);
    assert.ok(result.score > 60, `expected score > 60, got ${result.score}`);
  });

  test('an offer letter demanding a registration fee is flagged and scored down', () => {
    const text = `
      Dear Candidate,
      Congratulations! To confirm your internship, please pay a registration fee of Rs 1500
      to secure your seat. Contact us at internshipteam@gmail.com.
    `;
    const result = analyzeOfferLetter(text);
    assert.equal(result.hasFeeRequest, true);
    assert.ok(
      result.detectedIssues.some((i) => i.toLowerCase().includes('fee')),
      'expected a fee-related issue to be detected'
    );
  });

  test('missing company details, official email, and signature all lower the score vs a complete letter', () => {
    const bare = analyzeOfferLetter('You are selected for the internship. Please join Monday.');
    const complete = analyzeOfferLetter(`
      ABC Pvt Ltd, Registered Office: Mumbai.
      Contact: hr@abccompany.com, +91 9999999999.
      This offer is subject to terms and conditions and confidentiality.
      Authorized Signatory.
    `);
    assert.ok(complete.score > bare.score);
  });

  test('score is always clamped to [0, 100]', () => {
    const veryBad = analyzeOfferLetter(
      'registration fee training fee processing fee security deposit advance payment 100% placement guaranteed job'
    );
    const veryGood = analyzeOfferLetter(`
      XYZ Pvt Ltd, CIN U12345, Registered Office Delhi.
      hr@xyz.com, +91 9876543210. Terms and conditions apply. Confidentiality required.
      Authorized Signatory, HR Manager.
    `);
    assert.ok(veryBad.score >= 0 && veryBad.score <= 100);
    assert.ok(veryGood.score >= 0 && veryGood.score <= 100);
  });
});
