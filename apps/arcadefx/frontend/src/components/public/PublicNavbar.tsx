import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Logo } from '../common/Logo';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import {
  Menu,
  X,
  Moon,
  Sun,
  Shield,
  Layers,
  LineChart,
  BookOpen,
  LayoutDashboard,
  ChevronRight,
  Zap,
  Globe
} from 'lucide-react';

export const PublicNavbar: React.FC = () => {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  const productLinks = [
    { name: 'Trading Journal', href: '/journal', icon: BookOpen, desc: 'Automated deal grouping & lifecycle math' },
    { name: 'Interactive Charts', href: '/charts', icon: LineChart, desc: 'TradingView candlesticks & trade overlays' },
    { name: 'AI Coach', href: '/ai-coach', icon: Zap, desc: 'Interactive trading coach grounded in your data' },
    { name: 'Macro Calendar', href: '/macro-calendar', icon: Globe, desc: 'High-impact central bank announcements' }
  ];

  const resourceLinks = [
    { name: 'Methodology', href: '/methodology', icon: Layers },
    { name: 'Security & Privacy', href: '/security', icon: Shield },
    { name: 'FAQ', href: '/faq', icon: BookOpen },
    { name: 'Terms of Service', href: '/terms', icon: BookOpen }
  ];

  return (
    <>
      {/* Sleek Adaptive Translucent Header Consuming Centralized Design Tokens */}
      <header className="sticky top-0 z-50 w-full transition-colors duration-200 bg-surface/85 backdrop-blur-md border-b border-border text-content-primary shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-3 group focus:outline-none" aria-label="Arcade Fx home">
            <Logo size="sm" />
          </Link>

          {/* Desktop Centered Navigation Links */}
          <nav className="hidden md:flex items-center space-x-1 lg:space-x-2">
            <a href="/#pricing" className="px-3 py-1.5 rounded-lg text-xs font-semibold text-content-secondary hover:text-content-primary hover:bg-surface-secondary transition-colors">Pricing</a>
            <a
              href="/#features"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-content-secondary hover:text-content-primary hover:bg-surface-secondary transition-colors"
            >
              Features
            </a>
            <Link
              to="/methodology"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                location.pathname === '/methodology'
                  ? 'text-primary font-bold bg-primary/10'
                  : 'text-content-secondary hover:text-content-primary hover:bg-surface-secondary'
              }`}
            >
              Methodology
            </Link>
            <Link
              to="/security"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                location.pathname === '/security'
                  ? 'text-primary font-bold bg-primary/10'
                  : 'text-content-secondary hover:text-content-primary hover:bg-surface-secondary'
              }`}
            >
              Security
            </Link>
            <Link
              to="/faq"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                location.pathname === '/faq'
                  ? 'text-primary font-bold bg-primary/10'
                  : 'text-content-secondary hover:text-content-primary hover:bg-surface-secondary'
              }`}
            >
              FAQ
            </Link>
            <Link
              to="/terms"
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                location.pathname === '/terms'
                  ? 'text-primary font-bold bg-primary/10'
                  : 'text-content-secondary hover:text-content-primary hover:bg-surface-secondary'
              }`}
            >
              Legal
            </Link>
          </nav>

          {/* Action Buttons & Theme Switcher */}
          <div className="hidden md:flex items-center gap-3">
            <button
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
              aria-label="Toggle visual theme"
              className="w-9 h-9 rounded-xl bg-surface-secondary hover:bg-surface border border-border text-content-secondary hover:text-content-primary flex items-center justify-center transition cursor-pointer shadow-2xs"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400 stroke-[2]" />
              ) : (
                <Moon className="w-4 h-4 text-content-primary stroke-[2]" />
              )}
            </button>

            {user ? (
              <Link
                to="/dashboard"
                className="py-1.5 px-4 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Dashboard</span>
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="text-xs font-semibold text-content-secondary hover:text-content-primary transition px-3 py-1.5"
                >
                  Log In
                </Link>
                <Link
                  to="/register"
                  className="py-1.5 px-4 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition shadow-xs"
                >
                  Get Started
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu & Theme Controls */}
          <div className="flex items-center gap-2 md:hidden">
            <button
              onClick={toggleTheme}
              aria-label="Toggle visual theme"
              className="w-9 h-9 rounded-xl bg-surface-secondary hover:bg-surface border border-border text-content-secondary hover:text-content-primary flex items-center justify-center transition-colors shadow-2xs"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400 stroke-[2]" />
              ) : (
                <Moon className="w-4 h-4 text-content-primary stroke-[2]" />
              )}
            </button>
            <button
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="w-9 h-9 rounded-xl bg-surface-secondary hover:bg-surface border border-border text-content-primary flex items-center justify-center transition-colors shadow-2xs"
            >
              <Menu className="w-5 h-5 stroke-[2]" />
            </button>
          </div>
        </div>
      </header>

      {/* ========================================================================= */}
      {/* MOBILE SLIDE-OUT MENU SHEET                                               */}
      {/* ========================================================================= */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm md:hidden animate-in fade-in duration-200"
          aria-hidden="true"
        />
      )}

      <aside
        role="dialog"
        aria-modal={mobileMenuOpen}
        aria-label="Navigation Menu"
        className={`fixed top-0 bottom-0 right-0 z-50 w-full max-w-[320px] bg-surface border-l border-border flex flex-col transition-transform duration-300 ease-out md:hidden shadow-2xl ${
          mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Sheet Header: Logo & Close */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-surface">
          <Link to="/" onClick={() => setMobileMenuOpen(false)}>
            <Logo size="sm" />
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="w-9 h-9 rounded-xl bg-surface-secondary border border-border text-content-secondary hover:text-content-primary flex items-center justify-center transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sheet Content Scroll Area */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
          {/* Section: PRODUCTS */}
          <div className="space-y-1">
            <div className="px-2 pb-1 text-[10px] font-bold tracking-wider uppercase text-content-muted">
              PLATFORM &amp; TOOLS
            </div>
            <div className="divide-y divide-border/60">
              {productLinks.map((prod) => {
                const Icon = prod.icon;
                return (
                  <Link
                    key={prod.name}
                    to={prod.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-between py-3 px-2 rounded-xl text-sm font-medium text-content-primary hover:bg-surface-secondary transition group"
                  >
                    <div className="flex items-center gap-3">
                      <span className="p-2 rounded-xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-white transition">
                        <Icon className="w-4 h-4" />
                      </span>
                      <div>
                        <div className="font-semibold text-xs text-content-primary">{prod.name}</div>
                        <div className="text-[11px] text-content-muted">{prod.desc}</div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-content-muted" />
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Section: RESOURCES & COMPANY */}
          <div className="space-y-1">
            <div className="px-2 pb-1 text-[10px] font-bold tracking-wider uppercase text-content-muted">
              RESOURCES
            </div>
            <div className="divide-y divide-border/60">
              <a
                href="/#features"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between py-2.5 px-2 rounded-xl text-xs font-semibold text-content-secondary hover:text-content-primary hover:bg-surface-secondary transition"
              >
                <span>Features</span>
                <ChevronRight className="w-4 h-4 text-content-muted" />
              </a>
              <a
                href="/#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between py-2.5 px-2 rounded-xl text-xs font-semibold text-content-secondary hover:text-content-primary hover:bg-surface-secondary transition"
              >
                <span>Pricing Plans</span>
                <ChevronRight className="w-4 h-4 text-content-muted" />
              </a>
              {resourceLinks.map((link) => {
                const Icon = link.icon;
                return (
                  <Link
                    key={link.name}
                    to={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center justify-between py-2.5 px-2 rounded-xl text-xs font-semibold text-content-secondary hover:text-content-primary hover:bg-surface-secondary transition"
                  >
                    <div className="flex items-center gap-3">
                      <Icon className="w-4 h-4 text-content-muted" />
                      <span>{link.name}</span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-content-muted" />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sheet Footer: Primary Actions */}
        <div className="p-4 border-t border-border bg-surface-secondary/50 space-y-2">
          {user ? (
            <Link
              to="/dashboard"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full h-11 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-xs"
            >
              <LayoutDashboard className="w-4 h-4" />
              <span>Dashboard</span>
            </Link>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full h-10 rounded-xl bg-surface border border-border text-content-primary hover:bg-surface-secondary font-semibold text-xs flex items-center justify-center transition shadow-2xs"
              >
                Log In
              </Link>
              <Link
                to="/register"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full h-10 rounded-xl bg-primary hover:bg-primary-hover text-white font-bold text-xs flex items-center justify-center transition shadow-xs"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

export default PublicNavbar;
