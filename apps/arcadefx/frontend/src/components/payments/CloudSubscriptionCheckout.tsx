import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock3, Copy, LoaderCircle, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import {
  type PaymentInvoiceRecord,
  validatePaymentSubmission,
} from '@institutional-ea/cloud-contract';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

interface CloudSubscriptionCheckoutProps {
  planSlug: 'institutional-ea-pro-monthly' | 'institutional-ea-pro-annual';
}

function formatUtc(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : `${date.toISOString().replace('T', ' ').slice(0, 19)} UTC`;
}

function getStatusCopy(invoice: PaymentInvoiceRecord): string {
  switch (invoice.status) {
    case 'PENDING_PAYMENT': return 'Invoice ready. Send the exact amount on TRON (TRC20), then submit your transaction ID.';
    case 'SUBMITTED': return 'Your payment details were submitted and are waiting for administrator review.';
    case 'UNDER_REVIEW': return 'Your payment is under review. Do not submit it again.';
    case 'APPROVED': return 'Payment approved. Your subscription has been activated.';
    case 'REJECTED': return invoice.rejection_reason || 'Payment was not approved. Contact support before sending another payment.';
    case 'EXPIRED': return 'This invoice expired. Create a new invoice before sending payment.';
    default: return 'Invoice status updated.';
  }
}

