/**
 * EventValidator
 * Validates normalized economic calendar events, filters corrupt or incomplete entries,
 * and eliminates duplicate event records.
 */

import { NormalizedEconomicEvent } from './eventNormalizer';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

const VALID_CURRENCIES = new Set([
  'USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'NZD', 'CNY',
  'SEK', 'NOK', 'SGD', 'HKD', 'ZAR', 'MXN', 'INR', 'BRL'
]);

export class EventValidator {
  /**
   * Validate a single normalized economic calendar event
   */
  public static validate(event: NormalizedEconomicEvent): ValidationResult {
    const errors: string[] = [];

    if (!event.title || event.title.trim().length === 0) {
      errors.push('Event title is required');
    }

    if (!event.currency || !VALID_CURRENCIES.has(event.currency.toUpperCase())) {
      errors.push(`Invalid or unrecognized currency: ${event.currency}`);
    }

    if (!event.eventTime || isNaN(new Date(event.eventTime).getTime())) {
      errors.push(`Invalid eventTime timestamp: ${event.eventTime}`);
    }

    if (!['LOW', 'MEDIUM', 'HIGH'].includes(event.impact)) {
      errors.push(`Invalid impact level: ${event.impact}`);
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Validates and deduplicates a batch of events
   */
  public static filterAndDeduplicate(events: NormalizedEconomicEvent[]): NormalizedEconomicEvent[] {
    const map = new Map<string, NormalizedEconomicEvent>();

    for (const ev of events) {
      const { valid } = this.validate(ev);
      if (!valid) continue;

      // Unique composite key: currency + date (day) + slug
      const datePart = ev.eventTime.split('T')[0];
      const titleSlug = ev.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      const dedupKey = `${ev.currency.toUpperCase()}_${datePart}_${titleSlug}`;

      const existing = map.get(dedupKey);
      if (!existing) {
        map.set(dedupKey, ev);
      } else {
        // If one of them has an actual value and the other doesn't, keep the released one
        if (ev.actualValue && !existing.actualValue) {
          map.set(dedupKey, ev);
        }
      }
    }

    return Array.from(map.values());
  }
}
