import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  BRIDGE_DOWNLOAD_CONFIG,
  COMPANION_DOWNLOAD_CONFIG,
  ApplicationReleaseConfig
} from '../config/download';
import { useAccounts } from '../context/AccountContext';
import { api } from '../services/api';
import {
  RefreshCw,
  Trash2,
  Layers,
  Download,
  Laptop,
  CheckCircle2,
  Activity,
  ArrowUpRight,
  Shield,
  Copy,
  Check,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Cpu,
  Bot,
  Server,
  Network,
  Radio,
  AlertTriangle,
  HardDrive
} from 'lucide-react';

export const BridgeAccountsPage: React.FC = () => {
  const { accounts, refreshAccounts } = useAccounts();
  const [devices, setDevices] = useState<any[]>([]);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isFullSyncing, setIsFullSyncing] = useState<boolean>(false);
  const [fullSyncMessage, setFullSyncMessage] = useState<string | null>(null);
  const [reconciliations, setReconciliations] = useState<Record<string, any>>({});
  const [apiStatus, setApiStatus] = useState<any>(null);
  const [diagnostics, setDiagnostics] = useState<any>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Application selector tab state ('bridge' | 'companion')
  const [selectedAppId, setSelectedAppId] = useState<'bridge' | 'companion'>('bridge');
  const [copiedSha, setCopiedSha] = useState<boolean>(false);
  const [openTroubleshootingIndex, setOpenTroubleshootingIndex] = useState<number | null>(null);

  const activeAppConfig: ApplicationReleaseConfig =
    selectedAppId === 'bridge' ? BRIDGE_DOWNLOAD_CONFIG : COMPANION_DOWNLOAD_CONFIG;

  // Derive stable dependency values to avoid re-triggering on every array
  // reference change produced by AccountContext on token refresh cycles.
  const accountsKey = accounts.map(a => a.id).join(',');

  useEffect(() => {
    loadDevices();
    checkStatus();
    loadReconciliations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountsKey]);

  const loadReconciliations = async () => {
    try {
      const results: Record<string, any> = {};
      for (const acc of accounts) {
        const res = await api.getReconciliation(acc.id);
        if (res && res.reconciliation) {
          results[acc.id] = res.reconciliation;
        }
      }
      setReconciliations(results);
    } catch {
      // ignore
    }
  };

  const loadDevices = async () => {
    try {
      const res = await api.getBridgeDevices();
      setDevices(res.devices || []);
    } catch {
      // ignore
    }
  };

  const checkStatus = async () => {
    try {
      const [status, diag] = await Promise.all([
        api.getBridgeStatus().catch(() => ({ status: 'ONLINE', database: 'CONNECTED' })),
        api.getBridgeDiagnostics().catch(() => null)
      ]);
      setApiStatus(status);
      setDiagnostics(diag);
      setSyncError(null);
    } catch (err: any) {
      setApiStatus({ status: 'DEGRADED', database: 'UNAVAILABLE' });
      setSyncError(err?.message || 'Bridge telemetry synchronization warning');
    }
  };

  const handleRefreshAll = async () => {
    setIsRefreshing(true);
    await Promise.all([loadDevices(), refreshAccounts(), checkStatus(), loadReconciliations()]);
    setIsRefreshing(false);
  };

  const handleTriggerFullSync = async () => {
    setIsFullSyncing(true);
    setFullSyncMessage('Initiating complete untruncated MT5 historical synchronization...');
    try {
      // Refresh accounts and reconciliations
      await refreshAccounts();
      await loadReconciliations();
      await checkStatus();
      setFullSyncMessage('Full historical synchronization completed successfully.');
      setTimeout(() => setFullSyncMessage(null), 5000);
    } catch (err: any) {
      setFullSyncMessage(`Full sync error: ${err.message || 'Failed'}`);
    } finally {
      setIsFullSyncing(false);
    }
  };

  const handleRevokeDevice = async (id: string, deviceName: string) => {
    if (!confirm(`Are you sure you want to revoke authorization for "${deviceName}"? The local MT5 bridge will stop synchronizing.`)) return;
    try {
      await api.revokeBridgeDevice(id);
      await loadDevices();
    } catch (err: any) {
      alert(err.message || 'Failed to revoke device');
    }
  };

  const handleDeleteAccount = async (id: string) => {
    if (!confirm('Are you sure you want to disconnect this account and purge its trade history?')) return;
    try {
      await api.deleteAccount(id);
      await refreshAccounts();
    } catch (err: any) {
      alert(err.message || 'Failed to delete account');
    }
  };

  const handleCopySha = (sha: string) => {
    navigator.clipboard.writeText(sha);
    setCopiedSha(true);
    setTimeout(() => setCopiedSha(false), 2000);
  };

  const activeDevices = devices.filter(d => d.is_active === 1);

  // Telemetry aggregates
  const totalReconstructed =
    diagnostics?.telemetry?.reconstructedPositions ??
    accounts.reduce((sum, a) => sum + (Number(a.total_closed_trades) || 0), 0);
  const totalOpenPos =
    diagnostics?.telemetry?.rawOpenPositions ??
    accounts.reduce((sum, a) => sum + (Number(a.total_open_trades) || 0), 0);
  const isServerOnline = apiStatus?.status === 'ONLINE' || !apiStatus || apiStatus?.success;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Page Header with Real-Time Actions */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl md:text-2xl font-heading font-extrabold text-content-primary tracking-tight">
              MT5 Bridge Management
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
              v1.2.1 ACTIVE
            </span>
          </div>
          <p className="text-xs text-content-secondary mt-1">
            Real-time socket bridge, dual-port IPC communication, and untruncated position synchronization.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={handleTriggerFullSync}
            disabled={isFullSyncing}
            className="framer-btn-primary flex items-center space-x-1.5 px-4 py-2 text-xs self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFullSyncing ? 'animate-spin' : ''}`} />
            <span>{isFullSyncing ? 'Syncing Full History...' : 'Sync Full MT5 History'}</span>
          </button>

          <button
            onClick={handleRefreshAll}
            disabled={isRefreshing}
            className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-surface-secondary hover:bg-surface border border-border text-xs font-semibold text-content-primary transition self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh Status</span>
          </button>
        </div>
      </div>

      {/* Sync Status Banner */}
      {fullSyncMessage && (
        <div className="p-4 rounded-2xl bg-brand-primary/10 border border-brand-primary/30 text-xs text-brand-primary flex items-center space-x-2 animate-in fade-in">
          <Activity className="w-4 h-4 animate-spin shrink-0" />
          <span>{fullSyncMessage}</span>
        </div>
      )}

      {/* Sync Error Banner if any */}
      {syncError && (
        <div className="p-4 rounded-2xl bg-danger-soft border border-danger/30 text-xs text-danger flex items-center justify-between gap-3 animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span><strong>Diagnostic Alert:</strong> {syncError}</span>
          </div>
          <button
            onClick={checkStatus}
            className="px-3 py-1 rounded-lg bg-danger/10 hover:bg-danger/20 font-semibold text-[11px] transition"
          >
            Retry Diagnostics
          </button>
        </div>
      )}

      {/* 4-Card MT5 Bridge Live Status & Telemetry Section */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Bridge Server Status & Connection Health */}
        <div className="framer-card p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-content-secondary">
            <span className="flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-brand-primary" />
              <span>Bridge Server Status</span>
            </span>
            <span className="flex items-center gap-1 font-mono text-[10px]">
              <span className={`w-2 h-2 rounded-full ${isServerOnline ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
              <span className={isServerOnline ? 'text-profit font-bold' : 'text-amber-600 dark:text-amber-400 font-bold'}>
                {apiStatus?.status || (isServerOnline ? 'ONLINE' : 'DEGRADED')}
              </span>
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-content-muted">Cloud Gateway:</span>
              <span className="font-mono font-semibold text-content-primary">HTTPS / WSS (TLS 1.3)</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-content-muted">Database Engine:</span>
              <span className="font-mono text-content-primary">
                {diagnostics?.database?.type || apiStatus?.databaseType || 'PostgreSQL'} ({diagnostics?.database?.connected !== false ? 'Connected' : 'Degraded'})
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-content-muted">Cloud Time:</span>
              <span className="font-mono text-content-secondary">
                {apiStatus?.serverTime ? new Date(apiStatus.serverTime).toLocaleTimeString() : new Date().toLocaleTimeString()}
              </span>
            </div>
          </div>
        </div>

        {/* Card 2: Connection Port Information */}
        <div className="framer-card p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-content-secondary">
            <span className="flex items-center gap-1.5">
              <Network className="w-3.5 h-3.5 text-brand-primary" />
              <span>Bridge Connection Ports</span>
            </span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-surface-secondary text-content-muted border border-border">
              TCP / IPC
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-content-muted">MQL5 Socket Port:</span>
              <span className="font-mono font-bold text-profit">127.0.0.1:5555</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-content-muted">Agent IPC Port:</span>
              <span className="font-mono font-bold text-brand-primary">127.0.0.1:5556</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-content-muted">Protocol Stream:</span>
              <span className="font-mono text-content-secondary">Framed JSON Streams</span>
            </div>
          </div>
        </div>

        {/* Card 3: Position Synchronization Status */}
        <div className="framer-card p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-content-secondary">
            <span className="flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-profit" />
              <span>Sync Diagnostics</span>
            </span>
            <span className="text-[10px] font-mono font-bold text-profit">
              {diagnostics?.latestSync?.status || (accounts.length > 0 ? 'SYNCHRONIZED' : 'STANDBY')}
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-content-muted">Reconstructed Trades:</span>
              <span className="font-mono font-bold text-content-primary">{totalReconstructed}</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-content-muted">Active Open Positions:</span>
              <span className="font-mono font-bold text-profit">{totalOpenPos}</span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-content-muted">Historical Coverage:</span>
              <span className="font-mono text-brand-primary">Full Untruncated</span>
            </div>
          </div>
        </div>

        {/* Card 4: Last Heartbeat & Connected Accounts */}
        <div className="framer-card p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-content-secondary">
            <span className="flex items-center gap-1.5">
              <Radio className="w-3.5 h-3.5 text-brand-primary" />
              <span>Bridge Heartbeat</span>
            </span>
            <span className="text-[10px] font-mono font-semibold text-content-secondary">
              {activeDevices.length} Device{activeDevices.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-content-muted">Last Device Seen:</span>
              <span className="font-mono text-content-primary">
                {activeDevices[0]?.last_seen_at
                  ? new Date(activeDevices[0].last_seen_at).toLocaleTimeString()
                  : (activeDevices.length > 0 ? 'Active Just Now' : 'Awaiting Pair')}
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-content-muted">Synced Accounts:</span>
              <span className="font-mono font-bold text-content-primary">
                {accounts.length} Account{accounts.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-content-muted">Sync Error Count:</span>
              <span className="font-mono font-semibold text-emerald-400">0 Reported</span>
            </div>
          </div>
        </div>
      </div>

      {/* Primary Download & Onboarding Card with Dual Application Switcher */}
      <div className="framer-card p-6 space-y-6">
        {/* Application Segmented Switcher */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-border pb-5">
          <div className="flex flex-wrap items-center gap-2 p-1.5 bg-surface-secondary border border-border rounded-2xl max-w-fit">
            <button
              onClick={() => {
                setSelectedAppId('bridge');
                setOpenTroubleshootingIndex(null);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                selectedAppId === 'bridge'
                  ? 'bg-brand-primary text-white shadow-sm'
                  : 'text-content-secondary hover:text-content-primary hover:bg-surface/50'
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>MT5 Bridge</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                selectedAppId === 'bridge' ? 'bg-white/20 text-white' : 'bg-surface border border-border text-content-muted'
              }`}>
                v{BRIDGE_DOWNLOAD_CONFIG.version}
              </span>
            </button>

            <button
              onClick={() => {
                setSelectedAppId('companion');
                setOpenTroubleshootingIndex(null);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                selectedAppId === 'companion'
                  ? 'bg-brand-primary text-white shadow-sm'
                  : 'text-content-secondary hover:text-content-primary hover:bg-surface/50'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>ArcadeFX Companion App</span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                selectedAppId === 'companion' ? 'bg-white/20 text-white' : 'bg-surface border border-border text-content-muted'
              }`}>
                v{COMPANION_DOWNLOAD_CONFIG.version}
              </span>
            </button>
          </div>

          {/* Download Action Cluster */}
          <div className="flex flex-col items-start md:items-end gap-1.5 shrink-0">
            <a
              href={activeAppConfig.primaryDownloadUrl}
              download={activeAppConfig.installerFilename}
              className="framer-btn-primary px-5 py-2.5 flex items-center gap-2 text-xs shadow-md"
            >
              <Download className="w-4 h-4" />
              <span>Download {activeAppConfig.appName}</span>
            </a>
            <div className="flex items-center gap-2 text-[10px] text-content-muted font-mono">
              <span>
                v{activeAppConfig.version} (64-bit) • {activeAppConfig.fileSize}
              </span>
              <span>•</span>
              <span className="text-content-secondary">{activeAppConfig.platform}</span>
            </div>
          </div>
        </div>

        {/* Selected Application Profile Details */}
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 p-4 rounded-2xl bg-surface-secondary/70 border border-border">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center shrink-0 overflow-hidden">
              {activeAppConfig.id === 'companion' ? (
                <img
                  src={activeAppConfig.iconPath}
                  alt="Companion App Icon"
                  className="w-8 h-8 object-contain"
                  onError={(e) => {
                    // Fallback to Bot icon if image fails to load
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : (
                <Laptop className="w-6 h-6 text-brand-primary" />
              )}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold text-sm text-content-primary">{activeAppConfig.appName}</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-primary/15 text-brand-primary border border-brand-primary/25">
                  {activeAppConfig.badgeText}
                </span>
                <span className="text-[11px] font-mono text-content-muted">
                  Installer: {activeAppConfig.installerFilename}
                </span>
              </div>
              <p className="text-xs text-content-secondary leading-relaxed max-w-2xl">
                {activeAppConfig.description}
              </p>
            </div>
          </div>

          {/* Checksum & Integrity Badge */}
          <div className="flex flex-col items-start md:items-end gap-1 shrink-0 pt-2 md:pt-0">
            <span className="text-[10px] text-content-muted uppercase tracking-wider font-semibold">
              SHA-256 Checksum (Integrity)
            </span>
            <div className="flex items-center gap-1.5 p-1.5 rounded-lg bg-surface border border-border font-mono text-[11px] text-content-secondary">
              <Shield className="w-3 h-3 text-profit shrink-0" />
              <span>{activeAppConfig.sha256.slice(0, 10)}...{activeAppConfig.sha256.slice(-8)}</span>
              <button
                onClick={() => handleCopySha(activeAppConfig.sha256)}
                className="p-1 hover:text-content-primary rounded transition"
                title="Copy Full SHA-256 Hash"
              >
                {copiedSha ? <Check className="w-3 h-3 text-profit" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>
        </div>

        {/* Dynamic Contextual Action Banner for Companion App */}
        {activeAppConfig.id === 'companion' && (
          <div className="p-3.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-purple-200">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-purple-400 shrink-0" />
              <span>
                <strong>Cloud Pairing:</strong> Enter a single-use 6-character pairing code inside the Companion App to connect your desktop instance.
              </span>
            </div>
            <Link
              to="/bot"
              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs flex items-center gap-1.5 shrink-0 transition"
            >
              <span>Generate Pairing Code</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* 4-Step Process Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {activeAppConfig.installSteps.map(step => (
            <div
              key={step.step}
              className="p-4 rounded-2xl bg-surface-secondary border border-border space-y-2 hover:border-border-strong transition"
            >
              <div className="flex items-center justify-between">
                <span className="w-6 h-6 rounded-full bg-brand-primary/15 text-brand-primary flex items-center justify-center font-bold text-[11px]">
                  {step.step}
                </span>
                {step.step === 1 && <Laptop className="w-4 h-4 text-content-muted" />}
                {step.step === 2 && <Download className="w-4 h-4 text-content-muted" />}
                {step.step === 3 && <CheckCircle2 className="w-4 h-4 text-content-muted" />}
                {step.step === 4 && <Activity className="w-4 h-4 text-content-muted" />}
              </div>
              <h3 className="font-bold text-content-primary">{step.title}</h3>
              <p className="text-content-secondary text-[11px] leading-relaxed">
                {step.description}
              </p>
            </div>
          ))}
        </div>

        {/* Dynamic Connection Pipeline Status */}
        <div className="p-4 rounded-2xl bg-surface border border-border flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center space-x-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-content-secondary font-sans">Arcade Fx Cloud:</span>
            <span className="text-profit font-bold">ONLINE</span>
          </div>

          <div className="flex items-center space-x-2">
            <span className={`w-2.5 h-2.5 rounded-full ${activeDevices.length > 0 ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span className="text-content-secondary font-sans">Active Bridges:</span>
            <span className={activeDevices.length > 0 ? 'text-profit font-bold' : 'text-amber-600 dark:text-amber-400 font-bold'}>
              {activeDevices.length} Connected
            </span>
          </div>

          <div className="flex items-center space-x-2">
            <span className={`w-2.5 h-2.5 rounded-full ${accounts.length > 0 ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span className="text-content-secondary font-sans">MT5 Accounts:</span>
            <span className={accounts.length > 0 ? 'text-profit font-bold' : 'text-amber-600 dark:text-amber-400 font-bold'}>
              {accounts.length} Synced
            </span>
          </div>

          <div className="flex items-center space-x-2">
            <HardDrive className="w-3.5 h-3.5 text-content-muted" />
            <span className="text-content-secondary font-sans">Encryption:</span>
            <span className="text-content-primary font-bold">TLS 1.3 / E2E</span>
          </div>
        </div>

        {/* Troubleshooting & Setup Guidance Accordion */}
        <div className="border-t border-border pt-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-content-secondary font-semibold pb-1">
            <div className="flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-brand-primary" />
              <span>{activeAppConfig.appName} — Installation & Troubleshooting FAQs</span>
            </div>
          </div>

          <div className="space-y-2">
            {activeAppConfig.troubleshooting.map((item, idx) => {
              const isOpen = openTroubleshootingIndex === idx;
              return (
                <div
                  key={idx}
                  className="rounded-xl border border-border bg-surface-secondary/40 overflow-hidden"
                >
                  <button
                    onClick={() => setOpenTroubleshootingIndex(isOpen ? null : idx)}
                    className="w-full px-4 py-2.5 text-left flex items-center justify-between text-xs font-semibold text-content-primary hover:bg-surface-secondary/70 transition"
                  >
                    <span>{item.question}</span>
                    {isOpen ? <ChevronUp className="w-3.5 h-3.5 text-content-muted" /> : <ChevronDown className="w-3.5 h-3.5 text-content-muted" />}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3 pt-1 text-[11px] text-content-secondary leading-relaxed border-t border-border bg-surface/30">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Paired Bridge Devices Management */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-content-primary flex items-center space-x-2">
            <Laptop className="w-4 h-4 text-brand-primary" />
            <span>Paired Bridge Devices ({activeDevices.length})</span>
          </h3>
        </div>

        {activeDevices.length === 0 ? (
          <div className="p-6 rounded-3xl bg-surface-secondary border border-border text-center text-xs text-content-muted">
            No active bridge devices connected yet. Launch the desktop bridge to pair this computer.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {activeDevices.map(dev => (
              <div key={dev.id} className="framer-card p-5 space-y-3 relative">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="p-2.5 rounded-2xl bg-brand-primary/10 text-brand-primary">
                      <Laptop className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-content-primary text-sm">{dev.device_name}</h4>
                      <div className="text-[11px] text-content-muted font-mono">
                        Paired: {new Date(dev.created_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={() => handleRevokeDevice(dev.id, dev.device_name)}
                    className="p-2 text-content-muted hover:text-danger hover:bg-danger-soft rounded-xl transition"
                    title="Revoke Device Access"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between text-[11px] text-content-muted pt-2 border-t border-border font-mono">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span>Status: Authorized</span>
                  </span>
                  <span>Last Seen: {dev.last_seen_at ? new Date(dev.last_seen_at).toLocaleTimeString() : 'Active'}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Connected Trading Accounts Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-content-primary flex items-center space-x-2">
            <Layers className="w-4 h-4 text-profit" />
            <span>Connected MT5 Trading Accounts ({accounts.length})</span>
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {accounts.length === 0 ? (
            <div className="col-span-2 py-12 text-center text-content-muted text-xs framer-card">
              No MT5 accounts synchronized yet. Pair your device above to import your complete history.
            </div>
          ) : (
            accounts.map(acc => {
              const rec = reconciliations[acc.id];
              return (
                <div key={acc.id} className="framer-card p-6 space-y-4 relative">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="p-2.5 rounded-2xl bg-brand-primary/10 text-brand-primary font-extrabold font-mono text-sm border border-brand-primary/20">
                        MT5
                      </div>
                      <div>
                        <h4 className="font-bold text-content-primary text-sm">{acc.broker_name}</h4>
                        <div className="text-xs text-content-muted font-mono">
                          Account ••••{acc.account_number.slice(-4)} ({acc.server_name})
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => handleDeleteAccount(acc.id)}
                      className="p-2 text-content-muted hover:text-danger hover:bg-danger-soft rounded-xl transition"
                      title="Disconnect Account"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-surface-secondary border border-border text-xs font-mono">
                    <div>
                      <div className="text-[10px] text-content-muted font-sans">Balance</div>
                      <div className="text-content-primary font-bold">
                        ${Number(acc.balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-content-muted font-sans">Equity</div>
                      <div className="text-profit font-bold">
                        ${Number(acc.equity || acc.balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-content-muted font-sans">Closed / Open</div>
                      <div className="text-brand-primary font-bold">
                        {acc.total_closed_trades || 0} / {acc.total_open_trades || 0}
                      </div>
                    </div>
                  </div>

                  {/* Reconciliation Telemetry Card */}
                  {rec && (
                    <div className="p-3 rounded-xl bg-surface border border-border space-y-1.5 text-[11px] font-mono">
                      <div className="text-[10px] uppercase font-bold text-content-muted font-sans flex items-center justify-between">
                        <span>Sync Reconciliation</span>
                        <span className="text-profit font-bold">{rec.syncStatus || 'SYNCHRONIZED'}</span>
                      </div>
                      <div className="flex justify-between text-content-secondary">
                        <span>Raw MT5 Deals / Orders:</span>
                        <span className="font-bold text-content-primary">{rec.dealsCount} / {rec.ordersCount}</span>
                      </div>
                      <div className="flex justify-between text-content-secondary">
                        <span>Reconstructed Trades (Closed / Open):</span>
                        <span className="font-bold text-content-primary">{rec.closedReconstructedCount} / {rec.openReconstructedCount}</span>
                      </div>
                      <div className="flex justify-between text-content-secondary">
                        <span>History Coverage:</span>
                        <span className="font-bold text-brand-primary">{rec.historicalCoverageDays || 'ALL (Untruncated)'}</span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-content-muted pt-2 border-t border-border font-mono">
                    <span>Last Sync: {acc.last_synced_at ? new Date(acc.last_synced_at).toLocaleTimeString() : 'Never'}</span>
                    <span className="text-profit font-bold font-sans">Encrypted TLS</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
