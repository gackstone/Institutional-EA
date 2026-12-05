import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';

const currency = (value: string, code: string) => {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: code }).format(Number(value)); }
  catch { return `${code} ${Number(value).toFixed(2)}`; }
};

export const DashboardFinancialSummary: React.FC = () => {
  const [wallets, setWallets] = useState<Array<{ currency: 'USD' | 'KES'; balance: string; available: string; reserved: string }>>([]);
  const [demoAccounts, setDemoAccounts] = useState<any[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>('loading');
  useEffect(() => {
    let alive = true;
    Promise.all([api.getWallets(), api.getDemoAccounts()]).then(([walletResult, demoResult]) => {
      if (!alive) return;
      setWallets(walletResult.wallets || []);
      setDemoAccounts(demoResult.accounts || []);
      setLoadState('ready');
    }).catch(() => { if (alive) { setWallets([]); setDemoAccounts([]); setLoadState('failed'); } });
    return () => { alive = false; };
  }, []);
  return <section aria-label="Wallet and virtual demo account summaries" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {(['USD', 'KES'] as const).map(code => {
      const wallet = wallets.find(item => item.currency === code);
      const unavailable = loadState === 'failed' ? 'Unavailable' : 'Loading…';
      return <article key={code} className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Internal {code} wallet</p><p className="mt-2 text-xl font-extrabold tabular-nums text-foreground">{loadState === 'ready' ? currency(wallet?.balance || '0', code) : unavailable}</p><p className="mt-1 text-xs text-muted-foreground">{loadState === 'ready' ? <>Available {currency(wallet?.available || '0', code)} · reserved {currency(wallet?.reserved || '0', code)}</> : 'Wallet summary could not be loaded.'}</p></article>;
    })}
    <article className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Virtual demo accounts</p><p className="mt-2 text-xl font-extrabold text-foreground">{loadState === 'ready' ? `${demoAccounts.filter(account => account.status === 'ACTIVE').length} active` : loadState === 'failed' ? 'Unavailable' : 'Loading…'}</p><p className="mt-1 text-xs text-muted-foreground">Demo funds are isolated from your internal wallets.</p></article>
  </section>;
};
