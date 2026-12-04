import React from "react";
import { BookOpen, FileText, Mail, ShieldAlert } from "lucide-react";
import { SITE_LINKS } from "../config/downloads.config";
import { Link } from "../lib/router";

const DocShell: React.FC<{
  badge: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}> = ({ badge, title, subtitle, children }) => (
  <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
    <div className="border-b border-white/[0.08] pb-6">
      <div className="font-mono text-xs font-semibold uppercase tracking-widest text-[#3B82F6]">
        {badge}
      </div>
      <h1 className="mt-2 text-3xl font-bold text-white">{title}</h1>
      <p className="mt-2 text-sm text-[#9CA3AF]">{subtitle}</p>
    </div>
    <div className="mt-8 space-y-6 text-sm leading-relaxed text-[#D1D5DB]">{children}</div>
  </div>
);

export const DocsPage: React.FC = () => (
  <DocShell
    badge="Documentation"
    title="Platform Guide"
    subtitle="Install the Windows companion, connect MT5, and monitor your account."
  >
    <section className="rounded-xl border border-white/[0.08] bg-[#111216] p-6">
      <div className="flex items-center gap-2 text-base font-bold text-white">
        <BookOpen className="h-4 w-4 text-[#3B82F6]" />
        How it works
      </div>
      <p className="mt-3 text-xs text-[#9CA3AF]">
        MetaTrader 5 → bridge → Python engine → Windows companion.
      </p>
      <p className="mt-2 text-xs text-[#D1D5DB]">
        Trading runs on your Windows computer or VPS. Cloud services manage sign-in, subscriptions, payments, and registered devices.
      </p>
    </section>

    <section className="rounded-xl border border-white/[0.08] bg-[#111216] p-6">
      <h2 className="text-base font-bold text-white">Set up Windows</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs text-[#D1D5DB]">
        <li>Install MT5 (64-bit) on Windows 10 or 11 and enable Algo Trading.</li>
        <li>Download the Windows companion from the official Releases page and sign in.</li>
        <li>Use the MT5 setup wizard to install and attach the bridge to a chart.</li>
        <li>Check the account and connection. Start in demo mode and review status before trading.</li>
      </ol>
    </section>

    <section className="rounded-xl border border-white/[0.08] bg-[#111216] p-6">
      <h2 className="text-base font-bold text-white">Offline access and safety</h2>
      <p className="mt-2 text-xs text-[#D1D5DB]">
        The companion can cache a verified subscription for up to 72 hours using Windows DPAPI encryption. Local controls and MT5 position monitoring remain available during network outages.
      </p>
    </section>
  </DocShell>
);

export const TermsOfServicePage: React.FC = () => (
  <DocShell
    badge="Legal"
    title="Terms of Service"
    subtitle="Effective November 2026"
  >
    <section className="space-y-3">
      <h2 className="text-base font-bold text-white">1. Software License & Scope</h2>
      <p>
        Institutional EA provides algorithmic trading software for MetaTrader 5 and cloud account services. It is a software provider, not a broker, financial adviser, portfolio manager, or investment firm.
      </p>
    </section>
    <section className="space-y-3">
      <h2 className="text-base font-bold text-white">2. Plans and payment</h2>
      <p>
        The monthly plan is $50 USD for 30 days; the annual plan is $300 USD for 365 days. Pay in USDT on TRON (TRC20). Access starts after an administrator verifies payment. Transfers are irreversible, so confirm the network and invoice address before sending.
      </p>
    </section>
    <section className="space-y-3">
      <h2 className="text-base font-bold text-white">3. User Responsibility & Account Security</h2>
      <p>
        You are responsible for MT5 setup, selecting the correct demo or live account, protecting your credentials, and supervising automated trading. Account sharing beyond the active device limit is prohibited.
      </p>
    </section>
  </DocShell>
);

export const PrivacyPolicyPage: React.FC = () => (
  <DocShell
    badge="Legal"
    title="Privacy Policy"
    subtitle="What account and device information we use."
  >
    <section className="space-y-3">
      <h2 className="text-base font-bold text-white">1. Data We Collect</h2>
      <p>
        We collect your name and email, subscription dates, payment references and optional receipts, and a hashed device fingerprint for registered Windows installations.
      </p>
    </section>
    <section className="space-y-3">
      <h2 className="text-base font-bold text-white">2. Data We Never Collect</h2>
      <p>
        We never ask for or store your MT5 or exchange password, exchange withdrawal API keys, or wallet private keys or recovery phrase.
      </p>
    </section>
    <section className="space-y-3">
      <h2 className="text-base font-bold text-white">3. Security Controls</h2>
      <p>
        Cloud records use Supabase Row Level Security. Windows desktop sign-in tokens are protected with DPAPI.
      </p>
    </section>
  </DocShell>
);

export const RiskDisclosurePage: React.FC = () => (
  <DocShell
    badge="Risk Disclosure"
    title="Trading Risk Disclosure"
    subtitle="Read this notice before using automated trading software."
  >
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 text-amber-100">
      <div className="flex items-center gap-2 font-bold text-amber-300">
        <ShieldAlert className="h-5 w-5" />
        Trading involves substantial risk
      </div>
      <p className="mt-2 text-xs leading-relaxed">
        Forex, metals, cryptocurrency, and CFD trading on margin may not suit every investor. Leverage can increase gains and losses; depending on your broker, losses may exceed your initial deposit.
      </p>
    </div>
    <p>
      Past performance, backtests, simulations, and demo results do not predict live results. No software can guarantee profit or remove the risk of loss.
    </p>
    <p>
      Test in demo mode first. Never trade with borrowed money or funds you cannot afford to lose.
    </p>
  </DocShell>
);

export const ContactPage: React.FC = () => (
  <DocShell
    badge="Support & Contact"
    title="Contact and Support"
    subtitle="Get help with your account, payments, or Windows companion."
  >
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="rounded-xl border border-white/[0.08] bg-[#111216] p-6">
        <Mail className="h-5 w-5 text-[#3B82F6]" />
        <h2 className="mt-3 text-base font-bold text-white">Support & Billing</h2>
        <p className="mt-2 text-xs text-[#9CA3AF]">
          Account, payment, and Windows companion support:
        </p>
        <a
          href={`mailto:${SITE_LINKS.contactEmail}`}
          className="mt-3 inline-block font-mono text-xs font-semibold text-[#3B82F6] hover:underline"
        >
          {SITE_LINKS.contactEmail}
        </a>
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-[#111216] p-6">
        <FileText className="h-5 w-5 text-emerald-400" />
        <h2 className="mt-3 text-base font-bold text-white">Issue Tracker & Releases</h2>
        <p className="mt-2 text-xs text-[#9CA3AF]">
          Report a bug or check release files:
        </p>
        <a
          href={SITE_LINKS.issues}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-block font-mono text-xs font-semibold text-emerald-400 hover:underline"
        >
          {SITE_LINKS.github}
        </a>
      </div>
    </div>

    <div className="pt-2 text-xs text-[#9CA3AF]">
      Manage your subscription or payment from{" "}
      <Link to="/account/subscription" className="text-[#3B82F6] hover:underline">
        Account & Subscription
      </Link>
      .
    </div>
  </DocShell>
);
