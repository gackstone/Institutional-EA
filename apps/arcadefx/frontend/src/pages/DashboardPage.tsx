import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, BarChart3, BadgeCheck,
  BriefcaseBusiness, ChevronRight, CircleHelp, Clock3, ExternalLink, Eye, EyeOff,
  FileClock, LayoutDashboard, Monitor, Plus, RefreshCw, ShieldCheck, Smartphone,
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
  { id: 'transfer', label: 'Transfer', icon: ArrowLeftRight },
  { id: 'transactions', label: 'Transactions', icon: FileClock },
  { id: 'platforms', label: 'Trading platforms', icon: Monitor },
  { id: 'ea', label: 'Institutional EA', icon: Workflow }
];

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

const IntegrationStatus: React.FC<{ title: string; description: string; needed: string }> = ({ title, description, needed }) => (
  <div className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-5 sm:p-6">
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-primary"><CircleHelp size={20} /></span>
      <div className="min-w-0">
        <h3 className="font-bold text-foreground">{title}</h3>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p>
        <p className="mt-3 text-xs font-semibold text-muted-foreground">Needed to enable: {needed}</p>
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
        <p className="mt-2 text-sm leading-6 text-muted-foreground">{demo ? 'Demo provisioning and virtual balances will be connected after the broker provides its demo-account API.' : 'Real account opening and provider-confirmed account information will be connected after broker integration and compliance review.'}</p>
        <button onClick={onOpen} className="mt-5 inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-foreground hover:bg-surface-elevated"><Plus size={16} />{demo ? 'Prepare demo account' : 'Open real account'}</button>
      </div>
    </div>
  );
};

