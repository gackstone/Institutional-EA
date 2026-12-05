import { BOT_NAME, BOT_ASSISTANT_NAME } from '../config/appConfig';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { MetaHead } from '../components/common/MetaHead';
import { PublicNavbar } from '../components/public/PublicNavbar';
import { PublicFooter } from '../components/public/PublicFooter';
import { useAuth } from '../context/AuthContext';
import { FAQ_ITEMS, getFAQSchema } from '../data/faqData';
import {
  ArrowRight,
  ArrowUpRight,
  Apple,
  Activity,
  LineChart,
  Monitor,
  Smartphone,
  BookOpen,
  Scan,
  ShieldAlert,
  Bot,
  Trophy,
  Cpu,
  Layers,
  ChevronDown,
  Calendar,
  Scale,
  TrendingUp,
  FileText,
  CreditCard,
  Check,
  ShieldCheck,
  Zap,
  AlertTriangle,
  Info
} from 'lucide-react';
import { SubscriptionPricing } from '../components/payments/SubscriptionPricing';
import { REGISTRATION_URL } from '../config/appConfig';

const SOFTWARE_APPLICATION_SCHEMA = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'Institutional EA',
  operatingSystem: 'Windows',
  applicationCategory: 'FinanceApplication',
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'USD'
  },
  description:
    'MetaTrader 5 trading software with a companion dashboard for monitoring bot activity and charts.',
  softwareVersion: '1.0.6'
};

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);

  const coreFeatures = [
    {
      icon: LineChart,
      title: 'Edge Analytics',
      description: 'Track equity curves, win rates, profit factor, and drawdown.',
      badge: 'Analytics'
    },
    {
      icon: Layers,
      title: 'Trade Reconstruction',
      description: 'Reconstruct MT5 deals, partial closes, commissions, and swaps.',
      badge: 'Engine'
    },
    {
      icon: BookOpen,
      title: 'Trade Journal',
      description: 'Log confluences, timeframe bias, and execution discipline.',
      badge: 'Journal'
    },
    {
      icon: TrendingUp,
      title: 'Live Charts',
      description: 'Candlestick charts with trade markers and session overlays.',
      badge: 'Charts'
    },
    {
      icon: Scan,
      title: 'Market Intelligence',
      description: 'Scan liquidity sweeps, gaps, and breakouts across pairs.',
      badge: 'Scanner'
    },
    {
      icon: Calendar,
      title: 'Economic Calendar',
      description: 'Track central bank decisions, rate changes, and volatility.',
      badge: 'Macro'
    },
    {
      icon: Scale,
      title: 'Currency Matrix',
      description: 'Compare strength across 8 currencies to spot momentum.',
      badge: 'Matrix'
    },
    {
      icon: FileText,
      title: 'Institutional Flows',
      description: 'Monitor insider transactions and institutional disclosures.',
      badge: 'Flows'
    },
    {
      icon: ShieldAlert,
      title: 'Risk Guardian',
      description: 'Set stop-loss rules, position limits, and drawdown alerts.',
      badge: 'Risk'
    },
    {
      icon: Bot,
      title: BOT_ASSISTANT_NAME,
      description: 'Get empirical feedback based on verified MT5 metrics.',
      badge: 'Assistant'
    },
    {
      icon: Trophy,
      title: 'Discipline Rewards',
      description: 'Earn XP for following risk rules and journaling.',
      badge: 'Rewards'
    },
    {
      icon: Cpu,
      title: 'Multi-Account Hub',
      description: 'Manage live, demo, and prop firm accounts together.',
      badge: 'Accounts'
    }
  ];

  return (
    <div className="min-h-screen bg-background text-content-primary flex flex-col antialiased transition-colors duration-200">
      <MetaHead
        title="Institutional EA — Trade with clarity"
        description="Run Institutional EA on MetaTrader 5 and use the companion dashboard to monitor your bot activity and charts."
        canonicalPath="/"
        structuredData={[SOFTWARE_APPLICATION_SCHEMA, getFAQSchema()]}
      />
      <PublicNavbar />

      <main className="flex-1 space-y-16 sm:space-y-24 pb-20">
        {/* ========================================================================= */}
        {/* 1. HERO SECTION                                                           */}
        {/* ========================================================================= */}
        <section className="institutional-hero relative w-full overflow-hidden border-b border-border">
          <div className="institutional-hero-glow" aria-hidden="true" />
          <div className="relative mx-auto grid max-w-[1440px] items-center gap-10 px-5 py-14 sm:px-8 sm:py-16 lg:min-h-[580px] lg:grid-cols-[1.05fr_.95fr] lg:gap-8 lg:px-10 lg:py-16">
            <div className="relative z-10 max-w-[660px]">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-surface/85 px-3.5 py-2 text-xs font-bold text-content-secondary shadow-sm">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Built for your MetaTrader 5 workflow
              </div>
              <h1 className="max-w-[650px] text-[clamp(2.8rem,5.3vw,5rem)] font-extrabold leading-[.99] tracking-[-.055em] text-content-primary">
                Download the app.<br />Start the bot.<br /><span className="text-primary">Trade with clarity.</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-7 text-content-secondary sm:text-lg sm:leading-8">
                Institutional EA runs on MT5 and gives you a companion dashboard to monitor your bot’s activity and charts.
              </p>

              <div className="mt-7 grid max-w-[500px] grid-cols-1 gap-3 sm:grid-cols-2">
                <a href={REGISTRATION_URL} className="platform-download-card">
                  <span className="platform-download-icon" aria-hidden="true"><Monitor className="h-5 w-5" /></span>
                  <span className="text-left"><span className="block text-[11px] font-medium text-white/75">Download for</span><span className="block text-sm font-bold">Windows</span></span>
                  <ArrowUpRight className="ml-auto h-4 w-4 text-white/60" aria-hidden="true" />
                </a>
                <a href={REGISTRATION_URL} className="platform-download-card" aria-label="Download for macOS">
                  <span className="platform-download-icon" aria-hidden="true"><Apple className="h-5 w-5" /></span>
                  <span className="text-left"><span className="block text-[11px] font-medium text-white/75">Register to access</span><span className="block text-sm font-bold">macOS</span></span>
                  <ArrowUpRight className="ml-auto h-4 w-4 text-white/60" aria-hidden="true" />
                </a>
                <a href={REGISTRATION_URL} className="platform-download-card" aria-label="Download for Android">
                  <span className="platform-download-icon" aria-hidden="true"><Smartphone className="h-5 w-5" /></span>
                  <span className="text-left"><span className="block text-[11px] font-medium text-white/75">Register to access</span><span className="block text-sm font-bold">Android</span></span>
                  <ArrowUpRight className="ml-auto h-4 w-4 text-white/60" aria-hidden="true" />
                </a>
                <a href={REGISTRATION_URL} className="platform-download-card" aria-label="Download for iOS">
                  <span className="platform-download-icon" aria-hidden="true"><Apple className="h-5 w-5" /></span>
                  <span className="text-left"><span className="block text-[11px] font-medium text-white/75">Register to access</span><span className="block text-sm font-bold">iOS</span></span>
                  <ArrowUpRight className="ml-auto h-4 w-4 text-white/60" aria-hidden="true" />
                </a>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-content-secondary">
                <Link to="/methodology" className="inline-flex items-center gap-1.5 transition hover:text-primary">How it works <ArrowRight className="h-4 w-4" /></Link>
                <a href={REGISTRATION_URL} className="inline-flex items-center gap-1.5 transition hover:text-primary">View plans <ArrowRight className="h-4 w-4" /></a>
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-[600px] lg:ml-auto lg:mr-0">
              <div className="preview-status-pill"><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Companion dashboard preview</div>
              <div className="companion-laptop" role="img" aria-label="Illustration of the Institutional EA companion dashboard with a live chart">
                <div className="companion-screen-frame">
                  <div className="companion-screen-top"><span className="flex gap-1.5"><i /><i /><i /></span><span>Institutional EA Companion</span><span className="preview-chip">PREVIEW</span></div>
                  <div className="companion-screen-content">
                    <div className="companion-controls"><span className="companion-label">BOT CONTROL</span><span className="companion-start"><i />START</span><span className="companion-control-muted">PAUSE</span><span className="companion-control-muted">STOP / RESET</span></div>
                    <div className="companion-chart-panel"><div className="companion-chart-heading"><strong>Market activity</strong><span>Illustrative chart</span></div><div className="companion-chart"><svg viewBox="0 0 480 210" role="presentation" aria-hidden="true"><defs><linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#48a0ff" stopOpacity=".22"/><stop offset="1" stopColor="#48a0ff" stopOpacity="0"/></linearGradient></defs><path className="chart-area" d="M0 176 C28 168 35 154 59 158 S83 130 111 139 S142 109 168 118 S197 88 224 100 S250 65 280 79 S310 46 335 62 S369 23 391 39 S427 13 444 24 S463 7 480 10 V210 H0 Z"/><path className="chart-line" d="M0 176 C28 168 35 154 59 158 S83 130 111 139 S142 109 168 118 S197 88 224 100 S250 65 280 79 S310 46 335 62 S369 23 391 39 S427 13 444 24 S463 7 480 10"/></svg></div><div className="companion-chart-foot"><span><i />No account data shown in this preview</span><span>MT5 companion</span></div></div>
                  </div>
                </div>
                <div className="companion-laptop-base"><span /></div>
              </div>
              <div className="preview-brand-orb" aria-hidden="true"><img src="/brand/institutional-ea-logo.png" alt="" /></div>
              <div className="preview-live-pill"><Activity className="h-4 w-4" /> Chart view</div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 2. CORE FEATURES                                                          */}
        {/* ========================================================================= */}
        <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 scroll-mt-20">
          <div className="text-center max-w-3xl mx-auto space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-primary">
              Engineered For Modern Traders
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-content-primary tracking-tight">
              Trading Operating System
            </h2>
            <p className="text-xs sm:text-sm text-content-secondary">
              Unified MT5 analytics, charting, and risk tracking.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {coreFeatures.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <div
                  key={idx}
                  className="bg-surface rounded-2xl p-6 sm:p-8 border border-border hover:border-primary/40 hover:-translate-y-1 hover:shadow-md transition-all duration-200 flex flex-col justify-between group"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary group-hover:scale-105 transition-transform">
                        <Icon className="w-5 h-5" />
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
        </section>

        {/* ========================================================================= */}
        {/* 3. TRANSPARENT TRADING PLATFORM PRICING                                   */}
        {/* ========================================================================= */}
        <section id="pricing" className="py-16 md:py-24 bg-surface-secondary/40 border-y border-border scroll-mt-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="text-center max-w-3xl mx-auto space-y-3">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold border border-primary/20">
                <CreditCard className="w-3.5 h-3.5" />
                <span>Choose Your Bot Package</span>
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-content-primary tracking-tight">
                Straightforward subscription packages
              </h2>
              <p className="text-sm sm:text-base text-content-secondary">
                Choose monthly or annual access and pay securely with USDT on the TRON network.
              </p>
            </div>
            <SubscriptionPricing />
          </div>
        </section>

        {/* ========================================================================= */}
        {/* VERIFIED TRACK RECORD & RISK POLICY SECTION                               */}
        {/* ========================================================================= */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="p-6 sm:p-8 rounded-2xl bg-surface border border-border space-y-4 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
              <ShieldCheck className="w-4 h-4" />
              <span>Verified Track Record &amp; Empirical Transparency Policy</span>
            </div>
            <p className="text-xs sm:text-sm text-content-secondary leading-relaxed">
              In accordance with strict transparency standards, Arcade Fx never publishes hypothetical, unverified, or cherry-picked marketing track records. Any performance figures shown in product documentation derive exclusively from verified, cryptographically signed MetaTrader 5 deal histories explicitly labelled with account mode (LIVE or DEMO), verification period, maximum peak-to-trough drawdown, and closed deal count.
            </p>
            <div className="pt-2 border-t border-border text-[11px] text-content-muted leading-normal flex items-start gap-2">
              <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <span>
                <strong>Regulatory Risk Warning:</strong> Forex and CFD trading carries substantial risk of loss and is not suitable for all investors. Never risk capital you cannot afford to lose.
              </span>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 4. CALL TO ACTION BANNER                                                  */}
        {/* ========================================================================= */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-surface rounded-2xl p-8 sm:p-12 text-center text-content-primary space-y-6 shadow-sm relative overflow-hidden border border-border">
            <div className="relative z-10 max-w-2xl mx-auto space-y-3">
              <h2 className="text-3xl sm:text-4xl font-extrabold uppercase tracking-tight">
                Track Your Trading Edge
              </h2>
              <p className="text-xs sm:text-sm text-content-secondary leading-relaxed">
                Connect MetaTrader 5 in seconds. No broker passwords.
              </p>
              <div className="pt-3">
                <a
                  href={REGISTRATION_URL}
                  className="inline-flex items-center justify-center px-8 py-3.5 rounded-full bg-primary hover:bg-primary-hover active:scale-[0.98] text-white font-extrabold text-xs uppercase tracking-wider shadow-sm transition"
                >
                  START FREE
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================================= */}
        {/* 5. FREQUENTLY ASKED QUESTIONS                                             */}
        {/* ========================================================================= */}
        <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold text-content-primary">
              Frequently Asked Questions
            </h2>
            <p className="text-xs text-content-muted">
              Key details on companion security, data, and sync.
            </p>
          </div>

          <div className="divide-y divide-border bg-surface rounded-2xl border border-border p-4 sm:p-6 shadow-xs">
            {FAQ_ITEMS.slice(0, 6).map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id} className="py-4 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="w-full flex items-center justify-between text-left text-xs sm:text-sm font-bold text-content-primary focus:outline-none"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown className={`w-4 h-4 text-content-muted transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && (
                    <div className="mt-2.5 text-xs text-content-secondary leading-relaxed pr-6 animate-in fade-in duration-200">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
};

export default LandingPage;
