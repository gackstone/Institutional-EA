import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Activity, ArrowDownLeft, ArrowLeftRight, ArrowUpRight,
  BriefcaseBusiness, ChevronRight, CircleHelp, Clock3, ExternalLink, Eye, EyeOff,
  FileClock, LayoutDashboard, Monitor, Plus, RefreshCw, Smartphone,
  Wallet, Workflow, type LucideIcon
} from 'lucide-react';
import { BottomSheet } from '../components/common/BottomSheet';
import { WalletCenter } from '../components/dashboard/WalletCenter';
import { DemoAccountCenter } from '../components/dashboard/DemoAccountCenter';
import { useAccounts } from '../context/AccountContext';
import { api } from '../services/api';
import { ReconstructedTrade, TradingAccount } from '../types';

type DashboardSection = 'overview' | 'accounts' | 'wallet' | 'deposit' | 'withdraw' | 'transfer' | 'transactions' | 'platforms' | 'ea';
type AccountCategory = 'REAL' | 'DEMO' | 'EXTERNAL';
type AccountAction = 'open' | 'details';

const navigation: Array<{ id: DashboardSection; label: string; icon: LucideIcon }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'accounts', label: 'My accounts', icon: BriefcaseBusiness },
  { id: 'wallet', label: 'Internal wallet', icon: Wallet },
  { id: 'deposit', label: 'Deposit', icon: ArrowDownLeft },
  { id: 'withdraw', label: 'Withdraw', icon: ArrowUpRight },
  { id: 'transfer', label: 'Transfers', icon: ArrowLeftRight },
  { id: 'transactions', label: 'Transactions', icon: FileClock },
  { id: 'platforms', label: 'Trading Platform', icon: Monitor },
  { id: 'ea', label: 'Institutional EA', icon: Workflow }
];

const sectionPath: Record<DashboardSection, string> = {
  overview: '', accounts: 'accounts', wallet: 'wallet', deposit: 'deposit', withdraw: 'withdraw',
  transfer: 'transfers', transactions: 'transactions', platforms: 'trading-platform', ea: 'institutional-ea'
};
const routeSection: Record<string, DashboardSection> = {
  overview: 'overview', accounts: 'accounts', wallet: 'wallet', deposit: 'deposit', withdraw: 'withdraw',
  transfers: 'transfer', transactions: 'transactions', 'trading-platform': 'platforms', 'institutional-ea': 'ea'
};

const money = (value: number | undefined, currency: string) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '—';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency || ''} ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
};

// Only an explicit provider-supplied environment value is accepted. Legacy
// MT5 sync records do not contain this field, so they stay unclassified.
const getAccountCategory = (account: TradingAccount): AccountCategory => {
  const explicitMode = String(account.mode || account.trade_mode || '').trim().toUpperCase();
  if (account.is_demo === true || account.is_demo === 1 || explicitMode === 'DEMO') return 'DEMO';
  if (explicitMode === 'LIVE' || explicitMode === 'REAL') return 'REAL';
  return 'EXTERNAL';
};

const accountSync = (account: TradingAccount) => {
  if (!account.last_synced_at) return 'Waiting for first sync';
  const time = new Date(account.last_synced_at);
  if (!Number.isFinite(time.getTime())) return 'Last sync unavailable';
  return `Last synced ${time.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`;
};

const IntegrationStatus: React.FC<{ title: string; description: string }> = ({ title, description }) => (
  <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-5 sm:p-6">
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-primary"><CircleHelp size={20} /></span>
      <div className="min-w-0">
        <h3 className="font-bold text-foreground">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
      </div>
    </div>
  </div>
);

const FutureAccountCard: React.FC<{ category: 'REAL' | 'DEMO'; onOpen: () => void }> = ({ category, onOpen }) => {
  const demo = category === 'DEMO';
  return (
    <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-6 sm:p-8">
      <div className="mx-auto max-w-xl text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">{demo ? <Activity size={22} /> : <BriefcaseBusiness size={22} />}</span>
        <h3 className="mt-4 text-lg font-extrabold text-foreground">{demo ? 'Demo accounts will appear here' : 'Real accounts will appear here'}</h3>
        <p className="mt-2 text-sm text-muted-foreground">{demo ? 'Virtual balances are not available yet.' : 'Broker account opening is not available yet.'}</p>
        <button onClick={onOpen} className="mt-5 inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-foreground hover:bg-surface-elevated"><Plus size={16} />{demo ? 'Demo setup' : 'Open account'}</button>
      </div>
    </div>
  );
};

