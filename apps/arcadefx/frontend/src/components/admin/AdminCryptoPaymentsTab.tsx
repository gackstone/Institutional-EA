import React, { useState, useEffect } from 'react';
import {
  Wallet,
  ShieldCheck,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Edit2,
  Save,
  Sliders,
  DollarSign,
  AlertCircle
} from 'lucide-react';
import { CryptoPaymentService } from '../../services/cryptoPaymentService';
import { CryptoInvoice, CryptoPaymentConfig, AdminCryptoStats } from '../../types/cryptoPayment';

export const AdminCryptoPaymentsTab: React.FC = () => {
  const [config, setConfig] = useState<CryptoPaymentConfig | null>(null);
  const [stats, setStats] = useState<AdminCryptoStats | null>(null);
  const [invoices, setInvoices] = useState<CryptoInvoice[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [loading, setLoading] = useState<boolean>(true);
  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [editAddress, setEditAddress] = useState<string>('');
  const [enabledToggle, setEnabledToggle] = useState<boolean>(true);
  const [msg, setMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Reconciliation modal
  const [reconcileInvoice, setReconcileInvoice] = useState<CryptoInvoice | null>(null);
  const [reconcileAction, setReconcileAction] = useState<'FORCE_CONFIRM' | 'FORCE_FAIL' | 'FLAG_REVIEW'>('FORCE_CONFIRM');
  const [reconcileNotes, setReconcileNotes] = useState<string>('');
  const [reconciling, setReconciling] = useState<boolean>(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [cfg, st, invs] = await Promise.all([
        CryptoPaymentService.adminGetConfig(),
        CryptoPaymentService.adminGetStats(),
        CryptoPaymentService.adminGetInvoices(filter)
      ]);
      setConfig(cfg);
      setEditAddress(cfg.receivingAddress);
      setEnabledToggle(cfg.enabled);
      setStats(st);
      setInvoices(invs);
    } catch (err: any) {
      setMsg({ text: err.message || 'Failed to load crypto payment administration data.', type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filter]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setMsg(null);
    try {
      const updated = await CryptoPaymentService.adminUpdateConfig({
        receivingAddress: editAddress.trim(),
        enabled: enabledToggle
      });
      setConfig(updated);
      setMsg({ text: 'Binance USDT (TRC20) configuration updated successfully.', type: 'success' });
    } catch (err: any) {
      setMsg({ text: err.message || 'Failed to update configuration.', type: 'error' });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleExecuteReconcile = async () => {
    if (!reconcileInvoice) return;
    setReconciling(true);
    try {
      await CryptoPaymentService.adminReconcileInvoice(
        reconcileInvoice.id,
        reconcileAction,
        reconcileNotes || `Manual admin action: ${reconcileAction}`
      );
      setReconcileInvoice(null);
      setReconcileNotes('');
      setMsg({ text: `Invoice ${reconcileInvoice.id} reconciled successfully.`, type: 'success' });
      await loadData();
    } catch (err: any) {
      setMsg({ text: err.message || 'Failed to reconcile invoice.', type: 'error' });
    } finally {
      setReconciling(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Tab Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-surface border border-border">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F3BA2F] text-black flex items-center justify-center font-bold shadow-xs">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-content-primary">
              Binance USDT (TRC20) Payments &amp; Vault Management
            </h2>
            <p className="text-xs text-content-secondary">
              Direct receiving wallet operations, blockchain verification monitor, and manual reconciliation
            </p>
          </div>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-secondary border border-border hover:bg-surface-hover text-xs font-bold text-content-primary transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Feed</span>
        </button>
      </div>

      {msg && (
        <div
          className={`p-4 rounded-xl text-xs flex items-center gap-2.5 ${
            msg.type === 'success'
              ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-500'
              : 'bg-danger-soft border border-danger/30 text-danger'
          }`}
        >
          {msg.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Aggregate Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
        <div className="p-4 rounded-2xl bg-surface border border-border space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted">Total USDT Received</span>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-content-primary">
            {stats?.totalConfirmedUsdt.toFixed(2) || '0.00'} <span className="text-xs text-emerald-500">USDT</span>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-surface border border-border space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted">Confirmed Invoices</span>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-emerald-500">
            {stats?.confirmedCount || 0}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-surface border border-border space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted">Pending / Verifying</span>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-amber-500">
            {stats?.pendingCount || 0}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-surface border border-border space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted">Underpaid / Review</span>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-primary">
            {stats?.manualReviewCount || 0}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-surface border border-border space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-content-muted">Failed / Expired</span>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-content-muted">
            {stats?.failedCount || 0}
          </div>
        </div>
      </div>

      {/* Wallet Settings & Visual Assets Card */}
      <div className="p-5 sm:p-6 rounded-2xl bg-surface border border-border space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-extrabold text-content-primary">Receiving Wallet Configuration</h3>
          </div>
          <span className="text-[10px] text-content-muted font-mono">
            Contract: TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t
          </span>
        </div>

        <form onSubmit={handleSaveConfig} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-content-primary">
                Configured Receiving Wallet Address (TRON TRC20)
              </label>
              <input
                type="text"
                value={editAddress}
                onChange={e => setEditAddress(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-surface-secondary border border-border focus:border-primary text-xs font-mono text-content-primary outline-hidden"
              />
              <p className="text-[10px] text-content-muted">
                Initial verified Binance deposit address: <code className="text-content-primary select-all">TPP26iUrsJmstHVGh38rHYBipo6drZvj9D</code>
              </p>
            </div>

            <div className="space-y-1.5 flex flex-col justify-end">
              <label className="text-xs font-bold text-content-primary">Payment System Availability</label>
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-surface-secondary border border-border">
                <span className="text-xs text-content-secondary font-medium">Accept customer USDT payments</span>
                <input
                  type="checkbox"
                  checked={enabledToggle}
                  onChange={e => setEnabledToggle(e.target.checked)}
                  className="w-4 h-4 text-primary rounded-sm border-border cursor-pointer"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <div className="flex items-center gap-3">
              <div className="h-8 w-28 bg-[#F3BA2F] rounded-lg p-1 flex items-center justify-center">
                <img src="/assets/payments/binance-pay-logo.png" alt="Binance Pay" className="h-5 object-contain" />
              </div>
              <span className="text-[11px] text-content-secondary font-medium">Verified Branding Staged</span>
            </div>
            <button
              type="submit"
              disabled={savingConfig}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-50 text-white text-xs font-bold transition-all flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingConfig ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Invoices List with Filter Tabs */}
      <div className="p-5 sm:p-6 rounded-2xl bg-surface border border-border space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="text-sm font-extrabold text-content-primary">Customer Cryptocurrency Invoices</h3>
          <div className="flex flex-wrap gap-1 bg-surface-secondary p-1 rounded-xl border border-border">
            {['all', 'awaiting_payment', 'verifying', 'confirmed', 'underpaid', 'manual_review', 'expired'].map(st => (
              <button
                key={st}
                onClick={() => setFilter(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  filter === st
                    ? 'bg-surface text-content-primary shadow-xs'
                    : 'text-content-muted hover:text-content-primary'
                }`}
              >
                {st.toUpperCase().replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Invoices Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-content-muted font-bold text-[10px] uppercase tracking-wider">
                <th className="py-2.5 px-3">Invoice ID</th>
                <th className="py-2.5 px-3">User</th>
                <th className="py-2.5 px-3">Plan</th>
                <th className="py-2.5 px-3">Amount</th>
                <th className="py-2.5 px-3">TXID</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Created</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {invoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-content-muted">
                    No cryptocurrency invoices found matching this filter.
                  </td>
                </tr>
              ) : (
                invoices.map(inv => (
                  <tr key={inv.id} className="hover:bg-surface-secondary/40 transition-colors">
                    <td className="py-2.5 px-3 font-mono text-[11px] text-content-primary font-bold">
                      {inv.id.slice(0, 15)}...
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-content-secondary">
                      {inv.userId.slice(0, 8)}...
                    </td>
                    <td className="py-2.5 px-3 font-semibold uppercase">{inv.planCode} ({inv.interval})</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-content-primary">
                      {inv.amountUsdt.toFixed(2)} USDT
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px]">
                      {inv.txHash ? (
                        <a
                          href={`https://tronscan.org/#/transaction/${inv.txHash}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-primary hover:underline inline-flex items-center gap-1"
                        >
                          <span>{inv.txHash.slice(0, 8)}...</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        <span className="text-content-muted">Unsubmitted</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          inv.status === 'CONFIRMED'
                            ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                            : inv.status === 'VERIFYING' || inv.status === 'AWAITING_PAYMENT'
                            ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                            : 'bg-danger-soft text-danger border border-danger/20'
                        }`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-content-muted text-[11px]">
                      {new Date(inv.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => {
                          setReconcileInvoice(inv);
                          setReconcileNotes(inv.adminNotes || '');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-surface-secondary border border-border hover:bg-surface-hover text-[11px] font-bold text-primary transition-colors"
                      >
                        Reconcile
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manual Reconciliation Modal */}
      {reconcileInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-surface border border-border p-5 space-y-4 shadow-xl">
            <h4 className="text-sm font-extrabold text-content-primary">
              Reconcile Invoice: {reconcileInvoice.id.slice(0, 16)}...
            </h4>
            <div className="text-xs text-content-secondary space-y-1">
              <div>Plan: <strong className="text-content-primary">{reconcileInvoice.planCode}</strong></div>
              <div>Expected: <strong className="text-content-primary">{reconcileInvoice.amountUsdt} USDT</strong></div>
              <div>Received: <strong className="text-content-primary">{reconcileInvoice.amountReceivedUsdt} USDT</strong></div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-content-primary">Select Action</label>
              <select
                value={reconcileAction}
                onChange={e => setReconcileAction(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl bg-surface-secondary border border-border text-xs font-semibold text-content-primary"
              >
                <option value="FORCE_CONFIRM">Force Confirm &amp; Activate Subscription</option>
                <option value="FLAG_REVIEW">Flag for Manual Review</option>
                <option value="FORCE_FAIL">Force Fail Invoice</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-content-primary">Audit Notes / Reason</label>
              <textarea
                value={reconcileNotes}
                onChange={e => setReconcileNotes(e.target.value)}
                placeholder="Reason for manual override..."
                rows={3}
                className="w-full px-3 py-2 rounded-xl bg-surface-secondary border border-border text-xs text-content-primary outline-hidden"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setReconcileInvoice(null)}
                className="px-3.5 py-1.5 rounded-xl border border-border text-xs font-bold text-content-secondary hover:bg-surface-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={reconciling}
                onClick={handleExecuteReconcile}
                className="px-4 py-1.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition-all shadow-xs"
              >
                {reconciling ? 'Processing...' : 'Confirm Action'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
