import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { api } from '../../services/api';
import { NotificationDrawer } from '../notifications/NotificationDrawer';
import { NotificationSettingsModal } from '../notifications/NotificationSettingsModal';
import { PushNotificationService } from '../../services/pushNotificationService';
import { PRIMARY_NAV_ITEMS, BOTTOM_NAV_ITEMS } from '../../config/navigation';
import { SUPPORTED_INSTRUMENTS } from '../../config/tradingViewSymbols';
import {
  Bell,
  Search,
  Moon,
  Sun,
  Laptop,
  Check,
  Menu,
  X,
  TrendingUp,
  ArrowRight,
  Clock,
  Bot
} from 'lucide-react';

export interface NavbarProps {
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  isSidebarOpen = false,
  onToggleSidebar
}) => {
  const { user } = useAuth();
  const { theme, mode, setMode, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const isCoachActive = location.pathname.startsWith('/ai-coach');

  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [showNotifications, setShowNotifications] = useState<boolean>(false);
  const [isNotificationSettingsOpen, setIsNotificationSettingsOpen] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState<boolean>(false);
  const themeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(event.target as Node)) {
        setIsThemeMenuOpen(false);
      }
    };
    if (isThemeMenuOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
      return () => document.removeEventListener('mousedown', handleOutsideClick);
    }
  }, [isThemeMenuOpen]);

  // Live Compact Clock (Relocated from desktop sidebar to desktop header)
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDate(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedCompactDate = useMemo(() => {
    const weekday = currentDate.toLocaleDateString(undefined, { weekday: 'short' });
    const hours = String(currentDate.getHours()).padStart(2, '0');
    const minutes = String(currentDate.getMinutes()).padStart(2, '0');
    return `${weekday} ${hours}:${minutes}`;
  }, [currentDate]);

  const notificationRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) {
      loadNotifications();
      PushNotificationService.initForegroundListener(() => {
        loadNotifications();
      });
    }
  }, [user]);

  // Close notifications popover on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (notificationRef.current && !notificationRef.current.contains(e.target as Node)) {
        setShowNotifications(false);
      }
    };
    if (showNotifications) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showNotifications]);

  // Global keyboard shortcut (Ctrl+K / Cmd+K) and Escape handler for Search & Notifications
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setShowNotifications(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    } else {
      setSearchQuery('');
    }
  }, [isSearchOpen]);

  const loadNotifications = async () => {
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    } catch {
      // ignore
    }
  };

  // Searchable navigation pages & market symbols
  const allNavDestinations = useMemo(() => {
    return [...PRIMARY_NAV_ITEMS, ...BOTTOM_NAV_ITEMS].filter(
      (item) => !item.adminOnly || user?.role === 'admin'
    );
  }, [user?.role]);

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allNavDestinations;
    return allNavDestinations.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.to.toLowerCase().includes(q)
    );
  }, [allNavDestinations, searchQuery]);

  const filteredSymbols = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SUPPORTED_INSTRUMENTS.slice(0, 8);
    return SUPPORTED_INSTRUMENTS.filter(
      (inst) =>
        inst.symbol.toLowerCase().includes(q) ||
        inst.name.toLowerCase().includes(q) ||
        inst.exchange.toLowerCase().includes(q)
    ).slice(0, 10);
  }, [searchQuery]);

  // Shared rounded-square header control styling matching Reference
  const headerButtonClass =
    'w-10 h-10 min-w-[40px] min-h-[40px] rounded-xl bg-surface hover:bg-surface-secondary border border-border text-content-primary flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-95';

  return (
    <>
      <header
        className="sticky top-0 z-30 yardly-glass border-b border-border px-3 sm:px-6 lg:px-8 py-2.5 h-[61px] min-h-[61px] flex items-center transition-colors duration-150 shadow-xs"
      >
        <div className="flex items-center justify-between gap-3 w-full">
          {/* LEFT SIDE: 1. Menu Button (Mobile & Tablet only) & 2. Search Button */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* 1. Menu Button — Hidden on Desktop (lg:hidden), active on Mobile & Tablet */}
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label="Toggle navigation menu"
              aria-expanded={isSidebarOpen}
              title="Toggle navigation menu"
              className={`lg:hidden ${headerButtonClass} ${
                isSidebarOpen ? 'border-primary text-primary bg-accent-subtle' : ''
              }`}
            >
              <Menu className="w-5 h-5 stroke-[1.85]" />
            </button>

            {/* 2. Search Button */}
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              aria-label="Open global search"
              aria-expanded={isSearchOpen}
              title="Search pages and market symbols (Ctrl+K)"
              className={`${headerButtonClass} ${
                isSearchOpen ? 'border-primary text-primary bg-accent-subtle' : ''
              }`}
            >
              <Search className="w-5 h-5 stroke-[1.85]" />
            </button>
          </div>

          {/* RIGHT SIDE: 3. Relocated Compact Clock (Desktop), 4. Notifications, 5. Theme Toggle */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* 3. Relocated Live Clock (Desktop Only — before notification bell) */}
            <div
              className="hidden lg:flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface border border-border text-xs font-semibold text-content-secondary tabular-nums select-none shadow-2xs"
              aria-label={`Current time: ${formattedCompactDate}`}
              title="Local time"
            >
              <Clock className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
              <span>{formattedCompactDate}</span>
            </div>

            {/* 4. AI Coach Chatbot Icon (Mobile, Tablet, Desktop) */}
            <button
              type="button"
              onClick={() => navigate('/ai-coach')}
              aria-label="AI Coach"
              aria-current={isCoachActive ? 'page' : undefined}
              title="AI Coach"
              className={`${headerButtonClass} relative group ${
                isCoachActive ? 'border-primary text-primary bg-accent-subtle shadow-2xs' : ''
              }`}
            >
              <Bot className="w-5 h-5 stroke-[1.85] transition-transform duration-150 group-hover:scale-105" />
              <span className="sr-only">AI Coach</span>
            </button>

            {/* 5. Notifications Button */}
            <div className="relative" ref={notificationRef}>
              <button
                type="button"
                onClick={() => setShowNotifications((prev) => !prev)}
                aria-label="Open notifications"
                aria-expanded={showNotifications}
                title="Notifications"
                className={`${headerButtonClass} relative ${
                  showNotifications ? 'border-primary text-primary bg-accent-subtle' : ''
                }`}
              >
                <Bell className="w-5 h-5 stroke-[1.85]" />
                {unreadCount > 0 && (
                  <span
                    aria-label={`${unreadCount} unread notifications`}
                    className="absolute top-2 right-2 w-2 h-2 rounded-full bg-danger ring-2 ring-surface"
                  />
                )}
              </button>

              {/* Notification Drawer */}
              <NotificationDrawer
                isOpen={showNotifications}
                onClose={() => setShowNotifications(false)}
                onOpenSettings={() => {
                  setShowNotifications(false);
                  setIsNotificationSettingsOpen(true);
                }}
                unreadCount={unreadCount}
                onRefreshCount={loadNotifications}
              />
            </div>

            {/* 5. Accessible Yardly Theme Selector with Light / Dark / System options */}
            <div className="relative" ref={themeMenuRef}>
              <button
                type="button"
                onClick={() => setIsThemeMenuOpen((prev) => !prev)}
                aria-label={`Current theme: ${mode}. Open theme selector.`}
                title={`Theme: ${mode.charAt(0).toUpperCase() + mode.slice(1)} (Click to switch)`}
                className={headerButtonClass}
              >
                {theme === 'dark' ? (
                  <Moon className="w-5 h-5 stroke-[1.85] text-content-primary" />
                ) : (
                  <Sun className="w-5 h-5 stroke-[1.85] text-content-primary" />
                )}
              </button>

              {isThemeMenuOpen && (
                <div
                  role="menu"
                  aria-orientation="vertical"
                  className="absolute right-0 mt-2 w-44 rounded-2xl bg-surface border border-border shadow-pop p-1.5 z-50 animate-yardly-scale"
                >
                  <div className="px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-content-muted">
                    Appearance
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMode('light');
                      setIsThemeMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      mode === 'light'
                        ? 'bg-primary/10 text-primary font-bold'
                        : 'text-content-secondary hover:bg-surface-secondary hover:text-content-primary'
                    }`}
                  >
                    <Sun className="w-4 h-4 stroke-[2]" />
                    <span>Light</span>
                    {mode === 'light' && <Check className="w-3.5 h-3.5 ml-auto text-primary stroke-[2.5]" />}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMode('dark');
                      setIsThemeMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      mode === 'dark'
                        ? 'bg-primary/10 text-primary font-bold'
                        : 'text-content-secondary hover:bg-surface-secondary hover:text-content-primary'
                    }`}
                  >
                    <Moon className="w-4 h-4 stroke-[2]" />
                    <span>Dark</span>
                    {mode === 'dark' && <Check className="w-3.5 h-3.5 ml-auto text-primary stroke-[2.5]" />}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMode('system');
                      setIsThemeMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      mode === 'system'
                        ? 'bg-primary/10 text-primary font-bold'
                        : 'text-content-secondary hover:bg-surface-secondary hover:text-content-primary'
                    }`}
                  >
                    <Laptop className="w-4 h-4 stroke-[2]" />
                    <span>System Default</span>
                    {mode === 'system' && <Check className="w-3.5 h-3.5 ml-auto text-primary stroke-[2.5]" />}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Notification Settings Modal */}
      <NotificationSettingsModal
        isOpen={isNotificationSettingsOpen}
        onClose={() => setIsNotificationSettingsOpen(false)}
      />

      {/* Global Search Modal (Pages & Live Chart Symbols) */}
      {isSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-start justify-center pt-16 sm:pt-24 px-3"
          onClick={() => setIsSearchOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Global Search"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-popover border border-border rounded-2xl shadow-pop overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Search Input Header */}
            <div className="flex items-center gap-2.5 px-3.5 py-3 border-b border-border bg-surface">
              <Search className="w-4 h-4 text-content-secondary shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search pages, tools, or symbols (e.g. XAUUSD, EURUSD, Coach)..."
                className="flex-1 bg-transparent text-xs sm:text-sm text-content-primary placeholder:text-content-secondary focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsSearchOpen(false)}
                aria-label="Close search"
                className="p-1 rounded-lg text-content-secondary hover:text-content-primary hover:bg-surface-secondary transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Results Body */}
            <div className="max-h-96 overflow-y-auto p-2 divide-y divide-border/60">
              {/* Pages Section */}
              <div className="py-2">
                <div className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-content-secondary">
                  Pages &amp; Tools
                </div>
                <div className="space-y-0.5">
                  {filteredPages.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setIsSearchOpen(false);
                          navigate(item.to);
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left hover:bg-surface-secondary transition text-xs group"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-6 h-6 rounded-lg bg-surface border border-border flex items-center justify-center text-primary shrink-0">
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className="font-semibold text-content-primary group-hover:text-primary transition-colors">
                            {item.name}
                          </span>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-content-secondary group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Market Symbols Section */}
              <div className="py-2">
                <div className="px-2 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-content-secondary flex items-center justify-between">
                  <span>Market Symbols (Direct to Chart)</span>
                  <span className="text-[10px] lowercase font-normal text-content-secondary">
                    TradingView Data
                  </span>
                </div>
                <div className="space-y-0.5">
                  {filteredSymbols.map((inst) => (
                    <button
                      key={inst.symbol}
                      type="button"
                      onClick={() => {
                        setIsSearchOpen(false);
                        navigate(`/charts?symbol=${encodeURIComponent(inst.symbol)}`);
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left hover:bg-surface-secondary transition text-xs group"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-6 h-6 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                          <TrendingUp className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <span className="font-bold text-content-primary group-hover:text-primary transition-colors font-mono">
                            {inst.symbol}
                          </span>
                          <span className="ml-2 text-[11px] text-content-secondary truncate">
                            {inst.name}
                          </span>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-content-secondary px-1.5 py-0.5 rounded bg-surface border border-border">
                        {inst.exchange}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer Shortcut Tip */}
            <div className="px-3.5 py-2 bg-surface border-t border-border flex items-center justify-between text-[11px] text-content-secondary">
              <span>Press <kbd className="px-1.5 py-0.5 rounded bg-surface-secondary border border-border font-mono text-[10px]">Esc</kbd> to exit</span>
              <span>Arcade Fx Instant Navigation</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default Navbar;
