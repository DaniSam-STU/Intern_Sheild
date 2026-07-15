'use client';
import { useState } from 'react';
import { KnownEntity } from '@/types';

export default function SubmitEntityReview({ entity }: { entity: KnownEntity }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [reviewText, setReviewText] = useState('');
  const [stipendReceived, setStipendReceived] = useState<boolean | undefined>(undefined);
  const [receivedValidCertificate, setReceivedValidCertificate] = useState<boolean | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit() {
    if (rating === 0) { setError('Please select a star rating.'); return; }
    if (reviewText.trim().length < 10) { setError('Please write at least a sentence or two.'); return; }
    setError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/entity-reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityId: entity.id,
          rating,
          reviewText,
          stipendReceived: stipendReceived ?? null,
          receivedValidCertificate: receivedValidCertificate ?? null,
        }),
      });
      if (res.ok) {
        setSubmitted(true);
      } else {
        const d = await res.json();
        setError(d.error ?? 'Submission failed');
      }
    } catch {
      setError('Network error — please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="mt-3 bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-700">
        ✓ Thanks — your review was added anonymously and will help other students.
      </div>
    );
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="mt-3 text-xs font-medium text-[#1B4F72] underline hover:no-underline"
      >
        Have experience with {entity.companyName}? Leave an anonymous review →
      </button>
    );
  }

  return (
    <div className="mt-3 bg-white/80 border border-slate-200 rounded-xl p-4 space-y-3">
      <p className="text-xs text-slate-500">
        Your review is posted under a generated handle (e.g. &ldquo;Cautious Student #4f2a&rdquo;) — we don&apos;t collect your name or contact info.
      </p>

      <div>
        <label className="block text-xs font-semibold text-slate-600 mb-1">Rating</label>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} onClick={() => setRating(n)} className="text-2xl leading-none">
              {n <= rating ? '★' : '☆'}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-600 mb-1">Your experience</label>
        <textarea
          value={reviewText}
          onChange={(e) => setReviewText(e.target.value)}
          rows={3}
          placeholder="What happened? Was the internship/certificate what they promised?"
          className="w-full p-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-[#00C9A7] resize-none"
        />
      </div>

      <div className="flex flex-wrap gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Stipend received?</label>
          <div className="flex gap-1.5">
            {[{ v: true, l: 'Yes' }, { v: false, l: 'No' }].map((opt) => (
              <button key={String(opt.v)} onClick={() => setStipendReceived(opt.v)}
                className={`px-2.5 py-1 rounded-lg text-xs border ${stipendReceived === opt.v ? 'border-[#00C9A7] bg-[#00C9A7]/10' : 'border-slate-200 text-slate-500'}`}>
                {opt.l}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Certificate had real value?</label>
          <div className="flex gap-1.5">
            {[{ v: true, l: 'Yes' }, { v: false, l: 'No' }].map((opt) => (
              <button key={String(opt.v)} onClick={() => setReceivedValidCertificate(opt.v)}
                className={`px-2.5 py-1 rounded-lg text-xs border ${receivedValidCertificate === opt.v ? 'border-[#00C9A7] bg-[#00C9A7]/10' : 'border-slate-200 text-slate-500'}`}>
                {opt.l}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <p className="text-xs text-red-600">{error}</p>}

      <div className="flex gap-2">
        <button
          onClick={handleSubmit}
          disabled={submitting}
          className="px-3 py-1.5 bg-[#0D1B2A] text-white rounded-lg text-xs font-semibold hover:bg-[#1B4F72] disabled:opacity-60"
        >
          {submitting ? 'Submitting…' : 'Submit Review'}
        </button>
        <button onClick={() => setOpen(false)} className="px-3 py-1.5 text-xs text-slate-500">
          Cancel
        </button>
      </div>
    </div>
  );
}
