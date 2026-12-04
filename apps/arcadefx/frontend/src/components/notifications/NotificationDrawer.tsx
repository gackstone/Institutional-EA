import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  CheckCheck,
  Trash2,
  Settings,
  ExternalLink,
  TrendingUp,
  Activity,
  AlertTriangle,
  Flame,
  Info,
  Clock,
  Volume2
} from 'lucide-react';
import { api } from '../../services/api';
import { soundEngine } from '../../services/soundEngine';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: 'TRADING' | 'MARKET' | 'SYSTEM' | 'RISK';
  priority: 'CRITICAL' | 'HIGH' | 'NORMAL' | 'SILENT';
  soundType: string;
  deliveryStatus: string;
  targetUrl: string;
  is_read: number;
  created_at: string;
}

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  unreadCount: number;
  onRefreshCount: () => void;
}

const formatRelativeTime = (isoString: string): string => {
  try {
    const diffSec = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return `${Math.floor(diffSec / 86400)}d ago`;
  } catch {
    return 'Recent';
  }
};

export const NotificationDrawer: React.FC<NotificationDrawerProps> = ({
  isOpen,
  onClose,
  onOpenSettings,
  unreadCount,
  onRefreshCount
}) => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      loadNotifications();
    }
  }, [isOpen, activeCategory]);

  const loadNotifications = async () => {
    setIsLoading(true);
    try {
      const res = await api.getNotifications({
        category: activeCategory !== 'ALL' ? activeCategory : undefined,
        limit: 40
      });
      if (res && res.notifications) {
        setNotifications(res.notifications);
      }
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      onRefreshCount();
    } catch {
      // ignore
    }
  };

  const handleMarkItemRead = async (id: string, targetUrl: string) => {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n))
      );
      onRefreshCount();
    } catch {
      // ignore
    }
    onClose();
    if (targetUrl) {
      navigate(targetUrl);
    }
  };

  const handleClearHistory = async () => {
    try {
      await api.clearNotificationHistory();
      setNotifications([]);
      onRefreshCount();
    } catch {
      // ignore
    }
  };

  if (!isOpen) return null;

  return (
    <div className="absolute right-0 top-full mt-2 w-88 sm:w-96 max-w-[calc(100vw-1.5rem)] bg-surface border border-border-subtle rounded-3xl shadow-2xl z-50 p-4 text-xs animate-in fade-in zoom-in-95 duration-150 backdrop-blur-md">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-border-subtle">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-accent-primary" />
          <h4 className="font-bold text-content-primary text-sm">Market Notifications</h4>
          {unreadCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-accent-primary text-white">
              {unreadCount}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              title="Mark all read"
              className="p-1.5 rounded-lg text-content-muted hover:text-content-primary hover:bg-surface-secondary transition"
            >
              <CheckCheck className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={onOpenSettings}
            title="Notification Settings"
            className="p-1.5 rounded-lg text-content-muted hover:text-accent-primary hover:bg-surface-secondary transition"
          >
            <Settings className="w-4 h-4" />
          </button>

          {notifications.length > 0 && (
            <button
              onClick={handleClearHistory}
              title="Clear all history"
              className="p-1.5 rounded-lg text-content-muted hover:text-loss hover:bg-surface-secondary transition"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1 py-2.5 overflow-x-auto border-b border-border-subtle/60 scrollbar-none">
        {['ALL', 'TRADING', 'MARKET', 'SYSTEM', 'RISK'].map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-semibold transition shrink-0 ${
              activeCategory === cat
                ? 'bg-accent-primary text-white shadow-xs'
                : 'text-content-muted hover:text-content-primary bg-surface-secondary'
            }`}
          >
            {cat === 'ALL' ? 'All Alerts' : cat}
          </button>
        ))}
      </div>

      {/* Notifications List */}
      <div className="max-h-80 overflow-y-auto divide-y divide-border-subtle/60 py-1 scrollbar-thin">
        {isLoading ? (
          <div className="py-8 text-center text-content-muted text-xs">
            Loading notifications...
          </div>
        ) : notifications.length === 0 ? (
          <div className="py-8 text-center space-y-1.5">
            <div className="w-8 h-8 rounded-full bg-surface-secondary border border-border-subtle mx-auto flex items-center justify-center text-content-muted">
              <Bell className="w-4 h-4 opacity-50" />
            </div>
            <p className="font-semibold text-content-primary text-xs">No Notifications</p>
            <p className="text-[11px] text-content-muted">
              Web push and real-time background market monitoring are active.
            </p>
          </div>
        ) : (
          notifications.map((item) => (
            <div
              key={item.id}
              onClick={() => handleMarkItemRead(item.id, item.targetUrl)}
              className={`py-3 px-2 rounded-xl transition cursor-pointer hover:bg-surface-secondary/70 flex items-start gap-2.5 ${
                item.is_read ? 'opacity-80' : 'bg-surface-secondary/30'
              }`}
            >
              {/* Category Dot / Icon */}
              <div className="pt-0.5 shrink-0">
                {item.category === 'RISK' ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-loss block ring-4 ring-loss/20" />
                ) : item.category === 'TRADING' ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-profit block ring-4 ring-profit/20" />
                ) : item.category === 'MARKET' ? (
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 block ring-4 ring-amber-400/20" />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full bg-accent-primary block ring-4 ring-accent-primary/20" />
                )}
              </div>

              {/* Message Details */}
              <div className="flex-1 min-w-0 space-y-0.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-content-primary truncate block text-xs">
                    {item.title}
                  </span>
                  <span className="text-[10px] font-mono text-content-muted shrink-0">
                    {formatRelativeTime(item.created_at)}
                  </span>
                </div>
                <p className="text-[11px] text-content-secondary line-clamp-2 leading-relaxed">
                  {item.message}
                </p>
                <div className="flex items-center gap-2 pt-0.5 text-[10px] font-mono text-content-muted">
                  <span className="uppercase text-[9px] font-bold px-1.5 py-0.2 rounded bg-surface-secondary">
                    {item.category}
                  </span>
                  {item.priority === 'CRITICAL' && (
                    <span className="text-loss font-bold">CRITICAL</span>
                  )}
                  {item.targetUrl && (
                    <span className="text-accent-primary flex items-center gap-0.5 ml-auto">
                      <span>View</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Footer */}
      <div className="pt-3 border-t border-border-subtle flex items-center justify-between text-[11px] font-mono text-content-muted">
        <span>Audible Background Alerts</span>
        <button
          onClick={onOpenSettings}
          className="text-accent-primary hover:underline font-semibold"
        >
          Configure Sounds & Devices
        </button>
      </div>
    </div>
  );
};
