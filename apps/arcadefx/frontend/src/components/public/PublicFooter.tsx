import React from 'react';
import { Link } from 'react-router-dom';
import { InstitutionalBrand } from '../common/InstitutionalBrand';
import { ShieldCheck, Lock, Activity } from 'lucide-react';

export const PublicFooter: React.FC = () => {
  return (
    <footer className="w-full border-t border-border-subtle bg-surface transition-colors duration-200">
      {/* Top Banner / Security Highlight */}
      <div className="border-b border-border-subtle py-8 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-content-secondary">
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-surface-secondary border border-border-subtle">
            <div className="p-2 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-bold text-content-primary mb-1">Zero-Password Architecture</h4>
              <p className="text-content-muted leading-relaxed">
                Arcade Fx never asks for, receives, or stores your MT5 or broker login credentials.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4 rounded-2xl bg-surface-secondary border border-border-subtle">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-bold text-content-primary mb-1">Official MetaTrader 5 API</h4>
              <p className="text-content-muted leading-relaxed">
                Uses the official local MetaTrader5 Python API for deterministic, read-only deal history synchronization.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 p-4 rounded-2xl bg-surface-secondary border border-border-subtle">
            <div className="p-2 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-bold text-content-primary mb-1">Quantitative Math Engine</h4>
              <p className="text-content-muted leading-relaxed">
                Reconstructs complex scale-ins, partial exits, commissions, and SL/TP hits with complete mathematical fidelity.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Links */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* Brand Column */}
          <div className="lg:col-span-2 space-y-4">
            <Link to="/" aria-label="Institutional EA home">
              <InstitutionalBrand />
            </Link>
            <p className="text-xs text-content-muted max-w-sm leading-relaxed">
              Institutional EA runs on MetaTrader 5 and pairs with the Arcade Fx companion portal for execution analytics, multi-account risk tracking, and chart review.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-secondary border border-border-subtle text-[11px] font-mono text-content-secondary">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Bridge Protocol v1.0 • TLS Encrypted</span>
            </div>
          </div>

          {/* Product Modules — distinct internal routes */}
          <div className="space-y-3">
            <h5 className="text-xs font-bold text-content-primary uppercase tracking-wider">Product OS</h5>
            <ul className="space-y-2 text-xs text-content-muted">
              <li><Link to="/performance" className="hover:text-content-primary transition">Performance Analytics</Link></li>
              <li><Link to="/journal" className="hover:text-content-primary transition">Trade Journal</Link></li>
              <li><Link to="/charts" className="hover:text-content-primary transition">Interactive Charts</Link></li>
              <li><Link to="/currency-strength" className="hover:text-content-primary transition">Currency Matrix</Link></li>
              <li><Link to="/risk-guardian" className="hover:text-content-primary transition">Risk Guardian</Link></li>
              <li><Link to="/ai-coach" className="hover:text-content-primary transition">Grounded AI Coach</Link></li>
              <li><Link to="/bridge" className="hover:text-content-primary transition">Multi-Account Hub</Link></li>
            </ul>
          </div>

          {/* Architecture & Documentation — distinct routes without duplicate hash fragments */}
          <div className="space-y-3">
            <h5 className="text-xs font-bold text-content-primary uppercase tracking-wider">Resources</h5>
            <ul className="space-y-2 text-xs text-content-muted">
              <li><Link to="/methodology" className="hover:text-content-primary transition">7-Stage Quantitative Engine</Link></li>
              <li><Link to="/security" className="hover:text-content-primary transition">Security Architecture</Link></li>
              <li><Link to="/sec-tracker" className="hover:text-content-primary transition">Institutional Disclosures</Link></li>
              <li><Link to="/macro-calendar" className="hover:text-content-primary transition">Macroeconomic Calendar</Link></li>
              <li><Link to="/faq" className="hover:text-content-primary transition">Frequently Asked Questions</Link></li>
            </ul>
          </div>

          {/* Legal & Policies — canonical legal links */}
          <div className="space-y-3">
            <h5 className="text-xs font-bold text-content-primary uppercase tracking-wider">Legal &amp; Compliance</h5>
            <ul className="space-y-2 text-xs text-content-muted">
              <li><Link to="/terms" className="hover:text-content-primary transition">Terms of Service</Link></li>
              <li><Link to="/privacy" className="hover:text-content-primary transition">Privacy Policy</Link></li>
              <li><Link to="/cookies" className="hover:text-content-primary transition">Cookie Policy</Link></li>
              <li><Link to="/disclaimer" className="hover:text-content-primary transition">Financial Risk Disclaimer</Link></li>
            </ul>

            <div className="pt-2 text-[11px] text-content-muted space-y-1">
              <div className="font-semibold text-content-primary">Trader Support:</div>
              <a href="mailto:support@arcadefx.io" className="text-brand-500 hover:underline font-mono">support@arcadefx.io</a>
              <div className="text-[10px] text-content-subtle">We reply within 24 hours.</div>
            </div>
          </div>
        </div>

        {/* Financial Disclaimer Banner */}
        <div id="disclaimer" className="mt-12 pt-8 border-t border-border-subtle space-y-4">
          <div className="p-4 rounded-2xl bg-surface-secondary border border-border-subtle text-[11px] text-content-subtle leading-relaxed space-y-2">
            <p className="font-bold text-content-muted uppercase tracking-wider">
              Important Financial &amp; Analytical Disclaimer
            </p>
            <p>
              Institutional EA and Arcade Fx are software tools developed solely for trade recording, historical analysis, mathematical performance metrics, risk awareness, and companion monitoring. Neither Institutional EA nor Arcade Fx provides personalized investment advice, trading recommendations, or financial brokerage services. Trading foreign exchange, commodities, indices, cryptocurrencies, and equities on margin carries substantial risk of loss and may not be suitable for all investors. Past performance does not guarantee future results.
            </p>
          </div>

          {/* Copyright Notice */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-content-muted pt-4">
            <div className="flex items-center gap-2">
              <span>&copy; 2026 Institutional EA · Powered by Arcade Fx. All rights reserved.</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-surface-secondary border border-border-subtle">v1.0.6</span>
            </div>
            <div className="text-[11px] font-mono text-content-muted">
              MetaTrader 5 Companion • Zero-Password Local Bridge
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
};
