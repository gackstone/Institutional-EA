/**
 * ArcadeFX MT5 Market Book Adapter
 * Normalizes raw MQL5 MarketBookGet entries and tick structures.
 */

export interface MT5BookEntryRaw {
  type: number;        // 1 = BOOK_TYPE_SELL, 2 = BOOK_TYPE_BUY, 3 = BUY_MARKET, 4 = SELL_MARKET
  price: number;
  volume: number;
  volume_real?: number;
}

export interface MT5TickRaw {
  time_msc?: number;
  price?: number;
  bid?: number;
  ask?: number;
  last?: number;
  volume?: number;
  volume_real?: number;
  flags?: number; // 0x20 = BUY, 0x40 = SELL
}

export class MT5BookAdapter {
  private static readonly SYMBOL_MAP: Record<string, string> = {
    GOLD: 'XAUUSD',
    SILVER: 'XAGUSD',
    USTEC: 'NAS100',
    US100: 'NAS100',
    SPX500: 'US500',
    DJ30: 'US30'
  };

  /**
   * Cleans broker-specific suffixes (.m, .cash, +, #, etc.) to canonical symbols
   */
  public static normalizeSymbol(rawSymbol: string): string {
    if (!rawSymbol) return 'EURUSD';
    let clean = rawSymbol.trim().toUpperCase();

    // Strip common broker prefixes / suffixes
    clean = clean.replace(/^[#/]/, '');
    clean = clean.replace(/\.(CASH|RAW|PRO|ECN|STD|MICRO|M|I|FX)$/i, '');
    clean = clean.replace(/[.+_]$/, '');
    if (clean.endsWith('M') && clean.length > 6 && !clean.startsWith('XAU')) {
      clean = clean.slice(0, -1);
    }
    clean = clean.replace(/[.+_]$/, '');

    return this.SYMBOL_MAP[clean] || clean;
  }

  /**
   * Normalizes raw MT5 Book entries into separated bids and asks
   */
  public static parseMT5Book(entries: MT5BookEntryRaw[]): {
    bids: { price: number; volume: number }[];
    asks: { price: number; volume: number }[];
  } {
    const bids: { price: number; volume: number }[] = [];
    const asks: { price: number; volume: number }[] = [];

    if (!Array.isArray(entries)) {
      return { bids, asks };
    }

    entries.forEach(entry => {
      const vol = entry.volume_real && entry.volume_real > 0 ? entry.volume_real : entry.volume;
      if (entry.price <= 0 || vol <= 0) return;

      // MT5 BookType: 1 = SELL (ask), 2 = BUY (bid)
      if (entry.type === 1) {
        asks.push({ price: entry.price, volume: vol });
      } else if (entry.type === 2) {
        bids.push({ price: entry.price, volume: vol });
      }
    });

    return { bids, asks };
  }
}
