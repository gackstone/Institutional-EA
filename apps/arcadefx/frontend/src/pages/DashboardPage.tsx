import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, BriefcaseBusiness, ChevronRight, ExternalLink, LayoutDashboard, Plus, RefreshCw, type LucideIcon } from 'lucide-react';
import { BottomSheet } from '../components/common/BottomSheet';
import { useAccounts } from '../context/AccountContext';
import { TradingAccount } from '../types';

type DashboardSection = 'overview' | 'accounts';
type AccountAction = 'open' | 'details' | 'withdraw';

const navigation: Array<{ id: DashboardSection; label: string; icon: LucideIcon }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'accounts', label: 'My accounts', icon: BriefcaseBusiness }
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

const accountSync = (account: TradingAccount) => {
  if (!account.last_synced_at) return 'Waiting for first sync';
  const time = new Date(account.last_synced_at);
  if (!Number.isFinite(time.getTime())) return 'Last sync unavailable';
  return `Last synced ${time.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`;
};

export const DashboardPage: React.FC = () => {
  const { accounts, isLoadingAccounts, accountsError, refreshAccounts, selectedAccountId, setSelectedAccountId } = useAccounts();
  const navigate = useNavigate();
  const [section, setSection] = useState<DashboardSection>('overview');
  const [action, setAction] = useState<AccountAction | null>(null);
  const [activeAccount, setActiveAccount] = useState<TradingAccount | null>(null);
  const [showNumbers, setShowNumbers] = useState(false);

  const openAction = (next: AccountAction, account?: TradingAccount) => { setActiveAccount(account || null); setAction(next); };
  const closeAction = () => { setAction(null); setActiveAccount(null); };

  const renderAccounts = (items: TradingAccount[]) => items.map(account => (
    <article key={account.id} className={`rounded-2xl border bg-surface p-4 sm:p-5 ${selectedAccountId === account.id ? 'border-primary/50 ring-1 ring-primary/20' : 'border-border'}`}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <button onClick={() => setSelectedAccountId(selectedAccountId === account.id ? 'ALL' : account.id)} className="min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={`Filter activity to ${account.broker_name} account`}>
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
          <p className="mt-1 text-xs text-muted-foreground">{accountSync(account)}</p>
        </button>
        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          <div className="mr-2 min-w-[120px] lg:text-right"><p className="text-xs text-muted-foreground">Balance · {account.currency || '—'}</p><p className="font-mono text-lg font-extrabold tabular-nums text-foreground">{money(account.balance, account.currency)}</p></div>
          <button onClick={() => { setSelectedAccountId(account.id); navigate('/bot'); }} className="rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Trade</button>
          <button onClick={() => openAction('details', account)} className="rounded-xl border border-border px-3.5 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Details</button>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs sm:grid-cols-4">
        <div><span className="text-muted-foreground">Equity</span><p className="mt-1 font-semibold tabular-nums text-foreground">{money(account.equity, account.currency)}</p></div>
        <div><span className="text-muted-foreground">Free margin</span><p className="mt-1 font-semibold tabular-nums text-foreground">{money(account.free_margin, account.currency)}</p></div>
        <div><span className="text-muted-foreground">Leverage</span><p className="mt-1 font-semibold text-foreground">1:{Number(account.leverage) || '—'}</p></div>
        <div><span className="text-muted-foreground">Account type</span><p className="mt-1 font-semibold text-foreground">{account.account_type || '—'}</p></div>
      </div>
    </article>
  ));

  const title = section === 'overview' ? 'Overview' : 'My accounts';

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 pb-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">{section === 'overview' ? 'Personal area' : 'Account management'}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">{title}</h1>
          {section === 'accounts' && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">View your connected trading accounts.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => openAction('withdraw')} className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60" aria-label="Withdraw (provider setup placeholder)"><ArrowUpRight size={16} />Withdraw</button>
          <button type="button" onClick={() => openAction('open')} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"><Plus size={17} />Open account</button>
        </div>
      </header>

      <nav aria-label="Personal area" className="dashboard-section-nav -mx-1 flex gap-1 overflow-x-auto border-b border-border px-1 pb-2">
        {navigation.map(item => {
          const Icon = item.icon;
          return <button key={item.id} data-nav-section onClick={() => setSection(item.id)} aria-current={section === item.id ? 'page' : undefined} className={`dashboard-section-link inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${section === item.id ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-surface-elevated hover:text-foreground'}`}><Icon size={16} />{item.label}</button>;
        })}
      </nav>

      {section === 'overview' && (
        <section aria-labelledby="trading-access-title" className="grid gap-5 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-7">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">Trading access</p>
            <h2 id="trading-access-title" className="mt-2 text-xl font-extrabold text-foreground">Connect your trading platform</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Connect your existing MT5 desktop terminal or use a supported broker platform.</p>
          </div>
          <Link to="/bridge" className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">Connect MT5 <ExternalLink size={15} /></Link>
        </section>
      )}

      {section === 'accounts' && (
        <section aria-labelledby="my-accounts-title" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="my-accounts-title" className="text-lg font-extrabold text-foreground">Connected accounts</h2>
            {accounts.length > 0 && <button type="button" onClick={() => setShowNumbers(value => !value)} className="rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">{showNumbers ? 'Hide account numbers' : 'Show account numbers'}</button>}
          </div>
          {accountsError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-muted-foreground"><span>{accountsError}</span><button type="button" disabled={isLoadingAccounts} onClick={() => void refreshAccounts()} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 font-semibold text-foreground hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"><RefreshCw size={14} className={isLoadingAccounts ? 'animate-spin' : ''} />Retry</button></div>}
          {isLoadingAccounts && accounts.length === 0 ? <p role="status" className="rounded-2xl bg-surface p-5 text-sm text-muted-foreground">Loading accounts…</p> : accounts.length > 0 ? <div className="space-y-3">{renderAccounts(accounts)}</div> : accountsError ? null : <div className="rounded-2xl border border-dashed border-border-strong bg-surface p-7 text-center sm:p-9"><h3 className="text-lg font-extrabold text-foreground">No linked accounts yet</h3><p className="mt-2 text-sm text-muted-foreground">Connect a trading account to see it here.</p><button type="button" onClick={() => openAction('open')} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Plus size={16} />Open account</button></div>}
        </section>
      )}

      <BottomSheet isOpen={action !== null} onClose={closeAction} title={action === 'details' && activeAccount ? `Account ${activeAccount.account_number}` : action === 'withdraw' ? 'Withdraw' : 'Open account'} initialSnap="half" snapPoints={['half', 'full']}>
        {action === 'details' && activeAccount ? <div className="space-y-4 pt-3 text-sm"><p className="text-muted-foreground">Details from the most recent MT5 sync.</p><dl className="grid grid-cols-2 gap-3">{[['Account number', showNumbers ? activeAccount.account_number : `••••${String(activeAccount.account_number || '').slice(-4)}`], ['Broker', activeAccount.broker_name], ['Server', activeAccount.server_name], ['Account type', activeAccount.account_type], ['Currency', activeAccount.currency], ['Leverage', `1:${activeAccount.leverage}`], ['Balance', money(activeAccount.balance, activeAccount.currency)], ['Equity', money(activeAccount.equity, activeAccount.currency)], ['Margin', money(activeAccount.margin, activeAccount.currency)], ['Free margin', money(activeAccount.free_margin, activeAccount.currency)], ['Last sync', accountSync(activeAccount)]].map(([label, value]) => <div key={label} className="rounded-xl bg-surface-subtle p-3"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 break-words font-semibold text-foreground">{value || '—'}</dd></div>)}</dl></div> : action === 'withdraw' ? <div className="space-y-3 pt-3"><p className="text-sm leading-6 text-muted-foreground">Withdrawals are not connected to a supported broker or payout provider yet. No withdrawal request or money movement was started.</p><p role="status" className="rounded-xl bg-surface-subtle p-3 text-xs text-muted-foreground">Withdrawal setup placeholder</p><button type="button" onClick={closeAction} className="rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Close</button></div> : <div className="space-y-4 pt-3"><p className="text-sm leading-6 text-muted-foreground">Account opening will be connected when the supported broker’s verified onboarding flow is available. No account is created from this placeholder.</p><Link to="/bridge" onClick={closeAction} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">Connect an existing MT5 account <ChevronRight size={16} /></Link></div>}
      </BottomSheet>
    </div>
  );
};

export default DashboardPage;
