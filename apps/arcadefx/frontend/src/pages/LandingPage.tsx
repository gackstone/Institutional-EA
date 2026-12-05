import { BOT_ASSISTANT_NAME } from '../config/appConfig';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { MetaHead } from '../components/common/MetaHead';
import { PublicNavbar } from '../components/public/PublicNavbar';
import { PublicFooter } from '../components/public/PublicFooter';
import { SubscriptionPricing } from '../components/payments/SubscriptionPricing';
import { useAuth } from '../context/AuthContext';
import { FAQ_ITEMS, getFAQSchema } from '../data/faqData';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Cpu,
  CreditCard,
  FileText,
  Layers,
  LineChart,
  Scale,
  Scan,
  Shield,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Trophy,
  Wallet,
} from 'lucide-react';

const SOFTWARE_APPLICATION_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Institutional EA',
  operatingSystem: 'Windows, Web, Android, iOS',
  applicationCategory: 'FinanceApplication',
  offers: {
    '@type': 'Offer',
    price: '50',
    priceCurrency: 'USD',
  },
  description:
    'Automated MetaTrader 5 trading intelligence, deal lifecycle reconstruction, multi-account risk management, and companion monitoring powered by Arcade Fx.',
  softwareVersion: '1.0.6',
};

interface PlatformShowcaseItem {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  bullets: string[];
  ctaLabel: string;
  ctaTo: string;
  illustrationSrc: string;
  illustrationAlt: string;
  width: number;
  height: number;
  reverseOnDesktop?: boolean;
}

