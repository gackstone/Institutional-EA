import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, BarChart3, BriefcaseBusiness, ChevronRight, CircleHelp, Clock3, ExternalLink, Eye, EyeOff, Plus, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { BottomSheet } from '../components/common/BottomSheet';
import { useAccounts } from '../context/AccountContext';
import { api } from '../services/api';
import { ReconstructedTrade, TradingAccount } from '../types';

type AccountAction = 'deposit' | 'withdraw' | 'transfer' | 'open' | 'details';

const money = (value: number | undefined, currency: string) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency || ''} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
};

const accountSync = (account: TradingAccount) => {
  if (!account.last_synced_at) return 'Waiting for first sync';
  const time = new Date(account.last_synced_at);
  if (!Number.isFinite(time.getTime())) return 'Last sync unavailable';
  return `Last synced ${time.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`;
};

const accountBadge = (account: TradingAccount) => account.is_active ? 'Linked' : 'Inactive';

export const DashboardPage: React.FC = () => {
  const { accounts, isLoadingAccounts, refreshAccounts, selectedAccountId, setSelectedAccountId } = useAccounts();
  const navigate = useNavigate();
  const [action, setAction] = useState<AccountAction | null>(null);
  const [activeAccount, setActiveAccount] = useState<TradingAccount | null>(null);
  const [showNumbers, setShowNumbers] = useState(false);
  const [trades, setTrades] = useState<ReconstructedTrade[]>([]);
  const [tradesLoading, setTradesLoading] = useState(true);
  const [tradeError, setTradeError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setTradesLoading(true);
    setTradeError(false);
    api.getTrades({ accountId: selectedAccountId, limit: 6 })
      .then((result: { trades?: ReconstructedTrade[] }) => { if (!cancelled) setTrades(Array.isArray(result?.trades) ? result.trades : []); })
      .catch(() => { if (!cancelled) { setTrades([]); setTradeError(true); } })
      .finally(() => { if (!cancelled) setTradesLoading(false); });
    return () => { cancelled = true; };
  }, [selectedAccountId]);

  const currencies = useMemo(() => {
    const grouped = new Map<string, { balance: number; equity: number; freeMargin: number; count: number }>();
    accounts.forEach(account => {
      const code = account.currency || 'USD';
      const totals = grouped.get(code) || { balance: 0, equity: 0, freeMargin: 0, count: 0 };
      totals.balance += Number(account.balance) || 0;
      totals.equity += Number(account.equity) || 0;
      totals.freeMargin += Number(account.free_margin) || 0;
      totals.count += 1;
      grouped.set(code, totals);
    });
    return [...grouped.entries()];
  }, [accounts]);

  const shownTrades = trades.slice(0, 6);
  const openAction = (next: AccountAction, account?: TradingAccount) => { setActiveAccount(account || null); setAction(next); };
  const closeAction = () => { setAction(null); setActiveAccount(null); };
  const tradeAccount = (account: TradingAccount) => { setSelectedAccountId(account.id); navigate('/bot'); };
  const actionTitles: Record<AccountAction, string> = {
    deposit: 'Deposit with your broker', withdraw: 'Withdraw with your broker', transfer: 'Transfer with your broker',
    open: 'Open a trading account', details: activeAccount ? `Account ${activeAccount.account_number}` : 'Account details'
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8 pb-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Trading accounts</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">My accounts</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">A clear view of your MT5 accounts, balances, and recent trading activity.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => refreshAccounts()} disabled={isLoadingAccounts} className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-elevated disabled:opacity-60">
            <RefreshCw size={16} className={isLoadingAccounts ? 'animate-spin' : ''} /> Refresh
          </button>
          <button type="button" onClick={() => openAction('open')} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:brightness-110">
            <Plus size={17} /> Link an account
          </button>
        </div>
      </header>

      <section aria-label="Account balances" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {isLoadingAccounts && accounts.length === 0 ? <div className="rounded-2xl border border-border bg-surface p-6 text-sm text-muted-foreground sm:col-span-2 xl:col-span-3">Loading your linked accounts…</div> : null}
        {!isLoadingAccounts && accounts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-8 sm:col-span-2 xl:col-span-3">
            <div className="mx-auto max-w-lg text-center">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><BriefcaseBusiness size={23} /></span>
              <h2 className="mt-4 text-xl font-bold text-foreground">No MT5 accounts linked yet</h2>
              <p className="mt-2 text-sm text-muted-foreground">Connect an existing trading account through the secure MT5 bridge. ArcadeFX does not create broker accounts.</p>
              <Link to="/bridge" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white">Connect MT5 account <ChevronRight size={16} /></Link>
            </div>
          </div>
        ) : currencies.map(([currency, totals]) => (
          <article key={currency} className="rounded-2xl border border-border bg-surface p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground"><Wallet size={17} className="text-primary" /> Portfolio balance</div>
              <span className="rounded-full bg-surface-subtle px-2.5 py-1 text-xs font-semibold text-muted-foreground">{totals.count} {totals.count === 1 ? 'account' : 'accounts'} · {currency}</span>
            </div>
            <p className="mt-5 text-3xl font-extrabold tabular-nums text-foreground">{money(totals.balance, currency)}</p>
            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4 text-sm">
              <div><p className="text-xs text-muted-foreground">Equity</p><p className="mt-1 font-bold tabular-nums text-foreground">{money(totals.equity, currency)}</p></div>
              <div><p className="text-xs text-muted-foreground">Free margin</p><p className="mt-1 font-bold tabular-nums text-foreground">{money(totals.freeMargin, currency)}</p></div>
            </div>
          </article>
        ))}
        {accounts.length > 0 && <div className="flex flex-col justify-between rounded-2xl border border-border bg-surface-subtle p-5 sm:col-span-2 xl:col-span-1">
          <div><p className="text-sm font-bold text-foreground">Account funding</p><p className="mt-2 text-sm leading-6 text-muted-foreground">Deposits, withdrawals, and transfers are handled by your broker. ArcadeFX does not move funds.</p></div>
          <button onClick={() => openAction('deposit')} className="mt-5 inline-flex items-center gap-2 self-start text-sm font-bold text-primary">View funding options <ChevronRight size={16} /></button>
        </div>}
      </section>

      <section aria-labelledby="linked-accounts-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><h2 id="linked-accounts-heading" className="text-xl font-extrabold text-foreground">Linked accounts</h2><p className="mt-1 text-sm text-muted-foreground">Balances and sync status reported by your MT5 terminal.</p></div>
          <button type="button" onClick={() => setShowNumbers(value => !value)} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-surface-elevated" aria-label={showNumbers ? 'Hide account numbers' : 'Show account numbers'}>{showNumbers ? <EyeOff size={16} /> : <Eye size={16} />}{showNumbers ? 'Hide numbers' : 'Show numbers'}</button>
        </div>
        {accounts.length > 0 ? <div className="space-y-3">{accounts.map(account => (
          <article key={account.id} className={`rounded-2xl border bg-surface p-4 sm:p-5 ${selectedAccountId === account.id ? 'border-primary/50 ring-1 ring-primary/20' : 'border-border'}`}>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <button onClick={() => setSelectedAccountId(selectedAccountId === account.id ? 'ALL' : account.id)} className="min-w-0 text-left" aria-label={`Filter dashboard to ${account.broker_name} account`}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-blue-500/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-blue-600">MT5</span>
                  <span className="rounded-full bg-surface-subtle px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">{account.account_type}</span>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${account.is_active ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}`}><span className="mr-1">●</span>{accountBadge(account)}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-mono text-sm font-extrabold text-foreground">{showNumbers ? account.account_number : `••••${String(account.account_number || '').slice(-4)}`}</span>
                  <span className="text-sm font-semibold text-foreground">{account.broker_name || 'Broker'}</span>
                  <span className="text-sm text-muted-foreground">{account.server_name || 'Server unavailable'}</span>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 size={13} />{accountSync(account)}</p>
              </button>
              <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                <div className="mr-2 min-w-[120px] lg:text-right"><p className="text-xs text-muted-foreground">Balance</p><p className="font-mono text-lg font-extrabold tabular-nums text-foreground">{money(account.balance, account.currency)}</p></div>
                <button onClick={() => tradeAccount(account)} className="rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300">Trade</button>
                <button onClick={() => openAction('details', account)} className="rounded-xl border border-border px-3.5 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-elevated">Details</button>
                <button onClick={() => openAction('deposit', account)} className="rounded-xl border border-border p-2.5 text-muted-foreground hover:bg-surface-elevated" aria-label="Broker funding information"><ArrowDownLeft size={17} /></button>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs sm:grid-cols-4">
              <div><span className="text-muted-foreground">Equity</span><p className="mt-1 font-semibold tabular-nums text-foreground">{money(account.equity, account.currency)}</p></div>
              <div><span className="text-muted-foreground">Free margin</span><p className="mt-1 font-semibold tabular-nums text-foreground">{money(account.free_margin, account.currency)}</p></div>
              <div><span className="text-muted-foreground">Leverage</span><p className="mt-1 font-semibold text-foreground">1:{Number(account.leverage) || '—'}</p></div>
              <div><span className="text-muted-foreground">Currency</span><p className="mt-1 font-semibold text-foreground">{account.currency || '—'}</p></div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
              <button onClick={() => openAction('deposit', account)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-surface-elevated"><ArrowDownLeft size={14} /> Deposit</button>
              <button onClick={() => openAction('withdraw', account)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-surface-elevated"><ArrowUpRight size={14} /> Withdraw</button>
              <button onClick={() => openAction('transfer', account)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-surface-elevated"><ArrowLeftRight size={14} /> Transfer</button>
            </div>
          </article>
        ))}</div> : null}
      </section>

      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)]">
        <div className="overflow-hidden rounded-2xl border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border p-5"><div><h2 className="text-lg font-extrabold text-foreground">Recent trading activity</h2><p className="mt-1 text-xs text-muted-foreground">Trade records synchronized from your linked MT5 account.</p></div><Activity size={19} className="text-primary" /></div>
          {tradesLoading ? <p className="p-5 text-sm text-muted-foreground">Loading trading activity…</p> : tradeError ? <p className="p-5 text-sm text-muted-foreground">Trading activity could not be loaded. Try refreshing the page.</p> : shownTrades.length === 0 ? <div className="p-7 text-center"><Activity size={24} className="mx-auto text-muted-foreground" /><p className="mt-3 text-sm font-semibold text-foreground">No trading activity yet</p><p className="mt-1 text-xs text-muted-foreground">Closed and open trades will appear here after your MT5 terminal syncs.</p></div> : <div className="divide-y divide-border">{shownTrades.map(trade => <div key={trade.id} className="flex items-center justify-between gap-3 p-4"><div className="min-w-0"><div className="flex items-center gap-2"><span className="font-bold text-foreground">{trade.symbol}</span><span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${trade.position_type === 'BUY' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>{trade.position_type}</span><span className="text-[11px] text-muted-foreground">{trade.status}</span></div><p className="mt-1 truncate text-xs text-muted-foreground">{new Date(trade.open_time).toLocaleString()} · {trade.total_volume} lots</p></div><span className={`shrink-0 font-mono text-sm font-bold tabular-nums ${(Number(trade.net_profit) || 0) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{money(trade.net_profit, accounts.find(account => account.id === trade.account_id)?.currency || 'USD')}</span></div>)}</div>}
          <div className="border-t border-border p-4"><Link to="/journal" className="inline-flex items-center gap-1 text-sm font-bold text-primary">View full journal <ChevronRight size={16} /></Link></div>
        </div>
        <aside className="space-y-4">
          <div className="rounded-2xl border border-border bg-surface p-5"><div className="flex items-center gap-2"><ShieldCheck size={19} className="text-emerald-500" /><h2 className="font-extrabold text-foreground">Account security</h2></div><p className="mt-3 text-sm leading-6 text-muted-foreground">ArcadeFX displays the account details received through your authenticated MT5 connection. Use your broker’s secure portal for money movement and account changes.</p><Link to="/bridge" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-primary">Manage MT5 connection <ExternalLink size={14} /></Link></div>
          <div className="rounded-2xl border border-border bg-surface p-5"><div className="flex items-center gap-2"><BarChart3 size={19} className="text-primary" /><h2 className="font-extrabold text-foreground">Performance tools</h2></div><p className="mt-2 text-sm text-muted-foreground">Explore your trading metrics, journals, and strategy analysis.</p><div className="mt-4 flex flex-wrap gap-2"><Link to="/dashboard/insights" className="rounded-lg bg-surface-subtle px-3 py-2 text-xs font-bold text-foreground hover:bg-surface-elevated">Dashboard insights</Link><Link to="/performance" className="rounded-lg bg-surface-subtle px-3 py-2 text-xs font-bold text-foreground hover:bg-surface-elevated">Performance</Link><Link to="/journal" className="rounded-lg bg-surface-subtle px-3 py-2 text-xs font-bold text-foreground hover:bg-surface-elevated">Journal</Link></div></div>
          <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-5"><div className="flex items-center gap-2"><CircleHelp size={18} className="text-primary" /><h2 className="text-sm font-bold text-foreground">About account activity</h2></div><p className="mt-2 text-xs leading-5 text-muted-foreground">Broker deposits, withdrawals, and transfers are not synchronized here. Recent activity shows trading records only.</p></div>
        </aside>
      </section>

      <BottomSheet isOpen={action !== null} onClose={closeAction} title={action ? actionTitles[action] : undefined} initialSnap="half" snapPoints={['half', 'full']}>
        {action === 'details' && activeAccount ? <div className="space-y-4 pt-3 text-sm"><p className="text-muted-foreground">These values come from the most recent MT5 sync.</p><dl className="grid grid-cols-2 gap-3">{[['Account number', activeAccount.account_number], ['Broker', activeAccount.broker_name], ['Server', activeAccount.server_name], ['Account type', activeAccount.account_type], ['Currency', activeAccount.currency], ['Leverage', `1:${activeAccount.leverage}`], ['Balance', money(activeAccount.balance, activeAccount.currency)], ['Equity', money(activeAccount.equity, activeAccount.currency)], ['Margin', money(activeAccount.margin, activeAccount.currency)], ['Free margin', money(activeAccount.free_margin, activeAccount.currency)], ['Margin level', `${Number(activeAccount.margin_level) || 0}%`], ['Last sync', accountSync(activeAccount)]].map(([label, value]) => <div key={label} className="rounded-xl bg-surface-subtle p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-semibold text-foreground">{value || '—'}</dd></div>)}</dl></div> : action === 'open' ? <div className="space-y-4 pt-3"><p className="text-sm leading-6 text-muted-foreground">ArcadeFX can connect an MT5 account you already have. It cannot open or provision broker accounts from this dashboard.</p><div className="rounded-xl border border-border bg-surface-subtle p-4"><p className="text-sm font-bold text-foreground">To connect an existing account</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Open the MT5 bridge, install or launch the companion, then sign in to your broker terminal there. Account information will appear after the first successful sync.</p></div><Link to="/bridge" onClick={closeAction} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white">Go to MT5 bridge <ChevronRight size={16} /></Link></div> : action ? <div className="space-y-4 pt-3"><p className="text-sm leading-6 text-muted-foreground">ArcadeFX does not have a broker funding integration, so this dashboard cannot initiate or confirm a {action}.</p>{activeAccount && <div className="rounded-xl border border-border bg-surface-subtle p-4"><p className="text-sm font-bold text-foreground">Selected account</p><p className="mt-1 text-sm text-muted-foreground">{activeAccount.broker_name} · {activeAccount.server_name} · {activeAccount.currency}</p><p className="mt-1 font-mono text-xs text-muted-foreground">Account {activeAccount.account_number}</p></div>}<div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4"><p className="text-sm font-bold text-foreground">Use your broker’s secure channels</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Visit your broker’s official website or app to manage funds. Verify the account and recipient details directly with the broker before confirming a transaction.</p></div></div> : null}
      </BottomSheet>
    </div>
  );
};

export default DashboardPage;
