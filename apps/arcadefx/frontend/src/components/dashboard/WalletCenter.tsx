import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Wallet as WalletIcon } from 'lucide-react';
import { api } from '../../services/api';

type WalletRow = { id: string; currency: 'KES' | 'USD'; balance: string; available: string; reserved: string; status: string };
type PaymentMethod = { id: string; label: string; instructions: string; currency: 'KES' | 'USD'; kind: string; minAmount: string; maxAmount: string | null };
const currencyMoney = (amount: string | number, currency: string) => {
  const value = Number(amount);
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2 }).format(value); }
  catch { return `${currency} ${value.toFixed(2)}`; }
};

type WalletPanel = 'wallet' | 'deposit' | 'withdraw' | 'transfer' | 'history';
type WalletResult = Awaited<ReturnType<typeof api.getWallets>>;
type MethodsResult = Awaited<ReturnType<typeof api.getWalletPaymentMethods>>;
export const WalletCenter: React.FC<{ initialPanel?: WalletPanel; showNavigation?: boolean; refreshKey?: number }> = ({ initialPanel = 'wallet', showNavigation = true, refreshKey = 0 }) => {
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
  const lastRefreshKey = useRef(refreshKey);
  const loadGeneration = useRef(0);
  const walletCache = useRef<WalletResult | null>(null);
  const walletRequest = useRef<Promise<WalletResult> | null>(null);
  const methodsCache = useRef<Partial<Record<'DEPOSIT' | 'WITHDRAWAL', MethodsResult>>>({});
  const methodsRequests = useRef<Partial<Record<'DEPOSIT' | 'WITHDRAWAL', Promise<MethodsResult>>>>({});
  const transactionCache = useRef(new Map<string, any>());
  const transactionRequests = useRef(new Map<string, Promise<any>>());

  const fetchWallets = useCallback((force = false) => {
    if (force) walletCache.current = null;
    if (walletCache.current) return Promise.resolve(walletCache.current);
    if (!walletRequest.current) walletRequest.current = api.getWallets().then(result => {
      walletCache.current = result;
      return result;
    }).finally(() => { walletRequest.current = null; });
    return walletRequest.current;
  }, []);

  const fetchMethods = useCallback((kind: 'DEPOSIT' | 'WITHDRAWAL', force = false) => {
    if (force) delete methodsCache.current[kind];
    if (methodsCache.current[kind]) return Promise.resolve(methodsCache.current[kind]!);
    if (!methodsRequests.current[kind]) methodsRequests.current[kind] = api.getWalletPaymentMethods(kind).then(result => {
      methodsCache.current[kind] = result;
      return result;
    }).finally(() => { delete methodsRequests.current[kind]; });
    return methodsRequests.current[kind]!;
  }, []);

  const fetchTransactions = useCallback((params: Record<string, any>, force = false) => {
    const key = JSON.stringify(params);
    if (force) transactionCache.current.delete(key);
    if (transactionCache.current.has(key)) return Promise.resolve(transactionCache.current.get(key));
    if (!transactionRequests.current.has(key)) transactionRequests.current.set(key, api.getWalletTransactions(params).then(result => {
      transactionCache.current.set(key, result);
      return result;
    }).finally(() => { transactionRequests.current.delete(key); }));
    return transactionRequests.current.get(key)!;
  }, []);

  const load = useCallback(async (force = false) => {
    const generation = ++loadGeneration.current;
    setLoading(true);
    setError('');
    try {
      const walletResult = await fetchWallets(force);
      if (generation !== loadGeneration.current) return;
      setWallets(walletResult.wallets || []); setEnabled(walletResult.enabled);
      if (panel === 'deposit') {
        const result = await fetchMethods('DEPOSIT', force);
        if (generation !== loadGeneration.current) return;
        setMethods(result.methods || []);
      } else if (panel === 'withdraw') {
        const result = await fetchMethods('WITHDRAWAL', force);
        if (generation !== loadGeneration.current) return;
        setWithdrawalMethods(result.methods || []);
      } else if (panel === 'wallet' || panel === 'history') {
        const params = { limit: panel === 'history' ? 100 : 12, ...historyFilters, to: historyFilters.to ? `${historyFilters.to}T23:59:59` : '' };
        const result = await fetchTransactions(params, force);
        if (generation !== loadGeneration.current) return;
        setTransactions(result.transactions || []);
      }
      setSourceWallet(current => current || walletResult.wallets?.[0]?.id || '');
      setDestinationWallet(current => current || walletResult.wallets?.[1]?.id || '');
    } catch {
      if (generation === loadGeneration.current) setError('Couldn’t load wallet data.');
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
    }
  }, [fetchMethods, fetchTransactions, fetchWallets, historyFilters, panel]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (refreshKey !== lastRefreshKey.current) {
      lastRefreshKey.current = refreshKey;
      void load(true);
    }
  }, [refreshKey, load]);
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
        setMessage('Deposit request sent.');
      } else if (panel === 'withdraw') {
        await api.submitWalletWithdrawal({ currency, amount, methodId, payoutDetails: { recipientName: payoutName, destination: payoutDetails } }, idempotencyKey);
        setMessage('Withdrawal request sent.');
      } else if (panel === 'transfer') {
        await api.transferWallets({ sourceWalletId: sourceWallet, destinationWalletId: destinationWallet, amount }, idempotencyKey);
        setMessage('Transfer complete.');
      }
      setAmount(''); setSenderName(''); setPaymentReference(''); setPayoutName(''); setPayoutDetails(''); await load(true);
    } catch { setError('Request failed. Review the form and try again.'); }
    finally { setSubmitting(false); }
  };

  const nav: Array<{ id: typeof panel; label: string }> = [
    { id: 'wallet', label: 'Balances' }, { id: 'deposit', label: 'Deposit' }, { id: 'withdraw', label: 'Withdraw' }, { id: 'transfer', label: 'Transfer' }, { id: 'history', label: 'History' }
  ];
  const card = (title: string, icon: React.ReactNode, children: React.ReactNode) => <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6"><div className="mb-4 flex items-center gap-2 text-foreground">{icon}<h2 className="font-extrabold">{title}</h2></div>{children}</section>;

  return <div className="space-y-5">
    {showNavigation && <><p className="text-xs text-muted-foreground">Wallet balances are ArcadeFX records, not broker-held funds.</p><nav aria-label="Wallet actions" className="flex gap-1 overflow-x-auto border-b border-border pb-2">{nav.map(item => <button key={item.id} onClick={() => { setPanel(item.id); setError(''); setMessage(''); }} aria-current={panel === item.id ? 'page' : undefined} className={`shrink-0 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${panel === item.id ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-surface-elevated'}`}>{item.label}</button>)}</nav></>}
    {error ? <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-600">{error} Use Refresh to retry.</div> : message ? <div role="status" className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 text-sm text-emerald-700">{message}</div> : loading ? <div role="status" className="text-sm text-muted-foreground">Loading…</div> : !enabled && <div role="status" className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-sm text-muted-foreground">Wallet requests are disabled.</div>}
    {panel === 'wallet' && <>
      <div className="grid gap-4 md:grid-cols-2">{wallets.map(wallet => card(`${wallet.currency} wallet`, <WalletIcon size={18} className="text-primary" />, <><div className="grid grid-cols-3 gap-3"><div><p className="text-xs text-muted-foreground">Total balance</p><p className="mt-1 text-lg font-extrabold tabular-nums text-foreground">{currencyMoney(wallet.balance, wallet.currency)}</p></div><div><p className="text-xs text-muted-foreground">Available</p><p className="mt-1 text-sm font-bold tabular-nums text-foreground">{currencyMoney(wallet.available, wallet.currency)}</p></div><div><p className="text-xs text-muted-foreground">Reserved</p><p className="mt-1 text-sm font-bold tabular-nums text-foreground">{currencyMoney(wallet.reserved, wallet.currency)}</p></div></div><p className="mt-4 text-xs text-muted-foreground">Status: {wallet.status}</p></>))}</div>
      {card('Recent activity', <ArrowLeftRight size={18} className="text-primary" />, transactions.length ? <div className="divide-y divide-border">{transactions.slice(0, 6).map(transaction => <div key={transaction.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold text-foreground">{transaction.kind} · {transaction.status}</p><p className="mt-0.5 text-xs text-muted-foreground">{transaction.reference} · {new Date(transaction.createdAt).toLocaleString()}</p></div><span className="font-mono text-sm font-bold text-foreground">{currencyMoney(transaction.amount, transaction.currency)}</span></div>)}</div> : <p className="text-sm text-muted-foreground">No activity yet.</p>)}
    </>}
    {panel === 'history' && card('History', <ArrowLeftRight size={18} className="text-primary" />, <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <select aria-label="Filter by transaction type" value={historyFilters.kind} onChange={e => setHistoryFilters({ ...historyFilters, kind: e.target.value })} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs"><option value="">All types</option><option value="DEPOSIT">Deposits</option><option value="WITHDRAWAL">Withdrawals</option><option value="TRANSFER">Transfers</option></select>
        <select aria-label="Filter by status" value={historyFilters.status} onChange={e => setHistoryFilters({ ...historyFilters, status: e.target.value })} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs"><option value="">All statuses</option>{['PENDING','UNDER_REVIEW','APPROVED','PROCESSING','PAID','REJECTED','FAILED','COMPLETED'].map(status => <option key={status}>{status}</option>)}</select>
        <select aria-label="Filter by currency" value={historyFilters.currency} onChange={e => setHistoryFilters({ ...historyFilters, currency: e.target.value })} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs"><option value="">All currencies</option><option>USD</option><option>KES</option></select>
        <input aria-label="Start date" type="date" value={historyFilters.from} onChange={e => setHistoryFilters({ ...historyFilters, from: e.target.value })} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs" />
        <input aria-label="End date" type="date" value={historyFilters.to} onChange={e => setHistoryFilters({ ...historyFilters, to: e.target.value })} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs" />
      </div>
      {transactions.length ? <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="py-2">Reference</th><th>Type</th><th>Status</th><th>Amount</th><th>Date</th></tr></thead><tbody className="divide-y divide-border">{transactions.map(row => <tr key={row.id}><td className="py-3 font-mono text-xs">{row.reference}</td><td>{row.kind}</td><td>{row.status}</td><td>{currencyMoney(row.amount, row.currency)}</td><td>{new Date(row.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div> : <p className="text-sm text-muted-foreground">No matches.</p>}
    </div>)}
    {['deposit', 'withdraw', 'transfer'].includes(panel) && card(panel === 'deposit' ? 'Request details' : panel === 'withdraw' ? 'Payout details' : 'Transfer details', panel === 'deposit' ? <ArrowDownLeft size={18} className="text-primary" /> : panel === 'withdraw' ? <ArrowUpRight size={18} className="text-primary" /> : <ArrowLeftRight size={18} className="text-primary" />, panel === 'transfer' && sameCurrencyWallets.length < 2 ? <div className="rounded-xl bg-surface-subtle p-4 text-sm text-muted-foreground">Use two same-currency wallets.</div> : <form onSubmit={submit} className="space-y-4">
      {(panel === 'deposit' || panel === 'withdraw') && <div className="grid gap-4 sm:grid-cols-2"><label className="text-xs font-semibold text-muted-foreground">Wallet currency<select value={currency} onChange={event => setCurrency(event.target.value as 'USD' | 'KES')} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground"><option value="USD">USD</option><option value="KES">KES</option></select></label><label className="text-xs font-semibold text-muted-foreground">Amount<input type="number" required min="0.01" step="0.01" max={selectedWallet?.available || undefined} value={amount} onChange={event => setAmount(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground" /></label></div>}
      {panel === 'transfer' && <div className="grid gap-4 sm:grid-cols-3"><label className="text-xs font-semibold text-muted-foreground">Currency<select value={currency} onChange={event => setCurrency(event.target.value as 'USD' | 'KES')} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground"><option>USD</option><option>KES</option></select></label><label className="text-xs font-semibold text-muted-foreground">From wallet<select value={sourceWallet} onChange={event => setSourceWallet(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground">{sameCurrencyWallets.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.currency} · available {wallet.available}</option>)}</select></label><label className="text-xs font-semibold text-muted-foreground">To wallet<select value={destinationWallet} onChange={event => setDestinationWallet(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground">{sameCurrencyWallets.map(wallet => <option key={wallet.id} value={wallet.id}>{wallet.currency} · available {wallet.available}</option>)}</select></label><label className="text-xs font-semibold text-muted-foreground sm:col-span-3">Amount<input type="number" required min="0.01" step="0.01" value={amount} onChange={event => setAmount(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground" /></label></div>}
      {panel === 'deposit' && <><label className="block text-xs font-semibold text-muted-foreground">Payment method<select required value={methodId} onChange={event => setMethodId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground"><option value="">Select {currency} method</option>{methods.filter(method => method.currency === currency).map(method => <option key={method.id} value={method.id}>{method.label} · min {method.minAmount}{method.maxAmount ? ` · max ${method.maxAmount}` : ''}</option>)}</select></label>{methods.find(method => method.id === methodId)?.instructions && <div className="whitespace-pre-wrap rounded-xl bg-surface-subtle p-4 text-sm leading-6 text-muted-foreground">{methods.find(method => method.id === methodId)?.instructions}</div>}<div className="grid gap-4 sm:grid-cols-3"><label className="text-xs font-semibold text-muted-foreground">Sender<input required maxLength={120} value={senderName} onChange={event => setSenderName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm" /></label><label className="text-xs font-semibold text-muted-foreground">Reference<input required maxLength={120} value={paymentReference} onChange={event => setPaymentReference(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm" /></label><label className="text-xs font-semibold text-muted-foreground">Date<input required type="date" value={paymentDate} onChange={event => setPaymentDate(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm" /></label></div><p className="text-xs leading-5 text-muted-foreground">Credit follows manual review.</p></>}
      {panel === 'withdraw' && <><label className="block text-xs font-semibold text-muted-foreground">Payout method<select required value={methodId} onChange={event => setMethodId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm text-foreground"><option value="">Select {currency} method</option>{withdrawalMethods.filter(method => method.currency === currency).map(method => <option key={method.id} value={method.id}>{method.label}</option>)}</select></label><div className="grid gap-4 sm:grid-cols-2"><label className="text-xs font-semibold text-muted-foreground">Recipient<input required maxLength={120} value={payoutName} onChange={event => setPayoutName(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm" /></label><label className="text-xs font-semibold text-muted-foreground">Destination<input required maxLength={200} value={payoutDetails} onChange={event => setPayoutDetails(event.target.value)} className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-3 text-sm" /></label></div><p className="text-xs leading-5 text-muted-foreground">Payout details are encrypted. Funds stay reserved during review.</p></>}
      <button type="submit" disabled={!enabled || submitting || (!methodId && panel !== 'transfer')} className="rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{submitting ? 'Sending…' : panel === 'deposit' ? 'Submit' : panel === 'withdraw' ? 'Withdraw' : 'Transfer'}</button>
    </form>)}
  </div>;
};
