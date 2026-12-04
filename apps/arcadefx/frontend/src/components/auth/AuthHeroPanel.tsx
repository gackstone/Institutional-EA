import React from 'react';
import { HeroVideo } from '../common/HeroVideo';
import { Logo } from '../common/Logo';
import { ShieldCheck, Zap, LockKeyhole } from 'lucide-react';

export interface AuthHeroPanelProps {
  className?: string;
}

export const AuthHeroPanel: React.FC<AuthHeroPanelProps> = ({
  className = '',
}) => {
  return (
    <div
      className={`relative w-full h-full flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-primary/5 via-background to-surface-secondary text-content-primary select-none p-8 sm:p-12 lg:p-16 ${className}`}
    >
      {/* Subtle Desktop Hero Video Background (Opacity 0.06 applied internally to video only) */}
      <HeroVideo
        device="auto"
        opacity={0.06}
        cinematicOverlay={false}
      />

      {/* Foreground Content Stack */}
      <div className="relative z-10 w-full max-w-lg text-center flex flex-col items-center space-y-6">
        {/* Brand Logo */}
        <div className="flex justify-center transition-transform duration-300 hover:scale-[1.02]">
          <Logo
            size={110}
            variant="full"
            className="w-auto h-20 lg:h-24 object-contain drop-shadow-[0_4px_24px_rgba(0,0,0,0.6)]"
            priority={true}
          />
        </div>

        {/* Hero Title & Subtitle */}
        <div className="space-y-3 px-2 sm:px-4">
          <h2 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-content-heading tracking-tight font-heading leading-tight">
            Forex Intelligence &amp; MT5 Journal
          </h2>
          <p className="text-xs sm:text-sm text-content-secondary leading-relaxed max-w-md mx-auto font-normal">
            Empirical discipline metrics, automated trade logs, and quantitative execution review built for modern traders.
          </p>
        </div>

        {/* Security & Feature Badges */}
        <div className="pt-2 flex flex-wrap justify-center gap-2 sm:gap-2.5 text-[11px] sm:text-xs font-semibold">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 text-primary border border-primary/20 backdrop-blur-xs select-none">
            <LockKeyhole className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>Zero Passwords Stored</span>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 text-primary border border-primary/20 backdrop-blur-xs select-none">
            <Zap className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            <span>Sub-Millisecond MT5 Sync</span>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-success/10 text-success border border-success/25 backdrop-blur-xs select-none">
            <ShieldCheck className="w-3.5 h-3.5 text-success" aria-hidden="true" />
            <span>Local Bridge Security</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AuthHeroPanel;
