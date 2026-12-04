import React, { useState, useEffect } from 'react';
import { Bell, Sparkles, X, ShieldCheck, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api';
import { PushNotificationService } from '../../services/pushNotificationService';

const SNOOZE_KEY = 'arcadefx_notif_prompt_dismissed_until';
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export const NotificationPermissionPrompt: React.FC = () => {
  const [isVisible, setIsVisible] = useState<boolean>(false);
  const [isActivating, setIsActivating] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  useEffect(() => {
    checkEligibility();
  }, []);

  const checkEligibility = () => {
    if (!PushNotificationService.isPushSupported()) return;

    // Check current browser permission
    const perm = PushNotificationService.getPermissionStatus();
    if (perm === 'granted' || perm === 'denied') return;

    // Check if snoozed
    try {
      const dismissedUntil = localStorage.getItem(SNOOZE_KEY);
      if (dismissedUntil && Date.now() < Number(dismissedUntil)) {
        return;
      }
    } catch {
      // ignore
    }

    // Delay display slightly so it doesn't collide with initial page load
    const timer = setTimeout(() => {
      setIsVisible(true);
    }, 2500);

    return () => clearTimeout(timer);
  };

  const handleDismiss = () => {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_MS));
    } catch {
      // ignore
    }
    setIsVisible(false);
  };

  const handleEnableNotifications = async () => {
    setIsActivating(true);
    setStatusMessage(null);

    const result = await PushNotificationService.subscribeDevice(api);

    if (result.success) {
      setStatusMessage({
        type: 'success',
        text: 'Notifications activated! A verification test notification was dispatched.'
      });
      // Send a real test push notification immediately
      try {
        await api.sendTestNotification();
      } catch {
        // ignore
      }
      setTimeout(() => {
        setIsVisible(false);
      }, 3000);
    } else {
      setStatusMessage({
        type: 'error',
        text: result.error || 'Failed to activate notifications.'
      });
      setIsActivating(false);
    }
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-4 sm:bottom-6 right-4 sm:right-6 z-50 max-w-md w-[calc(100vw-2rem)] animate-in fade-in slide-in-from-bottom-5 duration-300">
      <div className="bg-surface border border-border-subtle rounded-3xl p-5 shadow-2xl backdrop-blur-md relative overflow-hidden">
        {/* Subtle accent gradient backdrop */}
        <div className="absolute top-0 right-0 w-36 h-36 bg-accent-primary/10 rounded-full blur-2xl pointer-events-none -mr-10 -mt-10" />

        {/* Close Button */}
        <button
          onClick={handleDismiss}
          className="absolute top-3.5 right-3.5 p-1 rounded-xl text-content-muted hover:text-content-primary hover:bg-surface-secondary transition"
          aria-label="Dismiss notification prompt"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Main Content */}
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 rounded-2xl bg-accent-primary/15 border border-accent-primary/25 text-accent-primary shrink-0 mt-0.5">
            <Bell className="w-5 h-5 animate-bounce" />
          </div>

          <div className="space-y-1.5 pr-4">
            <div className="flex items-center gap-1.5">
              <h3 className="text-sm font-bold text-content-primary tracking-tight">
                Never Miss an Important Market Alert
              </h3>
            </div>
            <p className="text-xs text-content-secondary leading-relaxed">
              Enable notifications to receive important trading signals, executed trades, market updates, and critical system alerts even when ArcadeFX.live is running in the background.
            </p>
          </div>
        </div>

        {/* Status Message if any */}
        {statusMessage && (
          <div
            className={`mt-3.5 p-2.5 rounded-xl text-xs flex items-center gap-2 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            )}
            <span className="leading-snug">{statusMessage.text}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-4 pt-3 border-t border-border-subtle/70 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleDismiss}
            disabled={isActivating}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-content-muted hover:text-content-primary transition"
          >
            Not Now
          </button>

          <button
            type="button"
            onClick={handleEnableNotifications}
            disabled={isActivating}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent-primary hover:bg-accent-primary/90 text-white font-bold text-xs transition shadow-xs disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isActivating ? 'Activating...' : 'Enable Notifications'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
