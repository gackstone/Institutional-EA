import crypto from 'crypto';

interface DedupEntry {
  hash: string;
  timestamp: number;
}

export class NotificationDeduplication {
  private static cache: Map<string, DedupEntry> = new Map();
  private static MAX_CACHE_SIZE = 1000;
  private static DEFAULT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

  /**
   * Computes a deterministic deduplication key from event parameters
   */
  static computeKey(category: string, title: string, message: string, customKey?: string): string {
    if (customKey) return customKey;
    const normalized = `${category.toUpperCase()}|${title.trim().toLowerCase()}|${message.trim().toLowerCase()}`;
    return crypto.createHash('sha256').update(normalized).digest('hex').substring(0, 32);
  }

  /**
   * Checks if an event is a duplicate within the rolling window
   */
  static isDuplicate(key: string, windowMs = this.DEFAULT_WINDOW_MS): boolean {
    this.cleanExpired();

    const existing = this.cache.get(key);
    if (!existing) {
      this.cache.set(key, { hash: key, timestamp: Date.now() });
      if (this.cache.size > this.MAX_CACHE_SIZE) {
        // Prune oldest
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey) this.cache.delete(oldestKey);
      }
      return false;
    }

    if (Date.now() - existing.timestamp > windowMs) {
      // Expired, renew
      this.cache.set(key, { hash: key, timestamp: Date.now() });
      return false;
    }

    return true;
  }

  /**
   * Enforces business rules for notification suppression.
   * Suppresses routine rejected-trade notifications by default as specified in the platform requirements.
   */
  static shouldSuppressRoutineAlert(
    category: string,
    title: string,
    message: string,
    priority: string
  ): { suppress: boolean; reason?: string } {
    const text = `${title} ${message}`.toLowerCase();

    // 1. Routine rejected orders / rejected trade alerts
    // Only allow critical execution failures if priority is CRITICAL
    const isRejectedOrder =
      text.includes('order rejected') ||
      text.includes('trade rejected') ||
      text.includes('request rejected') ||
      text.includes('insufficient funds') ||
      text.includes('off quotes') ||
      text.includes('market closed') ||
      text.includes('invalid price') ||
      text.includes('invalid volume');

    if (isRejectedOrder && priority !== 'CRITICAL') {
      return {
        suppress: true,
        reason: 'Routine rejected-order notifications are suppressed by default in favor of success-first dispatches.'
      };
    }

    // 2. Silent diagnostic updates
    if (priority === 'SILENT') {
      return {
        suppress: true,
        reason: 'Silent priority items are not dispatched to browser push.'
      };
    }

    return { suppress: false };
  }

  private static cleanExpired(): void {
    const now = Date.now();
    for (const [k, v] of this.cache.entries()) {
      if (now - v.timestamp > this.DEFAULT_WINDOW_MS) {
        this.cache.delete(k);
      }
    }
  }
}