export const DashboardPage: React.FC = () => {
  const { accounts, accountsError, isLoadingAccounts, refreshAccounts, selectedAccountId, setSelectedAccountId } = useAccounts();
  const navigate = useNavigate();
  const { dashboardSection } = useParams<{ dashboardSection?: string }>();
  const section = (dashboardSection ? routeSection[dashboardSection] : undefined) || 'overview';
  const setSection = (next: DashboardSection) => navigate(next === 'overview' ? '/dashboard' : `/dashboard/${sectionPath[next]}`);
  const [walletRefreshKey, setWalletRefreshKey] = useState(0);
  const [category, setCategory] = useState<AccountCategory>('REAL');
  const [action, setAction] = useState<AccountAction | null>(null);
  const [activeAccount, setActiveAccount] = useState<TradingAccount | null>(null);
  const [showNumbers, setShowNumbers] = useState(false);
  const [trades, setTrades] = useState<ReconstructedTrade[]>([]);
  const [tradesLoading, setTradesLoading] = useState(true);
  const [tradeError, setTradeError] = useState(false);
  const [tradeRefreshKey, setTradeRefreshKey] = useState(0);
  const sectionNavRef = useRef<HTMLElement | null>(null);
  const navigationPausedRef = useRef(false);
  const resumeNavigationTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const nav = sectionNavRef.current;
    if (!nav) return;
    const timer = window.setInterval(() => {
      if (document.hidden || navigationPausedRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const items = Array.from(nav.querySelectorAll<HTMLElement>('[data-nav-section]'));
      const maxScroll = nav.scrollWidth - nav.clientWidth;
      if (maxScroll < 8 || items.length < 2) return;
      const current = nav.scrollLeft;
      const navLeft = nav.getBoundingClientRect().left;
      const positions = items.map(item => ({ item, left: item.getBoundingClientRect().left - navLeft + current }));
      const next = positions.find(position => position.left > current + 28);
      const previous = [...positions].reverse().find(position => position.left < current - 28);
      const forwardTarget = next ? next.left : maxScroll;
      const backwardTarget = previous ? previous.left : 0;
      const goForward = current >= maxScroll - 8 ? false : current <= 8 ? true : (nav.dataset.slideDirection !== 'backward');
      const target = goForward ? forwardTarget : backwardTarget;
      nav.dataset.slideDirection = goForward && forwardTarget < maxScroll - 8 ? 'forward' : !goForward && backwardTarget > 8 ? 'backward' : goForward ? 'backward' : 'forward';
      nav.scrollTo({ left: Math.max(0, Math.min(maxScroll, target)), behavior: 'smooth' });
    }, 3600);
    return () => {
      window.clearInterval(timer);
      if (resumeNavigationTimerRef.current !== null) window.clearTimeout(resumeNavigationTimerRef.current);
    };
  }, []);

  const pauseNavigationAfterInteraction = () => {
    navigationPausedRef.current = true;
    if (resumeNavigationTimerRef.current !== null) window.clearTimeout(resumeNavigationTimerRef.current);
    resumeNavigationTimerRef.current = window.setTimeout(() => { navigationPausedRef.current = false; }, 6000);
  };
  const resumeNavigationWhenPointerLeaves = () => {
    if (sectionNavRef.current?.contains(document.activeElement)) return;
    navigationPausedRef.current = false;
  };

  useEffect(() => {
    if (dashboardSection && !routeSection[dashboardSection]) navigate('/dashboard', { replace: true });
  }, [dashboardSection, navigate]);

  useEffect(() => {
    if (section !== 'overview') return;
    let cancelled = false;
    setTradesLoading(true);
    setTradeError(false);
    api.getTrades({ accountId: selectedAccountId, limit: 6 })
      .then((result: { trades?: ReconstructedTrade[] }) => { if (!cancelled) setTrades(Array.isArray(result?.trades) ? result.trades : []); })
      .catch(() => { if (!cancelled) { setTrades([]); setTradeError(true); } })
      .finally(() => { if (!cancelled) setTradesLoading(false); });
    return () => { cancelled = true; };
  }, [section, selectedAccountId, tradeRefreshKey]);

  const refreshOverview = () => {
    void refreshAccounts();
    setTradeRefreshKey(value => value + 1);
  };

  const categorizedAccounts = useMemo(() => ({
    REAL: accounts.filter(account => getAccountCategory(account) === 'REAL'),
    DEMO: accounts.filter(account => getAccountCategory(account) === 'DEMO'),
    EXTERNAL: accounts.filter(account => getAccountCategory(account) === 'EXTERNAL')
  }), [accounts]);

  const externalBalances = useMemo(() => {
    const grouped = new Map<string, { balance: number; equity: number; count: number }>();
    categorizedAccounts.EXTERNAL.forEach(account => {
      const currency = account.currency || 'USD';
      const total = grouped.get(currency) || { balance: 0, equity: 0, count: 0 };
      total.balance += Number(account.balance) || 0;
      total.equity += Number(account.equity) || 0;
      total.count += 1;
      grouped.set(currency, total);
    });
    return [...grouped.entries()];
  }, [categorizedAccounts.EXTERNAL]);

  const scopedAccounts = categorizedAccounts[category];
  const openAction = (next: AccountAction, account?: TradingAccount) => { setActiveAccount(account || null); setAction(next); };
  const closeAction = () => { setAction(null); setActiveAccount(null); };
  const tradeAccount = (account: TradingAccount) => { setSelectedAccountId(account.id); navigate('/bot'); };

  const sectionCopy: Record<DashboardSection, { eyebrow: string; title: string; description: string }> = {
    overview: { eyebrow: 'Personal area', title: 'Overview', description: 'Accounts and recent activity.' },
    accounts: { eyebrow: 'Accounts', title: 'My accounts', description: 'Manage linked and demo accounts.' },
    wallet: { eyebrow: 'Internal funds', title: 'Internal wallet', description: 'Balances and wallet requests.' },
    deposit: { eyebrow: 'Internal wallet', title: 'Deposit', description: 'Add funds to your wallet.' },
    withdraw: { eyebrow: 'Internal wallet', title: 'Withdraw', description: 'Request a wallet payout.' },
    transfer: { eyebrow: 'Internal wallet', title: 'Transfers', description: 'Move funds between wallets.' },
    transactions: { eyebrow: 'Internal wallet', title: 'Transactions', description: 'Review wallet activity.' },
    platforms: { eyebrow: 'Trading access', title: 'Trading Platform', description: 'Connect a trading platform.' },
    ea: { eyebrow: 'Trading tools', title: 'Institutional EA', description: 'Manage your EA service.' }
  };
  const current = sectionCopy[section];

  const renderExistingAccounts = (items: TradingAccount[]) => items.length === 0 ? null : (
    <div className="space-y-3">
      {items.map(account => (
        <article key={account.id} className={`rounded-2xl border bg-surface p-4 sm:p-5 ${selectedAccountId === account.id ? 'border-primary/50 ring-1 ring-primary/20' : 'border-border'}`}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <button onClick={() => setSelectedAccountId(selectedAccountId === account.id ? 'ALL' : account.id)} className="min-w-0 text-left" aria-label={`Filter activity to ${account.broker_name} account`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-blue-500/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-blue-600">MT5</span>
                <span className="rounded-full bg-surface-subtle px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">{account.account_type}</span>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${account.is_active ? 'bg-emerald-500/10 text-emerald-600' : 'bg-amber-500/10 text-amber-600'}`}>{account.is_active ? '● Linked' : '● Inactive'}</span>
              </div>
              <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-mono text-sm font-extrabold text-foreground">{showNumbers ? account.account_number : `••••${String(account.account_number || '').slice(-4)}`}</span>
                <span className="text-sm font-semibold text-foreground">{account.broker_name || 'Broker'}</span>
                <span className="text-sm text-muted-foreground">{account.server_name || 'Server unavailable'}</span>
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 size={13} />{accountSync(account)}</p>
            </button>
            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <div className="mr-2 min-w-[120px] lg:text-right"><p className="text-xs text-muted-foreground">Balance · {account.currency || '—'}</p><p className="font-mono text-lg font-extrabold tabular-nums text-foreground">{money(account.balance, account.currency)}</p></div>
              <button onClick={() => tradeAccount(account)} className="rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300">Trade</button>
              <button onClick={() => openAction('details', account)} className="rounded-xl border border-border px-3.5 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-elevated">Details</button>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs sm:grid-cols-4">
            <div><span className="text-muted-foreground">Equity</span><p className="mt-1 font-semibold tabular-nums text-foreground">{money(account.equity, account.currency)}</p></div>
            <div><span className="text-muted-foreground">Free margin</span><p className="mt-1 font-semibold tabular-nums text-foreground">{money(account.free_margin, account.currency)}</p></div>
            <div><span className="text-muted-foreground">Leverage</span><p className="mt-1 font-semibold text-foreground">1:{Number(account.leverage) || '—'}</p></div>
            <div><span className="text-muted-foreground">Environment</span><p className="mt-1 font-semibold text-foreground">{getAccountCategory(account) === 'EXTERNAL' ? 'Unclassified' : getAccountCategory(account)}</p></div>
          </div>
        </article>
      ))}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 pb-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{current.eyebrow}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">{current.title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{current.description}</p>
        </div>
        {section === 'overview' && <button type="button" onClick={refreshOverview} disabled={isLoadingAccounts || tradesLoading} className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-elevated disabled:opacity-60"><RefreshCw size={16} className={isLoadingAccounts || tradesLoading ? 'animate-spin' : ''} />Refresh</button>}
        {section === 'accounts' && category !== 'DEMO' && <button type="button" onClick={() => refreshAccounts()} disabled={isLoadingAccounts} className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-elevated disabled:opacity-60"><RefreshCw size={16} className={isLoadingAccounts ? 'animate-spin' : ''} />Refresh</button>}
        {section === 'platforms' && <div className="flex flex-wrap gap-2"><button type="button" onClick={() => refreshAccounts()} disabled={isLoadingAccounts} className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-elevated disabled:opacity-60"><RefreshCw size={16} className={isLoadingAccounts ? 'animate-spin' : ''} />Refresh accounts</button><button type="button" onClick={() => { setSection('accounts'); setCategory('REAL'); openAction('open'); }} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:brightness-110"><Plus size={17} />Open account</button></div>}
        {['wallet', 'deposit', 'withdraw', 'transfer', 'transactions'].includes(section) && <button type="button" onClick={() => setWalletRefreshKey(value => value + 1)} className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-elevated"><RefreshCw size={16} />Refresh</button>}
      </header>

      <nav ref={sectionNavRef} aria-label="Personal area" onPointerEnter={() => { navigationPausedRef.current = true; }} onPointerLeave={resumeNavigationWhenPointerLeaves} onFocusCapture={() => { navigationPausedRef.current = true; }} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) resumeNavigationWhenPointerLeaves(); }} onTouchStart={pauseNavigationAfterInteraction} onTouchMove={pauseNavigationAfterInteraction} onTouchEnd={pauseNavigationAfterInteraction} className="dashboard-section-nav -mx-1 flex gap-1 overflow-x-auto border-b border-border px-1 pb-2">
        {navigation.map(item => {
          const Icon = item.icon;
          return <button key={item.id} data-nav-section onClick={() => { pauseNavigationAfterInteraction(); setSection(item.id); }} aria-current={section === item.id ? 'page' : undefined} className={`dashboard-section-link inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${section === item.id ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-surface-elevated hover:text-foreground'}`}><Icon size={16} />{item.label}</button>;
        })}
      </nav>

      {section === 'overview' && <div className="space-y-7">
        <section className="grid gap-4 md:grid-cols-2">
          {(['REAL', 'DEMO'] as const).map(kind => <article key={kind} className="rounded-2xl border border-border bg-surface p-5">
            <div className="flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{kind === 'REAL' ? 'Real accounts' : 'Demo accounts'}</span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${kind === 'REAL' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-blue-500/10 text-blue-600'}`}>{categorizedAccounts[kind].length} accounts</span></div>
            <p className="mt-4 text-2xl font-extrabold text-foreground">{categorizedAccounts[kind].length} linked</p>
            <p className="mt-1 text-xs text-muted-foreground">{kind === 'REAL' ? 'Broker account setup pending.' : 'Virtual balances only.'}</p>
            <button onClick={() => { setSection('accounts'); setCategory(kind); }} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-primary">View <ChevronRight size={15} /></button>
          </article>)}
        </section>

        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold text-foreground">Linked MT5 balances</h2></div><button onClick={() => { setSection('accounts'); setCategory('EXTERNAL'); }} className="text-sm font-bold text-primary">View accounts</button></div>
          {accountsError ? <p role="alert" className="mt-5 text-sm text-rose-600">Couldn&apos;t load accounts. Use Refresh to retry.</p> : isLoadingAccounts && accounts.length === 0 ? <p className="mt-5 text-sm text-muted-foreground">Loading accounts…</p> : externalBalances.length ? <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{externalBalances.map(([currency, total]) => <div key={currency} className="rounded-xl bg-surface-subtle p-4"><p className="text-xs font-semibold text-muted-foreground">{currency} · {total.count} linked</p><p className="mt-2 text-2xl font-extrabold tabular-nums text-foreground">{money(total.balance, currency)}</p><p className="mt-1 text-xs text-muted-foreground">Equity {money(total.equity, currency)}</p></div>)}</div> : <p className="mt-5 rounded-xl bg-surface-subtle p-4 text-sm text-muted-foreground">No linked MT5 accounts.</p>}
        </section>

        <section className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)]">
          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border p-5"><h2 className="text-lg font-extrabold text-foreground">Recent trading activity</h2><Activity size={19} className="text-primary" /></div>
            {tradesLoading ? <p className="p-5 text-sm text-muted-foreground">Loading trades…</p> : tradeError ? <p className="p-5 text-sm text-muted-foreground">Couldn&apos;t load trades.</p> : trades.length === 0 ? <div className="p-7 text-center"><Activity size={24} className="mx-auto text-muted-foreground" /><p className="mt-3 text-sm font-semibold text-foreground">No trades yet</p></div> : <div className="divide-y divide-border">{trades.slice(0, 6).map(trade => <div key={trade.id} className="flex items-center justify-between gap-3 p-4"><div className="min-w-0"><div className="flex items-center gap-2"><span className="font-bold text-foreground">{trade.symbol}</span><span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${trade.position_type === 'BUY' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>{trade.position_type}</span><span className="text-[11px] text-muted-foreground">{trade.status}</span></div><p className="mt-1 truncate text-xs text-muted-foreground">{new Date(trade.open_time).toLocaleString()} · {trade.total_volume} lots</p></div><span className={`shrink-0 font-mono text-sm font-bold tabular-nums ${(Number(trade.net_profit) || 0) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{money(trade.net_profit, accounts.find(account => account.id === trade.account_id)?.currency || 'USD')}</span></div>)}</div>}
            <div className="border-t border-border p-4"><Link to="/journal" className="inline-flex items-center gap-1 text-sm font-bold text-primary">Journal <ChevronRight size={16} /></Link></div>
          </div>
          <aside><IntegrationStatus title="Broker connection pending" description="Verified account data will appear here after setup." /></aside>
        </section>
      </div>}

      {section === 'accounts' && <div className="space-y-5">
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div><h2 className="font-extrabold text-foreground">Account type</h2><p className="mt-1 text-xs text-muted-foreground">Linked accounts stay separate.</p></div>
          <div role="tablist" aria-label="Account environment" className="flex rounded-xl bg-surface-subtle p-1">
            {(['REAL', 'DEMO', 'EXTERNAL'] as const).map(kind => <button key={kind} role="tab" aria-selected={category === kind} onClick={() => setCategory(kind)} className={`rounded-lg px-3 py-2 text-xs font-bold transition ${category === kind ? 'bg-surface text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{kind === 'EXTERNAL' ? `External MT5 (${categorizedAccounts.EXTERNAL.length})` : `${kind} (${categorizedAccounts[kind].length})`}</button>)}
          </div>
        </div>
        {category === 'DEMO' && <DemoAccountCenter />}
        {category === 'EXTERNAL' ? <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-extrabold text-foreground">Linked MT5 accounts</h2></div>{accountsError ? <p role="alert" className="text-sm text-rose-600">Couldn&apos;t load accounts. Use Refresh to retry.</p> : isLoadingAccounts && accounts.length === 0 ? <p className="rounded-xl bg-surface p-5 text-sm text-muted-foreground">Loading accounts…</p> : categorizedAccounts.EXTERNAL.length ? <><div className="flex justify-end"><button type="button" onClick={() => setShowNumbers(value => !value)} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-surface-elevated" aria-label={showNumbers ? 'Hide account numbers' : 'Show account numbers'}>{showNumbers ? <EyeOff size={16} /> : <Eye size={16} />}{showNumbers ? 'Hide numbers' : 'Show numbers'}</button></div>{renderExistingAccounts(categorizedAccounts.EXTERNAL)}</> : <div className="rounded-2xl border border-dashed border-border-strong p-7 text-center"><p className="font-bold text-foreground">No linked accounts</p><Link to="/dashboard/trading-platform" className="mt-3 inline-flex text-sm font-semibold text-primary">Trading platform</Link></div>}</div> : <div className="space-y-4">{accountsError && category === 'REAL' ? <p role="alert" className="text-sm text-rose-600">Couldn&apos;t load accounts. Use Refresh to retry.</p> : <>{scopedAccounts.length > 0 && renderExistingAccounts(scopedAccounts)}{category === 'REAL' && scopedAccounts.length === 0 && <FutureAccountCard category={category} onOpen={() => openAction('open')} />}</>}</div>}
      </div>}

      {(['wallet', 'deposit', 'withdraw', 'transfer', 'transactions'] as const).includes(section as 'wallet' | 'deposit' | 'withdraw' | 'transfer' | 'transactions') && <WalletCenter key={section} initialPanel={section === 'deposit' ? 'deposit' : section === 'withdraw' ? 'withdraw' : section === 'transfer' ? 'transfer' : section === 'transactions' ? 'history' : 'wallet'} showNavigation={section === 'wallet'} refreshKey={walletRefreshKey} />}
      {section === 'platforms' && <div className="space-y-4"><div className="grid gap-4 lg:grid-cols-2"><article className="rounded-2xl border border-border bg-surface p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><Monitor size={21} /></span><div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Trading access</p><h2 className="font-extrabold text-foreground">MetaTrader 5</h2></div></div><p className="mt-4 text-sm text-muted-foreground">Connect your existing MT5 terminal.</p><Link to="/bridge" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">Open MT5 bridge <ExternalLink size={15} /></Link></article><article className="rounded-2xl border border-border bg-surface p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-subtle text-foreground"><Smartphone size={21} /></span><h2 className="font-extrabold text-foreground">Mobile and web</h2></div><p className="mt-4 text-sm text-muted-foreground">Broker links will appear after provider setup.</p><div className="mt-5 rounded-xl bg-surface-subtle p-3 text-xs text-muted-foreground">ArcadeFX never asks for your trading password.</div></article></div></div>}

      {section === 'ea' && <section className="rounded-2xl border border-border bg-surface p-5 sm:p-7"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><Workflow size={22} /></span><h2 className="text-xl font-extrabold text-foreground">Institutional EA</h2></div><p className="mt-4 max-w-2xl text-sm text-muted-foreground">Your EA tools and trading account are managed separately.</p><div className="mt-5 flex flex-wrap gap-2"><Link to="/bot" className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">EA controls</Link><Link to="/subscription" className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-foreground">Subscription</Link></div></section>}

      <BottomSheet isOpen={action !== null} onClose={closeAction} title={action === 'details' && activeAccount ? `Account ${activeAccount.account_number}` : action === 'open' ? `Prepare ${category.toLowerCase()} account` : 'Account details'} initialSnap="half" snapPoints={['half', 'full']}>
        {action === 'details' && activeAccount ? <div className="space-y-4 pt-3 text-sm"><dl className="grid grid-cols-2 gap-3">{[['Account number', activeAccount.account_number], ['Broker', activeAccount.broker_name], ['Server', activeAccount.server_name], ['Environment', 'Unclassified'], ['Account type', activeAccount.account_type], ['Currency', activeAccount.currency], ['Leverage', `1:${activeAccount.leverage}`], ['Balance', money(activeAccount.balance, activeAccount.currency)], ['Equity', money(activeAccount.equity, activeAccount.currency)], ['Margin', money(activeAccount.margin, activeAccount.currency)], ['Free margin', money(activeAccount.free_margin, activeAccount.currency)], ['Last sync', accountSync(activeAccount)]].map(([label, value]) => <div key={label} className="rounded-xl bg-surface-subtle p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-semibold text-foreground">{value || '—'}</dd></div>)}</dl></div> : <div className="space-y-4 pt-3"><p className="text-sm text-muted-foreground">Provider setup is pending.</p><IntegrationStatus title={category === 'DEMO' ? 'Demo setup pending' : 'Broker setup pending'} description="Account opening will be available after provider setup." /><button onClick={closeAction} className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-foreground">Close</button></div>}
      </BottomSheet>
    </div>
  );
};

export default DashboardPage;
