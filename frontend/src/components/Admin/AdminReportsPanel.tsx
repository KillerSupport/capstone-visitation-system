import React, { useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { api } from '../../services/api';

type ExportKind = 'pdl' | 'visitor-logs' | 'audit';

const reports: { kind: ExportKind; title: string; description: string }[] = [
  { kind: 'pdl', title: 'PDL records', description: 'Active PDL reference list' },
  { kind: 'visitor-logs', title: 'Jail and PDL visitor logs', description: 'Actual check-in and check-out records, including visitor and PDL details' },
  { kind: 'audit', title: 'Audit logs', description: 'Administrative and security activity' },
];

export const AdminReportsPanel: React.FC = () => {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [pdlStatus, setPdlStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<ExportKind | ''>('');

  const run = async (kind: ExportKind) => {
    setBusy(kind);
    setError('');
    try {
      const endpoint = kind === 'pdl'
        ? '/admin/reports/pdls/export'
        : kind === 'visitor-logs'
          ? '/admin/reports/visitors/export'
          : '/admin/audit-logs/export';
      const filters = kind === 'pdl' ? { pdlStatus, from, to } : { from, to };
      await api.downloadAdminExport(endpoint, filters);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not generate this report. Please try again.');
    } finally {
      setBusy('');
    }
  };

  const filterClass = 'mt-1 block h-10 rounded-lg border border-white/10 bg-slate-900 px-3 text-sm text-white focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20';

  return (
    <section className="rounded-2xl border border-white/10 bg-slate-950/75 p-5 text-slate-100 sm:p-6">
      <p className="text-xs font-bold uppercase tracking-widest text-blue-300">Controlled data exports</p>
      <h2 className="mt-1 text-2xl font-bold">Reports &amp; Exports</h2>
      <p className="mt-2 max-w-2xl text-sm leading-5 text-slate-400">
        Download operational PDL records, gate visitor logs, or audit history. Visitors do not make appointments; only actual gate check-ins appear in visitor logs.
      </p>

      <div className="my-5 flex flex-wrap gap-3">
        <label className="text-xs text-slate-400">From<input type="date" value={from} onChange={e => setFrom(e.target.value)} className={filterClass} /></label>
        <label className="text-xs text-slate-400">To<input type="date" value={to} onChange={e => setTo(e.target.value)} className={filterClass} /></label>
        <label className="text-xs text-slate-400">PDL status
          <select value={pdlStatus} onChange={e => setPdlStatus(e.target.value)} className={`${filterClass} min-w-28`}>
            <option value="">All</option><option>In Custody</option><option>Released</option><option>Transferred</option>
          </select>
        </label>
      </div>

      {error && <p role="alert" className="mb-3 rounded-lg border border-rose-400/30 bg-rose-950/40 px-3 py-2 text-sm text-rose-300">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {reports.map(({ kind, title, description }) => (
          <article key={kind} className="rounded-xl border border-white/10 bg-slate-900/70 p-4">
            <FileText aria-hidden="true" className="mb-3 h-5 w-5 text-blue-300" />
            <h3 className="font-bold text-slate-100">{title}</h3>
            <p className="my-3 text-xs leading-4 text-slate-400">{description} · PDF</p>
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() => void run(kind)}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-blue-400 disabled:cursor-wait disabled:opacity-60"
            >
              <Download aria-hidden="true" className="h-4 w-4" />
              {busy === kind ? 'Generating…' : 'Download PDF'}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
};
