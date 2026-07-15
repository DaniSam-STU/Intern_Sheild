'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { KnownEntity } from '@/types';

// Same verdict badge styling used on the public results dashboard
// (components/modules/ResultsDashboard.tsx), reused here so the admin
// panel and the public-facing labels never drift apart.
const VERDICT_META: Record<KnownEntity['verdict'], { label: string; bg: string; text: string }> = {
  verified_legitimate: { label: 'Verified Legitimate', bg: 'bg-emerald-50 border-emerald-300', text: 'text-emerald-800' },
  certification_mill: { label: 'Known Certification Mill', bg: 'bg-red-50 border-red-300', text: 'text-red-800' },
  known_scam: { label: 'Known Scam', bg: 'bg-red-50 border-red-300', text: 'text-red-800' },
  caution: { label: 'Flagged for Caution', bg: 'bg-orange-50 border-orange-300', text: 'text-orange-800' },
};

const EMPTY_FORM = {
  id: '',
  companyName: '',
  domains: '',
  aliases: '',
  verdict: 'caution' as KnownEntity['verdict'],
  category: 'internship_provider' as KnownEntity['category'],
  summary: '',
  sources: '',
};

type FormState = typeof EMPTY_FORM;

function entityToForm(entity: KnownEntity): FormState {
  return {
    id: entity.id,
    companyName: entity.companyName,
    domains: entity.domains.join(', '),
    aliases: entity.aliases.join(', '),
    verdict: entity.verdict,
    category: entity.category,
    summary: entity.summary,
    sources: entity.sources.join(', '),
  };
}

