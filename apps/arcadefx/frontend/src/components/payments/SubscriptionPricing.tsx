import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, CreditCard, Smartphone, Wallet } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { resolveSubscriptionSelection } from '../../utils/subscriptionSelection';
import { CloudSubscriptionCheckout } from './CloudSubscriptionCheckout';
import { INSTITUTIONAL_EA_PRO_PLAN, INSTITUTIONAL_EA_ANNUAL_PLAN } from '@institutional-ea/cloud-contract';

export const SubscriptionPricing: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const selectionResult = resolveSubscriptionSelection(params);
  const [interval, setInterval] = useState<'month' | 'year'>(selectionResult.selection?.interval ?? 'month');
  const [checkoutOpen, setCheckoutOpen] = useState(Boolean(user && params.has('plan') && params.has('payment_method')));
  const monthlyPrice = INSTITUTIONAL_EA_PRO_PLAN.price;
  const annualPrice = INSTITUTIONAL_EA_ANNUAL_PLAN.price;
  const planSlug = interval === 'year' ? 'institutional-ea-pro-annual' : 'institutional-ea-pro-monthly';

  const checkout = () => {
    if (selectionResult.error) return;
    if (!user) {
      const target = `/subscription?plan=${planSlug}&payment_method=usdt-trc20`;
      navigate(`/register?plan=${planSlug}&payment_method=usdt-trc20&redirect=${encodeURIComponent(target)}`);
      return;
    }
    setCheckoutOpen(true);
  };

  useEffect(() => {
    if (user && params.has('plan') && params.has('payment_method')) setCheckoutOpen(true);
  }, [user, params]);

  return (
    <>
      <div className="mx-auto w-full max-w-xl rounded-2xl border border-border bg-surface p-5 sm:p-7 shadow-sm">
        <div className="mb-3 text-[10px] font-extrabold uppercase tracking-[0.16em] text-content-muted">Choose your package</div>
        {selectionResult.error && <div role="alert" className="mb-3 rounded-xl border border-danger/30 bg-danger/10 p-3 text-xs font-semibold text-danger">{selectionResult.error}</div>}
        <div className="space-y-2">
          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${interval === 'month' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}>
            <input aria-label="Monthly package" type="radio" name="subscription-interval" checked={interval === 'month'} onChange={() => setInterval('month')} className="mt-1 accent-blue-600" />
            <span className="flex-1">
              <span className="block text-[10px] font-extrabold uppercase tracking-widest text-primary">Monthly package</span>
              <span className="mt-1 block text-lg font-extrabold text-content-primary">${monthlyPrice} <span className="text-xs">USD</span></span>
              <span className="block text-xs text-content-secondary">{INSTITUTIONAL_EA_PRO_PLAN.duration_days} days of access</span>
            </span>
          </label>
          <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${interval === 'year' ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/40'}`}>
            <input aria-label="Annual package" type="radio" name="subscription-interval" checked={interval === 'year'} onChange={() => setInterval('year')} className="mt-1 accent-blue-600" />
            <span className="flex-1">
              <span className="block text-[10px] font-extrabold uppercase tracking-widest text-primary">Annual package</span>
              <span className="mt-1 block text-lg font-extrabold text-content-primary">${annualPrice} <span className="text-xs">USD</span></span>
              <span className="block text-xs text-content-secondary">{INSTITUTIONAL_EA_ANNUAL_PLAN.duration_days} days of access · Save ${monthlyPrice * 12 - annualPrice} compared with 12 monthly payments</span>
            </span>
          </label>
        </div>

        <div className="mb-2 mt-5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-content-muted">Payment method</div>
        <div className="space-y-2">
          <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-secondary p-3 opacity-70" aria-disabled="true">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-600 text-white"><Smartphone className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1"><b className="block text-xs text-content-primary">Mobile Money (M-Pesa / Airtel)</b><span className="block text-[11px] text-content-secondary">Instant prompt on your mobile device. PayHero integration coming soon.</span></span>
            <span className="rounded-full bg-surface px-2 py-1 text-[9px] font-bold text-content-muted">COMING SOON</span>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-secondary p-3 opacity-70" aria-disabled="true">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-600 text-white"><CreditCard className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1"><b className="block text-xs text-content-primary">Credit or Debit Card</b><span className="block text-[11px] text-content-secondary">Visa, Mastercard, Verve via 3D Secure.</span></span>
            <span className="rounded-full bg-surface px-2 py-1 text-[9px] font-bold text-content-muted">COMING SOON</span>
          </div>
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-primary bg-primary/5 p-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-500 text-white"><Wallet className="h-4 w-4" /></span>
            <span className="min-w-0 flex-1"><b className="block text-xs text-content-primary">Binance USDT (TRC20)</b><span className="block text-[11px] text-content-secondary">Direct blockchain wallet transfer.</span></span>
            <span className="rounded-full bg-emerald-100 px-2 py-1 text-[9px] font-extrabold text-emerald-700">AVAILABLE</span>
            <Check className="h-4 w-4 text-primary" />
          </label>
        </div>
        <button type="button" onClick={checkout} disabled={Boolean(selectionResult.error)} className="mt-4 w-full rounded-lg bg-primary px-4 py-3 text-xs font-extrabold text-primary-foreground shadow-sm transition hover:bg-primary-hover focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50">
          Proceed to Secure Checkout <span aria-hidden="true">→</span>
        </button>
      </div>
      {checkoutOpen && <CloudSubscriptionCheckout planSlug={planSlug} />}
    </>
  );
};
