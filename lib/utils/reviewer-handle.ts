// ============================================================
// Anonymized reviewer handle generation
// ============================================================
// Reviews are submitted without any name, email, or contact info — we
// deliberately don't collect identity for this feature, since exposing
// student identities alongside negative reviews of companies they may
// still be dealing with (or fear retaliation from) is a real harm vector.
// Instead, each review gets a stable-looking but non-identifying handle
// like "Verified Student #4f2a", generated server-side at submission time.

const ADJECTIVES = [
  'Cautious', 'Curious', 'Diligent', 'Hopeful', 'Skeptical', 'Anxious',
  'Practical', 'Observant', 'Patient', 'Determined', 'Thoughtful', 'Wary',
];

export function generateReviewerHandle(): string {
  const adjective = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const suffix = crypto.randomUUID().slice(0, 4);
  return `${adjective} Student #${suffix}`;
}
