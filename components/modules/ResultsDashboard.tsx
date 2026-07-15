'use client';
import { AnalysisResult, RiskLevel, ScamPrediction } from '@/types';
import TrustScoreRing from '@/components/ui/TrustScoreRing';
import RiskBadge from '@/components/ui/RiskBadge';
import ScoreBar from '@/components/ui/ScoreBar';
import { generatePDF } from '@/lib/utils/pdf-generator';
import SubmitEntityReview from './SubmitEntityReview';

/* ── colour helpers ─────────────────────────────────────────────── */
const RISK_BG: Record<RiskLevel, string> = {
  safe: 'bg-emerald-50 border-emerald-200',
  low_risk: 'bg-yellow-50 border-yellow-200',
  suspicious: 'bg-orange-50 border-orange-200',
  high_risk: 'bg-red-50 border-red-200',
};
const VERDICT_ICON: Record<string, string> = {
  verified: '✅',
  likely_safe: '🟢',
  suspicious: '🟡',
  likely_scam: '🟠',
  scam: '🔴',
};

/* ── small atoms ────────────────────────────────────────────────── */
function InfoRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between items-center py-1.5 border-b border-slate-100 last:border-0">
      <span className="text-xs text-slate-500">{label}</span>
      <span className={`text-xs font-semibold text-slate-700 ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  );
}

const ENTITY_VERDICT_CONFIG: Record<string, { label: string; icon: string; bg: string; text: string }> = {
  verified_legitimate: { label: 'Verified Legitimate', icon: '✅', bg: 'bg-emerald-50 border-emerald-300', text: 'text-emerald-800' },
  certification_mill: { label: 'Known Certification Mill', icon: '🚫', bg: 'bg-red-50 border-red-300', text: 'text-red-800' },
  known_scam: { label: 'Known Scam', icon: '🔴', bg: 'bg-red-50 border-red-300', text: 'text-red-800' },
  caution: { label: 'Flagged for Caution', icon: '⚠️', bg: 'bg-orange-50 border-orange-300', text: 'text-orange-800' },
};

function KnownEntityBanner({ knownEntity }: { knownEntity: NonNullable<AnalysisResult['knownEntity']> }) {
  const { entity, reviews, averageRating } = knownEntity;
  const cfg = ENTITY_VERDICT_CONFIG[entity.verdict];

  return (
    <div className={`rounded-2xl border-2 p-5 mb-4 fade-up ${cfg.bg}`}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-start gap-3">
          <span className="text-2xl">{cfg.icon}</span>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className={`font-bold ${cfg.text}`}>{cfg.label}: {entity.companyName}</h3>
              <span className="text-[10px] uppercase tracking-wide font-bold text-slate-400 bg-white/60 px-2 py-0.5 rounded">
                Curated Knowledge Base
              </span>
            </div>
            <p className={`text-sm mt-1 ${cfg.text}`}>{entity.summary}</p>
            {averageRating !== null && (
              <p className="text-xs mt-2 text-slate-500">
                ⭐ {averageRating}/5 average from {reviews.length} student review{reviews.length !== 1 ? 's' : ''}
              </p>
            )}
            {entity.sources.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {entity.sources.map((src, i) => (
                  <a key={i} href={src} target="_blank" rel="noopener noreferrer"
                     className="text-xs underline text-slate-500 hover:text-slate-700">
                    Source {i + 1}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {reviews.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-semibold text-slate-500">Recent student reviews:</p>
          {reviews.slice(0, 3).map((r) => (
            <div key={r.id} className="bg-white/70 rounded-lg p-3 text-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-slate-600">{r.reviewerHandle}</span>
                <span className="text-amber-500">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
              </div>
              <p className="text-slate-600">{r.reviewText}</p>
              {(r.wasStipendReceived !== null || r.receivedValidCertificate !== null) && (
                <div className="flex gap-3 mt-1.5 text-[11px] text-slate-400">
                  {r.wasStipendReceived !== null && (
                    <span>{r.wasStipendReceived ? '✓ Stipend received' : '✗ Stipend not received'}</span>
                  )}
                  {r.receivedValidCertificate !== null && (
                    <span>{r.receivedValidCertificate ? '✓ Valid certificate' : '✗ Certificate had no real value'}</span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <SubmitEntityReview entity={entity} />
    </div>
  );
}

function SectionCard({ title, icon, badge, delay = 0, children }: {
  title: string; icon: string; badge?: React.ReactNode; delay?: number; children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 fade-up" style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="text-xl">{icon}</span>
          <h3 className="font-semibold text-slate-800 text-sm">{title}</h3>
        </div>
        {badge}
      </div>
      {children}
    </div>
  );
}

const PREDICTION_CONFIG: Record<ScamPrediction['label'], { label: string; color: string; bg: string; icon: string }> = {
  safe: { label: 'Safe', color: '#15803D', bg: 'bg-emerald-50 border-emerald-200', icon: '🟢' },
  suspicious: { label: 'Suspicious', color: '#92400E', bg: 'bg-yellow-50 border-yellow-200', icon: '🟡' },
  likely_scam: { label: 'Likely Scam', color: '#991B1B', bg: 'bg-red-50 border-red-200', icon: '🔴' },
};

function PredictionCard({ prediction, delay = 0 }: { prediction: ScamPrediction; delay?: number }) {
  const cfg = PREDICTION_CONFIG[prediction.label];
  return (
    <div className={`mt-4 rounded-2xl border p-5 fade-up ${cfg.bg}`} style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center justify-between mb-1">
        <h3 className="font-semibold text-slate-800 text-sm flex items-center gap-2">
          <span className="text-xl">🤖</span> Module 14: Scam Prediction Model
        </h3>
        <span className="text-[10px] uppercase tracking-wide font-bold text-slate-400 bg-white/60 px-2 py-0.5 rounded">
          Experimental · Phase 6
        </span>
      </div>
      <p className="text-xs text-slate-500 mb-4">
        A multi-feature heuristic prediction, separate from the Trust Score above — useful as a second opinion.
      </p>

      <div className="flex items-center gap-4 mb-4">
        <div className="flex items-center gap-2">
          <span className="text-2xl">{cfg.icon}</span>
          <div>
            <div className="font-bold text-lg" style={{ color: cfg.color }}>{cfg.label}</div>
            <div className="text-xs text-slate-500">{prediction.confidence}% confidence</div>
          </div>
        </div>
        <div className="flex-1 h-2 rounded-full bg-white/70 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{ width: `${prediction.confidence}%`, background: cfg.color }}
          />
        </div>
      </div>

      {/* Feature contributions */}
      <div className="space-y-1.5 mb-3">
        {prediction.featureContributions.map((fc, i) => (
          <div
            key={i}
            className="flex items-center justify-between bg-white/70 rounded-lg px-3 py-1.5 text-xs"
          >
            <div className="flex items-center gap-2">
              <span>
                {fc.pointsToward === 'safe' ? '✓' : fc.pointsToward === 'scam' ? '✗' : '•'}
              </span>
              <span className="font-medium text-slate-700">{fc.feature}</span>
              <span className="text-slate-400">— {fc.value}</span>
            </div>
            <span
              className="font-mono text-[10px] px-1.5 py-0.5 rounded"
              style={{
                color: fc.pointsToward === 'safe' ? '#15803D' : fc.pointsToward === 'scam' ? '#991B1B' : '#64748B',
                background: fc.pointsToward === 'safe' ? '#DCFCE7' : fc.pointsToward === 'scam' ? '#FEE2E2' : '#F1F5F9',
              }}
            >
              {fc.pointsToward === 'neutral' ? 'neutral' : `${fc.pointsToward} +${fc.weight}`}
            </span>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-slate-400 italic leading-relaxed">{prediction.modelNote}</p>
    </div>
  );
}

/* ── main component ─────────────────────────────────────────────── */
export default function ResultsDashboard({ result }: { result: AnalysisResult }) {
  const { trustScore, website, domain, ssl, contact, keywords, offerLetter } = result;

  function fmt(d: string | null) {
    if (!d) return 'N/A';
    return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  return (
    <div id="internshield-report">
      {/* ── Known-Entity Banner (curated knowledge base match) ── */}
      {result.knownEntity && <KnownEntityBanner knownEntity={result.knownEntity} />}

      {/* ── Trust Score Banner ────────────────────────────── */}
      <div
        className={`rounded-2xl border p-6 mb-6 fade-up ${RISK_BG[trustScore.riskLevel]}`}
      >
        <div className="flex flex-col sm:flex-row items-center gap-6">
          {/* Ring */}
          <TrustScoreRing score={trustScore.overall} size={150} label={trustScore.label} />

          {/* Summary */}
          <div className="flex-1 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2 mb-1">
              <span className="text-2xl">{VERDICT_ICON[trustScore.verdict]}</span>
              <h2 className="text-xl font-bold text-slate-800">
                {trustScore.verdict === 'verified' && 'Looks Legitimate'}
                {trustScore.verdict === 'likely_safe' && 'Likely Safe'}
                {trustScore.verdict === 'suspicious' && 'Suspicious Internship'}
                {trustScore.verdict === 'likely_scam' && 'Likely a Scam'}
                {trustScore.verdict === 'scam' && 'Scam Detected'}
              </h2>
            </div>
            <p className="text-slate-600 text-sm mb-3">{trustScore.recommendation}</p>
            <div className="flex flex-wrap justify-center sm:justify-start gap-2">
              <span className="text-xs text-slate-500">Analyzed: {website.domain}</span>
              <span className="text-slate-300">·</span>
              <span className="text-xs text-slate-500">{new Date(result.analyzedAt).toLocaleString('en-IN')}</span>
            </div>
          </div>

          {/* PDF button */}
          <button
            onClick={() => generatePDF(result)}
            className="px-4 py-2 bg-[#0D1B2A] text-white rounded-xl text-xs font-semibold hover:bg-[#1B4F72] transition-colors flex items-center gap-2 self-start"
          >
            📄 Download Report
          </button>
        </div>

        {/* Score breakdown bars */}
        <div className="mt-6 grid grid-cols-2 md:grid-cols-5 gap-3">
          {Object.entries(trustScore.breakdown).map(([key, val]) => (
            <div key={key} className="text-center">
              <div className="text-xs text-slate-500 mb-1">
                {key === 'offerLetter' ? 'Offer Letter' : key === 'ssl' ? 'SSL' : key.charAt(0).toUpperCase() + key.slice(1)}
              </div>
              <ScoreBar score={val} />
              <div className="text-xs font-bold text-slate-700 mt-1">{val}/100</div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Grid of module cards ─────────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">

        {/* Module 1 – Website */}
        <SectionCard title="Website Analysis" icon="🌐" delay={0}
          badge={<RiskBadge level={
            website.isAccessible && website.statusCode !== null && website.statusCode < 400 && website.httpsEnabled ? 'safe'
            : website.isAccessible && website.statusCode !== null ? 'low_risk'
            : 'high_risk'
          } small />}>
          <InfoRow label="Domain" value={website.domain} mono />
          <InfoRow label="HTTPS" value={website.httpsEnabled ? '✓ Enabled' : '✗ Disabled'} />
          <InfoRow label="Status" value={
            !website.isAccessible || website.statusCode === null
              ? 'Inaccessible'
              : website.statusCode < 400
              ? `Active (${website.statusCode})`
              : `Blocked scan (HTTP ${website.statusCode}) — verify manually`
          } />
          <InfoRow label="Response Time" value={website.responseTime ? `${website.responseTime}ms` : 'N/A'} />
          <InfoRow label="Contact Email" value={website.contactEmail ?? 'Not found'} mono />
          <InfoRow label="Contact Page" value={website.hasContactPage ? '✓ Found' : '✗ Missing'} />
          <InfoRow label="Physical Address" value={website.hasPhysicalAddress ? '✓ Found' : '✗ Not listed'} />
          {website.companyName && <InfoRow label="Company Name" value={website.companyName} />}
        </SectionCard>


        {/* Module 2 – Domain */}
        <SectionCard title="Domain Intelligence" icon="📅" delay={80}
          badge={<RiskBadge level={domain.riskLevel} small />}>
          <InfoRow label="Domain Age" value={domain.ageInDays !== null ? `${domain.ageInDays} days` : 'Unknown'} />
          <InfoRow label="Registered" value={fmt(domain.registrationDate)} />
          <InfoRow label="Expires" value={fmt(domain.expiryDate)} />
          <InfoRow label="Lifetime" value={domain.domainLifetimeDays ? `${domain.domainLifetimeDays} days` : 'N/A'} />
          <InfoRow label="Registrar" value={domain.registrar ?? 'Unknown'} />
          {domain.riskReasons.length > 0 && (
            <div className="mt-3 space-y-1">
              {domain.riskReasons.map((r, i) => (
                <div key={i} className="flex items-start gap-1.5 text-xs text-orange-700 bg-orange-50 rounded-lg px-2 py-1">
                  <span>⚠</span><span>{r}</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        {/* Module 3 – SSL */}
        <SectionCard title="SSL Security" icon="🔒" delay={160}
          badge={<RiskBadge level={ssl.riskLevel} small />}>
          <InfoRow label="SSL Certificate" value={ssl.hasSSL ? '✓ Present' : '✗ Missing'} />
          <InfoRow label="Valid" value={ssl.isValid ? '✓ Valid' : '✗ Invalid / Expired'} />
          <InfoRow label="Issuer" value={ssl.issuer ?? 'Unknown'} />
          <InfoRow label="Expiry Date" value={fmt(ssl.expiryDate)} />
          <InfoRow label="Days Until Expiry" value={ssl.daysUntilExpiry !== null ? `${ssl.daysUntilExpiry} days` : 'N/A'} />
          {ssl.error && (
            <div className="mt-2 text-xs text-red-600 bg-red-50 rounded-lg px-2 py-1">{ssl.error}</div>
          )}
        </SectionCard>

        {/* Module 4 – Contact */}
        <SectionCard title="Contact Authenticity" icon="📧" delay={240}
          badge={
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
              {contact.trustScore}/100
            </span>
          }>
          <InfoRow label="Corporate Emails" value={contact.corporateEmails.length > 0 ? contact.corporateEmails.join(', ') : 'None found'} mono />
          <InfoRow label="Generic Emails" value={contact.genericEmails.length > 0 ? contact.genericEmails.join(', ') : 'None'} />
          <InfoRow label="Contact Page" value={contact.hasContactPage ? '✓ Found' : '✗ Missing'} />
          <InfoRow label="Physical Address" value={contact.hasPhysicalAddress ? '✓ Listed' : '✗ Not found'} />
          {contact.flags.length > 0 && (
            <div className="mt-3 space-y-1">
              {contact.flags.map((f, i) => (
                <div key={i} className="flex items-start gap-1.5 text-xs text-orange-700 bg-orange-50 rounded-lg px-2 py-1">
                  <span>⚠</span><span>{f}</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* ── Keyword Analysis – Module 7 ─────────────────── */}
      <SectionCard title="Scam Keyword Detection" icon="🔍" delay={320}
        badge={<RiskBadge level={result.pagesScanned.length === 0 ? 'suspicious' : keywords.riskLevel} small />}>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-3">
          <span>📄</span>
          {result.pagesScanned.length === 0 ? (
            <span className="text-orange-600 font-medium">
              No pages could be scanned — this result has very low confidence, see below.
            </span>
          ) : (
            <span>
              Scanned {result.pagesScanned.length} page{result.pagesScanned.length > 1 ? 's' : ''}: {' '}
              {result.pagesScanned.map((u) => {
                try { return new URL(u).pathname || '/'; } catch { return u; }
              }).join(', ')}
            </span>
          )}
        </div>

        {result.pagesScanned.length === 0 ? (
          <p className="text-sm text-orange-700 bg-orange-50 border border-orange-200 rounded-lg px-3 py-2">
            ⚠️ The website blocked or refused our scan, so no content could be checked for scam language.
            A clean result here means <strong>nothing was found because nothing could be read</strong> —
            it is not evidence the site is safe. Verify manually before proceeding.
          </p>
        ) : keywords.foundKeywords.length === 0 ? (
          <p className="text-sm text-emerald-600 bg-emerald-50 rounded-lg px-3 py-2">
            ✓ No scam keywords detected on the page(s) scanned. Note: fee or payment requests are sometimes only
            shared after contact (e.g. via WhatsApp/email), which this scan cannot see — this is one signal, not a guarantee.
          </p>
        ) : (
          <div>
            <p className="text-xs text-slate-500 mb-3">
              Found <strong>{keywords.foundKeywords.length}</strong> suspicious keyword(s) with a risk score of{' '}
              <strong>{keywords.riskScore}/100</strong>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {keywords.foundKeywords.map((kw, i) => (
                <div
                  key={i}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs border ${
                    kw.severity === 'high'
                      ? 'bg-red-50 border-red-200 text-red-700'
                      : kw.severity === 'medium'
                      ? 'bg-orange-50 border-orange-200 text-orange-700'
                      : 'bg-yellow-50 border-yellow-200 text-yellow-700'
                  }`}
                >
                  <span className="font-semibold">{kw.keyword}</span>
                  <div className="flex items-center gap-2 ml-2">
                    <span className="opacity-70 capitalize text-[10px]">{kw.category.replace(/_/g, ' ')}</span>
                    <span className="font-mono bg-white/60 px-1.5 rounded">×{kw.occurrences}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </SectionCard>

      {/* ── Offer Letter – Module 6 ──────────────────────── */}
      {offerLetter && (
        <div className="mt-4">
          <SectionCard title="Offer Letter Analysis" icon="📄" delay={400}
            badge={
              <span className={`text-xs font-bold px-2 py-0.5 rounded ${
                offerLetter.score >= 70 ? 'bg-emerald-100 text-emerald-700'
                : offerLetter.score >= 50 ? 'bg-yellow-100 text-yellow-700'
                : 'bg-red-100 text-red-700'
              }`}>
                {offerLetter.score}/100
              </span>
            }>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
              {[
                { label: 'Company Details', ok: offerLetter.hasCompanyDetails },
                { label: 'Official Email', ok: offerLetter.hasOfficialEmail },
                { label: 'Contact Info', ok: offerLetter.hasContactInfo },
                { label: 'Legal Terms', ok: offerLetter.hasLegalInfo },
                { label: 'Signature', ok: offerLetter.hasSignature },
                { label: 'No Fee Request', ok: !offerLetter.hasFeeRequest },
              ].map(({ label, ok }) => (
                <div key={label} className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium ${ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                  <span>{ok ? '✓' : '✗'}</span>{label}
                </div>
              ))}
            </div>
            {offerLetter.detectedIssues.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-slate-500 mb-1">Issues Found:</p>
                {offerLetter.detectedIssues.map((iss, i) => (
                  <div key={i} className="flex items-start gap-1.5 text-xs text-red-700 bg-red-50 rounded px-2 py-1 mb-1">
                    <span>✗</span><span>{iss}</span>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* ── Module 9: Decision Engine ────────────────────── */}
      <div className="mt-4 bg-white rounded-2xl border border-slate-200 p-5 fade-up" style={{ animationDelay: '480ms' }}>
        <h3 className="font-semibold text-slate-800 text-sm mb-4 flex items-center gap-2">
          <span>⚖️</span> Decision Engine – Risk Factors
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Risk factors */}
          <div>
            <p className="text-xs font-semibold text-red-500 mb-2">⚠ Risk Factors ({trustScore.riskFactors.length})</p>
            {trustScore.riskFactors.length === 0 ? (
              <p className="text-xs text-slate-400">No significant risk factors found.</p>
            ) : (
              <div className="space-y-1.5">
                {trustScore.riskFactors.map((rf, i) => (
                  <div key={i} className={`rounded-lg px-3 py-2 text-xs border ${
                    rf.severity === 'high' ? 'bg-red-50 border-red-200 text-red-700'
                    : rf.severity === 'medium' ? 'bg-orange-50 border-orange-200 text-orange-700'
                    : 'bg-yellow-50 border-yellow-200 text-yellow-700'
                  }`}>
                    <div className="font-semibold">{rf.factor}</div>
                    <div className="opacity-80 mt-0.5">{rf.detail}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          {/* Positive factors */}
          <div>
            <p className="text-xs font-semibold text-emerald-600 mb-2">✓ Trust Signals ({trustScore.positiveFactors.length})</p>
            {trustScore.positiveFactors.length === 0 ? (
              <p className="text-xs text-slate-400">No trust signals identified.</p>
            ) : (
              <div className="space-y-1.5">
                {trustScore.positiveFactors.map((pf, i) => (
                  <div key={i} className="rounded-lg px-3 py-2 text-xs bg-emerald-50 border border-emerald-200 text-emerald-700">
                    {pf}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Module 14 (Phase 6, Optional): Scam Prediction Model ── */}
      <PredictionCard prediction={result.prediction} delay={560} />

      {/* ── CTA ── */}
      <div className="mt-6 flex flex-wrap gap-3 justify-center">
        <a href="/submit" className="px-4 py-2 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700 transition-colors">
          🚨 Report This Company
        </a>
        <a href="/community" className="px-4 py-2 bg-[#1B4F72] text-white rounded-xl text-sm font-semibold hover:bg-[#0D1B2A] transition-colors">
          👥 Check Community Reports
        </a>
        <button
          onClick={() => generatePDF(result)}
          className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-200 transition-colors"
        >
          📄 Download PDF Report
        </button>
      </div>
    </div>
  );
}