const PLATFORM_SHOWCASES: PlatformShowcaseItem[] = [
  {
    id: 'forex-trading-showcase',
    eyebrow: 'Forex & Commodities Execution',
    title: 'Multi-Timeframe MetaTrader 5 Trading Intelligence',
    description:
      'Synchronize your local MetaTrader 5 terminal to analyze currency pairs, gold, and global commodities with deterministic trade reconstruction and live momentum matrices.',
    bullets: [
      'Sub-second local IPC deal synchronization with zero broker password storage',
      '8-currency relative strength matrix and session liquidity tracking',
      'Weighted entry, scale-in, partial close, swap, and commission math',
    ],
    ctaLabel: 'Explore 7-Stage Engine',
    ctaTo: '/methodology',
    illustrationSrc: '/assets/illustrations/forex-trading-platform.svg',
    illustrationAlt:
      'Forex trading platform smartphone interface displaying candlestick charts, currency strength cards, and gold instruments',
    width: 599,
    height: 600,
    reverseOnDesktop: false,
  },
  {
    id: 'funded-trading-showcase',
    eyebrow: 'Prop Firm & Multi-Account Operations',
    title: 'Unified Risk Controls for Live, Demo, and Funded Accounts',
    description:
      'Manage live brokerage, practice demo, and prop-firm evaluation accounts side by side with pre-trade sizing checks, daily-loss guardrails, and synchronized desktop and mobile visibility.',
    bullets: [
      'Separate Real, Demo, and external MT5 account tracking without mixing balances',
      'Risk Guardian position sizing, stop-loss discipline, and drawdown threshold alerts',
      'Coordinated desktop workstation controls with read-only mobile monitoring',
    ],
    ctaLabel: 'Review Zero-Password Security',
    ctaTo: '/security',
    illustrationSrc: '/assets/illustrations/funded-trading-platform.svg',
    illustrationAlt:
      'Desktop laptop and mobile trading terminals displaying synchronized candlestick execution charts for funded and multi-account traders',
    width: 735,
    height: 578,
    reverseOnDesktop: true,
  },
  {
    id: 'stock-markets-showcase',
    eyebrow: 'Multi-Market & Institutional Disclosures',
    title: 'Cross-Device Charting and Equities Flow Intelligence',
    description:
      'Review interactive candlestick workspaces, order-book depth, macroeconomic releases, and institutional SEC equity disclosures across desktop, tablet, and mobile screens.',
    bullets: [
      'Institutional insider filings and SEC equity disclosure monitoring',
      'Interactive multi-timeframe charts with session overlays and trade markers',
      'Responsive companion workspace engineered for desktop, tablet, and mobile',
    ],
    ctaLabel: 'View Institutional Disclosures',
    ctaTo: '/sec-tracker',
    illustrationSrc: '/assets/illustrations/stock-trading-platform.svg',
    illustrationAlt:
      'Laptop, tablet, and smartphone terminals displaying multi-market equity and financial charts',
    width: 736,
    height: 754,
    reverseOnDesktop: false,
  },
];

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);

  const coreFeatures = [
    {
      icon: LineChart,
      title: 'Edge Analytics',
      description: 'Track equity curves, win rates, profit factor, and drawdown.',
      badge: 'Analytics',
    },
    {
      icon: Layers,
      title: 'Trade Reconstruction',
      description: 'Reconstruct MT5 deals, partial closes, commissions, and swaps.',
      badge: 'Engine',
    },
    {
      icon: BookOpen,
      title: 'Trade Journal',
      description: 'Log confluences, timeframe bias, and execution discipline.',
      badge: 'Journal',
    },
    {
      icon: TrendingUp,
      title: 'Live Charts',
      description: 'Candlestick charts with trade markers and session overlays.',
      badge: 'Charts',
    },
    {
      icon: Scan,
      title: 'Market Intelligence',
      description: 'Scan liquidity sweeps, gaps, and breakouts across pairs.',
      badge: 'Scanner',
    },
    {
      icon: Calendar,
      title: 'Economic Calendar',
      description: 'Track central bank decisions, rate changes, and volatility.',
      badge: 'Macro',
    },
    {
      icon: Scale,
      title: 'Currency Matrix',
      description: 'Compare strength across 8 currencies to spot momentum.',
      badge: 'Matrix',
    },
    {
      icon: FileText,
      title: 'Institutional Flows',
      description: 'Monitor insider transactions and institutional disclosures.',
      badge: 'Flows',
    },
    {
      icon: ShieldAlert,
      title: 'Risk Guardian',
      description: 'Set stop-loss rules, position limits, and drawdown alerts.',
      badge: 'Risk',
    },
    {
      icon: Bot,
      title: BOT_ASSISTANT_NAME,
      description: 'Get empirical feedback based on verified MT5 metrics.',
      badge: 'Assistant',
    },
    {
      icon: Trophy,
      title: 'Discipline Rewards',
      description: 'Earn XP for following risk rules and journaling.',
      badge: 'Rewards',
    },
    {
      icon: Cpu,
      title: 'Multi-Account Hub',
      description: 'Manage live, demo, and prop firm accounts together.',
      badge: 'Accounts',
    },
  ];

  return (
    <div className="min-h-screen bg-background text-content-primary flex flex-col antialiased transition-colors duration-200">
      <MetaHead
        title="Institutional EA — Automated MT5 Trading Companion & Performance OS"
        description="Run Institutional EA with MetaTrader 5 to automate trade reconstruction, enforce disciplined risk parameters, and monitor multi-account performance."
        canonicalPath="/"
        structuredData={[SOFTWARE_APPLICATION_SCHEMA, getFAQSchema()]}
      />
      <PublicNavbar />

      <main className="flex-1 space-y-16 sm:space-y-24 pb-20">
        {/* ========================================================================= */}
        {/* 1. HERO SECTION (Restored Original Experience)                            */}
        {/* ========================================================================= */}
        <section className="relative w-full border-b border-border bg-background overflow-hidden">
          <div className="pointer-events-none absolute -top-24 right-0 h-96 w-96 rounded-full bg-primary/10 blur-3xl" aria-hidden="true" />
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <div className="lg:col-span-7 space-y-6 text-left">
                <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-bold text-content-secondary shadow-2xs">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
                  MetaTrader 5 Companion · Powered by Arcade Fx
                </div>

                <div className="space-y-4">
                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-content-primary tracking-tight leading-[1.08]">
                    Forex Intelligence &amp; <span className="text-primary">MT5 Performance OS</span>
                  </h1>
                  <p className="text-sm sm:text-base lg:text-lg text-content-secondary leading-relaxed max-w-xl">
                    Connect your local MetaTrader 5 terminal to monitor automated bot activity, reconstruct complete trade lifecycles, and enforce disciplined risk rules without sharing broker credentials.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <Link
                    to={user ? '/dashboard' : '/register'}
                    className="h-11 px-7 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-sm shadow-sm active:scale-[0.98] inline-flex items-center justify-center gap-2 transition"
                  >
                    <span>{user ? 'Open Dashboard' : 'Start Free'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                  <a
                    href="#features"
                    className="h-11 px-6 rounded-xl border border-border bg-surface text-content-primary hover:bg-surface-secondary font-semibold text-sm shadow-2xs active:scale-[0.98] inline-flex items-center justify-center transition"
                  >
                    Explore Platform
                  </a>
                </div>

                <div className="pt-2 flex flex-wrap gap-2.5 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                    <CheckCircle2 className="w-3.5 h-3.5 text-primary" aria-hidden="true" /> MT5 Local Sync
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                    <CheckCircle2 className="w-3.5 h-3.5 text-primary" aria-hidden="true" /> Zero Broker Passwords
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                    <CheckCircle2 className="w-3.5 h-3.5 text-primary" aria-hidden="true" /> Offline-Ready Cache
                  </span>
                </div>
              </div>

              {/* Right Column: Restored Companion Architecture Card */}
              <div className="lg:col-span-5">
                <div className="rounded-3xl border border-border bg-surface p-6 sm:p-8 shadow-card space-y-5">
                  <div className="flex items-center justify-between pb-4 border-b border-border">
                    <div className="flex items-center gap-2" aria-hidden="true">
                      <div className="w-3 h-3 rounded-full bg-rose-500/80" />
                      <div className="w-3 h-3 rounded-full bg-amber-500/80" />
                      <div className="w-3 h-3 rounded-full bg-emerald-500/80" />
                    </div>
                    <span className="text-[11px] font-mono text-content-muted uppercase tracking-widest font-semibold">
                      Institutional EA · OS v1.0.6
                    </span>
                  </div>

                  <div className="space-y-3.5">
                    <div className="p-3.5 rounded-2xl bg-surface-secondary border border-border flex items-start gap-3.5">
                      <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 text-primary">
                        <LineChart className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-content-primary">Local MT5 Deal &amp; Chart Sync</div>
                        <div className="text-[11px] text-content-muted leading-normal mt-0.5">
                          Deterministic execution reconstruction directly via the official local Python bridge.
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-surface-secondary border border-border flex items-start gap-3.5">
                      <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 text-primary">
                        <Bot className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-content-primary">Quantitative Discipline Engine</div>
                        <div className="text-[11px] text-content-muted leading-normal mt-0.5">
                          Automated expectancy, drawdown, and rule compliance tracking across every session.
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-surface-secondary border border-border flex items-start gap-3.5">
                      <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0 text-primary">
                        <Shield className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-content-primary">Zero Broker Credentials Stored</div>
                        <div className="text-[11px] text-content-muted leading-normal mt-0.5">
                          Your MetaTrader 5 login and investor passwords never leave your local machine.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 2. CORE FEATURES & PLATFORM SHOWCASES                                     */}
        {/* ========================================================================= */}
        <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16 sm:space-y-20 scroll-mt-20">
          <div className="space-y-10">
            <div className="text-center max-w-3xl mx-auto space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-primary">
                Engineered For Modern Traders
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-content-primary tracking-tight">
                Trading Operating System
              </h2>
              <p className="text-sm sm:text-base text-content-secondary">
                Unified MetaTrader 5 analytics, interactive charting, and multi-account risk tracking.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {coreFeatures.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="bg-surface rounded-2xl p-6 sm:p-7 border border-border hover:border-primary/40 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 flex flex-col justify-between group"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                          <Icon className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-surface-secondary border border-border text-content-muted">
                          {feat.badge}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base font-extrabold text-content-primary group-hover:text-primary transition-colors tracking-tight">
                          {feat.title}
                        </h3>
                        <p className="mt-1.5 text-xs sm:text-sm text-content-secondary leading-relaxed">
                          {feat.description}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Product & Market Visual Showcases (Assets 01, 02, 04) */}
          <div className="space-y-12 sm:space-y-16 pt-4">
            {PLATFORM_SHOWCASES.map((item) => (
              <div
                key={item.id}
                id={item.id}
                className="rounded-3xl border border-border bg-surface p-6 sm:p-10 lg:p-12 shadow-xs"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
                  <div className={`lg:col-span-6 space-y-5 ${item.reverseOnDesktop ? 'lg:order-2' : 'lg:order-1'}`}>
                    <span className="inline-block text-xs font-bold uppercase tracking-wider text-primary">
                      {item.eyebrow}
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-extrabold text-content-primary tracking-tight leading-tight">
                      {item.title}
                    </h3>
                    <p className="text-sm sm:text-base text-content-secondary leading-relaxed">
                      {item.description}
                    </p>
                    <ul className="space-y-2.5 pt-1">
                      {item.bullets.map((bullet) => (
                        <li key={bullet} className="flex items-start gap-2.5 text-xs sm:text-sm text-content-secondary">
                          <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="pt-2">
                      <Link
                        to={item.ctaTo}
                        className="inline-flex items-center gap-1.5 text-sm font-bold text-primary hover:text-primary-hover transition"
                      >
                        <span>{item.ctaLabel}</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>

                  <div
                    className={`lg:col-span-6 flex items-center justify-center ${
                      item.reverseOnDesktop ? 'lg:order-1' : 'lg:order-2'
                    }`}
                  >
                    <img
                      src={item.illustrationSrc}
                      alt={item.illustrationAlt}
                      width={item.width}
                      height={item.height}
                      loading="lazy"
                      decoding="async"
                      className="w-full max-w-[460px] h-auto object-contain select-none transition-transform duration-300 hover:scale-[1.01]"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 3. SUBSCRIPTION PRICING & DIGITAL ASSET SETTLEMENT (Asset 03)             */}
        {/* ========================================================================= */}
        <section id="pricing" className="py-16 md:py-24 bg-surface-secondary/40 border-y border-border scroll-mt-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
            <div className="text-center max-w-3xl mx-auto space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold border border-primary/20">
                <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Choose Your Bot Package</span>
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-content-primary tracking-tight">
                Straightforward Subscription &amp; Digital Asset Checkout
              </h2>
              <p className="text-sm sm:text-base text-content-secondary">
                Select monthly or annual Institutional EA access and settle invoices directly with USDT on the TRON (TRC20) network.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Cryptocurrency Wallet Visual & Settlement Details */}
              <div className="lg:col-span-5 space-y-6">
                <div className="flex items-center justify-center">
                  <img
                    src="/assets/illustrations/cryptocurrency-wallet.svg"
                    alt="Digital asset cryptocurrency wallet interface showing USD balance and Receive, Send, and Transfer controls"
                    width={736}
                    height={736}
                    loading="lazy"
                    decoding="async"
                    className="w-full max-w-[380px] sm:max-w-[420px] h-auto object-contain select-none transition-transform duration-300 hover:scale-[1.01]"
                  />
                </div>

                <div className="rounded-2xl border border-border bg-surface p-5 space-y-3 shadow-2xs">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                    <Wallet className="w-4 h-4" aria-hidden="true" />
                    <span>Direct Blockchain Settlement</span>
                  </div>
                  <p className="text-xs sm:text-sm text-content-secondary leading-relaxed">
                    Every subscription invoice generates a dedicated USDT (TRC20) payment instruction tied to your authenticated account, verified on-chain prior to entitlement activation.
                  </p>
                </div>
              </div>

              {/* Interactive Package Selector & Checkout */}
              <div className="lg:col-span-7">
                <SubscriptionPricing />
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 4. VERIFIED TRACK RECORD & EMPIRICAL TRANSPARENCY POLICY                  */}
        {/* ========================================================================= */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="p-6 sm:p-8 rounded-2xl bg-surface border border-border space-y-3 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Verified Track Record &amp; Empirical Transparency Policy</span>
            </div>
            <p className="text-xs sm:text-sm text-content-secondary leading-relaxed">
              In accordance with strict transparency standards, Institutional EA and Arcade Fx never publish hypothetical, unverified, or cherry-picked marketing track records. Any performance figures shown in product documentation derive exclusively from verified MetaTrader 5 deal histories explicitly labelled with account mode (LIVE or DEMO), verification period, maximum peak-to-trough drawdown, and closed deal count.
            </p>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 5. FREQUENTLY ASKED QUESTIONS                                             */}
        {/* ========================================================================= */}
        <section id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 scroll-mt-20">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-content-primary">
              Frequently Asked Questions
            </h2>
            <p className="text-xs sm:text-sm text-content-muted">
              Key details on companion security, MetaTrader 5 synchronization, and account access.
            </p>
          </div>

          <div className="divide-y divide-border bg-surface rounded-2xl border border-border p-4 sm:p-6 shadow-xs">
            {FAQ_ITEMS.slice(0, 6).map((faq) => {
              const isOpen = openFaqId === faq.id;
              const panelId = `landing-faq-panel-${faq.id}`;
              return (
                <div key={faq.id} className="py-4 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="w-full flex items-center justify-between gap-4 text-left text-xs sm:text-sm font-bold text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-content-muted transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div
                      id={panelId}
                      className="mt-2.5 text-xs sm:text-sm text-content-secondary leading-relaxed pr-6 animate-in fade-in duration-200"
                    >
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="text-center pt-1">
            <Link
              to="/faq"
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-primary hover:text-primary-hover transition"
            >
              <span>View full knowledge base</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
};

export default LandingPage;
