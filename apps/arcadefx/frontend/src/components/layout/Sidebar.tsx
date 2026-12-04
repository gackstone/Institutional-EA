import React, { useState, useRef, useEffect, useCallback } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  X,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Clock,
  Settings
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  PRIMARY_NAV_ITEMS,
  BOTTOM_NAV_ITEMS,
  NavItemConfig
} from '../../config/navigation';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const auth = useAuth() as ReturnType<typeof useAuth> & {
    logout?: () => unknown;
    signOut?: () => unknown;
  };
  const { user } = auth;
  const location = useLocation();
  const navigate = useNavigate();

  // =========================================================================
  // DESKTOP HOVER-TO-EXPAND DOCKED SIDEBAR STATE (80ms in / 180ms out)
  // Gated behind (min-width: 1024px) and (hover: hover) and (pointer: fine)
  // =========================================================================
  const [isDesktopHovered, setIsDesktopHovered] = useState<boolean>(false);
  const [isDesktopFocused, setIsDesktopFocused] = useState<boolean>(false);
  const [isDesktopTransitioning, setIsDesktopTransitioning] = useState<boolean>(false);
  const desktopAsideRef = useRef<HTMLElement | null>(null);

  const desktopHoverInTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const desktopHoverOutTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Clear legacy localStorage key so stale collapsed/expanded state cannot force state
  useEffect(() => {
    try {
      localStorage.removeItem('arcadefx.sidebar.collapsed');
      document.documentElement.classList.remove('arcadefx-sidebar-collapsed');
    } catch {}
  }, []);

  const clearDesktopTimers = useCallback(() => {
    if (desktopHoverInTimerRef.current) {
      clearTimeout(desktopHoverInTimerRef.current);
      desktopHoverInTimerRef.current = null;
    }
    if (desktopHoverOutTimerRef.current) {
      clearTimeout(desktopHoverOutTimerRef.current);
      desktopHoverOutTimerRef.current = null;
    }
  }, []);

  const collapseDesktopImmediately = useCallback(() => {
    clearDesktopTimers();
    setIsDesktopHovered(false);
    setIsDesktopFocused(false);
  }, [clearDesktopTimers]);

  // Pointer & Focus intent handlers (80ms hover-in, 180ms hover-out)
  const handleDesktopPointerEnter = useCallback((e: React.PointerEvent) => {
    if (typeof window === 'undefined') return;
    const isFineHover = window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches;
    if (!isFineHover) return;
    if (e.pointerType === 'touch') return;
    if (e.buttons !== 0) return; // Ignore drag / text selection

    if (desktopHoverOutTimerRef.current) {
      clearTimeout(desktopHoverOutTimerRef.current);
      desktopHoverOutTimerRef.current = null;
    }

    setIsDesktopTransitioning(true);
    desktopHoverInTimerRef.current = setTimeout(() => {
      setIsDesktopHovered(true);
    }, 80);
  }, []);

  const handleDesktopPointerLeave = useCallback((e: React.PointerEvent) => {
    if (typeof window === 'undefined') return;
    if (e.pointerType === 'touch') return;

    if (desktopHoverInTimerRef.current) {
      clearTimeout(desktopHoverInTimerRef.current);
      desktopHoverInTimerRef.current = null;
    }

    setIsDesktopTransitioning(true);
    desktopHoverOutTimerRef.current = setTimeout(() => {
      setIsDesktopHovered(false);
    }, 180);
  }, []);

  const handleDesktopFocus = useCallback(() => {
    if (typeof window === 'undefined') return;
    const isDesktop = window.matchMedia('(min-width: 1024px)').matches;
    if (!isDesktop) return;
    clearDesktopTimers();
    setIsDesktopFocused(true);
  }, [clearDesktopTimers]);

  const handleDesktopBlur = useCallback((e: React.FocusEvent) => {
    if (desktopAsideRef.current && !desktopAsideRef.current.contains(e.relatedTarget as Node)) {
      setIsDesktopFocused(false);
    }
  }, []);

  const handleDesktopTransitionEnd = useCallback(() => {
    setIsDesktopTransitioning(false);
  }, []);

  // Collapse immediately on route change, window blur, document mouseleave, or Escape key
  useEffect(() => {
    collapseDesktopImmediately();
  }, [location.pathname, collapseDesktopImmediately]);

  useEffect(() => {
    const handleWindowBlur = () => {
      collapseDesktopImmediately();
    };
    const handleDocMouseLeave = () => {
      collapseDesktopImmediately();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        collapseDesktopImmediately();
      }
    };

    window.addEventListener('blur', handleWindowBlur);
    document.documentElement.addEventListener('mouseleave', handleDocMouseLeave);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('blur', handleWindowBlur);
      document.documentElement.removeEventListener('mouseleave', handleDocMouseLeave);
      window.removeEventListener('keydown', handleKeyDown);
      clearDesktopTimers();
    };
  }, [collapseDesktopImmediately, clearDesktopTimers]);

  const isDesktopExpanded = isDesktopHovered || isDesktopFocused;

  const handleNavClick = useCallback(() => {
    collapseDesktopImmediately();
    onClose();
  }, [collapseDesktopImmediately, onClose]);

  // =========================================================================
  // TABLET & MOBILE CAPSULE STATE (PRESERVED 100% UNCHANGED)
  // =========================================================================
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [isFocusWithin, setIsFocusWithin] = useState<boolean>(false);
  const [tabletExpanded, setTabletExpanded] = useState<boolean>(false);

  // Live Local Clock & Date (for Tablet Capsule & Mobile Drawer)
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDate(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedTime = currentDate.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  const formattedDate = currentDate.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  // Timers for hover intent (tablet capsule)
  const enterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sidebarContainerRef = useRef<HTMLDivElement | null>(null);

  const isTabletExpanded = isOpen || tabletExpanded || isHovered || isFocusWithin;

  useEffect(() => {
    return () => {
      if (enterTimerRef.current) clearTimeout(enterTimerRef.current);
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
    };
  }, []);

  // Keyboard navigation: Escape key collapses tablet/mobile
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsHovered(false);
        setIsFocusWithin(false);
        setTabletExpanded(false);
        if (sidebarContainerRef.current) {
          sidebarContainerRef.current.blur();
        }
        if (isOpen) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Hover intent handlers (tablet capsule)
  const handleMouseEnter = useCallback(() => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
    enterTimerRef.current = setTimeout(() => {
      setIsHovered(true);
    }, 60);
  }, []);

  const handleMouseLeave = useCallback(() => {
    if (enterTimerRef.current) {
      clearTimeout(enterTimerRef.current);
      enterTimerRef.current = null;
    }
    leaveTimerRef.current = setTimeout(() => {
      setIsHovered(false);
    }, 150);
  }, []);

  const handleFocus = useCallback(() => {
    setIsFocusWithin(true);
  }, []);

  const handleBlur = useCallback((e: React.FocusEvent) => {
    if (sidebarContainerRef.current && !sidebarContainerRef.current.contains(e.relatedTarget as Node)) {
      setIsFocusWithin(false);
    }
  }, []);

  const handleLogout = async () => {
    onClose();
    try {
      const fn = auth.logout ?? auth.signOut;
      if (fn) await fn();
    } finally {
      navigate('/login', { replace: true });
    }
  };

  const isSettingsActive = location.pathname.startsWith('/settings');

  // =========================================================================
  // PRESERVED TABLET/MOBILE CAPSULE NAV ITEM RENDERER
  // =========================================================================
  const renderCapsuleNavItem = (item: NavItemConfig, isSubItem: boolean = false, isExpanded: boolean = false) => {
    if (item.adminOnly && user?.role !== 'admin') {
      return null;
    }

    const Icon = item.icon;
    const active = location.pathname === item.to || (item.to !== '/dashboard' && location.pathname.startsWith(item.to + '/'));

    if (!isExpanded) {
      return (
        <div key={item.id} className="flex justify-center py-1">
          <NavLink
            to={item.to}
            onClick={() => {
              onClose();
            }}
            aria-label={item.name}
            aria-current={active ? 'page' : undefined}
            title={item.name}
            className={`group relative w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] active:scale-95 ${
              active
                ? 'bg-[var(--primary)] text-white ring-2 ring-[var(--primary)] scale-105 shadow-[0_0_12px_var(--accent-glow)]'
                : 'bg-transparent hover:bg-[var(--sidebar-item-hover-bg)] text-[var(--sidebar-icon)] hover:text-[var(--sidebar-icon-hover)]'
            }`}
          >
            <Icon
              className={`w-4 h-4 transition-transform duration-200 group-hover:scale-110 ${
                active ? 'text-white stroke-[2.5]' : 'text-[var(--sidebar-icon)] group-hover:text-[var(--sidebar-icon-hover)]'
              }`}
            />
            {item.badge && (
              <span
                className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-[var(--sidebar-danger-icon)] ring-2 ring-[var(--sidebar-bg)]"
                aria-label={`Notification: ${item.badge}`}
              />
            )}
          </NavLink>
        </div>
      );
    }

    return (
      <div key={item.id} className="py-0.5 relative">
        <NavLink
          to={item.to}
          onClick={() => {
            onClose();
          }}
          aria-label={item.name}
          aria-current={active ? 'page' : undefined}
          className={`group relative flex items-center justify-between min-h-[44px] rounded-xl px-3.5 border-0 shadow-none outline-none transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] active:scale-[0.98] ${
            isSubItem ? 'text-[11px] py-2' : 'text-xs py-2.5'
          } ${
            active
              ? 'bg-[var(--primary)]/15 text-[var(--sidebar-icon-hover)] font-extrabold shadow-xs'
              : 'bg-transparent text-[var(--sidebar-icon)] hover:text-[var(--sidebar-icon-hover)] hover:bg-[var(--sidebar-item-hover-bg)] font-medium'
          }`}
        >
          {active && (
            <span
              className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-[var(--primary)] shadow-[0_0_8px_var(--accent-glow)]"
              aria-hidden="true"
            />
          )}

          <div className="flex items-center gap-3 min-w-0">
            <div className="w-5 h-5 flex items-center justify-center shrink-0">
              <Icon
                className={`w-4 h-4 transition-transform duration-150 group-hover:scale-110 ${
                  active ? 'text-[var(--primary)] stroke-[2.5]' : 'text-[var(--sidebar-icon)] group-hover:text-[var(--sidebar-icon-hover)]'
                }`}
              />
            </div>
            <span className="whitespace-nowrap truncate font-heading tracking-tight">
              {item.name}
            </span>
          </div>

          {item.badge && (
            <span
              className="shrink-0 ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[var(--sidebar-danger-bg)] text-[var(--sidebar-danger-icon)] border border-[var(--sidebar-danger-icon)]/20 shadow-xs"
            >
              {item.badge}
            </span>
          )}
        </NavLink>
      </div>
    );
  };

  // Content for Tablet Capsule & Mobile Off-Canvas Drawer (Preserved unchanged)
  const renderCapsuleContent = (isExpanded: boolean) => (
    <div className="sidebar-glass-capsule flex flex-col h-full text-[var(--sidebar-text)] select-none overflow-hidden p-2.5">
      {/* 1. Header with Clock/Date (expanded) or Logo (collapsed) */}
      <div className={`pb-2.5 pt-1 flex items-center border-b border-[var(--sidebar-divider)] ${
        isExpanded ? 'px-2 justify-between' : 'justify-center'
      }`}>
        {isExpanded ? (
          <div className="flex flex-col justify-center min-h-[44px] px-1 select-none animate-in fade-in duration-200">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[var(--sidebar-icon-hover)] tracking-wide tabular-nums font-mono">
              <Clock className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" aria-hidden="true" />
              <span>{formattedTime}</span>
            </div>
            <div className="text-[10px] sm:text-[11px] font-medium text-[var(--sidebar-icon)] truncate">
              {formattedDate}
            </div>
          </div>
        ) : (
          <NavLink
            to="/dashboard"
            onClick={() => {
              onClose();
              if (typeof window !== 'undefined' && window.innerWidth >= 768 && window.innerWidth < 1024) {
                setTabletExpanded(true);
              }
            }}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] rounded-full flex items-center justify-center"
            aria-label="Arcade Fx Dashboard"
          >
            <div className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[var(--sidebar-bg)] border border-[var(--sidebar-logo-ring)] flex items-center justify-center shadow-xs hover:scale-105 transition-all duration-200">
              <img
                src="/brand/arcade-fx-badge.png"
                alt="Arcade Fx"
                width={26}
                height={26}
                className="w-6.5 h-6.5 object-contain"
                onError={(e) => {
                  e.currentTarget.src = '/assets/arcadefx-logo.svg';
                }}
              />
            </div>
          </NavLink>
        )}

        {/* Close Button on Mobile Drawer */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-full text-[var(--sidebar-icon)] hover:text-[var(--sidebar-icon-hover)] hover:bg-[var(--sidebar-item-hover-bg)] transition"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Tablet / Touch Toggle Button */}
        {isExpanded && (
          <button
            type="button"
            onClick={() => setTabletExpanded(!tabletExpanded)}
            aria-label={tabletExpanded ? 'Collapse navigation' : 'Expand navigation'}
            aria-expanded={tabletExpanded}
            className="hidden md:inline-flex lg:hidden w-8 h-8 rounded-full bg-[var(--sidebar-item-hover-bg)] hover:bg-[var(--sidebar-border)] border border-[var(--sidebar-border)] items-center justify-center text-[var(--sidebar-text)] hover:text-[var(--sidebar-icon-hover)] transition shadow-xs"
          >
            {tabletExpanded ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* 2. Navigation Items List (Including Settings inside Drawer) */}
      <div className="flex-1 overflow-y-auto py-2.5 space-y-1.5 text-xs font-medium no-scrollbar">
        {PRIMARY_NAV_ITEMS.map(item => renderCapsuleNavItem(item, false, isExpanded))}
        <div className="my-2 border-t border-[var(--sidebar-divider)]" />
        {BOTTOM_NAV_ITEMS.map(item => renderCapsuleNavItem(item, false, isExpanded))}
      </div>

      {/* 3. Bottom Sign Out Action */}
      <div className="pt-2 border-t border-[var(--sidebar-divider)]">
        {!isExpanded ? (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign Out"
              title="Sign Out"
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-[var(--sidebar-danger-bg)] text-[var(--sidebar-danger-icon)] hover:bg-[var(--sidebar-danger-icon)] hover:text-white border border-[var(--sidebar-danger-icon)]/30 flex items-center justify-center transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sidebar-danger-icon)]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign Out"
            className="w-full flex items-center gap-3 min-h-[44px] rounded-xl px-3.5 py-2.5 bg-[var(--sidebar-danger-bg)] text-[var(--sidebar-danger-icon)] hover:bg-[var(--sidebar-danger-icon)] hover:text-white border border-[var(--sidebar-danger-icon)]/30 font-bold transition-all duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sidebar-danger-icon)]"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap font-heading tracking-tight">Sign Out</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* ========================================================================= */}
      {/* 1. DESKTOP DOCKED SIDEBAR (>=1024px — HOVER-TO-EXPAND OVERLAY)            */}
      {/* ========================================================================= */}

      {/* Desktop Layout Spacer: Permanently 72px rail width, NEVER pushes content on hover */}
      <div
        aria-hidden="true"
        className="sidebar-desktop-spacer hidden lg:block shrink-0 h-full pointer-events-none w-[72px]"
      />

      {/* Desktop Fixed Sidebar Shell (Overlay Expansion at z-40) */}
      <aside
        ref={desktopAsideRef}
        aria-label="Main Navigation"
        data-expanded={isDesktopExpanded}
        onPointerEnter={handleDesktopPointerEnter}
        onPointerLeave={handleDesktopPointerLeave}
        onFocus={handleDesktopFocus}
        onBlur={handleDesktopBlur}
        onTransitionEnd={handleDesktopTransitionEnd}
        className={`sidebar-desktop-docked hidden lg:flex flex-col fixed left-0 top-0 bottom-0 z-40 h-[100dvh] bg-surface border-r border-border select-none ${
          isDesktopExpanded ? 'is-expanded' : ''
        } ${isDesktopTransitioning ? 'is-transitioning' : ''}`}
      >
        {/* Top Brand Row: Exactly lines up with header bottom border (h-[61px]) */}
        <div className="h-[61px] min-h-[61px] border-b border-border flex items-center px-3 shrink-0 overflow-hidden">
          <NavLink
            to="/dashboard"
            onClick={handleNavClick}
            className="flex items-center min-w-0 h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg group"
            aria-label="Arcade Fx Dashboard"
          >
            <div className="w-[48px] h-full flex items-center justify-center shrink-0">
              <div className="w-9 h-9 min-w-[36px] min-h-[36px] rounded-lg bg-surface-secondary border border-border flex items-center justify-center overflow-hidden shrink-0 group-hover:scale-105 transition-transform duration-150">
                <img
                  src="/brand/arcade-fx-badge.png"
                  alt="Arcade Fx"
                  width={22}
                  height={22}
                  className="w-5.5 h-5.5 object-contain"
                  onError={(e) => {
                    e.currentTarget.src = '/assets/arcadefx-logo.svg';
                  }}
                />
              </div>
            </div>
            <span className="sidebar-label font-heading font-extrabold text-[15px] tracking-tight text-content-primary whitespace-nowrap overflow-hidden truncate pl-1">
              Arcade Fx
            </span>
          </NavLink>
        </div>

        {/* Middle Navigation Items List (Scrolls independently if content overflows) */}
        <nav
          aria-label="Primary"
          className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar py-3 px-3 space-y-1"
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              location.pathname === item.to ||
              (item.to !== '/dashboard' && location.pathname.startsWith(item.to + '/'));

            return (
              <div key={item.id} className="relative py-0.5">
                {/* 3px rounded accent bar flush against the sidebar's left edge */}
                {active && (
                  <span
                    className="absolute left-[-12px] top-1.5 bottom-1.5 w-[3px] rounded-r-[3px] bg-primary z-10"
                    aria-hidden="true"
                  />
                )}
                <NavLink
                  to={item.to}
                  onClick={handleNavClick}
                  aria-label={item.name}
                  aria-current={active ? 'page' : undefined}
                  className={`group flex items-center min-h-[42px] h-[42px] rounded-[10px] text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    active
                      ? 'bg-primary/10 text-primary font-semibold'
                      : 'text-content-secondary hover:text-content-primary hover:bg-surface-secondary font-medium'
                  }`}
                >
                  <div className="w-[48px] h-full flex items-center justify-center shrink-0">
                    <div className="w-10 h-10 rounded-[10px] flex items-center justify-center">
                      <Icon className={`w-5 h-5 ${active ? 'text-primary stroke-[2.2]' : 'stroke-[1.75]'}`} />
                    </div>
                  </div>
                  <span className="sidebar-label whitespace-nowrap overflow-hidden leading-none truncate">
                    {item.name}
                  </span>
                  {item.badge && (
                    <span className="sidebar-badge ml-auto mr-3 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-danger-soft text-danger border border-danger/20 shrink-0">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              </div>
            );
          })}

          {/* Admin Terminal in nav list for administrators */}
          {user?.role === 'admin' && (
            <div className="relative py-0.5">
              <NavLink
                to="/admin"
                onClick={handleNavClick}
                aria-label="Admin Terminal"
                aria-current={location.pathname.startsWith('/admin') ? 'page' : undefined}
                className={`group flex items-center min-h-[42px] h-[42px] rounded-[10px] text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  location.pathname.startsWith('/admin')
                    ? 'bg-primary/10 text-primary font-semibold'
                    : 'text-content-secondary hover:text-content-primary hover:bg-surface-secondary font-medium'
                }`}
              >
                <div className="w-[48px] h-full flex items-center justify-center shrink-0">
                  <span className="text-xs font-bold text-primary">ADM</span>
                </div>
                <span className="sidebar-label whitespace-nowrap overflow-hidden leading-none truncate">
                  Admin Terminal
                </span>
              </NavLink>
            </div>
          )}
        </nav>

        {/* Pinned Bottom Group: 1px divider, Settings, then Sign Out */}
        <div className="shrink-0 border-t border-border p-3 space-y-1 overflow-hidden">
          {/* 1. Settings Nav Item */}
          <div className="relative py-0.5">
            {isSettingsActive && (
              <span
                className="absolute left-[-12px] top-1.5 bottom-1.5 w-[3px] rounded-r-[3px] bg-primary z-10"
                aria-hidden="true"
              />
            )}
            <NavLink
              to="/settings"
              onClick={handleNavClick}
              aria-label="Settings"
              aria-current={isSettingsActive ? 'page' : undefined}
              className={`group flex items-center min-h-[42px] h-[42px] rounded-[10px] text-[15px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                isSettingsActive
                  ? 'bg-primary/10 text-primary font-semibold'
                  : 'text-content-secondary hover:text-content-primary hover:bg-surface-secondary font-medium'
              }`}
            >
              <div className="w-[48px] h-full flex items-center justify-center shrink-0">
                <div className="w-10 h-10 rounded-[10px] flex items-center justify-center">
                  <Settings className={`w-5 h-5 ${isSettingsActive ? 'text-primary stroke-[2.2]' : 'stroke-[1.75]'}`} />
                </div>
              </div>
              <span className="sidebar-label whitespace-nowrap overflow-hidden leading-none truncate">
                Settings
              </span>
            </NavLink>
          </div>

          {/* 2. Sign Out Action */}
          <div className="relative py-0.5">
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign Out"
              className="w-full group flex items-center min-h-[42px] h-[42px] rounded-[10px] text-[15px] font-medium text-content-secondary hover:text-danger hover:bg-danger-soft transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger"
            >
              <div className="w-[48px] h-full flex items-center justify-center shrink-0">
                <div className="w-10 h-10 rounded-[10px] flex items-center justify-center">
                  <LogOut className="w-5 h-5 stroke-[1.75]" />
                </div>
              </div>
              <span className="sidebar-label whitespace-nowrap overflow-hidden leading-none truncate">
                Sign Out
              </span>
            </button>
          </div>
        </div>
      </aside>

      {/* ========================================================================= */}
      {/* 2. TABLET FLOATING CAPSULE (768px - 1023px) — EXPAND/COLLAPSE ON TAP     */}
      {/* ========================================================================= */}
      <div
        className={`hidden md:block lg:hidden shrink-0 h-full pointer-events-none transition-[width] duration-[240ms] ${
          isTabletExpanded ? 'w-[268px]' : 'w-[92px]'
        }`}
        aria-hidden="true"
      />
      <aside
        aria-label="Tablet Navigation"
        className={`sidebar-animated hidden md:flex lg:hidden flex-col fixed top-3 bottom-3 left-3 z-40 rounded-[28px] transition-[width] duration-[240ms] ease-[cubic-bezier(0.4,0,0.2,1)] ${
          isTabletExpanded ? 'w-[248px]' : 'w-[72px]'
        }`}
      >
        {renderCapsuleContent(isTabletExpanded)}
      </aside>

      {/* ========================================================================= */}
      {/* 3. MOBILE OFF-CANVAS CAPSULE DRAWER (<768px)                             */}
      {/* ========================================================================= */}
      {isOpen && (
        <div
          onClick={onClose}
          aria-hidden="true"
          className="fixed inset-0 bg-black/60 z-50 md:hidden animate-in fade-in duration-200"
        />
      )}
      <aside
        role="dialog"
        aria-label="Navigation Menu"
        aria-modal={isOpen}
        className={`fixed top-3 bottom-3 left-3 z-50 w-full max-w-[280px] flex flex-col rounded-[28px] transition-transform duration-300 ease-out md:hidden ${
          isOpen ? 'translate-x-0' : '-translate-x-[120%]'
        }`}
      >
        {renderCapsuleContent(true)}
      </aside>
    </>
  );
};

export default Sidebar;
