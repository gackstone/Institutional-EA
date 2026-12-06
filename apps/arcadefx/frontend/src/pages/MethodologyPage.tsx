import React from 'react';
import { Link } from 'react-router-dom';
import { MetaHead } from '../components/common/MetaHead';
import { PublicNavbar } from '../components/public/PublicNavbar';
import { PublicFooter } from '../components/public/PublicFooter';
import {
  Cpu,
  RefreshCw,
  Layers,
  LineChart,
  BookOpen,
  Bot,
  ArrowRight,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';

export const MethodologyPage: React.FC = () => {
  const stages = [
    {
      step: '01',
      title: 'CONNECT',
      subtitle: 'Official MetaTrader 5 Python API Integration',
      icon: Cpu,
      color: 'text-blue-500',
      description:
        "The ArcadeFX local bridge connects directly to your MetaTrader 5 terminal using `mt5.initialize()` without handling broker passwords.",
      details: [
        'Local IPC communication on your machine',
        'Direct link to MT5 deal history',
        'No cloud proxies for broker logins',
        'Read-only access to closed deals and orders'
      ]
    },
    {
      step: '02',
      title: 'SYNCHRONIZE',
      subtitle: 'Incremental 90-Day Deal Sync',
      icon: RefreshCw,
      color: 'text-indigo-500',
      description:
        'The bridge fetches up to 90 days of executed deals via `mt5.history_deals_get()` and sends only new deals over encrypted HTTPS.',
      details: [
        'Deduplicated via MT5 Ticket and Position IDs',
        'Encrypted HTTPS with rotatable pairing tokens',
        'Incremental batching for active traders',
        'Full 90-day historical depth'
      ]
    },
    {
      step: '03',
      title: 'RECONSTRUCT',
      subtitle: 'Full Position Lifecycle Math',
      icon: Layers,
      color: 'text-sky-500',
      description:
        "The ArcadeFX reconstruction engine groups raw MT5 deals into full positions, tracking entries, scale-ins, partial closes, commissions, and swaps.",
      details: [
        'Weighted average entry and exit prices',
        'Net P/L with commissions and swap fees',
        'Exit labels (SL_HIT, TP_HIT, MANUAL, SO_HIT)',
        'Initial risk and R-Multiple calculations'
      ]
    },
    {
      step: '04',
      title: 'ANALYZE',
      subtitle: 'Risk & Expectancy Analytics',
      icon: LineChart,
      color: 'text-emerald-500',
      description:
        'Completed positions feed into core performance metrics including expectancy, profit factor, win rate, and peak-to-trough drawdown.',
      details: [
        'Expectancy: E = (Win% × AvgWin) - (Loss% × AvgLoss)',
        'Profit Factor & Recovery Factor tracking',
        'High-water mark drawdown curves',
        'Long vs. short execution breakdown'
      ]
    },
    {
      step: '05',
      title: 'JOURNAL',
      subtitle: 'Verified Facts & Trader Notes',
      icon: BookOpen,
      color: 'text-amber-500',
      description:
        'Each position becomes a structured journal entry where you can tag setups, bias, and mistakes without altering verified MT5 facts.',
      details: [
        'Objective MT5 data separated from personal notes',
        'Voice notes with confirmation before saving',
        'Mistake tags (Moved SL, Chased, Oversized, Early Exit)',
        'Complete entry, exit, volume, and net P/L view'
      ]
    },
    {
      step: '06',
      title: 'PROTECT & OPTIMIZE',
      subtitle: 'Risk Guardian & Setup Lab',
      icon: ShieldCheck,
      color: 'text-cyan-500',
      description:
        'Calculates lot sizes, pip values, and daily-loss limits before entry while measuring edge across each setup confluence.',
      details: [
        'Position size calculator (Forex, Gold, Indices)',
        'Live balance and drawdown threshold alerts',
        'Win rate and expectancy by setup combination',
        'Pre-trade risk status (Safe, Caution, Danger)'
      ]
    },
    {
      step: '07',
      title: 'REVIEW',
      subtitle: 'Data-Grounded AI Coach',
      icon: Bot,
      color: 'text-rose-500',
      description:
        'The AI Coach reviews your verified MT5 trade history to answer performance questions without speculative market forecasts or financial advice.',
      details: [
        'Based strictly on your recorded trade data',
        'Spots recurring habits during drawdowns',
        'Compares winning and losing setup patterns',
        'Clear post-session performance summaries'
      ]
    }
  ];

  return (
    <div className="min-h-screen bg-canvas text-content-primary flex flex-col antialiased ambient-glow-bg">
      <MetaHead
        title="Methodology — 7-Stage Engine | ArcadeFX"
        description="See how ArcadeFX connects to MetaTrader 5, syncs deals, reconstructs trade lifecycles, and powers data-backed analytics."
        canonicalPath="/methodology"
      />
      <PublicNavbar />

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-16">
        {/* Header Section */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-600 dark:text-brand-400 text-xs font-bold uppercase tracking-wider">
            <Layers className="w-3.5 h-3.5" />
            <span>7-Stage Pipeline</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-content-primary tracking-tight">
            How ArcadeFX Works
          </h1>
          <p className="text-sm sm:text-base text-content-secondary leading-relaxed">
            A 7-stage pipeline that turns raw MetaTrader 5 deal tickets into clean trade lifecycles, risk metrics, and actionable review.
          </p>
        </div>

        {/* 7-Stage Timeline */}
        <div className="space-y-6">
          {stages.map((stage) => {
            const Icon = stage.icon;
            return (
              <div
                key={stage.step}
                className="framer-card p-6 sm:p-8 rounded-3xl space-y-4 border border-border-subtle hover:border-border-strong transition-all duration-200"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <span className="text-2xl font-mono font-extrabold text-content-subtle">
                      {stage.step}
                    </span>
                    <div className={`p-3 rounded-2xl bg-surface-secondary border border-border-subtle ${stage.color}`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="text-xs font-bold uppercase tracking-widest text-content-muted">
                        Stage {stage.step} — {stage.title}
                      </div>
                      <h2 className="text-lg sm:text-xl font-bold text-content-primary">
                        {stage.subtitle}
                      </h2>
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-content-secondary leading-relaxed pl-0 sm:pl-16">
                  {stage.description}
                </p>

                <div className="pl-0 sm:pl-16 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {stage.details.map((detail, idx) => (
                      <div key={idx} className="flex items-start gap-2 text-xs text-content-muted">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{detail}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Technical Architecture Summary */}
        <div className="framer-card p-8 rounded-3xl border border-border-subtle space-y-6">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-brand-500/10 text-brand-600 dark:text-brand-400">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-content-primary">Integrity & Data Segregation</h3>
              <p className="text-xs text-content-muted">Strict architectural boundaries guarantee empirical truth</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle space-y-2">
              <h4 className="font-bold text-content-primary">1. Objective MT5 Facts</h4>
              <p className="text-content-muted leading-relaxed">
                Tickets, execution timestamps, volume lots, prices, commissions, and gross/net profit are immutable and ingested directly from MT5 deals.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle space-y-2">
              <h4 className="font-bold text-content-primary">2. Subjective Trader Input</h4>
              <p className="text-content-muted leading-relaxed">
                Confluences, psychological tags, and mistake classifications are explicitly marked as trader-entered and never overwrite verifiable MT5 facts.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle space-y-2">
              <h4 className="font-bold text-content-primary">3. AI Inferences</h4>
              <p className="text-content-muted leading-relaxed">
                Coaching reflections and patterns are clearly separated as AI hypotheses, requiring trader review and validation before incorporation.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom CTA */}
        <div className="text-center p-8 rounded-3xl bg-surface-secondary border border-border-subtle space-y-4">
          <h3 className="text-xl font-extrabold text-content-primary">Ready to Experience Empirical Journaling?</h3>
          <p className="text-xs sm:text-sm text-content-muted max-w-xl mx-auto">
            Connect your local MT5 terminal in minutes. Reconstruct your trading history with complete mathematical fidelity.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link
              to="/register"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs shadow-md transition"
            >
              <span>Get Started Free</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/login"
              className="px-5 py-3 rounded-xl text-xs font-bold text-content-primary hover:bg-surface border border-border-subtle transition"
            >
              Sign In to Terminal
            </Link>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
