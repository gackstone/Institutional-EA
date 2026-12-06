import React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MetaHead } from '../components/common/MetaHead';
import { PublicNavbar } from '../components/public/PublicNavbar';
import { PublicFooter } from '../components/public/PublicFooter';
import { CheckCircle2, Mail, Radio, ArrowRight, RefreshCw, LayoutDashboard, ShieldCheck } from 'lucide-react';

export const ThankYouPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const requestedRedirect = searchParams.get('redirect');
  const nextPath = requestedRedirect?.startsWith('/') && !requestedRedirect.startsWith('//') ? requestedRedirect : '/#pricing';
  return (
    <div className="min-h-screen bg-canvas text-content-primary flex flex-col antialiased ambient-glow-bg">
      <MetaHead
        title="Welcome to ArcadeFX — Next Steps"
        description="Your ArcadeFX account is ready. Follow these 3 steps to pair your MetaTrader 5 terminal and sync your trading history."
        noIndex={true}
      />
      <PublicNavbar />

      <main className="flex-1 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 w-full space-y-8">
        {/* Celebration Header */}
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto shadow-inner">
            <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-content-primary">
            Account Created
          </h1>
          <p className="text-sm sm:text-base text-content-secondary max-w-xl mx-auto leading-relaxed">
            Welcome to ArcadeFX. Complete these 3 quick steps to connect MT5 and sync your trades.
          </p>
        </div>

        {/* 3 Clear Next Steps */}
        <div className="space-y-4">
          {/* Step 1: Email Verification */}
          <div className="p-6 rounded-2xl bg-surface border border-border-subtle framer-card flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold text-sm flex-shrink-0">
              01
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-brand-500" aria-hidden="true" />
                <h2 className="text-sm font-bold text-content-primary">Verify Your Email</h2>
              </div>
              <p className="text-xs text-content-muted leading-relaxed">
                Check your inbox for a confirmation email from ArcadeFX so you can receive trade digests and risk alerts.
              </p>
            </div>
          </div>

          {/* Step 2: Connect MT5 Bridge */}
          <div className="p-6 rounded-2xl bg-surface border border-border-subtle framer-card flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-500 flex items-center justify-center font-bold text-sm flex-shrink-0">
              02
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-sky-500" aria-hidden="true" />
                <h2 className="text-sm font-bold text-content-primary">Connect Your MT5 Bridge</h2>
              </div>
              <p className="text-xs text-content-muted leading-relaxed">
                Install the Windows Companion app on the computer running MetaTrader 5 and authorize pairing with zero broker passwords.
              </p>
              <div className="pt-2">
                <Link
                  to="/pair"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shadow-sm transition"
                >
                  <span>Open Pairing Terminal</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>

          {/* Step 3: First Deal Sync */}
          <div className="p-6 rounded-2xl bg-surface border border-border-subtle framer-card flex items-start gap-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center font-bold text-sm flex-shrink-0">
              03
            </div>
            <div className="space-y-1.5 flex-1">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-emerald-500" aria-hidden="true" />
                <h2 className="text-sm font-bold text-content-primary">Sync &amp; Review Trades</h2>
              </div>
              <p className="text-xs text-content-muted leading-relaxed">
                Once paired, ArcadeFX imports your MT5 deals and organizes full trade lifecycles for review.
              </p>
            </div>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
          <Link
            to={nextPath}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs shadow-lg shadow-sky-500/25 transition active:scale-95"
          >
            <LayoutDashboard className="w-4 h-4" aria-hidden="true" />
            <span>{nextPath === '/#pricing' ? 'View Pricing & Packages' : 'Continue to Bot Packages'}</span>
          </Link>
          <Link
            to="/pair"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-surface-secondary hover:bg-surface-hover text-content-primary font-semibold text-xs border border-border-subtle transition active:scale-95"
          >
            <Radio className="w-4 h-4 text-brand-500" aria-hidden="true" />
            <span>Pair MT5 Companion Now</span>
          </Link>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
};
