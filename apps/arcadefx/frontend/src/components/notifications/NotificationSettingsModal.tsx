import React, { useState, useEffect } from 'react';
import {
  X,
  Bell,
  Volume2,
  VolumeX,
  Smartphone,
  Laptop,
  Trash2,
  Send,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  Play,
  CheckCircle2,
  Moon,
  Clock
} from 'lucide-react';
import { api } from '../../services/api';
import { soundEngine, NotificationSoundType } from '../../services/soundEngine';
import { PushNotificationService } from '../../services/pushNotificationService';

interface NotificationSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationSettingsModal: React.FC<NotificationSettingsModalProps> = ({
  isOpen,
  onClose
}) => {
  const [preferences, setPreferences] = useState<any>({
    pushEnabled: true,
    soundEnabled: true,
    tradingSignals: true,
    tradeExecuted: true,
    takeProfitHit: true,
    stopLossHit: true,
    positionClosed: true,
    riskWarnings: true,
    marketHighImpact: true,
    marketUsdReleases: true,
    marketGoldAlerts: true,
    systemConnectionLoss: true,
    systemConnectionRestored: true,
    systemBotDisconnect: true,
    systemMaintenance: true,
    quietHoursEnabled: false,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00'
  });

  const [devices, setDevices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [isSubscribingCurrent, setIsSubscribingCurrent] = useState<boolean>(false);
  const [volume, setVolumeState] = useState<number>(() => soundEngine.getVolume());

  const handleVolumeChange = (val: number) => {
    setVolumeState(val);
    soundEngine.setVolume(val);
  };

  useEffect(() => {
    if (isOpen) {
      loadData();
    }
  }, [isOpen]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [prefRes, devRes] = await Promise.allSettled([
        api.getNotificationPreferences(),
        api.getRegisteredDevices()
      ]);

      if (prefRes.status === 'fulfilled' && prefRes.value?.preferences) {
        setPreferences(prefRes.value.preferences);
        soundEngine.setMuted(!prefRes.value.preferences.soundEnabled);
      }

      if (devRes.status === 'fulfilled' && devRes.value?.devices) {
        setDevices(devRes.value.devices);
      }
    } catch {
      // ignore
    } finally {
      setIsLoading(false);
    }
  };

  const handleTogglePref = async (key: string, value: boolean) => {
    const updated = { ...preferences, [key]: value };
    setPreferences(updated);

    if (key === 'soundEnabled') {
      soundEngine.setMuted(!value);
    }

    try {
      await api.updateNotificationPreferences({ [key]: value });
    } catch {
      // ignore
    }
  };

  const handleSaveQuietHours = async (field: 'start' | 'end', val: string) => {
    const key = field === 'start' ? 'quietHoursStart' : 'quietHoursEnd';
    const updated = { ...preferences, [key]: val };
    setPreferences(updated);
    try {
      await api.updateNotificationPreferences({ [key]: val });
    } catch {
      // ignore
    }
  };

  const handlePreviewSound = (type: NotificationSoundType) => {
    soundEngine.play(type, true);
  };

  const handleSendTestNotification = async () => {
    setTestStatus('Dispatching live test alert...');
    try {
      const res = await api.sendTestNotification();
      if (res.success && res.devicesCount > 0) {
        setTestStatus(`Push notifications are verified on this account (${res.devicesCount} active device(s)). Check your system notification tray!`);
        soundEngine.play('EXECUTION', true);
      } else {
        setTestStatus(res.message || 'Your test notification could not be delivered. Please ensure browser notifications are enabled and your device is registered.');
      }
    } catch (err: any) {
      setTestStatus('Your test notification could not be delivered. Please check your connection and browser permission.');
    } finally {
      setTimeout(() => setTestStatus(null), 6000);
    }
  };

  const handleSubscribeCurrentDevice = async () => {
    setIsSubscribingCurrent(true);
    const res = await PushNotificationService.subscribeDevice(api);
    if (res.success) {
      setTestStatus('Your device is registered successfully. Push notifications are enabled on this device.');
      await loadData();
    } else {
      setTestStatus(res.error || 'Your device could not be registered. Please check browser permission in site settings.');
    }
    setIsSubscribingCurrent(false);
    setTimeout(() => setTestStatus(null), 6000);
  };

  const handleDeleteDevice = async (id: string) => {
    try {
      await api.deleteRegisteredDevice(id);
      setDevices((prev) => prev.filter((d) => d.id !== id));
    } catch {
      // ignore
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-in fade-in">
      <div className="bg-surface border border-border-subtle rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto scrollbar-thin animate-in zoom-in-95 space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between pb-3 border-b border-border-subtle">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-2xl bg-accent-primary/15 border border-accent-primary/30 text-accent-primary">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-content-primary">
                Notification & Sound Alerts Settings
              </h3>
              <p className="text-xs text-content-muted">
                Configure background Web Push delivery, harmonic audio alerts, and registered trading terminals.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-content-muted hover:text-content-primary hover:bg-surface-secondary transition"
            aria-label="Close settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Status Toast */}
        {testStatus && (
          <div className="p-3 rounded-2xl bg-accent-primary/10 border border-accent-primary/20 text-xs text-accent-primary flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{testStatus}</span>
          </div>
        )}

        {/* 1. Master Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Master Push Toggle */}
          <div className="p-4 rounded-2xl bg-surface-secondary/70 border border-border-subtle flex items-center justify-between">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-accent-primary" />
                <span className="font-bold text-xs text-content-primary">Web Push Notifications</span>
              </div>
              <span className="text-[11px] text-content-muted block">
                Deliver alerts even when website is minimized or screen is locked.
              </span>
            </div>
            <input
              type="checkbox"
              checked={preferences.pushEnabled}
              onChange={(e) => handleTogglePref('pushEnabled', e.target.checked)}
              className="w-5 h-5 rounded text-accent-primary focus:ring-accent-primary cursor-pointer"
            />
          </div>

          {/* Master Sound Toggle */}
          <div className="p-4 rounded-2xl bg-surface-secondary/70 border border-border-subtle flex items-center justify-between">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                {preferences.soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-profit" />
                ) : (
                  <VolumeX className="w-4 h-4 text-content-muted" />
                )}
                <span className="font-bold text-xs text-content-primary">Audible Sound Alerts</span>
              </div>
              <span className="text-[11px] text-content-muted block">
                Play synthesized acoustic chimes on incoming alerts.
              </span>
            </div>
            <input
              type="checkbox"
              checked={preferences.soundEnabled}
              onChange={(e) => handleTogglePref('soundEnabled', e.target.checked)}
              className="w-5 h-5 rounded text-accent-primary focus:ring-accent-primary cursor-pointer"
            />
          </div>

          {/* Master Sound Volume Slider */}
          {preferences.soundEnabled && (
            <div className="p-3.5 rounded-2xl bg-surface-secondary/70 border border-border-subtle col-span-1 sm:col-span-2 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-profit shrink-0" />
                <span className="font-bold text-xs text-content-primary">Master Alert Volume</span>
                <span className="text-xs font-mono text-content-muted">({Math.round(volume * 100)}%)</span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={volume}
                  onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                  className="w-36 sm:w-48 accent-accent-primary cursor-pointer"
                />
                <button
                  onClick={() => soundEngine.play('EXECUTION', true)}
                  title="Audition volume level"
                  className="px-2 py-1 rounded-lg bg-surface border border-border-subtle hover:bg-surface-secondary text-[11px] font-mono text-content-secondary transition"
                >
                  Test
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Test Notification Action */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-accent-primary/10 border border-accent-primary/20 rounded-2xl">
          <div className="text-xs">
            <span className="font-bold text-content-primary block">Verify Browser Push & Sound Delivery</span>
            <span className="text-content-muted text-[11px]">
              Sends an instant encrypted alert to your active browser push service and tests foreground chime.
            </span>
          </div>
          <button
            onClick={handleSendTestNotification}
            className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-accent-primary hover:bg-accent-primary/90 text-white font-bold text-xs transition shrink-0 shadow-xs"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send Test Push</span>
          </button>
        </div>

        {/* 2. Granular Categories */}
        <div className="space-y-4">
          <h4 className="text-xs font-bold font-mono uppercase text-content-muted tracking-wider">
            Alert Categories & Acoustic Signatures
          </h4>

          {/* TRADING ALERTS */}
          <div className="p-4 rounded-2xl bg-surface-secondary/40 border border-border-subtle space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-profit" />
                <span className="font-bold text-xs text-content-primary">Trading & Bot Execution</span>
              </div>
              <button
                onClick={() => handlePreviewSound('EXECUTION')}
                title="Preview Execution Chime"
                className="flex items-center gap-1 text-[11px] font-mono text-accent-primary hover:underline"
              >
                <Play className="w-3 h-3 fill-accent-primary" />
                <span>Audition Sound</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {[
                { key: 'tradeExecuted', label: 'Trade Execution Fills', sound: 'EXECUTION' as NotificationSoundType },
                { key: 'tradingSignals', label: 'New Confluence Signals', sound: 'SIGNAL' as NotificationSoundType },
                { key: 'takeProfitHit', label: 'Take Profit Target Reached', sound: 'TP_SL' as NotificationSoundType },
                { key: 'stopLossHit', label: 'Stop Loss Protected', sound: 'TP_SL' as NotificationSoundType },
                { key: 'positionClosed', label: 'Position Closed Notifications', sound: 'EXECUTION' as NotificationSoundType },
                { key: 'riskWarnings', label: 'Drawdown & Risk Warnings', sound: 'RISK' as NotificationSoundType }
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-1 text-content-secondary bg-surface/40 px-2.5 py-1.5 rounded-xl border border-border-subtle/40">
                  <label className="flex items-center gap-2 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={preferences[item.key]}
                      onChange={(e) => handleTogglePref(item.key, e.target.checked)}
                      className="w-4 h-4 rounded text-accent-primary focus:ring-accent-primary"
                    />
                    <span>{item.label}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handlePreviewSound(item.sound)}
                    title={`Audition ${item.label} sound`}
                    className="p-1 rounded text-content-muted hover:text-accent-primary transition"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* MARKET ALERTS */}
          <div className="p-4 rounded-2xl bg-surface-secondary/40 border border-border-subtle space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span className="font-bold text-xs text-content-primary">Market & Gold Intelligence</span>
              </div>
              <button
                onClick={() => handlePreviewSound('MARKET')}
                title="Preview Market Ping"
                className="flex items-center gap-1 text-[11px] font-mono text-accent-primary hover:underline"
              >
                <Play className="w-3 h-3 fill-accent-primary" />
                <span>Audition Sound</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {[
                { key: 'marketHighImpact', label: 'High-Impact Red Folder Releases', sound: 'MARKET' as NotificationSoundType },
                { key: 'marketGoldAlerts', label: 'XAUUSD Gold Volatility Breakouts', sound: 'MARKET' as NotificationSoundType },
                { key: 'marketUsdReleases', label: 'US Dollar Central Bank Speeches', sound: 'MARKET' as NotificationSoundType }
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-1 text-content-secondary bg-surface/40 px-2.5 py-1.5 rounded-xl border border-border-subtle/40">
                  <label className="flex items-center gap-2 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={preferences[item.key]}
                      onChange={(e) => handleTogglePref(item.key, e.target.checked)}
                      className="w-4 h-4 rounded text-accent-primary focus:ring-accent-primary"
                    />
                    <span>{item.label}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handlePreviewSound(item.sound)}
                    title={`Audition ${item.label} sound`}
                    className="p-1 rounded text-content-muted hover:text-accent-primary transition"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* SYSTEM ALERTS */}
          <div className="p-4 rounded-2xl bg-surface-secondary/40 border border-border-subtle space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-accent-primary" />
                <span className="font-bold text-xs text-content-primary">System & MT5 Bridge Status</span>
              </div>
              <button
                onClick={() => handlePreviewSound('SYSTEM')}
                title="Preview System Bell"
                className="flex items-center gap-1 text-[11px] font-mono text-accent-primary hover:underline"
              >
                <Play className="w-3 h-3 fill-accent-primary" />
                <span>Audition Sound</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {[
                { key: 'systemConnectionLoss', label: 'MT5 Terminal Disconnect', sound: 'RISK' as NotificationSoundType },
                { key: 'systemConnectionRestored', label: 'MT5 Connection Restored', sound: 'SYSTEM' as NotificationSoundType },
                { key: 'systemBotDisconnect', label: 'Bot Engine Service Halt', sound: 'RISK' as NotificationSoundType },
                { key: 'systemMaintenance', label: 'Scheduled Maintenance Warnings', sound: 'SYSTEM' as NotificationSoundType }
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-1 text-content-secondary bg-surface/40 px-2.5 py-1.5 rounded-xl border border-border-subtle/40">
                  <label className="flex items-center gap-2 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={preferences[item.key]}
                      onChange={(e) => handleTogglePref(item.key, e.target.checked)}
                      className="w-4 h-4 rounded text-accent-primary focus:ring-accent-primary"
                    />
                    <span>{item.label}</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handlePreviewSound(item.sound)}
                    title={`Audition ${item.label} sound`}
                    className="p-1 rounded text-content-muted hover:text-accent-primary transition"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 3. Quiet Hours */}
        <div className="p-4 rounded-2xl bg-surface-secondary/40 border border-border-subtle space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Moon className="w-4 h-4 text-accent-primary" />
              <span className="font-bold text-xs text-content-primary">Quiet Hours (Do Not Disturb)</span>
            </div>
            <input
              type="checkbox"
              checked={preferences.quietHoursEnabled}
              onChange={(e) => handleTogglePref('quietHoursEnabled', e.target.checked)}
              className="w-5 h-5 rounded text-accent-primary focus:ring-accent-primary cursor-pointer"
            />
          </div>

          {preferences.quietHoursEnabled && (
            <div className="grid grid-cols-2 gap-3 pt-2 text-xs font-mono">
              <div>
                <span className="text-[10px] text-content-muted block mb-1">Silence From</span>
                <input
                  type="time"
                  value={preferences.quietHoursStart}
                  onChange={(e) => handleSaveQuietHours('start', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl bg-surface border border-border-subtle text-content-primary"
                />
              </div>
              <div>
                <span className="text-[10px] text-content-muted block mb-1">Resume Alerts At</span>
                <input
                  type="time"
                  value={preferences.quietHoursEnd}
                  onChange={(e) => handleSaveQuietHours('end', e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl bg-surface border border-border-subtle text-content-primary"
                />
              </div>
            </div>
          )}
        </div>

        {/* 4. Registered Devices */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Laptop className="w-4 h-4 text-accent-primary" />
              <h4 className="font-bold text-xs text-content-primary">
                Registered Push Notification Terminals ({devices.length})
              </h4>
            </div>

            <button
              onClick={handleSubscribeCurrentDevice}
              disabled={isSubscribingCurrent}
              className="text-xs font-semibold text-accent-primary hover:underline disabled:opacity-50"
            >
              {isSubscribingCurrent ? 'Registering...' : '+ Register Current Device'}
            </button>
          </div>

          <div className="border border-border-subtle rounded-2xl overflow-hidden divide-y divide-border-subtle/70 text-xs">
            {devices.length === 0 ? (
              <div className="p-4 text-center text-content-muted">
                No active device push subscriptions found. Click "Register Current Device" to authorize Web Push.
              </div>
            ) : (
              devices.map((dev) => (
                <div key={dev.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-surface-secondary/40 transition">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-surface-secondary text-content-muted">
                      {dev.platform === 'mobile' ? (
                        <Smartphone className="w-4 h-4 text-accent-primary" />
                      ) : (
                        <Laptop className="w-4 h-4 text-accent-primary" />
                      )}
                    </div>
                    <div>
                      <span className="font-bold text-content-primary block">
                        {dev.deviceName}
                      </span>
                      <span className="text-[10px] font-mono text-content-muted">
                        Last Active: {new Date(dev.lastUsedAt).toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteDevice(dev.id)}
                    title="Remove device subscription"
                    className="p-1.5 rounded-lg text-content-muted hover:text-loss hover:bg-surface-secondary transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="pt-2 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-accent-primary hover:bg-accent-primary/90 text-white font-bold text-xs transition shadow-xs"
          >
            Save & Close
          </button>
        </div>
      </div>
    </div>
  );
};
