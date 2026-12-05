import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw, X } from 'lucide-react';
import { api } from '../../services/api';

export const DemoAccountCenter: React.FC = () => {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [name, setName] = useState('Strategy Practice');
  const [balance, setBalance] = useState('10000');
  const [currency, setCurrency] = useState('USD');
  const [leverage, setLeverage] = useState('100');
  const [kind, setKind] = useState('STANDARD');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const load = useCallback(async () => {
    setError('');
    setLoadState(current => current === 'ready' ? current : 'loading');
    try {
      const result = await api.getDemoAccounts();
      setAccounts(result.accounts || []);
      setLoadState('ready');
    } catch (e: any) {
      setLoadState('failed');
      const status = Number(e?.status || e?.statusCode);
      const message = status === 401 || status === 403
        ? 'Your session could not access demo accounts. Sign in again or contact support if this continues.'
        : status === 503
          ? 'Demo accounts are temporarily unavailable. Your existing account information is preserved; retry in a moment.'
          : e?.message || 'Could not load demo accounts.';
      setError(message);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const create = async (event: React.FormEvent) => { event.preventDefault(); setBusy(true); setError(''); try { await api.createDemoAccount({ name, currency, startingBalance: balance, leverage: Number(leverage), accountType: kind }); await load(); } catch (e: any) { setError(e.message || 'Could not create the demo account.'); } finally { setBusy(false); } };
  const act = async (operation: () => Promise<any>) => { setBusy(true); setError(''); try { await operation(); await load(); } catch (e: any) { setError(e.message || 'The demo account update failed.'); } finally { setBusy(false); } };
  const amount = (minor: any, curr: string) => { const n = Number(minor || 0) / 100; try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: curr }).format(n); } catch { return `${curr} ${n.toFixed(2)}`; } };
  return <section className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
    <div><h2 className="font-extrabold text-foreground">ArcadeFX virtual demo accounts</h2><p className="mt-1 text-xs text-muted-foreground">These isolated simulator accounts use virtual balances only. They do not connect to a broker and cannot fund or withdraw real money.</p></div>
    {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}
    <form onSubmit={create} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><input required maxLength={64} value={name} onChange={e => setName(e.target.value)} placeholder="Account name" className="rounded-xl border border-border bg-surface px-3 py-2.5 text-sm"/><input required type="number" min="1" step="0.01" value={balance} onChange={e => setBalance(e.target.value)} aria-label="Starting virtual balance" className="rounded-xl border border-border bg-surface px-3 py-2.5 text-sm"/><select value={currency} onChange={e => setCurrency(e.target.value)} className="rounded-xl border border-border bg-surface px-3 py-2.5 text-sm"><option>USD</option><option>KES</option></select><select value={kind} onChange={e => setKind(e.target.value)} className="rounded-xl border border-border bg-surface px-3 py-2.5 text-sm"><option value="STANDARD">Standard demo</option><option value="SCALPING">Scalping demo</option><option value="SWING">Swing demo</option><option value="STRATEGY_TESTING">Strategy testing</option></select><div className="flex gap-2"><select value={leverage} onChange={e => setLeverage(e.target.value)} className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm"><option value="30">1:30</option><option value="50">1:50</option><option value="100">1:100</option><option value="200">1:200</option><option value="500">1:500</option></select><button disabled={busy || loadState === 'loading'} className="rounded-xl bg-primary px-4 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Creating…' : 'Create'}</button></div></form>
    {loadState === 'loading' && <p role="status" className="text-sm text-muted-foreground">Loading your demo accounts…</p>}
    <div className="grid gap-3 md:grid-cols-2">{accounts.map(account => <article key={account.id} className="rounded-xl border border-border p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-bold text-foreground">{account.name}</p><p className="mt-1 font-mono text-xs text-muted-foreground">{account.account_number} · {account.account_type.replace('_',' ')} · 1:{account.leverage}</p></div><span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-bold text-emerald-600">VIRTUAL</span></div><p className="mt-3 text-lg font-extrabold text-foreground">{amount(account.equity_minor, account.currency)}</p><p className="text-[11px] text-muted-foreground">Balance · {account.status} · {account.trade_count || 0} recorded trades</p><div className="mt-3 flex flex-wrap gap-2"><button disabled={busy || account.status !== 'ACTIVE'} onClick={() => { const next = window.prompt('New demo account name', account.name); if (next?.trim()) void act(() => api.renameDemoAccount(account.id, next)); }} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold">Rename</button><button disabled={busy || account.status !== 'ACTIVE'} onClick={() => { if (window.confirm('Reset balance to its original virtual amount and clear simulated history?')) void act(() => api.resetDemoAccount(account.id)); }} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold"><RotateCcw size={12}/> Reset</button><button disabled={busy || account.status !== 'ACTIVE'} onClick={() => { if (window.confirm('Close this demo account? Closed accounts remain in your history.')) void act(() => api.closeDemoAccount(account.id)); }} className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-loss"><X size={12}/> Close</button></div></article>)}{loadState === 'ready' && !accounts.length && <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">No virtual demo accounts yet.</p>}</div>
    <div className="flex items-center gap-3"><button onClick={() => void load()} disabled={busy || loadState === 'loading'} className="inline-flex items-center gap-2 text-xs font-semibold text-muted-foreground"><RefreshCw size={13}/>{loadState === 'failed' ? 'Retry loading accounts' : 'Refresh list'}</button>{loadState === 'failed' && <span className="text-xs text-muted-foreground">Account data was not replaced by an empty list.</span>}</div>
  </section>;
};