export const CloudSubscriptionCheckout: React.FC<CloudSubscriptionCheckoutProps> = ({ planSlug }) => {
  const { session } = useAuth();
  const [invoice, setInvoice] = useState<PaymentInvoiceRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [amountSent, setAmountSent] = useState('');
  const [txid, setTxid] = useState('');
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [networkConfirmed, setNetworkConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const refreshInvoice = useCallback(async () => {
    if (!session?.user?.id) {
      setLoading(false);
      return;
    }
    try {
      const { data, error: fetchError } = await supabase
        .from('payment_invoices')
        .select('*')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false })
        .limit(30);
      if (fetchError) throw fetchError;
      const invoices = (data || []) as PaymentInvoiceRecord[];
      const current = invoices.find((item) => item.status === 'PENDING_PAYMENT' && Date.parse(item.expires_at) > Date.now())
        || invoices.find((item) => item.status === 'SUBMITTED' || item.status === 'UNDER_REVIEW')
        || invoices[0]
        || null;
      setInvoice(current);
      setAmountSent(current ? String(current.expected_amount) : '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your subscription invoice.');
    } finally {
      setLoading(false);
    }
  }, [session?.user?.id]);

  useEffect(() => { void refreshInvoice(); }, [refreshInvoice]);

  useEffect(() => {
    if (!invoice || !['SUBMITTED', 'UNDER_REVIEW'].includes(invoice.status)) return;
    const timer = window.setInterval(() => { void refreshInvoice(); }, 20000);
    return () => window.clearInterval(timer);
  }, [invoice?.id, invoice?.status, refreshInvoice]);

  const createInvoice = async () => {
    setError(null);
    setNotice(null);
    setCreating(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke<{ invoice: PaymentInvoiceRecord }>('create-payment-invoice', {
        body: { plan_slug: planSlug },
      });
      if (invokeError) throw invokeError;
      if (!data?.invoice) throw new Error('The billing service did not return an invoice.');
      setInvoice(data.invoice);
      setAmountSent(String(data.invoice.expected_amount));
      setTxid('');
      setNetworkConfirmed(false);
      setNotice('Invoice created. Confirm the network and amount before sending funds.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create a payment invoice.');
    } finally {
      setCreating(false);
    }
  };

  const submitPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!invoice || invoice.status !== 'PENDING_PAYMENT') return;
    setError(null);
    setNotice(null);
    const amount = Number(amountSent);
    if (amount !== Number(invoice.expected_amount)) {
      setError(`Enter the invoice amount exactly: ${invoice.expected_amount} USDT.`);
      return;
    }
    const paidAt = paymentDate ? new Date(paymentDate).toISOString() : '';
    const validation = validatePaymentSubmission({
      amountSent: amount,
      transactionReference: txid,
      paymentDate: paidAt,
      networkConfirmed,
    });
    if (!validation.valid) {
      setError(validation.errors.join(' '));
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: invokeError } = await supabase.functions.invoke<{ invoice: PaymentInvoiceRecord }>('submit-payment-invoice', {
        body: {
          invoice_id: invoice.id,
          amount,
          txid: txid.trim(),
          payment_date: paidAt,
          network_confirmed: true,
        },
      });
      if (invokeError) throw invokeError;
      if (!data?.invoice) throw new Error('The billing service did not return the updated invoice.');
      setInvoice(data.invoice);
      setNotice('Payment submitted for administrator verification. Access starts only after approval.');
      setNetworkConfirmed(false);
      setTxid('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const copyAddress = async () => {
    try {
      if (!invoice?.receiving_address) throw new Error('The invoice does not have a receiving address. Refresh the invoice or contact support.');
      await navigator.clipboard.writeText(invoice.receiving_address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard access is unavailable. Select and copy the wallet address manually.');
    }
  };

  const invoicePending = invoice?.status === 'PENDING_PAYMENT' && Date.parse(invoice.expires_at) > Date.now();
  const invoiceExpired = invoice?.status === 'EXPIRED' || (invoice?.status === 'PENDING_PAYMENT' && Date.parse(invoice.expires_at) <= Date.now());
  const isWaitingReview = invoice?.status === 'SUBMITTED' || invoice?.status === 'UNDER_REVIEW';

  return (
    <section className="mt-5 rounded-2xl border border-border bg-surface p-4 sm:p-6" aria-labelledby="secure-checkout-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-extrabold text-content-primary"><Wallet className="h-4 w-4 text-primary" /><h3 id="secure-checkout-heading">Secure USDT checkout</h3></div>
          <p className="mt-1 text-xs text-content-secondary">An invoice and subscription record are created by the existing billing service. Payments remain pending until reviewed.</p>
        </div>
        <button type="button" onClick={() => void refreshInvoice()} disabled={loading} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-semibold text-content-secondary hover:bg-surface-secondary disabled:opacity-60">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh status
        </button>
      </div>

      {error && <div role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs text-danger">{error}</div>}
      {notice && <div role="status" className="mt-4 rounded-xl border border-success/30 bg-success/10 p-3 text-xs text-content-primary">{notice}</div>}

      {loading ? (
        <div className="mt-5 flex items-center gap-2 text-xs text-content-muted"><LoaderCircle className="h-4 w-4 animate-spin" />Loading your invoice…</div>
      ) : (
        <>
          {!invoice && (
            <button type="button" onClick={() => void createInvoice()} disabled={creating} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition hover:bg-primary-hover disabled:opacity-60">
              {creating && <LoaderCircle className="h-4 w-4 animate-spin" />}{creating ? 'Creating invoice…' : 'Create secure invoice'}
            </button>
          )}

          {invoice && (
            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-border bg-surface-secondary p-4">
                <div className="flex items-start gap-3">
                  {isWaitingReview ? <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-warning" /> : invoice.status === 'APPROVED' ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-content-primary">{invoice.invoice_reference} · {invoice.expected_amount} USDT · {invoice.duration_days} days</div>
                    <p className="mt-1 text-xs text-content-secondary">{invoiceExpired ? 'This invoice expired. Create a new invoice before sending payment.' : getStatusCopy(invoice)}</p>
                    <div className="mt-2 text-[11px] text-content-muted">Status: {invoice.status.replace(/_/g, ' ')} · Expires {formatUtc(invoice.expires_at)}</div>
                  </div>
                </div>
              </div>

              {invoicePending && (
                <>
                  <div className="rounded-xl border border-border bg-surface-secondary p-4">
                    <div className="flex items-center justify-between gap-3"><span className="text-xs font-bold text-content-primary">Send to this TRC20 wallet</span><button type="button" onClick={() => void copyAddress()} className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[11px] font-semibold text-content-secondary hover:bg-surface-hover"><Copy className="h-3 w-3" />{copied ? 'Copied' : 'Copy'}</button></div>
                    <code className="mt-2 block break-all font-mono text-xs text-content-primary">{invoice.receiving_address}</code>
                    <p className="mt-2 text-[11px] text-content-secondary">Send exactly {invoice.expected_amount} USDT over {invoice.network}. Never send from another network.</p>
                  </div>

                  <form onSubmit={submitPayment} className="space-y-3">
                    <label className="block text-xs font-semibold text-content-secondary">Amount sent (USDT)
                      <input type="number" step="0.01" min={invoice.expected_amount} value={amountSent} onChange={(event) => setAmountSent(event.target.value)} required className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2.5 font-mono text-sm text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
                    </label>
                    <label className="block text-xs font-semibold text-content-secondary">Transaction ID (64-character TRON TXID)
                      <input type="text" value={txid} onChange={(event) => setTxid(event.target.value)} required autoComplete="off" spellCheck={false} placeholder="Paste the TRON transaction hash" className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2.5 font-mono text-xs text-content-primary placeholder:text-content-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
                    </label>
                    <label className="block text-xs font-semibold text-content-secondary">Payment date and time
                      <input type="datetime-local" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} required className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-xs text-content-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20" />
                    </label>
                    <label className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-content-secondary">
                      <input type="checkbox" checked={networkConfirmed} onChange={(event) => setNetworkConfirmed(event.target.checked)} className="mt-0.5 accent-blue-600" />
                      <span><AlertTriangle className="mr-1 inline h-3.5 w-3.5 text-warning" />I confirm that I sent USDT over TRON (TRC20) to the wallet shown above.</span>
                    </label>
                    <button type="submit" disabled={submitting} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground transition hover:bg-primary-hover disabled:opacity-60">
                      {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />}{submitting ? 'Submitting…' : 'Submit payment for review'}
                    </button>
                  </form>
                </>
              )}

              {(invoiceExpired || ['REJECTED', 'CANCELLED', 'APPROVED'].includes(invoice.status)) && <button type="button" onClick={() => void createInvoice()} disabled={creating} className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground hover:bg-primary-hover disabled:opacity-60">{creating ? 'Creating invoice…' : invoice.status === 'APPROVED' ? 'Create a renewal invoice' : 'Create a new invoice'}</button>}
              {isWaitingReview && <p className="text-[11px] text-content-muted">We check the existing invoice periodically. You do not need to send or submit payment again.</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
};
