/**
 * ArcadeFX.live — Unified Financial Color System
 * 
 * Strict Financial Color Rules:
 * - GREEN: Profit / Positive financial performance (value > 0)
 * - RED: Loss / Negative financial performance (value < 0)
 * - NEUTRAL GREY: Zero or non-performance financial value (value === 0, null, undefined)
 * 
 * Mandatory Rule:
 * NEVER determine whether a trade is profitable based on whether it is BUY or SELL.
 * A BUY trade can be a profit or a loss; a SELL trade can be a profit or a loss.
 * Profitability is strictly determined by the signed financial result.
 */

export type FinancialSign = 'profit' | 'loss' | 'neutral';

/**
 * Parses numeric value and determines financial sign with epsilon precision.
 */
export function getFinancialSign(value: number | string | null | undefined): FinancialSign {
  if (value === null || value === undefined || value === '') return 'neutral';
  const num = typeof value === 'number' ? value : parseFloat(String(value));
  if (isNaN(num)) return 'neutral';
  if (num > 0.00001) return 'profit';
  if (num < -0.00001) return 'loss';
  return 'neutral';
}

/**
 * Returns Tailwind text color class:
 * - Positive: 'text-profit' (Emerald / Bullish Green #159b62 light, #35c58a dark)
 * - Negative: 'text-loss' (Coral / Bearish Red #ff444f light, #ff525c dark)
 * - Zero/Neutral: 'text-content-muted' (Neutral Grey)
 */
export function getFinancialColorClass(value: number | string | null | undefined): string {
  const sign = getFinancialSign(value);
  if (sign === 'profit') return 'text-profit';
  if (sign === 'loss') return 'text-loss';
  return 'text-content-muted';
}

/**
 * Returns complete badge styling (background, border, text color):
 * - Positive: 'bg-emerald-500/10 text-profit border border-emerald-500/20'
 * - Negative: 'bg-rose-500/10 text-loss border border-rose-500/20'
 * - Zero/Neutral: 'bg-surface-secondary text-content-muted border border-border-subtle'
 */
export function getFinancialBadgeClass(value: number | string | null | undefined): string {
  const sign = getFinancialSign(value);
  if (sign === 'profit') {
    return 'bg-emerald-500/10 text-profit border border-emerald-500/20';
  }
  if (sign === 'loss') {
    return 'bg-rose-500/10 text-loss border border-rose-500/20';
  }
  return 'bg-surface-secondary text-content-muted border border-border-subtle';
}

/**
 * Formats a numeric value with sign:
 * e.g., +267.40, -120.50, 0.00
 */
export function formatSignedValue(
  value: number | string | null | undefined,
  decimals: number = 2
): string {
  if (value === null || value === undefined || value === '') return (0).toFixed(decimals);
  const num = typeof value === 'number' ? value : parseFloat(String(value));
  if (isNaN(num)) return (0).toFixed(decimals);
  const absFormatted = Math.abs(num).toFixed(decimals);
  if (num > 0.00001) return `+${absFormatted}`;
  if (num < -0.00001) return `-${absFormatted}`;
  return (0).toFixed(decimals);
}

/**
 * Formats a currency value with sign outside the currency symbol:
 * e.g., +$267.40, -$120.50, $0.00
 */
export function formatSignedCurrency(
  value: number | string | null | undefined,
  currencySymbol: string = '$',
  decimals: number = 2
): string {
  if (value === null || value === undefined || value === '') return `${currencySymbol}${(0).toFixed(decimals)}`;
  const num = typeof value === 'number' ? value : parseFloat(String(value));
  if (isNaN(num)) return `${currencySymbol}${(0).toFixed(decimals)}`;
  const absFormatted = Math.abs(num).toFixed(decimals);
  if (num > 0.00001) return `+${currencySymbol}${absFormatted}`;
  if (num < -0.00001) return `-${currencySymbol}${absFormatted}`;
  return `${currencySymbol}${(0).toFixed(decimals)}`;
}

/**
 * Order Type / Direction styling (BUY vs SELL):
 * Direction must NEVER be conflated with profit/loss.
 * - BUY: Informative Blue
 * - SELL: Informative Purple / Violet
 */
export function getOrderTypeBadgeClass(type: string | null | undefined): string {
  const upper = (type || '').trim().toUpperCase();
  if (upper === 'BUY') {
    return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/25';
  }
  if (upper === 'SELL') {
    return 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/25';
  }
  return 'bg-surface-secondary text-content-muted border border-border-subtle';
}

/**
 * Directional text class for inline labels (e.g., "buy 0.05" / "sell 0.10"):
 */
export function getOrderTypeTextClass(type: string | null | undefined): string {
  const upper = (type || '').trim().toUpperCase();
  if (upper === 'BUY') {
    return 'text-blue-600 dark:text-blue-400';
  }
  if (upper === 'SELL') {
    return 'text-purple-600 dark:text-purple-400';
  }
  return 'text-content-secondary';
}

/**
 * TRADING JOURNAL SPECIFIC:
 * Strict trade direction color mapping requested exclusively for the Trading Journal page:
 * - BUY: Blue (#2563EB / text-blue-600 dark:text-blue-400)
 * - SELL: Red (text-loss / #FF444F light, #FF525C dark)
 * - PROFIT: Green (text-profit)
 * - LOSS: Red (text-loss)
 * 
 * IMPORTANT SCOPE RESTRICTION:
 * This mapping is exclusively for Trading Journal page components.
 */
export function getJournalDirectionTextClass(type: string | null | undefined): string {
  const upper = (type || '').trim().toUpperCase();
  if (upper.startsWith('BUY')) {
    return 'text-blue-600 dark:text-blue-400';
  }
  if (upper.startsWith('SELL')) {
    return 'text-loss';
  }
  return 'text-content-secondary';
}

export function getJournalDirectionBadgeClass(type: string | null | undefined): string {
  const upper = (type || '').trim().toUpperCase();
  if (upper.startsWith('BUY')) {
    return 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/25';
  }
  if (upper.startsWith('SELL')) {
    return 'bg-danger/10 text-loss border border-danger/25';
  }
  return 'bg-surface-secondary text-content-muted border border-border-subtle';
}