function splitList(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export default function AdminPanel() {
  const router = useRouter();
  const [entities, setEntities] = useState<KnownEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadEntities = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    return fetch('/api/admin/entities')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load');
        return res.json();
      })
      .then((data: KnownEntity[]) => setEntities(data))
      .catch(() => setLoadError('Could not load the company list. Check your database connection.'))
      .finally(() => setLoading(false));
  }, []);

  // Initial load is inlined directly (rather than calling loadEntities(),
  // which itself calls setState synchronously at its top) so the effect
  // body only ever schedules asynchronous work, matching the pattern used
  // elsewhere in this codebase (see CommunityReports.tsx).
  useEffect(() => {
    fetch('/api/admin/entities')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load');
        return res.json();
      })
      .then((data: KnownEntity[]) => setEntities(data))
      .catch(() => setLoadError('Could not load the company list. Check your database connection.'))
      .finally(() => setLoading(false));
  }, []);

  function openAddForm() {
    setForm(EMPTY_FORM);
    setIsEditing(false);
    setFormErrors([]);
    setFormOpen(true);
  }

  function openEditForm(entity: KnownEntity) {
    setForm(entityToForm(entity));
    setIsEditing(true);
    setFormErrors([]);
    setFormOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormErrors([]);

    const payload = {
      id: form.id.trim().toLowerCase(),
      companyName: form.companyName.trim(),
      domains: splitList(form.domains).map((d) => d.toLowerCase()),
      aliases: splitList(form.aliases).map((a) => a.toLowerCase()),
      verdict: form.verdict,
      category: form.category,
      summary: form.summary.trim(),
      sources: splitList(form.sources),
    };

    try {
      const res = await fetch('/api/admin/entities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormErrors(data.details ?? [data.error ?? 'Save failed']);
        return;
      }
      setFormOpen(false);
      await loadEntities();
    } catch {
      setFormErrors(['Network error — please try again.']);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm(`Remove "${id}" from the curated list? This can't be undone.`)) return;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/admin/entities/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      await loadEntities();
    } catch {
      alert('Failed to delete — please try again.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleLogout() {
    await fetch('/api/admin/logout', { method: 'POST' });
    router.push('/admin/login');
    router.refresh();
  }

  return (
    <div className="min-h-screen" style={{ backgroundColor: 'var(--shield-bg)' }}>
      {/* Header */}
      <div className="border-b" style={{ borderColor: 'var(--shield-border)', backgroundColor: 'var(--shield-card)' }}>
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white text-sm font-bold"
              style={{ backgroundColor: 'var(--shield-navy)' }}
            >
              IS
            </span>
            <h1 className="text-lg font-bold" style={{ color: 'var(--shield-navy)' }}>
              Curated Company List
            </h1>
          </div>
          <button
            onClick={handleLogout}
            className="text-sm font-medium px-3 py-1.5 rounded-lg"
            style={{ color: 'var(--shield-muted)', border: '1px solid var(--shield-border)' }}
          >
            Sign Out
          </button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between mb-6">
          <p className="text-sm" style={{ color: 'var(--shield-muted)' }}>
            Changes here take effect immediately on the live app — no redeploy or sync script needed.
            This edits the database directly, so it can drift from{' '}
            <code className="px-1 rounded" style={{ backgroundColor: 'var(--shield-bg)' }}>
              database/known-entities.json
            </code>{' '}
            if you also use the JSON+sync workflow.
          </p>
          <button
            onClick={openAddForm}
            className="shrink-0 ml-4 rounded-lg text-white text-sm font-semibold px-4 py-2"
            style={{ backgroundColor: 'var(--shield-navy)' }}
          >
            + Add Company
          </button>
        </div>

        {loading && <p style={{ color: 'var(--shield-muted)' }}>Loading…</p>}
        {loadError && <p style={{ color: 'var(--shield-danger)' }}>{loadError}</p>}

        {!loading && !loadError && entities.length === 0 && (
          <div
            className="rounded-xl p-8 text-center"
            style={{ backgroundColor: 'var(--shield-card)', border: '1px solid var(--shield-border)' }}
          >
            <p style={{ color: 'var(--shield-muted)' }}>
              No companies yet. Click &ldquo;Add Company&rdquo; to add your first one.
            </p>
          </div>
        )}

        {!loading && !loadError && entities.length > 0 && (
          <div
            className="rounded-xl overflow-hidden"
            style={{ backgroundColor: 'var(--shield-card)', border: '1px solid var(--shield-border)' }}
          >
            {entities.map((entity, i) => {
              const verdictMeta = VERDICT_META[entity.verdict];
              return (
                <div
                  key={entity.id}
                  className="flex items-start justify-between gap-4 px-5 py-4"
                  style={i > 0 ? { borderTop: '1px solid var(--shield-border)' } : undefined}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-semibold" style={{ color: 'var(--shield-text)' }}>
                        {entity.companyName}
                      </span>
                      <span
                        className={`text-xs font-medium px-2 py-0.5 rounded-full border ${verdictMeta.bg} ${verdictMeta.text}`}
                      >
                        {verdictMeta.label}
                      </span>
                    </div>
                    <p className="text-sm truncate" style={{ color: 'var(--shield-muted)' }}>
                      {entity.domains.join(', ') || 'no domains set'}
                    </p>
                    <p className="text-sm mt-1 line-clamp-2" style={{ color: 'var(--shield-muted)' }}>
                      {entity.summary}
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => openEditForm(entity)}
                      className="text-sm font-medium px-3 py-1.5 rounded-lg"
                      style={{ border: '1px solid var(--shield-border)', color: 'var(--shield-text)' }}
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDelete(entity.id)}
                      disabled={deletingId === entity.id}
                      className="text-sm font-medium px-3 py-1.5 rounded-lg disabled:opacity-50"
                      style={{ border: '1px solid var(--shield-border)', color: 'var(--shield-danger)' }}
                    >
                      {deletingId === entity.id ? 'Removing…' : 'Remove'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add/Edit modal */}
      {formOpen && (
        <div
          className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
          onClick={() => setFormOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl p-6 max-h-[90vh] overflow-y-auto"
            style={{ backgroundColor: 'var(--shield-card)' }}
          >
            <h2 className="text-lg font-bold mb-4" style={{ color: 'var(--shield-navy)' }}>
              {isEditing ? `Edit ${form.companyName}` : 'Add a Company'}
            </h2>

            <div className="space-y-3">
              <Field label="Company Name">
                <input
                  required
                  value={form.companyName}
                  onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                  className="w-full rounded-lg px-3 py-2 text-sm"
                  style={{ border: '1px solid var(--shield-border)' }}
                />
              </Field>

              <Field label="ID" hint="Lowercase letters, numbers, hyphens only. Can't be changed once set.">
                <input
                  required
                  disabled={isEditing}
                  value={form.id}
                  onChange={(e) => setForm((f) => ({ ...f, id: e.target.value }))}
                  placeholder="e.g. code-alpha"
                  className="w-full rounded-lg px-3 py-2 text-sm disabled:opacity-60"
                  style={{ border: '1px solid var(--shield-border)' }}
                />
              </Field>

              <Field label="Domains" hint="Comma-separated bare hostnames — no https://, no www., no path.">
                <input
                  required
                  value={form.domains}
                  onChange={(e) => setForm((f) => ({ ...f, domains: e.target.value }))}
                  placeholder="example.com, example.in"
                  className="w-full rounded-lg px-3 py-2 text-sm"
                  style={{ border: '1px solid var(--shield-border)' }}
                />
              </Field>

              <Field label="Aliases" hint="Comma-separated other names this company goes by. Optional.">
                <input
                  value={form.aliases}
                  onChange={(e) => setForm((f) => ({ ...f, aliases: e.target.value }))}
                  className="w-full rounded-lg px-3 py-2 text-sm"
                  style={{ border: '1px solid var(--shield-border)' }}
                />
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Verdict">
                  <select
                    value={form.verdict}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, verdict: e.target.value as KnownEntity['verdict'] }))
                    }
                    className="w-full rounded-lg px-3 py-2 text-sm"
                    style={{ border: '1px solid var(--shield-border)' }}
                  >
                    <option value="verified_legitimate">Verified Legitimate</option>
                    <option value="caution">Caution</option>
                    <option value="certification_mill">Certification Mill</option>
                    <option value="known_scam">Known Scam</option>
                  </select>
                </Field>
                <Field label="Category">
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, category: e.target.value as KnownEntity['category'] }))
                    }
                    className="w-full rounded-lg px-3 py-2 text-sm"
                    style={{ border: '1px solid var(--shield-border)' }}
                  >
                    <option value="internship_provider">Internship Provider</option>
                    <option value="certification_body">Certification Body</option>
                    <option value="training_institute">Training Institute</option>
                    <option value="other">Other</option>
                  </select>
                </Field>
              </div>

              {(form.verdict === 'certification_mill' || form.verdict === 'known_scam') && (
                <p className="text-xs rounded-lg px-3 py-2" style={{ backgroundColor: '#FEF2F2', color: 'var(--shield-danger)' }}>
                  This verdict is a reputational claim — only use it if you have a source you&rsquo;d defend
                  publicly (news coverage, regulatory action, or multiple corroborating reports). At least
                  one source is required below.
                </p>
              )}

              <Field label="Summary" hint="1-2 honest sentences a curator would stand behind.">
                <textarea
                  required
                  rows={3}
                  value={form.summary}
                  onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                  className="w-full rounded-lg px-3 py-2 text-sm resize-none"
                  style={{ border: '1px solid var(--shield-border)' }}
                />
              </Field>

              <Field label="Sources" hint="Comma-separated URLs backing the verdict.">
                <input
                  value={form.sources}
                  onChange={(e) => setForm((f) => ({ ...f, sources: e.target.value }))}
                  placeholder="https://..."
                  className="w-full rounded-lg px-3 py-2 text-sm"
                  style={{ border: '1px solid var(--shield-border)' }}
                />
              </Field>
            </div>

            {formErrors.length > 0 && (
              <ul className="mt-4 text-sm rounded-lg px-3 py-2 space-y-1" style={{ backgroundColor: '#FEF2F2', color: 'var(--shield-danger)' }}>
                {formErrors.map((err) => (
                  <li key={err}>• {err}</li>
                ))}
              </ul>
            )}

            <div className="flex gap-2 mt-6">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="flex-1 rounded-lg text-sm font-semibold py-2.5"
                style={{ border: '1px solid var(--shield-border)', color: 'var(--shield-text)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-lg text-white text-sm font-semibold py-2.5 disabled:opacity-50"
                style={{ backgroundColor: 'var(--shield-navy)' }}
              >
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-medium mb-1" style={{ color: 'var(--shield-text)' }}>
        {label}
      </label>
      {children}
      {hint && (
        <p className="text-xs mt-1" style={{ color: 'var(--shield-muted)' }}>
          {hint}
        </p>
      )}
    </div>
  );
}
