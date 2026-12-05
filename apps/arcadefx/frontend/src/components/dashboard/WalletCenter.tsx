import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, RefreshCw, Wallet as WalletIcon } from 'lucide-react';
import { api } from '../../services/api';

type WalletRow = { id: string; currency: 'KES' | 'USD'; balance: string; available: string; reserved: string; status: string };
type PaymentMethod = { id: string; label: string; instructions: string; currency: 'KES' | 'USD'; kind: string; minAmount: string; maxAmount: string | null };
const currencyMoney = (amount: string | number, currency: string) => {
  const value = Number(amount);
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2 }).format(value); }
  catch { return `${currency} ${value.toFixed(2)}`; }
};

type WalletPanel = 'wallet' | 'deposit' | 'withdraw' | 'transfer' | 'history';
export const WalletCenter: React.FC<{ initialPanel?: WalletPanel }> = ({ initialPanel = 'wallet' }) => {
  const [wallets, setWallets] = useState<WalletRow[]>([]);
  const [enabled, setEnabled] = useState(false);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [withdrawalMethods, setWithdrawalMethods] = useState<PaymentMethod[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [historyFilters, setHistoryFilters] = useState({ kind: '', status: '', currency: '', from: '', to: '' });
  const [panel, setPanel] = useState<WalletPanel>(initialPanel);
  const [currency, setCurrency] = useState<'USD' | 'KES'>('USD');
  const [methodId, setMethodId] = useState('');
  const [amount, setAmount] = useState('');
  const [senderName, setSenderName] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [payoutName, setPayoutName] = useState('');
  const [payoutDetails, setPayoutDetails] = useState('');
  const [sourceWallet, setSourceWallet] = useState('');
  const [destinationWallet, setDestinationWallet] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [walletResult, depositResult, withdrawalResult, transactionResult] = await Promise.all([
        api.getWallets(), api.getWalletPaymentMethods('DEPOSIT'), api.getWalletPaymentMethods('WITHDRAWAL'), api.getWalletTransactions({ limit: panel === 'history' ? 100 : 12, ...historyFilters, to: historyFilters.to ? `${historyFilters.to}T23:59:59` : '' })
      ]);
      setWallets(walletResult.wallets || []); setEnabled(walletResult.enabled);
      setMethods(depositResult.methods || []); setWithdrawalMethods(withdrawalResult.methods || []);
      setTransactions(transactionResult.transactions || []);
      setSourceWallet(current => current || walletResult.wallets?.[0]?.id || '');
      setDestinationWallet(current => current || walletResult.wallets?.[1]?.id || '');
    } catch (err: any) { setError(err.message || 'Wallet information could not be loaded.'); }
    finally { setLoading(false); }
  }, [historyFilters, panel]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const available = panel === 'withdraw' ? withdrawalMethods : methods;
    setMethodId(available.find(item => item.currency === currency)?.id || '');
  }, [panel, currency, methods, withdrawalMethods]);

  const selectedWallet = wallets.find(wallet => wallet.currency === currency);
  const sameCurrencyWallets = useMemo(() => wallets.filter(wallet => wallet.currency === currency), [wallets, currency]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(''); setMessage(''); setSubmitting(true);
    const idempotencyKey = crypto.randomUUID();
    try {
      if (panel === 'deposit') {
        await api.submitWalletDeposit({ currency, amount, methodId, senderName, paymentReference, paymentDate }, idempotencyKey);
        setMessage('Deposit request submitted. It remains pending until an administrator independently verifies it.');
      } else if (panel === 'withdraw') {
        await api.submitWalletWithdrawal({ currency, amount, methodId, payoutDetails: { recipientName: payoutName, destination: payoutDetails } }, idempotencyKey);
        setMessage('Withdrawal request submitted. The requested funds are reserved while it is reviewed.');
      } else if (panel === 'transfer') {
        await api.transferWallets({ sourceWalletId: sourceWallet, destinationWalletId: destinationWallet, amount }, idempotencyKey);
        setMessage('Internal wallet transfer completed.');
      }
      setAmount(''); setSenderName(''); setPaymentReference(''); setPayoutName(''); setPayoutDetails(''); await load();
    } catch (err: any) { setError(err.message || 'The request could not be completed.'); }
    finally { setSubmitting(false); }
  };

  const nav: Array<{ id: typeof panel; label: string }> = [
    { id: 'wallet', label: 'Balances' }, { id: 'deposit', label: 'Deposit request' }, { id: 'withdraw', label: 'Withdrawal' }, { id: 'transfer', label: 'Transfer' }, { id: 'history', label: 'History' }
  ];
  const card = (title: string, icon: React.ReactNode, children: React.ReactNode) => <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6"><div className="mb-4 flex items-center gap-2 text-foreground">{icon}<h2 className="font-extrabold">{title}</h2></div>{children}</section>;

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-bold text-foreground">ArcadeFX internal wallets</p><p className="mt-1 text-xs text-muted-foreground">These are internal account records; balances are not broker-held funds.</p></div><button onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-semibold text-foreground"><RefreshCw size={15} className={loading ? 'animate-spin' : ''} />Refresh</button></div>
    <nav aria-label="Wallet actions" className="flex gap-1 overflow-x-auto border-b border-border pb-2">{nav.map(item => <button key={item.id} onClick={() => { setPanel(item.id); setError(''); setMessage(''); }} aria-current={panel === item.id ? 'page' : undefined} className={`shrink-0 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${panel === item.id ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-surface-elevated'}`}>{item.label}</button>)}</nav>
    {!enabled && <div role="status" className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 text-sm text-muted-foreground">Wallet requests are disabled by the operator. Balances and history remain read-only until the financial workflow is enabled.</div>}
    {error && <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-600">{error}</div>}
    {message && <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-700">{message}</div>}
    {panel === 'wallet' && <>
      <div className="grid gap-4 md:grid-cols-2">{wallets.map(wallet => card(`${wallet.currency} wallet`, <WalletIcon size={18} className="text-primary" />, <><div className="grid grid-cols-3 gap-3"><div><p className="text-xs text-muted-foreground">Total balance</p><p className="mt-1 text-lg font-extrabold tabular-nums text-foreground">{currencyMoney(wallet.balance, wallet.currency)}</p></div><div><p className="text-xs text-muted-foreground">Available</p><p className="mt-1 text-sm font-bold tabular-nums text-foreground">{currencyMoney(wallet.available, wallet.currency)}</p></div><div><p className="text-xs text-muted-foreground">Reserved</p><p className="mt-1 text-sm font-bold tabular-nums text-foreground">{currencyMoney(wallet.reserved, wallet.currency)}</p></div></div><p className="mt-4 text-xs text-muted-foreground">Status: {wallet.status}</p></>))}</div>
      {card('Recent wallet activity', <ArrowLeftRight size={18} className="text-primary" />, transactions.length ? <div className="divide-y divide-border">{transactions.slice(0, 6).map(transaction => <div key={transaction.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold text-foreground">{transaction.kind} · {transaction.status}</p><p className="mt-0.5 text-xs text-muted-foreground">{transaction.reference} · {new Date(transaction.createdAt).toLocaleString()}</p></div><span className="font-mono text-sm font-bold text-foreground">{currencyMoney(transaction.amount, transaction.currency)}</span></div>)}</div> : <p className="text-sm text-muted-foreground">No internal wallet activity yet.</p>)}
    </>}
    {panel === 'history' && card('Financial history', <ArrowLeftRight size={18} className="text-primary" />, <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <select aria-label="Filter by transaction type" value={historyFilters.kind} onChange={e => setHistoryFilters({ ...historyFilters, kind: e.target.value })} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs"><option value="">All types</option><option value="DEPOSIT">Deposits</option><option value="WITHDRAWAL">Withdrawals</option><option value="TRANSFER">Transfers</option></select>
        <select aria-label="Filter by status" value={historyFilters.status} onChange={e => setHistoryFilters({ ...historyFilters, status: e.target.value })} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs"><option value="">All statuses</option>{['PENDING','UNDER_REVIEW','APPROVED','PROCESSING','PAID','REJECTED','FAILED','COMPLETED'].map(status => <option key={status}>{status}</option>)}</select>
        <select aria-label="Filter by currency" value={historyFilters.currency} onChange={e => setHistoryFilters({ ...historyFilters, currency: e.target.value })} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs"><option value="">All currencies</option><option>USD</option><option>KES</option></select>
        <input aria-label="Start date" type="date" value={historyFilters.from} onChange={e => setHistoryFilters({ ...historyFilters, from: e.target.value })} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs" />
        <input aria-label="End date" type="date" value={historyFilters.to} onChange={e => setHistoryFilters({ ...historyFilters, to: e.target.value })} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs" />
      </div>
      {transactions.length ? <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="py-2">Reference</th><th>Type</th><th>Status</th><th>Amount</th><th>Date</th></tr></thead><tbody className="divide-y divide-border">{transactions.map(row => <tr key={row.id}><td className="py-3 font-mono text-xs">{row.reference}</td><td>{row.kind}</td><td>{row.status}</td><td>{currencyMoney(row.amount, row.currency)}</td><td>{new Date(row.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div> : <p className="text-sm text-muted-foreground">No wallet transactions match these filters.</p>}
    </div>)}
    {['deposit', 'withdraw', 'transfer'].includes(panel) && card(panel === 'deposit' ? 'Submit manual deposit evidence' : panel === 'withdraw' ? 'Request a manual withdrawal' : 'Transfer between internal wallets', panel === 'deposit' ? <ArrowDownLeft size={18} className="text-primary" /> : panel === 'withdraw' ? <ArrowUpRight size={18} className="text-primary" /> : <ArrowLeftRight size={18} className="text-primary" />, panel === 'transfer' && sameCurrencyWallets.length < 2 ? <div className="rounded-xl bg-surface-subtle p-4 text-sm leading-6 text-muted-foreground">There are no two same-currency internal wallets available to transfer between yet. USD and KES transfers are rejected; ArcadeFX does not convert currencies or move funds to external MT5 accounts.</div> : <form onSubmit={submit} className="space-y-4">
      {(panel === 'deposit' || panel === 'withdraw') && <div className="grid gap-4 sm:grid-cols-2"><label className="text-xs font-semibold text-muted-foreground">Wallet currency<select value={currency} onChange={event => setCurrency(event.target.value as 'USD' | 'KES')} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground"><option value="USD">USD</option><option value="KES">KES</option></select></label><label className="text-xs font-semibold text-muted-foreground">Amount<input type="number" required min="0.01" step="0.01" max={selectedWallet?.available || undefined} value={amount} onChange={event => setAmount(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground" /></label></div>}
      {panel === 'transfer' && <div className="grid gap-4 sm:grid-cols-3"><label className="text-xs font-semibold text-muted-foreground">Currency<select value={currency} onChange={event => setCurrency(event.target.value as 'USD' | 'KES')} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground"><option>USD</option><option>KES</option></select></label><label className="text-xs font-semibold text-muted-foreground">From wallet<select value={sourceWallet} onChange={event => setSourceWallet(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground">{sameCurrencyWallets.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.currency} · available {wallet.available}</option>)}</select></label><label className="text-xs font-semibold text-muted-foreground">To wallet<select value={destinationWallet} onChange={event => setDestinationWallet(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground">{sameCurrencyWallets.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.currency} · available {wallet.available}</option>)}</select></label><label className="text-xs font-semibold text-muted-foreground sm:col-span-3">Amount<input type="number" required min="0.01" step="0.01" value={amount} onChange={event => setAmount(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground" /></label></div>}
      {panel === 'deposit' && <><label className="block text-xs font-semibold text-muted-foreground">Configured payment method<select required value={methodId} onChange={event => setMethodId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground"><option value="">Select a {currency} payment method</option>{methods.filter(method => method.currency === currency).map(method => <option key={method.id} value={method.id}>{method.label} · min {method.minAmount}{method.maxAmount ? ` · max ${method.maxAmount}` : ''}</option>)}</select></label>{methods.find(method => method.id === methodId)?.instructions && <div className="whitespace-pre-wrap rounded-xl bg-surface-subtle p-4 text-sm leading-6 text-muted-foreground">{methods.find(method => method.id === methodId)?.instructions}</div>}<div className="grid gap-4 sm:grid-cols-3"><label className="text-xs font-semibold text-muted-foreground">Sender name<input required maxLength={120} value={senderName} onChange={event => setSenderName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm" /></label><label className="text-xs font-semibold text-muted-foreground">Payment reference<input required maxLength={120} value={paymentReference} onChange={event => setPaymentReference(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm" /></label><label className="text-xs font-semibold text-muted-foreground">Payment date<input required type="date" value={paymentDate} onChange={event => setPaymentDate(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm" /></label></div><p className="text-xs leading-5 text-muted-foreground">Submitting a reference is not proof of payment. Wallet credit occurs only after independent administrator verification.</p></>}
      {panel === 'withdraw' && <><label className="block text-xs font-semibold text-muted-foreground">Withdrawal method<select required value={methodId} onChange={event => setMethodId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground"><option value="">Select a {currency} withdrawal method</option>{withdrawalMethods.filter(method => method.currency === currency).map(method => <option key={method.id} value={method.id}>{method.label}</option>)}</select></label><div className="grid gap-4 sm:grid-cols-2"><label className="text-xs font-semibold text-muted-foreground">Recipient name<input required maxLength={120} value={payoutName} onChange={event => setPayoutName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm" /></label><label className="text-xs font-semibold text-muted-foreground">Payout destination details<input required maxLength={200} value={payoutDetails} onChange={event => setPayoutDetails(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm" /></label></div><p className="text-xs leading-5 text-muted-foreground">Payout details are encrypted at rest. Requested funds are reserved until an administrator records payout, rejection, or failure.</p></>}
      <button type="submit" disabled={!enabled || submitting || (!methodId && panel !== 'transfer')} className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{submitting ? 'Submitting…' : panel === 'deposit' ? 'Submit deposit request' : panel === 'withdraw' ? 'Request withdrawal' : 'Confirm transfer'}</button>
    </form>)}
  </div>;
};
