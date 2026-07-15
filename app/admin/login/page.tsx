'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminLoginPage() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? 'Login failed');
        return;
      }
      router.push('/admin');
      router.refresh();
    } catch {
      setError('Network error — please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{ backgroundColor: 'var(--shield-bg)' }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-xl shadow-sm p-8"
        style={{ backgroundColor: 'var(--shield-card)', border: '1px solid var(--shield-border)' }}
      >
        <div className="flex items-center gap-2 mb-1">
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white text-sm font-bold"
            style={{ backgroundColor: 'var(--shield-navy)' }}
          >
            IS
          </span>
          <h1 className="text-xl font-bold" style={{ color: 'var(--shield-navy)' }}>
            Admin
          </h1>
        </div>
        <p className="text-sm mb-6" style={{ color: 'var(--shield-muted)' }}>
          Sign in to manage the curated company list.
        </p>

        <label className="block text-sm font-medium mb-1" style={{ color: 'var(--shield-text)' }} htmlFor="password">
          Password
        </label>
        <input
          id="password"
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full rounded-lg px-3 py-2 text-sm mb-4 focus:outline-none focus:ring-2"
          style={{ border: '1px solid var(--shield-border)' }}
          placeholder="••••••••"
        />

        {error && (
          <p className="text-sm mb-4" style={{ color: 'var(--shield-danger)' }}>
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading || password.length === 0}
          className="w-full rounded-lg text-white text-sm font-semibold py-2.5 disabled:opacity-50 transition-colors"
          style={{ backgroundColor: 'var(--shield-navy)' }}
        >
          {loading ? 'Signing in…' : 'Sign In'}
        </button>
      </form>
    </div>
  );
}
