import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { InstitutionalBrand } from '../common/InstitutionalBrand';
import {
  Activity,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  LayoutDashboard,
  LineChart,
  Menu,
  Moon,
  Shield,
  Sun,
  X,
} from 'lucide-react';

const platformLinks = [
  { name: 'Bot dashboard', href: '/bot', icon: Bot, description: 'Monitor your MT5 companion' },
  { name: 'Live charts', href: '/charts', icon: LineChart, description: 'Review market activity' },
  { name: 'Trading accounts', href: '/bridge', icon: Activity, description: 'Connect your local terminal' },
];

export const PublicNavbar: React.FC = () => {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [platformsOpen, setPlatformsOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileMenuOpen(false);
    setPlatformsOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!mobileMenuOpen && !platformsOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        setPlatformsOpen(false);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [mobileMenuOpen, platformsOpen]);

  const navItemClass = (isActive: boolean) =>
    `rounded-lg px-3.5 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
      isActive
        ? 'bg-primary/10 text-primary'
        : 'text-content-secondary hover:bg-surface-secondary hover:text-content-primary'
    }`;

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border bg-surface/95 text-content-primary shadow-sm backdrop-blur-md">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            aria-label="ArcadeFX home"
            className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <InstitutionalBrand size={52} />
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
            <a href="/#features" className={navItemClass(location.pathname === '/' && location.hash === '#features')}>
              Features
            </a>
            <div className="relative">
              <button
                type="button"
                aria-expanded={platformsOpen}
                aria-haspopup="true"
                onClick={() => setPlatformsOpen((open) => !open)}
                className="inline-flex items-center gap-1 rounded-lg px-3.5 py-2 text-sm font-semibold text-content-secondary transition hover:bg-surface-secondary hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Platforms <ChevronDown className={`h-4 w-4 transition-transform ${platformsOpen ? 'rotate-180' : ''}`} />
              </button>
              {platformsOpen && (
                <div className="absolute left-0 top-full mt-3 w-72 rounded-2xl border border-border bg-surface p-2 shadow-pop" role="menu">
                  {platformLinks.map(({ name, href, icon: Icon, description }) => (
                    <Link
                      key={href}
                      to={href}
                      role="menuitem"
                      className="flex items-center gap-3 rounded-xl p-3 transition hover:bg-surface-secondary"
                    >
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-content-primary">{name}</span>
                        <span className="block text-xs text-content-secondary">{description}</span>
                      </span>
                      <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-content-muted" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <Link to="/methodology" className={navItemClass(location.pathname === '/methodology')}>
              Methodology
            </Link>
            <Link to="/security" className={navItemClass(location.pathname === '/security')}>
              Security
            </Link>
            <a href="/#pricing" className={navItemClass(location.pathname === '/' && location.hash === '#pricing')}>
              Pricing
            </a>
            <Link to="/faq" className={navItemClass(location.pathname === '/faq')}>
              FAQ
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-content-secondary transition hover:bg-surface-secondary hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden items-center gap-2.5 lg:flex">
              {user ? (
                <Link
                  to="/dashboard"
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-white shadow-sm transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                >
                  <LayoutDashboard className="h-4 w-4" /> Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="rounded-lg px-3 py-2 text-sm font-semibold text-content-secondary transition hover:text-content-primary"
                  >
                    Log in
                  </Link>
                  <Link
                    to="/register"
                    className="inline-flex h-10 items-center rounded-xl bg-primary px-5 text-sm font-bold text-white shadow-sm transition hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  >
                    Get started
                  </Link>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              aria-expanded={mobileMenuOpen}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface text-content-primary transition hover:bg-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      <aside
        role="dialog"
        aria-modal={mobileMenuOpen}
        aria-hidden={!mobileMenuOpen}
        aria-label="Navigation menu"
        className={`fixed inset-y-0 right-0 z-50 flex w-[min(88vw,360px)] flex-col border-l border-border bg-surface shadow-2xl transition-transform duration-300 ease-out lg:hidden ${
          mobileMenuOpen ? 'translate-x-0 visible' : 'translate-x-full pointer-events-none invisible'
        }`}
      >
        <div className="flex h-[72px] items-center justify-between border-b border-border px-5">
          <span className="text-sm font-extrabold uppercase tracking-wider text-content-primary">Menu</span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-secondary text-content-primary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav aria-label="Mobile navigation" className="flex-1 overflow-y-auto px-4 py-5">
          <div className="mb-2 px-2 text-[11px] font-bold uppercase tracking-[0.14em] text-content-muted">Overview</div>
          <a href="/#features" onClick={() => setMobileMenuOpen(false)} className="mobile-nav-row">
            Features <ChevronRight className="h-4 w-4" />
          </a>
          <a href="/#pricing" onClick={() => setMobileMenuOpen(false)} className="mobile-nav-row">
            Pricing <ChevronRight className="h-4 w-4" />
          </a>
          <div className="mb-2 mt-6 px-2 text-[11px] font-bold uppercase tracking-[0.14em] text-content-muted">Platforms</div>
          {platformLinks.map(({ name, href, icon: Icon }) => (
            <Link key={href} to={href} className="mobile-nav-row">
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4 text-primary" />
                {name}
              </span>
              <ChevronRight className="h-4 w-4" />
            </Link>
          ))}
          <div className="mb-2 mt-6 px-2 text-[11px] font-bold uppercase tracking-[0.14em] text-content-muted">Resources</div>
          <Link to="/methodology" className="mobile-nav-row">
            <span className="flex items-center gap-3">
              <BookOpen className="h-4 w-4 text-primary" />
              Methodology
            </span>
            <ChevronRight className="h-4 w-4" />
          </Link>
          <Link to="/security" className="mobile-nav-row">
            <span className="flex items-center gap-3">
              <Shield className="h-4 w-4 text-primary" />
              Security
            </span>
            <ChevronRight className="h-4 w-4" />
          </Link>
          <Link to="/faq" className="mobile-nav-row">
            <span className="flex items-center gap-3">
              <HelpCircle className="h-4 w-4 text-primary" />
              FAQ
            </span>
            <ChevronRight className="h-4 w-4" />
          </Link>
        </nav>
        <div className="grid grid-cols-2 gap-2 border-t border-border bg-surface-secondary/60 p-4">
          {user ? (
            <Link
              to="/dashboard"
              className="col-span-2 flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-white"
            >
              <LayoutDashboard className="h-4 w-4" />
              Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="flex h-12 items-center justify-center rounded-xl border border-border bg-surface text-sm font-semibold text-content-primary"
              >
                Log in
              </Link>
              <Link
                to="/register"
                className="flex h-12 items-center justify-center rounded-xl bg-primary text-sm font-bold text-white"
              >
                Get started
              </Link>
            </>
          )}
        </div>
      </aside>
    </>
  );
};

export default PublicNavbar;
