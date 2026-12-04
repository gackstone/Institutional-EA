import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Power,
  Smartphone,
  Cpu,
  Check,
  Copy,
  CheckCircle2,
  XCircle,
  RefreshCw,
  X,
  Bot,
  Download,
  Zap,
  Activity,
  Wallet,
  TrendingUp,
  Layers,
  ArrowUpRight,
  ArrowDownRight
} from 'lucide-react';
import { botApi, BotInstance } from '../services/botApi';
import { SupervisedBackgroundServices } from '../components/bridge/SupervisedBackgroundServices';
import { api } from '../services/api';
import { useAccounts } from '../context/AccountContext';
import { ReconstructedTrade } from '../types';
import { COMPANION_DOWNLOAD_CONFIG } from '../config/download';
import {
  formatSignedCurrency,
  getFinancialColorClass,
  getOrderTypeBadgeClass
} from '../utils/financialColors';

export const MT5BotPage: React.FC = () => {
  // Accounts Context for live MT5 balance, equity and broker telemetry
  const {
    accounts,
    selectedAccountId,
    selectedAccount,
    isLoadingAccounts,
    refreshAccounts,
    setSelectedAccountId
  } = useAccounts();

  // Fleet & Instance state for Cloud Safe Controls
  const [instances, setInstances] = useState<BotInstance[]>([]);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string>('');
  const [isLoadingFleet, setIsLoadingFleet] = useState<boolean>(true);

  // Active Market Positions & Performance State
  const [openTrades, setOpenTrades] = useState<ReconstructedTrade[]>([]);
  const [isLoadingTrades, setIsLoadingTrades] = useState<boolean>(true);
  const [todayRealizedPnl, setTodayRealizedPnl] = useState<number>(0);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date>(new Date());

  // Companion Download & Auto Trade UI state
  const [copiedSha, setCopiedSha] = useState<boolean>(false);
  const [isLaunchingApp, setIsLaunchingApp] = useState<boolean>(false);
  const [showLaunchFallback, setShowLaunchFallback] = useState<boolean>(false);

  // Verified Release State (retrieved dynamically from /api/downloads/mt5-companion)
  const [releaseInfo, setReleaseInfo] = useState<{
    version: string;
    platform: string;
    installerFilename: string;
    downloadUrl: string;
    fileSizeFormatted: string;
    sha256: string;
  } | null>(null);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  // Modals state
  const [showPairModal, setShowPairModal] = useState<boolean>(false);
  const [pairingCode, setPairingCode] = useState<string>('');
  const [isGeneratingPairCode, setIsGeneratingPairCode] = useState<boolean>(false);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Feedback State
  const [actionFeedback, setActionFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Telegram Linking Modal
  const [showTelegramModal, setShowTelegramModal] = useState<boolean>(false);
  const [telegramCode, setTelegramCode] = useState<string>('');
  const [copiedTelegram, setCopiedTelegram] = useState<boolean>(false);

  // Pre-fetch latest release metadata
  useEffect(() => {
    let isMounted = true;
    fetch('/api/downloads/mt5-companion')
      .then(res => res.json())
      .then(data => {
        if (isMounted && data && data.success) {
          setReleaseInfo(data);
        }
      })
      .catch(err => {
        console.warn('Failed to prefetch release metadata:', err);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const handleCopySha = (sha: string) => {
    navigator.clipboard.writeText(sha);
    setCopiedSha(true);
    setTimeout(() => setCopiedSha(false), 2000);
  };

  const handleDownloadInstaller = async (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    setIsDownloading(true);
    setDownloadError(null);
    try {
      const res = await fetch('/api/downloads/mt5-companion');
      const data = await res.json();
      if (!res.ok || !data.success || !data.downloadUrl) {
        throw new Error(data?.error?.message || 'Installer download is temporarily unavailable.');
      }
      setReleaseInfo(data);
      const link = document.createElement('a');
      link.href = data.downloadUrl;
      link.setAttribute('download', data.installerFilename || COMPANION_DOWNLOAD_CONFIG.installerFilename);
      link.setAttribute('rel', 'noopener noreferrer');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err: any) {
      console.error('Download execution error:', err);
      setDownloadError(err.message || 'Download failed. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  // Fetch Instances
  const loadFleet = useCallback(async () => {
    try {
      const data = await botApi.getInstances();
      setInstances(data);
      if (data.length > 0 && !selectedInstanceId) {
        setSelectedInstanceId(data[0].id);
      }
    } catch (err) {
      console.warn('Failed to fetch bot fleet:', err);
    } finally {
      setIsLoadingFleet(false);
    }
  }, [selectedInstanceId]);

  // Primary active account resolution
  const activeAccount = useMemo(() => {
    if (selectedAccount) return selectedAccount;
    if (selectedAccountId !== 'ALL') {
      const found = accounts.find(a => a.id === selectedAccountId);
      if (found) return found;
    }
    return accounts.length > 0 ? accounts[0] : null;
  }, [selectedAccount, selectedAccountId, accounts]);

  // Fetch Live Active Market Positions and Today's Realized PnL
  const loadActivePositions = useCallback(async () => {
    try {
      setIsLoadingTrades(true);
      const targetAccountId = activeAccount?.id || (selectedAccountId !== 'ALL' ? selectedAccountId : undefined);

      // Query active open positions directly using existing trades endpoint
      const tradesRes = await api.getTrades({
        status: 'OPEN',
        ...(targetAccountId ? { accountId: targetAccountId } : {}),
        limit: 100
      });

      const loadedTrades = tradesRes?.trades || [];
      setOpenTrades(loadedTrades);
      setLastRefreshedAt(new Date());

      // Fetch today's closed trades to compute today's realized PnL
      try {
        const closedRes = await api.getTrades({
          status: 'CLOSED',
          datePreset: 'today',
          ...(targetAccountId ? { accountId: targetAccountId } : {}),
          limit: 200
        });
        const closedTrades = closedRes?.trades || [];
        const realized = closedTrades.reduce((sum, t) => sum + (Number(t.net_profit) || 0), 0);
        setTodayRealizedPnl(realized);
      } catch {
        // Non-blocking fallback
      }
    } catch (err) {
      console.warn('Failed to fetch active MT5 positions:', err);
    } finally {
      setIsLoadingTrades(false);
    }
  }, [activeAccount, selectedAccountId]);

  // Unified Refresh
  const handleRefreshAll = useCallback(async () => {
    await Promise.all([
      loadFleet(),
      refreshAccounts(),
      loadActivePositions()
    ]);
  }, [loadFleet, refreshAccounts, loadActivePositions]);

  // Polling loop to keep fleet, accounts, and market positions in sync
  useEffect(() => {
    loadFleet();
    loadActivePositions();
    const interval = setInterval(() => {
      loadFleet();
      refreshAccounts();
      loadActivePositions();
    }, 6000);
    return () => clearInterval(interval);
  }, [loadFleet, refreshAccounts, loadActivePositions]);

  const selectedInstance = useMemo(() => {
    return instances.find(i => i.id === selectedInstanceId) || instances[0] || null;
  }, [instances, selectedInstanceId]);

  // Generate 10-Minute Pairing Code
  const handleOpenPairModal = async () => {
    setShowPairModal(true);
    setIsGeneratingPairCode(true);
    try {
      const res = await botApi.generatePairingCode();
      setPairingCode(res.pairingCode);
    } catch (err: any) {
      alert(`Failed to generate pairing code: ${err.message}`);
    } finally {
      setIsGeneratingPairCode(false);
    }
  };

  // Launch MT5-001 Companion Desktop App via verified application deep link
  const handleAutoTrade = () => {
    setIsLaunchingApp(true);
    setShowLaunchFallback(false);

    const protocolUri = 'arcadefx-companion://open';
    let blurred = false;

    const onBlur = () => {
      blurred = true;
    };
    window.addEventListener('blur', onBlur);

    try {
      const iframe = document.createElement('iframe');
      iframe.style.display = 'none';
      iframe.src = protocolUri;
      document.body.appendChild(iframe);
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 2500);
    } catch {
      window.location.href = protocolUri;
    }

    setTimeout(() => {
      window.removeEventListener('blur', onBlur);
      setIsLaunchingApp(false);
      if (!blurred) {
        setShowLaunchFallback(true);
      }
    }, 1800);
  };

  // Generate Telegram Link Code
  const handleOpenTelegramModal = async () => {
    setShowTelegramModal(true);
    try {
      const res = await botApi.generateTelegramLinkCode();
      setTelegramCode(res.linkCode);
    } catch (err: any) {
      alert(`Failed to generate Telegram link code: ${err.message}`);
    }
  };

  const isSelectedInstanceOnline = selectedInstance?.status === 'ONLINE';

  // ---------------------------------------------------------------------------
  // FINANCIAL METRIC COMPUTATIONS (CONNECTED MT5 ACCOUNT OVERVIEW)
  // ---------------------------------------------------------------------------
  const currency = activeAccount?.currency || 'USD';
  const currencySymbol = currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : '$';

  // 1. Balance
  const accountBalance = activeAccount ? Number(activeAccount.balance || 0) : 0;

  // 4. Floating PnL: Sum of floating profit + swap across all open positions
  const totalFloatingPnl = useMemo(() => {
    return openTrades.reduce((sum, t) => {
      const profit = Number(t.floating_profit ?? (t as any).profit ?? t.net_profit ?? 0);
      const swap = Number(t.swap_total ?? (t as any).swap ?? 0);
      return sum + profit + swap;
    }, 0);
  }, [openTrades]);

  // 2. Live Equity: Live account equity including floating profit/loss
  const liveEquity = useMemo(() => {
    if (!activeAccount) return 0;
    if (activeAccount.equity !== undefined && activeAccount.equity !== null && Number(activeAccount.equity) > 0) {
      // If broker synchronizes equity directly and positions are open
      if (openTrades.length > 0 && Math.abs(Number(activeAccount.equity) - accountBalance) > 0.001) {
        return Number(activeAccount.equity);
      }
    }
    return accountBalance + totalFloatingPnl;
  }, [activeAccount, accountBalance, totalFloatingPnl, openTrades.length]);

  // 3. Daily PnL: Today's realized PnL + floating PnL
  const dailyPnL = useMemo(() => {
    return todayRealizedPnl + totalFloatingPnl;
  }, [todayRealizedPnl, totalFloatingPnl]);

  // 5. Active Trades Count & Long/Short breakdown
  const activeTradesCount = openTrades.length;
  const longCount = openTrades.filter(t => t.position_type === 'BUY').length;
  const shortCount = openTrades.filter(t => t.position_type === 'SELL').length;

  // Price formatting helper preserving exact instrument precision
  const formatPrice = (price: number | string | undefined | null, symbol?: string): string => {
    if (price === undefined || price === null || price === '' || isNaN(Number(price))) return '—';
    const num = Number(price);
    if (num === 0) return '0.00';
    const sym = (symbol || '').toUpperCase();
    if (sym.includes('JPY')) {
      return num.toFixed(3);
    }
    if (sym.includes('XAU') || sym.includes('BTC') || sym.includes('US30') || sym.includes('NAS') || sym.includes('SPX')) {
      return num.toFixed(2);
    }
    if (num < 10) {
      return num.toFixed(5);
    }
    return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 5 });
  };

  const formatSlTp = (val: number | string | undefined | null, symbol?: string, defaultText: string = 'NO SL'): string => {
    if (val === undefined || val === null || val === '' || Number(val) <= 0.000001) {
      return defaultText;
    }
    return formatPrice(val, symbol);
  };

  return (
    <div className="min-h-screen bg-canvas text-content-primary pb-28 lg:pb-12 relative">
      {/* ========================================================================= */}
      {/* HEADER: CLOUD SAFE CONTROLS & MACHINE ACTIONS                             */}
      {/* ========================================================================= */}
      <div className="border-b border-border bg-surface px-4 py-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <Power className="w-4 h-4 stroke-[2.2]" />
              </div>
              <h1 className="text-lg font-bold tracking-tight text-content-primary">
                MT5 Bot Management &amp; Cockpit
              </h1>
              {selectedInstance && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold uppercase ${
                    isSelectedInstanceOnline
                      ? 'bg-emerald-500/10 text-profit border border-emerald-500/20'
                      : 'bg-rose-500/10 text-loss border border-rose-500/20'
                  }`}
                >
                  {selectedInstance.status}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Account Selector (if multiple accounts exist) */}
            {accounts.length > 1 && (
              <div className="flex items-center space-x-1.5">
                <label htmlFor="account-select" className="text-xs text-content-muted font-medium">
                  Account:
                </label>
                <select
                  id="account-select"
                  value={activeAccount?.id || selectedAccountId}
                  onChange={e => setSelectedAccountId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-surface-secondary border border-border text-xs text-content-primary font-medium focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  {accounts.map(acc => (
                    <option key={acc.id} value={acc.id}>
                      {acc.broker_name || 'MT5'} #{acc.account_number} ({acc.currency || 'USD'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Instance Selector (if multiple machines exist) */}
            {instances.length > 1 && (
              <div className="flex items-center space-x-1.5">
                <label htmlFor="instance-select" className="text-xs text-content-muted font-medium">
                  Machine:
                </label>
                <select
                  id="instance-select"
                  value={selectedInstanceId}
                  onChange={e => setSelectedInstanceId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-surface-secondary border border-border text-xs text-content-primary font-medium focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  {instances.map(inst => (
                    <option key={inst.id} value={inst.id}>
                      {inst.instance_name} ({inst.status})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              onClick={handleRefreshAll}
              title="Refresh account and market positions"
              aria-label="Refresh status"
              className="p-1.5 rounded-lg bg-surface-secondary hover:bg-surface-secondary/80 border border-border text-content-muted hover:text-content-primary text-xs flex items-center transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={handleOpenTelegramModal}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-surface-secondary hover:bg-surface-secondary/80 border border-border text-xs text-content-secondary hover:text-content-primary transition-colors cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-sky-400" />
              <span>Link Telegram</span>
            </button>

            <button
              onClick={handleOpenPairModal}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Pair MT5 Machine</span>
            </button>

            <button
              onClick={handleAutoTrade}
              disabled={isLaunchingApp}
              className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-xs font-bold shadow-xs border border-emerald-500/30 transition-all cursor-pointer disabled:opacity-50"
              title="Launch MT5-001 Companion Cockpit"
            >
              <Zap className="w-3.5 h-3.5 fill-current text-emerald-200" />
              <span>{isLaunchingApp ? 'Opening...' : 'Auto Trade'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MAIN VIEW: DASHBOARD & ACTIVE MARKET POSITIONS                            */}
      {/* ========================================================================= */}
      <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 space-y-6">
        {/* Feedback Alert */}
        {actionFeedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
              actionFeedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            <div className="flex items-center space-x-2">
              {actionFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{actionFeedback.message}</span>
            </div>
            <button
              onClick={() => setActionFeedback(null)}
              className="text-content-muted hover:text-content-primary"
            >
              &times;
            </button>
          </div>
        )}

        {/* ========================================================================= */}
        {/* COMPANION APP MANAGEMENT & AUTO TRADE COCKPIT                             */}
        {/* ========================================================================= */}
        <div className="rounded-2xl border border-rose-500/25 bg-surface/90 p-5 sm:p-6 space-y-5 shadow-xl relative overflow-hidden">
          {/* Top Banner, Auto Trade Primary Action & Installer Download */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 border-b border-border-subtle pb-5">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-surface-secondary border border-border-subtle flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                <img
                  src={COMPANION_DOWNLOAD_CONFIG.iconPath || '/brand/companion-icon.png'}
                  alt="Companion App Icon"
                  className="w-10 h-10 object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <Bot className="w-6 h-6 text-rose-500 hidden" />
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold tracking-tight text-content-primary">
                    MT5-001 Companion Cockpit
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-rose-500/10 text-loss border border-rose-500/20">
                    v{releaseInfo?.version || COMPANION_DOWNLOAD_CONFIG.version}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-medium bg-surface-secondary text-content-muted border border-border">
                    {releaseInfo?.platform || COMPANION_DOWNLOAD_CONFIG.platform}
                  </span>
                </div>
                <p className="text-xs text-content-muted max-w-2xl leading-relaxed">
                  Desktop trading execution cockpit to manage active MetaTrader 5 positions, monitor open orders, and execute automated trading controls.
                </p>
              </div>
            </div>

            {/* Action Cluster: Prominent Auto Trade Button & Download Installer */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleAutoTrade}
                disabled={isLaunchingApp}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 active:scale-[0.98] text-white font-extrabold text-xs flex items-center justify-center space-x-2 shadow-lg shadow-emerald-950/20 border border-emerald-400/30 transition-all cursor-pointer group disabled:opacity-50"
                title="Launch MT5-001 Companion App to manage positions and automated trading"
              >
                <Zap className="w-4 h-4 fill-current text-emerald-200 group-hover:scale-110 transition-transform" />
                <span className="tracking-wide uppercase font-extrabold">
                  {isLaunchingApp ? 'Opening Cockpit...' : 'Auto Trade'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleDownloadInstaller}
                disabled={isDownloading}
                className="px-4 py-2.5 rounded-xl bg-surface-secondary hover:bg-surface border border-border text-content-primary font-semibold text-xs flex items-center justify-center space-x-2 transition-colors cursor-pointer disabled:opacity-60 shadow-xs"
                title={`Download ${releaseInfo?.installerFilename || COMPANION_DOWNLOAD_CONFIG.installerFilename}`}
              >
                {isDownloading ? (
                  <RefreshCw className="w-4 h-4 text-content-muted animate-spin" />
                ) : (
                  <Download className="w-4 h-4 text-content-muted" />
                )}
                <span>
                  {isDownloading
                    ? 'Fetching Installer...'
                    : `Download Installer (${releaseInfo?.fileSizeFormatted || COMPANION_DOWNLOAD_CONFIG.fileSize})`}
                </span>
              </button>
            </div>
          </div>

          {downloadError && (
            <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between">
              <span>{downloadError}</span>
              <button
                type="button"
                onClick={() => setDownloadError(null)}
                className="text-loss hover:opacity-80 cursor-pointer"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Operational Status & Telemetry Strip */}
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs pt-1">
            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
              <div className="flex items-center gap-1.5 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-content-secondary">ArcadeFx Cloud:</span>
                <span className="font-bold text-profit">ONLINE</span>
              </div>

              <div className="flex items-center gap-1.5 font-medium">
                <span className={`w-2 h-2 rounded-full ${isSelectedInstanceOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                <span className="text-content-secondary">Agent Status:</span>
                <span className={`font-bold ${isSelectedInstanceOnline ? 'text-profit' : 'text-loss'}`}>
                  {selectedInstance ? selectedInstance.status : 'NO DEVICE PAIRED'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 font-medium">
                <span className={`w-2 h-2 rounded-full ${isSelectedInstanceOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                <span className="text-content-secondary">Execution Bridge:</span>
                <span className={`font-bold ${isSelectedInstanceOnline ? 'text-profit' : 'text-amber-600 dark:text-amber-400'}`}>
                  {isSelectedInstanceOnline ? 'ARMED & SYNCHRONIZED' : 'OFFLINE (STANDBY)'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-content-muted font-mono">
              <button
                type="button"
                onClick={() => handleCopySha(releaseInfo?.sha256 || COMPANION_DOWNLOAD_CONFIG.sha256)}
                className="text-primary hover:underline flex items-center gap-1 transition cursor-pointer"
                title="Click to copy SHA-256 hash"
              >
                {copiedSha ? <Check className="w-3 h-3 text-profit" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSha ? 'Copied SHA-256' : 'Verify SHA-256'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Empty State Banner if no machines paired yet */}
        {instances.length === 0 && !isLoadingFleet && (
          <div className="rounded-xl border border-border bg-surface p-8 text-center space-y-4">
            <Cpu className="w-10 h-10 text-content-muted mx-auto" />
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-content-primary">No MT5 Bot Instances Paired Yet</h3>
              <p className="text-xs text-content-muted max-w-md mx-auto">
                Pair your Windows PC or VPS where MetaTrader 5 is installed. The ArcadeFX Companion App connects securely via outbound HTTPS to synchronize telemetry and receive safe controls.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                onClick={handleOpenPairModal}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition-colors shadow-xs cursor-pointer"
              >
                Generate 10-Minute Pairing Code
              </button>
              <button
                type="button"
                onClick={handleDownloadInstaller}
                disabled={isDownloading}
                className="px-4 py-2 rounded-xl bg-surface-secondary hover:bg-surface border border-border text-content-primary text-xs font-semibold flex items-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                {isDownloading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>
                  {isDownloading
                    ? 'Fetching...'
                    : `Download Companion App (v${releaseInfo?.version || COMPANION_DOWNLOAD_CONFIG.version})`}
                </span>
              </button>
            </div>
          </div>
        )}

                {/* ========================================================================= */}
        {/* SUPERVISED BACKGROUND SERVICES                                            */}
        {/* ========================================================================= */}
        <SupervisedBackgroundServices />
      </div>

      {/* ========================================================================= */}
      {/* PAIRING MODAL (Single-use 10-Minute Pairing Code)                          */}
      {/* ========================================================================= */}
      {showPairModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-border-strong rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 text-content-primary">
                <Cpu className="w-5 h-5 text-primary" />
                <h3 className="text-base font-bold">Pair Local MT5 Machine</h3>
              </div>
              <button
                onClick={() => setShowPairModal(false)}
                className="text-content-muted hover:text-content-primary cursor-pointer"
                aria-label="Close pairing modal"
              >
                &times;
              </button>
            </div>

            <p className="text-xs text-content-muted">
              Enter this single-use code in your local MT5 Bot Agent on Windows. It expires in 10 minutes.
            </p>

            {isGeneratingPairCode ? (
              <div className="p-8 text-center text-xs text-content-muted">Generating cryptographic pairing code...</div>
            ) : (
              <div className="p-4 rounded-xl bg-surface-secondary border border-border text-center space-y-2">
                <span className="text-[10px] text-content-muted uppercase tracking-wider block">Single-Use Pairing Code</span>
                <span className="text-2xl font-mono font-extrabold tracking-widest text-primary">{pairingCode}</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(pairingCode);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                  className="mx-auto px-3 py-1 rounded-lg bg-surface hover:bg-surface-secondary border border-border text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-profit" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
            )}

            {/* Option 1: Windows Companion App (Recommended) */}
            <div className="p-3.5 rounded-xl bg-surface-secondary border border-border-subtle text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-content-primary">Option 1: Windows Companion App (GUI)</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-profit font-semibold">Recommended</span>
              </div>
              <p className="text-[11px] text-content-secondary leading-relaxed">
                Launch the ArcadeFX Companion App, click <b>Pair Device</b> in the top navigation, and enter the 6-character code above.
              </p>
              <button
                type="button"
                onClick={handleDownloadInstaller}
                disabled={isDownloading}
                className="framer-btn-primary px-3 py-1.5 flex items-center justify-center gap-1.5 text-xs w-full cursor-pointer disabled:opacity-60"
              >
                {isDownloading ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>
                  {isDownloading
                    ? 'Fetching...'
                    : `Download Companion App (${releaseInfo?.fileSizeFormatted || COMPANION_DOWNLOAD_CONFIG.fileSize})`}
                </span>
              </button>
            </div>

            {/* Option 2: Headless Python CLI */}
            <div className="p-3 rounded-lg bg-surface-secondary/70 border border-border-subtle text-xs text-content-secondary space-y-1">
              <span className="font-semibold text-content-primary block">Option 2: Headless Python CLI (VPS / Linux):</span>
              <p className="font-mono text-[11px] bg-canvas p-2 rounded border border-border">
                python agent/mt5_bot_agent.py --pair {pairingCode}
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setShowPairModal(false)}
                className="px-4 py-2 rounded-xl bg-surface-secondary hover:bg-surface-secondary/80 border border-border text-xs font-semibold text-content-primary cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TELEGRAM LINKING MODAL                                                    */}
      {/* ========================================================================= */}
      {showTelegramModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-border-strong rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 text-content-primary">
                <Smartphone className="w-5 h-5 text-sky-400" />
                <h3 className="text-base font-bold">Connect Telegram Alerts</h3>
              </div>
              <button
                onClick={() => setShowTelegramModal(false)}
                className="text-content-muted hover:text-content-primary cursor-pointer"
                aria-label="Close telegram modal"
              >
                &times;
              </button>
            </div>

            <p className="text-xs text-content-muted">
              Receive real-time trade signals, position alerts, and daily summaries directly in Telegram with zero token pasting.
            </p>

            <div className="p-4 rounded-xl bg-surface-secondary border border-border text-center space-y-2">
              <span className="text-[10px] text-content-muted uppercase tracking-wider block">Your Unique Link Code</span>
              <span className="text-xl font-mono font-extrabold text-sky-400">{telegramCode || 'TG-A8F29C'}</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(telegramCode || 'TG-A8F29C');
                  setCopiedTelegram(true);
                  setTimeout(() => setCopiedTelegram(false), 2000);
                }}
                className="mx-auto px-3 py-1 rounded-lg bg-surface hover:bg-surface-secondary border border-border text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
              >
                {copiedTelegram ? <Check className="w-3.5 h-3.5 text-profit" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedTelegram ? 'Copied' : 'Copy Code'}</span>
              </button>
            </div>

            <ol className="text-xs text-content-secondary space-y-2 list-decimal list-inside p-2">
              <li>Open Telegram and search for <strong>@ArcadeFxAlertsBot</strong></li>
              <li>Press <strong>Start</strong></li>
              <li>Send your link code: <code className="font-mono font-bold text-sky-400">{telegramCode || 'TG-A8F29C'}</code></li>
            </ol>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setShowTelegramModal(false)}
                className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* COMPANION APP LAUNCH FALLBACK MODAL                                       */}
      {/* ========================================================================= */}
      {showLaunchFallback && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-border-strong rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 text-content-primary">
                <div className="w-8 h-8 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-loss">
                  <Bot className="w-4 h-4" />
                </div>
                <h3 className="text-base font-bold">Launch MT5-001 Companion App</h3>
              </div>
              <button
                onClick={() => setShowLaunchFallback(false)}
                className="text-content-muted hover:text-content-primary p-1 rounded-lg cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-content-secondary leading-relaxed">
              We attempted to open the installed <strong>MT5-001 Companion App</strong> via deep link (<code className="font-mono text-primary">arcadefx-companion://open</code>). If the application did not launch automatically, it may not be installed or the protocol is pending setup on your system.
            </p>

            <div className="p-3.5 rounded-xl bg-surface-secondary border border-border space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-content-primary">Companion App Installer</span>
                <span className="text-[10px] font-mono text-content-muted">{COMPANION_DOWNLOAD_CONFIG.fileSize} • Windows 64-bit</span>
              </div>
              <p className="text-[11px] text-content-muted leading-relaxed">
                Install the official MT5-001 Companion App to manage live MT5 trading positions, monitor executions, and access automated trading controls.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDownloadInstaller}
                  disabled={isDownloading}
                  className="flex-1 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white font-bold text-xs flex items-center justify-center space-x-2 shadow-md transition-all cursor-pointer disabled:opacity-60"
                >
                  {isDownloading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{isDownloading ? 'Fetching Installer...' : 'Download Companion Installer'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleAutoTrade}
                  className="px-4 py-2 rounded-xl bg-surface hover:bg-surface-secondary border border-border text-content-primary text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Launch</span>
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-surface-secondary/50 border border-border-subtle text-xs text-content-secondary flex items-start gap-2.5">
              <Activity className="w-4 h-4 text-profit shrink-0 mt-0.5" />
              <div className="space-y-1 text-[11px] leading-relaxed">
                <span className="font-semibold text-content-primary block">Already installed?</span>
                <span>
                  You can open <strong>MT5-OO1 Companion</strong> directly from your Windows Start Menu or Desktop shortcut. The companion app connects outbound via secure TLS to monitor open trades and manage positions.
                </span>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowLaunchFallback(false)}
                className="px-4 py-2 rounded-xl bg-surface-secondary hover:bg-surface-secondary/80 border border-border text-xs font-semibold text-content-primary transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MT5BotPage;
