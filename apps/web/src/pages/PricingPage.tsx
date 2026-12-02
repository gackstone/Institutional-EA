import React, { useState } from "react";
import { ArrowRight, CheckCircle2, Clock, CreditCard, ShieldCheck, Smartphone, Wallet } from "lucide-react";
import {
  BINANCE_USDT_TRC20_CONFIG,
  INSTITUTIONAL_EA_ANNUAL_PLAN,
  INSTITUTIONAL_EA_PRO_PLAN,
  PRO_PLAN_BENEFITS,
} from "@institutional-ea/cloud-contract";
import { Link } from "../lib/router";
import { useAuth } from "../context/AuthContext";

const LIFECYCLE_STEPS = [
  { label: "1. Create Account", desc: "Register and verify your email address." },
  { label: "2. Create Invoice", desc: "Choose monthly or annual and receive an invoice for the exact amount." },
  { label: "3. Submit TXID", desc: "Submit your 64-character transaction hash for administrator review." },
  { label: "4. Admin Verification", desc: "An authorized administrator verifies the deposit and activates the purchased term." },
];

export const PricingPage: React.FC = () => {
  const { session } = useAuth();
  const [selectedMethod, setSelectedMethod] = useState("usdt-trc20");
  const [selectedPlan, setSelectedPlan] = useState(INSTITUTIONAL_EA_PRO_PLAN);
  const checkoutPath = `/account/subscription?plan=${encodeURIComponent(selectedPlan.slug)}&payment_method=${encodeURIComponent(selectedMethod)}`;
  const subscribeTarget = session ? checkoutPath : `/auth/sign-up?next=${encodeURIComponent(checkoutPath)}`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl text-center">
        <div className="font-mono text-xs font-semibold uppercase tracking-widest text-[#3B82F6]">
          Transparent Institutional Pricing
        </div>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
          One Complete Plan. Zero Hidden Tiers.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-[#9CA3AF] sm:text-base">
          Full access to the Institutional EA Windows Companion Application, MT5 integration
          tooling, quantitative risk interface, and cloud account synchronization.
        </p>
      </div>

      {/* Main Plan Card */}
      <div className="mx-auto mt-12 max-w-3xl rounded-2xl border border-blue-500/30 bg-[#111216] p-8 shadow-2xl sm:p-10">
        <fieldset>
          <legend className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">Choose your subscription</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {[INSTITUTIONAL_EA_PRO_PLAN, INSTITUTIONAL_EA_ANNUAL_PLAN].map((plan) => (
              <label key={plan.slug} className={`cursor-pointer rounded-xl border p-4 transition ${selectedPlan.slug === plan.slug ? "border-blue-400 bg-blue-500/10 ring-1 ring-blue-400/30" : "border-white/10 bg-[#0D0E11]"}`}>
                <input className="sr-only" type="radio" name="subscription-plan" value={plan.slug} checked={selectedPlan.slug === plan.slug} onChange={() => setSelectedPlan(plan)} />
                <span className="block text-sm font-semibold text-white">{plan.billing_interval === "annual" ? "Annual package" : "Monthly package"}</span>
                <span className="mt-1 block font-mono text-2xl font-bold text-white">${plan.price} USD</span>
                <span className="mt-1 block text-xs text-[#9CA3AF]">{plan.duration_days} days of access{plan.billing_interval === "annual" ? " · Save $300 compared with 12 monthly payments" : ""}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-col justify-between gap-6 border-b border-white/[0.08] pb-8 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-300">
              {selectedPlan.billing_interval === "annual" ? "Annual Subscription" : "Monthly Subscription"}
            </span>
            <h2 className="mt-3 text-2xl font-bold text-white">
              {selectedPlan.name}
            </h2>
            <p className="mt-2 max-w-md text-sm text-[#9CA3AF]">
              {selectedPlan.description}
            </p>
          </div>
          <div className="sm:text-right">
            <div className="flex items-baseline gap-1 sm:justify-end">
                <span className="font-mono text-5xl font-extrabold text-white">
                ${selectedPlan.price}
              </span>
              <span className="text-sm font-medium text-[#9CA3AF]">USD / {selectedPlan.billing_interval === "annual" ? "year" : "month"}</span>
            </div>
          </div>
        </div>

        <div className="mt-8">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3AF]">
            Verified Capabilities Included
          </h3>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {PRO_PLAN_BENEFITS.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2.5 text-sm text-[#E5E7EB]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
        </div>

        <fieldset className="mt-8 border-t border-white/[0.08] pt-6">
          <legend className="px-1 text-sm font-semibold text-white">Choose a payment method</legend>
          <div className="mt-4 grid gap-3 lg:grid-cols-3">
            <label className="relative grid min-h-28 grid-cols-[36px_1fr] items-center gap-3 overflow-hidden rounded-xl border border-white/10 bg-[#0D0E11] p-4 opacity-70">
              <Smartphone className="h-7 w-7 text-emerald-400" aria-hidden="true" />
              <span><span className="block text-sm font-semibold text-white">Mobile Money (M-Pesa / Airtel)</span><span className="mt-1 block text-xs text-[#9CA3AF]">Instant prompt on your mobile device.</span></span>
              <span className="absolute -right-9 top-3 rotate-45 bg-[#2563EB] px-10 py-1 text-[9px] font-extrabold tracking-wider text-white">COMING SOON</span>
              <input className="sr-only" type="radio" name="payment-method" value="mobile-money" disabled aria-label="Mobile Money, coming soon" />
            </label>
            <label className="relative grid min-h-28 grid-cols-[36px_1fr] items-center gap-3 overflow-hidden rounded-xl border border-white/10 bg-[#0D0E11] p-4 opacity-70">
              <CreditCard className="h-7 w-7 text-blue-400" aria-hidden="true" />
              <span><span className="block text-sm font-semibold text-white">Credit or Debit Card</span><span className="mt-1 block text-xs text-[#9CA3AF]">Visa, Mastercard, Verve via 3D Secure.</span></span>
              <span className="absolute -right-9 top-3 rotate-45 bg-[#2563EB] px-10 py-1 text-[9px] font-extrabold tracking-wider text-white">COMING SOON</span>
              <input className="sr-only" type="radio" name="payment-method" value="card" disabled aria-label="Credit or debit card, coming soon" />
            </label>
            <label className={`grid min-h-28 grid-cols-[36px_1fr] items-center gap-3 rounded-xl border p-4 transition ${selectedMethod === "usdt-trc20" ? "border-blue-400 bg-blue-500/10 ring-1 ring-blue-400/30" : "border-white/10 bg-[#0D0E11]"}`}>
              <Wallet className="h-7 w-7 text-amber-400" aria-hidden="true" />
              <span><span className="block text-sm font-semibold text-white">Binance USDT (TRC20)</span><span className="mt-1 block text-xs text-[#9CA3AF]">Direct blockchain wallet transfer.</span><span className="mt-2 inline-block rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">AVAILABLE · {BINANCE_USDT_TRC20_CONFIG.amountUsdt} USDT</span></span>
              <input className="sr-only" type="radio" name="payment-method" value="usdt-trc20" checked={selectedMethod === "usdt-trc20"} onChange={() => setSelectedMethod("usdt-trc20")} aria-label="Binance USDT on TRON TRC20, available" />
            </label>
          </div>
        </fieldset>

        <div className="mt-8 flex flex-col gap-3 border-t border-white/[0.08] pt-8 sm:flex-row sm:items-center sm:justify-between">
          <Link
            to={subscribeTarget}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#2563EB]"
          >
            {session ? "Continue with Binance USDT" : "Create Account & Continue"}
            <ArrowRight className="h-4 w-4" />
          </Link>
          <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Manual administrator verification · UTC billing window
          </div>
        </div>
      </div>

      {/* Payment & Activation Workflow */}
      <div className="mx-auto mt-14 max-w-5xl">
        <h2 className="text-center text-lg font-bold text-white">
          How Binance USDT (TRC20) Activation Works
        </h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LIFECYCLE_STEPS.map((s) => (
            <div
              key={s.label}
              className="rounded-xl border border-white/[0.07] bg-[#111216] p-5"
            >
              <div className="text-sm font-semibold text-white">{s.label}</div>
              <p className="mt-2 text-xs leading-relaxed text-[#9CA3AF]">{s.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-white/[0.07] bg-[#111216] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Wallet className="h-4 w-4 text-[#3B82F6]" />
              Zero Exchange Credentials Required
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#9CA3AF]">
              Institutional EA never requests Binance passwords, API keys, withdrawal permissions,
              or wallet seed phrases. You transfer 50 USDT directly to our published TRC20 deposit
              address and submit the TXID for verification.
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-[#111216] p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Clock className="h-4 w-4 text-emerald-400" />
              Trading Safety Independence
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#9CA3AF]">
              Subscription status is completely isolated from MT5 trading execution. If a
              subscription expires, Institutional EA will never automatically close open positions,
              alter your stop losses, or lock you out of local emergency controls.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
