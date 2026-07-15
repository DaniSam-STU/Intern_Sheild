'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

const REPORT_TYPES = [
  { value: 'fake_internship', label: 'Fake Internship', icon: '🎭', desc: 'Internship that doesn\'t actually exist' },
  { value: 'certificate_scam', label: 'Certificate Scam', icon: '📜', desc: 'Paid for a worthless/fake certificate' },
  { value: 'stipend_fraud', label: 'Stipend Fraud', icon: '💸', desc: 'Promised stipend was never paid' },
  { value: 'ghost_recruiter', label: 'Ghost Recruiter', icon: '👻', desc: 'Recruiter vanished after payment' },
  { value: 'general', label: 'Other Issue', icon: '📋', desc: 'Something else suspicious' },
];

export default function SubmitReportForm() {
  const router = useRouter();
  const [form, setForm] = useState({
    companyName: '',
    internshipRole: '',
    reportType: '',
    wasStipendReceived: undefined as boolean | null | undefined,
    description: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  function update<K extends keyof typeof form>(key: K, value: typeof form[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit() {
    if (!form.companyName || !form.internshipRole || !form.reportType || !form.description) {
      setError('Please fill in all required fields.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, wasStipendReceived: form.wasStipendReceived ?? null }),
      });
      if (res.ok) {
        setSubmitted(true);
      } else {
        const d = await res.json();
        setError(d.error ?? 'Submission failed');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center fade-up">
        <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <span className="text-3xl">✓</span>
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Report Submitted</h2>
        <p className="text-slate-500 text-sm mb-6">
          Thank you for helping protect other students. Your report has been added to the community database.
        </p>
        <div className="flex gap-3 justify-center">
          <button
            onClick={() => router.push('/community')}
            className="px-4 py-2 bg-[#1B4F72] text-white rounded-xl text-sm font-semibold hover:bg-[#0D1B2A] transition-colors"
          >
            View Community Reports
          </button>
          <button
            onClick={() => { setSubmitted(false); setForm({ companyName: '', internshipRole: '', reportType: '', wasStipendReceived: undefined, description: '' }); }}
            className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-200 transition-colors"
          >
            Submit Another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-bold text-slate-800 mb-1">🚨 Report a Scam</h1>
      <p className="text-slate-500 text-sm mb-8">
        Help other students by sharing your experience. All reports are added to our community database.
      </p>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-6">
        {/* Company name */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">Company Name *</label>
          <input
            type="text"
            value={form.companyName}
            onChange={(e) => update('companyName', e.target.value)}
            placeholder="e.g. TechSkills Pro"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-[#00C9A7]"
          />
        </div>

        {/* Role */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">Internship Role *</label>
          <input
            type="text"
            value={form.internshipRole}
            onChange={(e) => update('internshipRole', e.target.value)}
            placeholder="e.g. Web Development Intern"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-[#00C9A7]"
          />
        </div>

        {/* Report type */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-2">Type of Issue *</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {REPORT_TYPES.map((t) => (
              <button
                key={t.value}
                onClick={() => update('reportType', t.value)}
                className={`text-left p-3 rounded-xl border-2 transition-colors ${
                  form.reportType === t.value
                    ? 'border-[#00C9A7] bg-[#00C9A7]/10'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 mb-0.5">
                  <span>{t.icon}</span>
                  <span className="text-sm font-semibold text-slate-700">{t.label}</span>
                </div>
                <p className="text-xs text-slate-400">{t.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Stipend */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-2">Did you receive the promised stipend?</label>
          <div className="flex gap-2">
            {[
              { v: true, label: 'Yes, received' },
              { v: false, label: 'No, not received' },
              { v: null, label: 'N/A' },
            ].map((opt) => (
              <button
                key={String(opt.v)}
                onClick={() => update('wasStipendReceived', opt.v)}
                className={`px-4 py-2 rounded-xl text-sm font-medium border-2 transition-colors ${
                  form.wasStipendReceived === opt.v
                    ? 'border-[#00C9A7] bg-[#00C9A7]/10 text-slate-700'
                    : 'border-slate-200 text-slate-500 hover:border-slate-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">Describe What Happened *</label>
          <textarea
            value={form.description}
            onChange={(e) => update('description', e.target.value)}
            rows={4}
            placeholder="Share details about your experience — what they promised, what went wrong, any fees requested, etc."
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-none focus:ring-2 focus:ring-[#00C9A7] resize-none"
          />
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-sm text-red-700">{error}</div>
        )}

        <button
          onClick={handleSubmit}
          disabled={submitting}
          className="w-full py-3 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700 transition-colors disabled:opacity-60"
        >
          {submitting ? 'Submitting…' : 'Submit Report'}
        </button>
        <p className="text-xs text-slate-400 text-center">
          Reports are public and help other students stay safe. Please be honest and factual.
        </p>
      </div>
    </div>
  );
}
