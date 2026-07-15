'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { CommunityReport } from '@/types';

const TYPE_CONFIG: Record<string, { label: string; icon: string; color: string }> = {
  fake_internship: { label: 'Fake Internship', icon: '🎭', color: 'bg-purple-100 text-purple-700' },
  certificate_scam: { label: 'Certificate Scam', icon: '📜', color: 'bg-orange-100 text-orange-700' },
  stipend_fraud: { label: 'Stipend Fraud', icon: '💸', color: 'bg-red-100 text-red-700' },
  ghost_recruiter: { label: 'Ghost Recruiter', icon: '👻', color: 'bg-slate-200 text-slate-700' },
  general: { label: 'General Report', icon: '📋', color: 'bg-blue-100 text-blue-700' },
};

export default function CommunityReports() {
  const [reports, setReports] = useState<CommunityReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('all');

  useEffect(() => {
    fetch('/api/reports')
      .then((r) => r.json())
      .then((d) => setReports(d))
      .finally(() => setLoading(false));
  }, []);

  const filtered = reports.filter((r) => {
    const matchesSearch =
      r.companyName.toLowerCase().includes(search.toLowerCase()) ||
      r.internshipRole.toLowerCase().includes(search.toLowerCase());
    const matchesType = filterType === 'all' || r.reportType === filterType;
    return matchesSearch && matchesType;
  });

  const totalStipendNo = reports.filter((r) => r.wasStipendReceived === false).length;
  const totalStipendYes = reports.filter((r) => r.wasStipendReceived === true).length;

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 mb-1">👥 Community Scam Reports</h1>
          <p className="text-slate-500 text-sm">
            Real reports from students. Search before applying to any internship.
          </p>
        </div>
        <Link
          href="/submit"
          className="px-4 py-2.5 bg-red-600 text-white rounded-xl text-sm font-semibold hover:bg-red-700 transition-colors whitespace-nowrap"
        >
          🚨 Report a Scam
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3 mb-8">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center">
          <div className="text-2xl font-bold text-slate-800">{reports.length}</div>
          <div className="text-xs text-slate-500 mt-1">Total Reports</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center">
          <div className="text-2xl font-bold text-emerald-600">{totalStipendYes}</div>
          <div className="text-xs text-slate-500 mt-1">Stipend Received</div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 text-center">
          <div className="text-2xl font-bold text-red-600">{totalStipendNo}</div>
          <div className="text-xs text-slate-500 mt-1">Stipend Not Received</div>
        </div>
      </div>

      {/* Search + filter */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="🔍 Search by company name or role…"
          className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#00C9A7]"
        />
        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#00C9A7]"
        >
          <option value="all">All Types</option>
          {Object.entries(TYPE_CONFIG).map(([k, v]) => (
            <option key={k} value={k}>{v.icon} {v.label}</option>
          ))}
        </select>
      </div>

      {/* Reports list */}
      {loading ? (
        <div className="text-center py-16 text-slate-400">Loading reports…</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
          <p className="text-slate-400">No reports found matching your search.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((report, i) => {
            const cfg = TYPE_CONFIG[report.reportType] ?? TYPE_CONFIG.general;
            return (
              <div
                key={report.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 fade-up card-hover"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex-1 min-w-[200px]">
                    <div className="flex items-center gap-2 mb-1.5">
                      <h3 className="font-bold text-slate-800">{report.companyName}</h3>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${cfg.color}`}>
                        {cfg.icon} {cfg.label}
                      </span>
                    </div>
                    <p className="text-sm text-slate-500 mb-2">{report.internshipRole}</p>
                    <p className="text-sm text-slate-600">{report.description}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <div className="text-xs text-slate-400 mb-2">
                      {new Date(report.reportedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </div>
                    {report.wasStipendReceived !== null && (
                      <span className={`text-xs px-2 py-1 rounded-full font-semibold ${
                        report.wasStipendReceived
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-red-100 text-red-700'
                      }`}>
                        {report.wasStipendReceived ? '✓ Stipend Paid' : '✗ Stipend Not Paid'}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 mt-3 text-xs text-slate-400">
                  <span>👍</span>{report.upvotes} students found this helpful
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