export const DashboardPage: React.FC = () => {
  const { accounts, isLoadingAccounts, refreshAccounts, selectedAccountId, setSelectedAccountId } = useAccounts();
  const navigate = useNavigate();
  const [section, setSection] = useState<DashboardSection>('overview');
  const [category, setCategory] = useState<AccountCategory>('REAL');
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
  const setAccountActionSection = (next: DashboardSection, account?: TradingAccount) => {
    if (account) setSelectedAccountId(account.id);
    setSection(next);
  };
  const tradeAccount = (account: TradingAccount) => { setSelectedAccountId(account.id); navigate('/bot'); };

  const sectionCopy: Record<DashboardSection, { eyebrow: string; title: string; description: string }> = {
    overview: { eyebrow: 'Personal area', title: 'Overview', description: 'Manage your trading accounts, platforms, and Institutional EA services from one place.' },
    accounts: { eyebrow: 'Account management', title: 'My accounts', description: 'Keep real, demo, and externally linked MT5 accounts clearly separated.' },
    wallet: { eyebrow: 'Internal funds', title: 'Wallets', description: 'Manage separate USD and KES internal wallet records, manual funding requests, and wallet transfers.' },
    deposit: { eyebrow: 'Account funding', title: 'Deposit', description: 'Deposit workflows will connect to the contracted broker and supported payment provider.' },
    withdraw: { eyebrow: 'Account funding', title: 'Withdraw', description: 'Review withdrawal eligibility and status after provider integration is available.' },
    transfer: { eyebrow: 'Move funds', title: 'Transfer between accounts', description: 'Transfers will be limited to verified accounts and broker-supported routes.' },
    transactions: { eyebrow: 'Activity', title: 'Transaction history', description: 'Funding transactions will appear here after the broker integration is connected.' },
    platforms: { eyebrow: 'Trading access', title: 'Trading platforms', description: 'Connect your existing MT5 desktop terminal or use a supported broker platform.' },
    ea: { eyebrow: 'Optional trading service', title: 'Institutional EA', description: 'Manage your EA service independently from your trading account ownership.' }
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
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => refreshAccounts()} disabled={isLoadingAccounts} className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-elevated disabled:opacity-60"><RefreshCw size={16} className={isLoadingAccounts ? 'animate-spin' : ''} />Refresh accounts</button>
          <button type="button" onClick={() => { setSection('accounts'); setCategory('REAL'); openAction('open'); }} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:brightness-110"><Plus size={17} />Open account</button>
        </div>
      </header>

      <nav aria-label="Personal area" className="-mx-1 flex gap-1 overflow-x-auto border-b border-border px-1 pb-2">
        {navigation.map(item => {
          const Icon = item.icon;
          return <button key={item.id} onClick={() => setSection(item.id)} aria-current={section === item.id ? 'page' : undefined} className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${section === item.id ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-surface-elevated hover:text-foreground'}`}><Icon size={16} />{item.label}</button>;
        })}
      </nav>

      {section === 'overview' && <div className="space-y-7">
        <section className="grid gap-4 md:grid-cols-3">
          {(['REAL', 'DEMO'] as const).map(kind => <article key={kind} className="rounded-2xl border border-border bg-surface p-5">
            <div className="flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{kind === 'REAL' ? 'Real accounts' : 'Demo accounts'}</span><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${kind === 'REAL' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-blue-500/10 text-blue-600'}`}>{categorizedAccounts[kind].length} accounts</span></div>
            <p className="mt-4 text-2xl font-extrabold text-foreground">Provider setup pending</p>
            <p className="mt-1 text-xs text-muted-foreground">{kind === 'REAL' ? 'Real balances will display when verified by the broker.' : 'Virtual balances will display after demo provisioning is connected.'}</p>
            <button onClick={() => { setSection('accounts'); setCategory(kind); }} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-primary">View {kind.toLowerCase()} accounts <ChevronRight size={15} /></button>
          </article>)}
          <article className="rounded-2xl border border-border bg-surface p-5"><div className="flex items-center justify-between"><span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">External MT5</span><span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[10px] font-bold text-amber-600">Environment unclassified</span></div><p className="mt-4 text-2xl font-extrabold text-foreground">{categorizedAccounts.EXTERNAL.length} linked</p><p className="mt-1 text-xs text-muted-foreground">Existing accounts remain connected without guessing real or demo status.</p><button onClick={() => { setSection('accounts'); setCategory('EXTERNAL'); }} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-primary">View linked accounts <ChevronRight size={15} /></button></article>
        </section>

        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold text-foreground">Existing MT5 balances</h2><p className="mt-1 text-sm text-muted-foreground">Shown by currency. These legacy accounts are not classified as real or demo by the current provider sync.</p></div><button onClick={() => { setSection('accounts'); setCategory('EXTERNAL'); }} className="text-sm font-bold text-primary">Manage connections</button></div>
          {isLoadingAccounts && accounts.length === 0 ? <p className="mt-5 text-sm text-muted-foreground">Loading account information…</p> : externalBalances.length ? <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{externalBalances.map(([currency, total]) => <div key={currency} className="rounded-xl bg-surface-subtle p-4"><p className="text-xs font-semibold text-muted-foreground">{currency} · {total.count} linked {total.count === 1 ? 'account' : 'accounts'}</p><p className="mt-2 text-2xl font-extrabold tabular-nums text-foreground">{money(total.balance, currency)}</p><p className="mt-1 text-xs text-muted-foreground">Equity {money(total.equity, currency)}</p></div>)}</div> : <p className="mt-5 rounded-xl bg-surface-subtle p-4 text-sm text-muted-foreground">No external MT5 account is linked. You can connect an existing terminal under My accounts.</p>}
        </section>

        <section className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)]">
          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border p-5"><div><h2 className="text-lg font-extrabold text-foreground">Recent trading activity</h2><p className="mt-1 text-xs text-muted-foreground">Trade records synchronized from existing MT5 connections.</p></div><Activity size={19} className="text-primary" /></div>
            {tradesLoading ? <p className="p-5 text-sm text-muted-foreground">Loading trading activity…</p> : tradeError ? <p className="p-5 text-sm text-muted-foreground">Trading activity could not be loaded. Try refreshing the page.</p> : trades.length === 0 ? <div className="p-7 text-center"><Activity size={24} className="mx-auto text-muted-foreground" /><p className="mt-3 text-sm font-semibold text-foreground">No trading activity yet</p><p className="mt-1 text-xs text-muted-foreground">Trading records will appear after an MT5 terminal syncs.</p></div> : <div className="divide-y divide-border">{trades.slice(0, 6).map(trade => <div key={trade.id} className="flex items-center justify-between gap-3 p-4"><div className="min-w-0"><div className="flex items-center gap-2"><span className="font-bold text-foreground">{trade.symbol}</span><span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${trade.position_type === 'BUY' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-600'}`}>{trade.position_type}</span><span className="text-[11px] text-muted-foreground">{trade.status}</span></div><p className="mt-1 truncate text-xs text-muted-foreground">{new Date(trade.open_time).toLocaleString()} · {trade.total_volume} lots</p></div><span className={`shrink-0 font-mono text-sm font-bold tabular-nums ${(Number(trade.net_profit) || 0) >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>{money(trade.net_profit, accounts.find(account => account.id === trade.account_id)?.currency || 'USD')}</span></div>)}</div>}
            <div className="border-t border-border p-4"><Link to="/journal" className="inline-flex items-center gap-1 text-sm font-bold text-primary">View trading journal <ChevronRight size={16} /></Link></div>
          </div>
          <aside className="space-y-4"><IntegrationStatus title="Broker integration is not connected" description="Your real and demo account categories are ready in the dashboard. Accounts and balances will populate from verified broker data once the provider is configured." needed="broker API, sandbox, and approved customer onboarding" /><div className="rounded-2xl border border-border bg-surface p-5"><h2 className="font-extrabold text-foreground">Institutional EA stays optional</h2><p className="mt-2 text-sm text-muted-foreground">Account access and EA subscription are separate. Your current EA and MT5 connection tools remain available.</p><button onClick={() => setSection('ea')} className="mt-4 text-sm font-bold text-primary">Explore EA services <ChevronRight size={15} /></button></div></aside>
        </section>
      </div>}

      {section === 'accounts' && <div className="space-y-5">
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div><h2 className="font-extrabold text-foreground">Choose account environment</h2><p className="mt-1 text-xs text-muted-foreground">Unclassified legacy MT5 accounts stay in their own section.</p></div>
          <div role="tablist" aria-label="Account environment" className="flex rounded-xl bg-surface-subtle p-1">
            {(['REAL', 'DEMO', 'EXTERNAL'] as const).map(kind => <button key={kind} role="tab" aria-selected={category === kind} onClick={() => setCategory(kind)} className={`rounded-lg px-3 py-2 text-xs font-bold transition ${category === kind ? 'bg-surface text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{kind === 'EXTERNAL' ? `External MT5 (${categorizedAccounts.EXTERNAL.length})` : `${kind} (${categorizedAccounts[kind].length})`}</button>)}
          </div>
        </div>
        {category === 'DEMO' && <DemoAccountCenter />}
        {category === 'EXTERNAL' ? <div className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-extrabold text-foreground">Existing external connections</h2><p className="text-sm text-muted-foreground">This keeps current MT5 pairing compatible while broker-managed accounts are prepared.</p></div><Link to="/bridge" className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">Connect MT5 <ExternalLink size={15} /></Link></div>{isLoadingAccounts && accounts.length === 0 ? <p className="rounded-xl bg-surface p-5 text-sm text-muted-foreground">Loading linked accounts…</p> : categorizedAccounts.EXTERNAL.length ? <><div className="flex justify-end"><button type="button" onClick={() => setShowNumbers(value => !value)} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-surface-elevated" aria-label={showNumbers ? 'Hide account numbers' : 'Show account numbers'}>{showNumbers ? <EyeOff size={16} /> : <Eye size={16} />}{showNumbers ? 'Hide numbers' : 'Show numbers'}</button></div>{renderExistingAccounts(categorizedAccounts.EXTERNAL)}</> : <div className="rounded-2xl border border-dashed border-border-strong p-7 text-center"><p className="font-bold text-foreground">No external MT5 accounts connected</p><p className="mt-1 text-sm text-muted-foreground">Connect an existing terminal to sync account details and trades.</p></div>}</div> : <div className="space-y-4">{scopedAccounts.length > 0 && renderExistingAccounts(scopedAccounts)}{category === 'REAL' && scopedAccounts.length === 0 && <FutureAccountCard category={category} onOpen={() => openAction('open')} />}{category === 'REAL' && <IntegrationStatus title="Real account provisioning is being prepared" description="Real accounts require broker-confirmed creation and verified customer eligibility. Existing external MT5 accounts are not automatically moved into this category." needed="provider account API and test environment" />}</div>}
      </div>}

      {section === 'wallet' && <WalletCenter />}

      {(['deposit', 'withdraw', 'transfer'] as const).includes(section as 'deposit' | 'withdraw' | 'transfer') && <div className="grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,0.85fr)]">
        <section className="rounded-2xl border border-border bg-surface p-5 sm:p-7">
          <div className="mb-5 flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">{section === 'deposit' ? <ArrowDownLeft size={19} /> : section === 'withdraw' ? <ArrowUpRight size={19} /> : <ArrowLeftRight size={19} />}</span><div><h2 className="font-extrabold text-foreground">{section === 'deposit' ? 'Deposit to a real account' : section === 'withdraw' ? 'Withdraw from a real account' : 'Transfer between real accounts'}</h2><p className="mt-1 text-xs text-muted-foreground">Form structure prepared · submissions unavailable</p></div></div>
          <div className="space-y-4 opacity-75">
            {section === 'transfer' && <div className="grid gap-4 sm:grid-cols-2">{['From account', 'To account'].map(label => <label key={label} className="block text-xs font-semibold text-muted-foreground">{label}<select disabled className="mt-1.5 w-full rounded-xl border border-border bg-surface-subtle px-3 py-3 text-sm text-muted-foreground"><option>Broker connection required</option></select></label>)}</div>}
            {section !== 'transfer' && <label className="block text-xs font-semibold text-muted-foreground">Trading account<select disabled className="mt-1.5 w-full rounded-xl border border-border bg-surface-subtle px-3 py-3 text-sm text-muted-foreground"><option>Select a verified real account after provider setup</option></select></label>}
            <div className="grid gap-4 sm:grid-cols-2"><label className="block text-xs font-semibold text-muted-foreground">Amount<input disabled type="number" min="0" inputMode="decimal" placeholder="0.00" className="mt-1.5 w-full rounded-xl border border-border bg-surface-subtle px-3 py-3 text-sm text-muted-foreground" /></label><label className="block text-xs font-semibold text-muted-foreground">Currency<select disabled className="mt-1.5 w-full rounded-xl border border-border bg-surface-subtle px-3 py-3 text-sm text-muted-foreground"><option>Provided by broker account</option></select></label></div>
            {section === 'deposit' && <label className="block text-xs font-semibold text-muted-foreground">Payment method<select disabled className="mt-1.5 w-full rounded-xl border border-border bg-surface-subtle px-3 py-3 text-sm text-muted-foreground"><option>Available methods appear after provider setup</option></select></label>}
            {section === 'withdraw' && <label className="block text-xs font-semibold text-muted-foreground">Verified withdrawal destination<select disabled className="mt-1.5 w-full rounded-xl border border-border bg-surface-subtle px-3 py-3 text-sm text-muted-foreground"><option>Managed securely by the broker</option></select></label>}
            <button disabled className="w-full cursor-not-allowed rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white opacity-50">{section === 'deposit' ? 'Continue to payment' : section === 'withdraw' ? 'Submit withdrawal request' : 'Review transfer'}</button>
          </div>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">This is a layout preview for the future workflow. No money movement is started, and subscription payments are not trading-account deposits.</p>
        </section>
        <aside className="space-y-4"><IntegrationStatus title="Financial operations are not connected" description="No broker funding, withdrawal, or internal transfer API is configured. ArcadeFX will only enable these forms after provider validation, ownership checks, payment settlement, and reconciliation are implemented." needed="broker funding APIs, approved payment rails, sandbox testing, and compliance sign-off" /><div className="rounded-2xl border border-border bg-surface p-5"><div className="flex items-center gap-2"><ShieldCheck size={18} className="text-emerald-500" /><h3 className="font-bold text-foreground">Demo funds are not withdrawable</h3></div><p className="mt-2 text-xs leading-5 text-muted-foreground">Demo balances are virtual and kept outside real deposit, withdrawal, transfer, and transaction records.</p></div></aside>
      </div>}

      {section === 'transactions' && <div className="space-y-5"><div className="grid gap-3 sm:grid-cols-3">{['Deposits', 'Withdrawals', 'Transfers'].map(label => <div key={label} className="rounded-xl border border-border bg-surface p-4"><p className="text-xs font-semibold text-muted-foreground">{label}</p><p className="mt-2 text-sm font-bold text-foreground">Waiting for provider integration</p></div>)}</div><div className="rounded-2xl border border-border bg-surface p-6 sm:p-8"><div className="flex flex-col items-center text-center"><FileClock size={26} className="text-primary" /><h2 className="mt-3 font-extrabold text-foreground">No funding transactions available</h2><p className="mt-1 max-w-lg text-sm leading-6 text-muted-foreground">This history will show provider-confirmed deposits, withdrawals, and transfers, including references and final status. Existing MT5 trades remain in the trading journal.</p><Link to="/journal" className="mt-4 text-sm font-bold text-primary">View trading activity <ChevronRight size={15} /></Link></div></div></div>}

      {section === 'platforms' && <div className="grid gap-4 lg:grid-cols-2"><article className="rounded-2xl border border-border bg-surface p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><Monitor size={21} /></span><div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Existing platform connection</p><h2 className="font-extrabold text-foreground">MetaTrader 5 desktop</h2></div></div><p className="mt-4 text-sm leading-6 text-muted-foreground">Connect the MT5 terminal you already use to synchronize account information and trading activity with ArcadeFX.</p><Link to="/bridge" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">Open MT5 bridge <ExternalLink size={15} /></Link></article><article className="rounded-2xl border border-border bg-surface p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-subtle text-foreground"><Smartphone size={21} /></span><div><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Provider-specific access</p><h2 className="font-extrabold text-foreground">Mobile and web trading</h2></div></div><p className="mt-4 text-sm leading-6 text-muted-foreground">Official app links and server sign-in instructions will be added after the contracted broker and supported platforms are confirmed.</p><div className="mt-5 rounded-xl bg-surface-subtle p-3 text-xs text-muted-foreground">No trading password is requested or stored by ArcadeFX.</div></article><article className="rounded-2xl border border-border bg-surface p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600"><BadgeCheck size={21} /></span><h2 className="font-extrabold text-foreground">Current account connection</h2></div><p className="mt-3 text-sm text-muted-foreground">{accounts.length} external MT5 {accounts.length === 1 ? 'account' : 'accounts'} linked.</p><p className="mt-1 text-xs text-muted-foreground">No account environment is assumed unless returned by a verified provider.</p><button onClick={() => { setSection('accounts'); setCategory('EXTERNAL'); }} className="mt-4 text-sm font-bold text-primary">Manage connections <ChevronRight size={15} /></button></article></div>}

      {section === 'ea' && <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.8fr)]"><section className="rounded-2xl border border-border bg-surface p-5 sm:p-7"><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary"><Workflow size={22} /></span><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Optional service</p><h2 className="text-xl font-extrabold text-foreground">Institutional EA</h2></div></div><p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">Your trading account and EA subscription are separate. Existing EA authorization, local risk limits, bridge pairing, and bot controls remain in place while account provisioning is prepared.</p><div className="mt-5 flex flex-wrap gap-2"><Link to="/bot" className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">Open EA controls</Link><Link to="/subscription" className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold text-foreground">Manage subscription</Link></div></section><IntegrationStatus title="New-account EA activation will follow broker setup" description="Future account activation can check EA subscription eligibility and provider compatibility without making an account subscription mandatory." needed="provider account identity and supported account compatibility rules" /></div>}

      <BottomSheet isOpen={action !== null} onClose={closeAction} title={action === 'details' && activeAccount ? `Account ${activeAccount.account_number}` : action === 'open' ? `Prepare ${category.toLowerCase()} account` : 'Account details'} initialSnap="half" snapPoints={['half', 'full']}>
        {action === 'details' && activeAccount ? <div className="space-y-4 pt-3 text-sm"><p className="text-muted-foreground">Existing linked account data from the most recent MT5 sync.</p><dl className="grid grid-cols-2 gap-3">{[['Account number', activeAccount.account_number], ['Broker', activeAccount.broker_name], ['Server', activeAccount.server_name], ['Environment', 'Unclassified by current sync'], ['Account type', activeAccount.account_type], ['Currency', activeAccount.currency], ['Leverage', `1:${activeAccount.leverage}`], ['Balance', money(activeAccount.balance, activeAccount.currency)], ['Equity', money(activeAccount.equity, activeAccount.currency)], ['Margin', money(activeAccount.margin, activeAccount.currency)], ['Free margin', money(activeAccount.free_margin, activeAccount.currency)], ['Last sync', accountSync(activeAccount)]].map(([label, value]) => <div key={label} className="rounded-xl bg-surface-subtle p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-semibold text-foreground">{value || '—'}</dd></div>)}</dl></div> : <div className="space-y-4 pt-3"><p className="text-sm leading-6 text-muted-foreground">This area is prepared for the future {category.toLowerCase()} account-opening flow. No request is sent and no account is created yet.</p><IntegrationStatus title={category === 'DEMO' ? 'Demo setup is pending' : 'Broker setup is pending'} description={category === 'DEMO' ? 'Virtual account identifiers and balances must come from the connected demo provider or a separately approved simulator.' : 'Real account creation must be confirmed by the contracted broker and customer eligibility checks.'} needed="official provider sandbox and account provisioning contract" /><button onClick={closeAction} className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-foreground">Close</button></div>}
      </BottomSheet>
    </div>
  );
};

export default DashboardPage;
