import React, { useCallback, useEffect, useState } from 'react';
import { Check, Clock3, RefreshCw, Wallet, X } from 'lucide-react';
import { api } from '../../services/api';

type RequestRow = {
  id: string; transactionId: string; reference: string; userName: string; email: string;
  kind: 'DEPOSIT' | 'WITHDRAWAL'; status: string; currency: string; amount: string;
  senderName?: string; paymentReference?: string; paymentDate?: string;
  payoutDetails?: string | null; payoutReference?: string | null; adminNote?: string;
  createdAt: string;
};

export const FinancialManagementTab: React.FC = () => {
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [method, setMethod] = useState({ code: '', label: '', instructions: '', currency: 'KES', kind: 'BOTH', minAmount: '1', maxAmount: '' });

  const load = useCallback(async () => {
    setError('');
    try {
      const [queue, totals] = await Promise.all([api.getFinancialAdminQueue(), api.getFinancialAdminSummary()]);
      setRequests((queue as any).requests || []);
      setSummary(totals);
      setEnabled(Boolean((totals as any).enabled));
    } catch (e: any) { setError(e?.message || 'Could not load financial records.'); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const review = async (row: RequestRow, decision: string) => {
    const reason = decision === 'REJECT' || decision === 'FAILED' ? window.prompt('Enter a reason for the user and audit log:') : '';
    if ((decision === 'REJECT' || decision === 'FAILED') && !reason?.trim()) return;
    let payoutReference: string | undefined;
    if (decision === 'PAID') {
      payoutReference = window.prompt('Enter the external payout reference:')?.trim();
      if (!payoutReference) return;
    }
    setBusy(true);
    try {
      if (row.kind === 'DEPOSIT') await api.reviewFinancialDeposit(row.transactionId, { decision, reason });
      else await api.reviewFinancialWithdrawal(row.transactionId, { decision, reason, payoutReference });
      await load();
    } catch (e: any) { setError(e?.message || 'The review could not be saved.'); }
    finally { setBusy(false); }
  };

  const createMethod = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await api.saveWalletPaymentMethod({ ...method, minAmount: method.minAmount || '0.01', maxAmount: method.maxAmount || undefined });
      setMethod({ code: '', label: '', instructions: '', currency: method.currency, kind: method.kind, minAmount: '1', maxAmount: '' });
      await load();
    } catch (e: any) { setError(e?.message || 'Payment instructions could not be saved.'); }
    finally { setBusy(false); }
  };

  const counts = summary?.pending || [];
  return <div className="space-y-5">
    <div className="flex items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold text-content-primary">Internal wallet operations</h2><p className="text-xs text-content-muted mt-1">Review manual payment evidence and record external payouts. Wallet money is separate from broker funds.</p></div>
      <button onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs text-content-secondary hover:text-content-primary"><RefreshCw size={14}/> Refresh</button>
    </div>
    {!enabled && <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-300">Financial changes are disabled until the operator enables them in the server environment. Reviews are read-only for now.</div>}
    {error && <div role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">{error}</div>}
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {(summary?.wallets || []).map((wallet: any) => <div key={wallet.currency} className="rounded-xl border border-border bg-surface-secondary p-4"><div className="flex items-center gap-2 text-xs text-content-muted"><Wallet size={14}/> {wallet.currency} wallets · {wallet.wallet_count}</div><p className="mt-2 text-lg font-semibold text-content-primary">{wallet.currency} {(Number(wallet.balance_minor || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p><p className="text-[11px] text-content-muted">Reserved {(Number(wallet.reserved_minor || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p></div>)}
      <div className="rounded-xl border border-border bg-surface-secondary p-4"><div className="text-xs text-content-muted">Active demo accounts</div><p className="mt-2 text-lg font-semibold text-content-primary">{summary?.activeDemoAccounts ?? '—'}</p></div>
    </div>
    <div className="rounded-xl border border-border overflow-x-auto">
      <div className="border-b border-border px-4 py-3 text-sm font-semibold text-content-primary">Deposit and withdrawal queue</div>
      <table className="w-full min-w-[850px] text-left text-xs"><thead className="bg-surface-secondary text-content-muted"><tr>{['Request','User','Amount','Evidence / payout','Status','Review'].map(x => <th key={x} className="px-4 py-3 font-medium">{x}</th>)}</tr></thead>
        <tbody>{requests.map(row => <tr key={row.id} className="border-t border-border align-top"><td className="px-4 py-3"><div className="font-semibold text-content-primary">{row.kind} · {row.reference}</div><div className="mt-1 text-content-muted">{new Date(row.createdAt).toLocaleString()}</div></td><td className="px-4 py-3 text-content-secondary">{row.userName || row.email}<div className="text-content-muted">{row.email}</div></td><td className="px-4 py-3 font-semibold text-content-primary">{row.currency} {row.amount}</td><td className="px-4 py-3 text-content-secondary">{row.kind === 'DEPOSIT' ? <>{row.senderName}<div className="text-content-muted">Ref: {row.paymentReference} · {row.paymentDate}</div></> : <>{row.payoutDetails ? <pre className="max-w-xs whitespace-pre-wrap break-all text-[10px]">{JSON.stringify(JSON.parse(row.payoutDetails), null, 2)}</pre> : '—'}<div className="text-content-muted">Payout ref: {row.payoutReference || 'not recorded'}</div></>}</td><td className="px-4 py-3"><span className="inline-flex items-center gap-1 rounded-full bg-surface-secondary px-2 py-1 text-content-secondary"><Clock3 size={12}/>{row.status}</span></td><td className="px-4 py-3"><div className="flex flex-wrap gap-1">{row.kind === 'DEPOSIT' ? <><button disabled={!enabled || busy || !['PENDING','UNDER_REVIEW'].includes(row.status)} onClick={() => void review(row,'APPROVE')} title="Approve and credit exactly once" className="rounded bg-profit-tint p-1.5 text-profit disabled:opacity-40"><Check size={14}/></button><button disabled={!enabled || busy || !['PENDING','UNDER_REVIEW'].includes(row.status)} onClick={() => void review(row,'REJECT')} title="Reject with reason" className="rounded bg-loss-tint p-1.5 text-loss disabled:opacity-40"><X size={14}/></button></> : <><button disabled={!enabled || busy || !['PENDING','UNDER_REVIEW'].includes(row.status)} onClick={() => void review(row,'APPROVE')} className="rounded border border-border px-2 py-1 disabled:opacity-40">Approve</button><button disabled={!enabled || busy || !['APPROVED','PROCESSING'].includes(row.status)} onClick={() => void review(row,'PROCESSING')} className="rounded border border-border px-2 py-1 disabled:opacity-40">Processing</button><button disabled={!enabled || busy || !['APPROVED','PROCESSING'].includes(row.status)} onClick={() => void review(row,'PAID')} className="rounded bg-profit-tint px-2 py-1 text-profit disabled:opacity-40">Mark paid</button><button disabled={!enabled || busy || !['PENDING','UNDER_REVIEW','APPROVED','PROCESSING'].includes(row.status)} onClick={() => void review(row,row.status === 'APPROVED' || row.status === 'PROCESSING' ? 'FAILED' : 'REJECT')} className="rounded bg-loss-tint px-2 py-1 text-loss disabled:opacity-40">Reject / fail</button></>}</div></td></tr>)}
        {!requests.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-content-muted">No manual payment requests yet.</td></tr>}</tbody>
      </table>
    </div>
    <form onSubmit={createMethod} className="rounded-xl border border-border p-4 space-y-3">
      <div><h3 className="text-sm font-semibold text-content-primary">Payment instructions</h3><p className="mt-1 text-xs text-content-muted">Configure the manual deposit and withdrawal methods users will see. No payment is processed automatically.</p></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"><input required placeholder="Method code, e.g. MPESA_PAYBILL" value={method.code} onChange={e => setMethod({...method, code:e.target.value})} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs"/><input required placeholder="Display name" value={method.label} onChange={e => setMethod({...method, label:e.target.value})} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs"/><select value={method.currency} onChange={e => setMethod({...method, currency:e.target.value})} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs"><option>KES</option><option>USD</option></select><select value={method.kind} onChange={e => setMethod({...method, kind:e.target.value})} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs"><option value="BOTH">Deposit and withdrawal</option><option value="DEPOSIT">Deposit only</option><option value="WITHDRAWAL">Withdrawal only</option></select><input required type="number" min="0.01" step="0.01" placeholder="Minimum amount" value={method.minAmount} onChange={e => setMethod({...method, minAmount:e.target.value})} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs"/><input type="number" min="0.01" step="0.01" placeholder="Maximum amount (optional)" value={method.maxAmount} onChange={e => setMethod({...method, maxAmount:e.target.value})} className="rounded-lg border border-border bg-surface px-3 py-2 text-xs"/></div>
      <textarea required rows={3} placeholder="Payment account and instructions" value={method.instructions} onChange={e => setMethod({...method, instructions:e.target.value})} className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs"/>
      <button disabled={busy} className="rounded-lg bg-brand-500 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Save payment method</button>
    </form>
    {!!counts.length && <div className="text-[11px] text-content-muted">Status totals: {counts.map((x:any) => `${x.kind.toLowerCase()} ${x.status.toLowerCase()} ${x.currency} ${(Number(x.amount_minor || 0)/100).toFixed(2)} (${x.count})`).join(' · ')}</div>}
  </div>;
};
