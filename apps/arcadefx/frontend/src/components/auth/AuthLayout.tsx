import React from 'react';
import { Link } from 'react-router-dom';
import { MetaHead } from '../common/MetaHead';
import { InstitutionalBrand } from '../common/InstitutionalBrand';
import { useTheme } from '../../context/ThemeContext';
import { Moon, Sun } from 'lucide-react';
import { AuthHeroPanel } from './AuthHeroPanel';

export interface AuthLayoutProps {
  children: React.ReactNode;
  title: string;
  subtitle: string;
  metaTitle: string;
  metaDescription: string;
  canonicalPath: string;
  showHeroPanelOnDesktop?: boolean;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  children,
  title,
  subtitle,
  metaTitle,
  metaDescription,
  canonicalPath,
  showHeroPanelOnDesktop = true,
}) => {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-[100dvh] w-full flex flex-col lg:flex-row items-stretch justify-center bg-background text-content-primary relative overflow-x-hidden transition-colors duration-200">
      <MetaHead
        title={metaTitle}
        description={metaDescription}
        canonicalPath={canonicalPath}
      />

      {/* Floating Theme Toggle in top-right corner */}
      <div className="absolute top-4 right-4 z-30">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={`Toggle theme: current theme is ${theme}`}
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          className="w-9 h-9 rounded-xl bg-surface border border-border text-content-secondary hover:text-content-primary hover:bg-surface-secondary flex items-center justify-center shadow-xs transition-colors"
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 stroke-[2]" />
          ) : (
            <Moon className="w-4 h-4 stroke-[2]" />
          )}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* AUTHENTICATION COLUMN / CARD                                              */}
      {/* Centered on mobile & tablet; balanced on desktop with generous whitespace */}
      {/* ========================================================================= */}
      <div className={`relative z-10 w-full ${
        showHeroPanelOnDesktop ? 'lg:w-[48%] xl:w-[42%] 2xl:w-[38%]' : 'max-w-xl'
      } flex flex-col justify-center items-center px-4 py-8 sm:px-8 md:px-12 lg:px-10 xl:px-14 min-h-[100dvh] pb-[max(2rem,env(safe-area-inset-bottom))]`}>
        
        {/* Balanced Authentication Container Card */}
        <div className="w-full max-w-[420px] mx-auto bg-surface/80 sm:bg-surface border border-border/80 sm:border-border rounded-2xl sm:rounded-3xl p-6 sm:p-8 md:p-9 shadow-card sm:shadow-lg backdrop-blur-sm transition-colors duration-200">
          
          {/* Brand Logo Header */}
          <div className="flex justify-center mb-6">
            <Link
              to="/"
              className="inline-block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl transition-transform hover:scale-[1.02]"
              aria-label="Go to ArcadeFX home"
            >
              <InstitutionalBrand size={54} />
            </Link>
          </div>

          {/* Heading Block */}
          <div className="mb-6 text-center">
            <h1 className="text-xl sm:text-2xl font-heading font-extrabold text-content-primary tracking-tight uppercase mb-1.5">
              {title}
            </h1>
            <p className="text-xs text-content-secondary font-medium leading-relaxed max-w-xs mx-auto">
              {subtitle}
            </p>
          </div>

          {/* Form Content Injected Here */}
          {children}
        </div>

        {/* Subtle Security Footnote */}
        <div className="mt-6 text-center text-[11px] text-content-muted font-mono flex items-center justify-center gap-1.5 select-none">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          <span>Encrypted TLS 1.3 • Zero Password Storage</span>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* DESKTOP-ONLY HERO SHOWCASE PANEL (>= 1024px)                              */}
      {/* Strictly hidden on mobile and tablet to eliminate video downloading       */}
      {/* ========================================================================= */}
      {showHeroPanelOnDesktop && (
        <div className="hidden lg:flex flex-1 relative border-l border-border overflow-hidden bg-surface-secondary/40">
          <AuthHeroPanel />
        </div>
      )}
    </div>
  );
};

export default AuthLayout;
