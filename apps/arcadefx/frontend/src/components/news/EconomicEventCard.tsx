import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { getPrimaryPair } from '../../utils/getPrimaryPair';

export interface CalendarEventItem {
  id: string;
  title: string;
  country: string;
  currency: string;
  category: string;
  impact: 'LOW' | 'MEDIUM' | 'HIGH';
  eventTime: string;
  status: 'SCHEDULED' | 'PUBLISHED' | 'REVISED';
  actual?: string | null;
  forecast?: string | null;
  previous?: string | null;
  revisedPrevious?: string | null;
  unit?: string | null;
  countdownMs?: number;
  countdownText?: string;
  isUpcoming?: boolean;
  surpriseDirection?:
    | 'POSITIVE_SURPRISE'
    | 'NEGATIVE_SURPRISE'
    | 'IN_LINE'
    | 'UNAVAILABLE'
    | 'BULLISH'
    | 'BEARISH'
    | 'NEUTRAL'
    | string
    | null;
}

/**
 * Card representing a single economic event.
 * Uses existing Tailwind design tokens – no colour changes beyond
 * the current theme (impact colours are already part of the palette).
 */
export const EconomicEventCard: React.FC<{ event: CalendarEventItem }> = ({ event }) => {
  const navigate = useNavigate();

  const impactStyles = {
    HIGH: 'bg-rose-500 text-white',
    MEDIUM: 'bg-amber-500 text-white',
    LOW: 'bg-yellow-400 text-white',
  }[event.impact];

  const actualColor =
    event.surpriseDirection === 'POSITIVE_SURPRISE' || event.surpriseDirection === 'BULLISH'
      ? 'text-emerald-500'
      : event.surpriseDirection === 'NEGATIVE_SURPRISE' || event.surpriseDirection === 'BEARISH'
      ? 'text-rose-500'
      : 'text-content-primary';

  return (
    <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-secondary/40 transition rounded-xl border border-border-subtle bg-surface">
      {/* Left – impact dot and currency */}
      <div className="flex items-start sm:items-center gap-3">
        <span
          className={`w-3 h-3 rounded-full mt-1 sm:mt-0 shrink-0 ${
            event.impact === 'HIGH'
              ? 'bg-rose-500 ring-4 ring-rose-500/20'
              : event.impact === 'MEDIUM'
              ? 'bg-amber-500 ring-4 ring-amber-500/20'
              : 'bg-yellow-400 ring-4 ring-yellow-400/20'
          }`}
        />
        <div className="flex flex-col">
          <span className="font-mono text-xs text-content-muted uppercase">{event.currency}</span>
          <span className="font-bold text-content-primary text-sm">{event.title}</span>
        </div>
      </div>

      {/* Middle – time & status */}
      <div className="flex flex-col items-start sm:items-center">
        <span className="text-xs text-content-muted">
          {new Date(event.eventTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} UTC
        </span>
        <span className="text-xs font-mono text-content-muted">{event.status}</span>
      </div>

      {/* Data columns */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div>
          <span className="block font-mono text-content-muted">ACT</span>
          <span className={`block font-medium ${actualColor}`}> {event.actual ?? '-'} </span>
        </div>
        <div>
          <span className="block font-mono text-content-muted">FCST</span>
          <span className="block font-medium text-content-primary">{event.forecast ?? '-'} </span>
        </div>
        <div>
          <span className="block font-mono text-content-muted">PREV</span>
          <span className="block font-medium text-content-primary">{event.previous ?? '-'} </span>
        </div>
      </div>

      {/* Related instrument badge */}
      <button
        onClick={() => navigate(`/charts?symbol=${getPrimaryPair(event.currency)}`)}
        className="px-2.5 py-0.5 rounded bg-accent-primary/10 text-accent-primary text-xs font-mono"
      >
        {getPrimaryPair(event.currency)}
      </button>
    </div>
  );
};
