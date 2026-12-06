import React from 'react';
import { Activity, ChartNoAxesCombined, Monitor, ShieldCheck } from 'lucide-react';
import { InstitutionalBrand } from '../common/InstitutionalBrand';

export interface AuthHeroPanelProps {
  className?: string;
}

const highlights = [
  { icon: Monitor, title: 'Runs with MetaTrader 5', detail: 'Use the Windows companion with your existing terminal.' },
  { icon: Activity, title: 'Monitor bot activity', detail: 'Check connection status and follow activity from your dashboard.' },
  { icon: ChartNoAxesCombined, title: 'Review your charts', detail: 'Open your chart workspace and account tools in one place.' },
];

export const AuthHeroPanel: React.FC<AuthHeroPanelProps> = ({ className = '' }) => (
  <div className={`relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-primary/5 via-background to-surface-secondary p-8 text-content-primary select-none sm:p-12 lg:p-16 ${className}`}>
    <div className="pointer-events-none absolute -right-28 -top-28 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
    <div className="relative z-10 w-full max-w-lg space-y-9">
      <div className="flex justify-center"><InstitutionalBrand size={64} /></div>
      <div className="space-y-3 text-center">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-primary">ArcadeFX Companion</p>
        <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-content-primary lg:text-4xl">A clearer view of your bot.</h2>
        <p className="mx-auto max-w-md text-sm leading-6 text-content-secondary">Connect your MT5 workflow and keep the tools you need close at hand.</p>
      </div>
      <div className="space-y-3">
        {highlights.map(({ icon: Icon, title, detail }) => (
          <div key={title} className="flex items-center gap-4 rounded-2xl border border-border bg-surface/90 p-4 shadow-sm">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="h-5 w-5" /></span>
            <span><span className="block text-sm font-bold text-content-primary">{title}</span><span className="mt-0.5 block text-xs leading-5 text-content-secondary">{detail}</span></span>
            <ShieldCheck className="ml-auto h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

export default AuthHeroPanel;
