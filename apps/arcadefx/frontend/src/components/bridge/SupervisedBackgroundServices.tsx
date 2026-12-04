import React, { useState, useEffect, useCallback } from 'react';
import {
  Cpu,
  Server,
  Cloud,
  Send,
  ShieldCheck,
  FileText,
  RefreshCw,
  Activity,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { botApi, SupervisedService } from '../../services/botApi';

interface SupervisedBackgroundServicesProps {
  className?: string;
  autoRefreshIntervalMs?: number;
}

export const SupervisedBackgroundServices: React.FC<SupervisedBackgroundServicesProps> = ({
  className = '',
  autoRefreshIntervalMs = 10000
}) => {
  const [services, setServices] = useState<SupervisedService[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date>(new Date());
  const [error, setError] = useState<string | null>(null);

  const fetchServices = useCallback(async (isManual: boolean = false) => {
    if (isManual) setIsRefreshing(true);
    try {
      const data = await botApi.getSupervisedServices();
      if (Array.isArray(data) && data.length > 0) {
        setServices(data);
      } else {
        // Fallback default structure if API unavailable
        setServices([
          {
            id: 'trading_engine',
            name: 'Trading Engine',
            description: 'Multi-Timeframe Scalping Engine.',
            status: 'STOPPED',
            pid: '—',
            memory: '—',
            uptime: '—'
          },
          {
            id: 'bridge_server',
            name: 'Bridge Server',
            description: 'Persistent TCP socket IPC.',
            status: 'STOPPED',
            pid: '—',
            memory: '—',
            uptime: '—'
          },
          {
            id: 'cloud_sync',
            name: 'ArcadeFX Cloud Sync',
            description: 'Telemetry, heartbeats and signed controls.',
            status: 'RUNNING',
            pid: '—',
            memory: '—',
            uptime: '—'
          },
          {
            id: 'telegram_dispatcher',
            name: 'Telegram Dispatcher',
            description: 'Real-time alerts and operator remote command switchboard.',
            status: 'STOPPED',
            pid: '—',
            memory: '—',
            uptime: '—'
          },
          {
            id: 'health_watchdog',
            name: 'Health & Watchdog',
            description: 'Process health monitoring. CPU and memory monitoring. Process probing and socket ping.',
            status: 'RUNNING',
            pid: '—',
            memory: '—',
            uptime: '—'
          },
          {
            id: 'log_manager',
            name: 'Log Manager',
            description: 'Rotating diagnostics buffer and audit exporter.',
            status: 'RUNNING',
            pid: '—',
            memory: '—',
            uptime: '—'
          }
        ]);
      }
      setLastRefreshedAt(new Date());
      setError(null);
    } catch (err: any) {
      console.warn('Supervised services telemetry fetch error:', err);
      setError(err?.message || 'Failed to update service telemetry');
    } finally {
      setIsLoading(false);
      if (isManual) setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchServices(false);
    const interval = setInterval(() => {
      fetchServices(false);
    }, autoRefreshIntervalMs);
    return () => clearInterval(interval);
  }, [fetchServices, autoRefreshIntervalMs]);

  const getServiceIcon = (id: string) => {
    switch (id) {
      case 'trading_engine':
        return <Cpu className="w-4 h-4 text-primary" />;
      case 'bridge_server':
        return <Server className="w-4 h-4 text-primary" />;
      case 'cloud_sync':
        return <Cloud className="w-4 h-4 text-primary" />;
      case 'telegram_dispatcher':
        return <Send className="w-4 h-4 text-primary" />;
      case 'health_watchdog':
        return <ShieldCheck className="w-4 h-4 text-primary" />;
      case 'log_manager':
        return <FileText className="w-4 h-4 text-primary" />;
      default:
        return <Activity className="w-4 h-4 text-primary" />;
    }
  };

  const getStatusBadge = (status: string) => {
    const norm = (status || '').toUpperCase();
    if (norm === 'RUNNING' || norm === 'ONLINE') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>RUNNING</span>
        </span>
      );
    }
    if (norm === 'STOPPED' || norm === 'OFFLINE') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-medium bg-surface-secondary text-content-muted border border-border">
          <span className="w-1.5 h-1.5 rounded-full bg-content-muted/60" />
          <span>STOPPED</span>
        </span>
      );
    }
    if (norm === 'FAILED' || norm === 'ERROR' || norm === 'DEGRADED') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
          <span>FAILED</span>
        </span>
      );
    }
    // Fallback: UNKNOWN / UNAVAILABLE
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        <span>{norm || 'UNAVAILABLE'}</span>
      </span>
    );
  };

  const runningCount = services.filter(s => (s.status || '').toUpperCase() === 'RUNNING').length;

  return (
    <section
      aria-label="Supervised Background Services"
      className={`space-y-4 ${className}`}
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
        <div className="space-y-1">
          <div className="flex items-center space-x-2.5">
            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
              <Activity className="w-4 h-4 stroke-[2.2]" />
            </div>
            <h2 className="text-sm sm:text-base font-bold text-content-primary tracking-tight">
              Supervised Background Services
            </h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-primary/10 text-primary border border-primary/20">
              {runningCount}/{services.length} ACTIVE
            </span>
          </div>
          <p className="text-xs text-content-muted">
            Continuous process supervision, IPC port readiness, and live telemetry heartbeat monitoring.
          </p>
        </div>

        <div className="flex items-center space-x-3 text-xs font-mono text-content-muted shrink-0">
          <span className="hidden sm:inline">
            Updated: {lastRefreshedAt.toLocaleTimeString()}
          </span>
          <button
            type="button"
            onClick={() => fetchServices(true)}
            disabled={isRefreshing}
            className="px-3 py-1.5 rounded-xl bg-surface-secondary hover:bg-surface border border-border text-xs text-content-secondary hover:text-content-primary flex items-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-50 shadow-xs"
            title="Refresh supervised services telemetry"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Telemetry notice: {error}</span>
          </div>
          <button
            onClick={() => fetchServices(true)}
            className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 font-semibold text-[11px] transition"
          >
            Retry
          </button>
        </div>
      )}

      {/* 6-Card Responsive Grid: 3 cols on Desktop, 2 cols on Tablet, 1 col on Mobile */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
        {services.map((svc) => (
          <div
            key={svc.id}
            className="rounded-2xl border border-border bg-surface p-4 sm:p-5 flex flex-col justify-between shadow-xs hover:border-border-strong transition-all duration-200 group"
          >
            {/* Card Header: Icon, Name, Description, and Status Badge */}
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start space-x-3">
                  <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    {getServiceIcon(svc.id)}
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-content-primary leading-tight">
                      {svc.name}
                    </h3>
                    <p className="text-[11px] text-content-muted leading-relaxed mt-1 line-clamp-2">
                      {svc.description}
                    </p>
                  </div>
                </div>

                <div className="shrink-0 pt-0.5">
                  {getStatusBadge(svc.status)}
                </div>
              </div>
            </div>

            {/* Card Footer: 3 Aligned Metrics (PID, Memory, Uptime) */}
            <div className="grid grid-cols-3 gap-2 pt-3.5 mt-3.5 border-t border-border-subtle text-xs">
              <div>
                <span className="text-[10px] font-semibold text-content-muted uppercase tracking-wider block font-sans">
                  PID
                </span>
                <span className="font-mono font-bold text-content-primary text-xs mt-0.5 block truncate">
                  {svc.pid || '—'}
                </span>
              </div>

              <div>
                <span className="text-[10px] font-semibold text-content-muted uppercase tracking-wider block font-sans">
                  Memory
                </span>
                <span className="font-mono font-bold text-content-primary text-xs mt-0.5 block truncate">
                  {svc.memory || '—'}
                </span>
              </div>

              <div>
                <span className="text-[10px] font-semibold text-content-muted uppercase tracking-wider block font-sans">
                  Uptime
                </span>
                <span className="font-mono font-bold text-content-primary text-xs mt-0.5 block truncate">
                  {svc.uptime || '—'}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
