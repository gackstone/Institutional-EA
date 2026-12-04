// Utility to map a base currency to its primary FX pair
// Mirrors the logic previously defined in MacroCalendarPage.tsx
// Returns a string pair identifier suitable for chart navigation.

export const getPrimaryPair = (currency: string): string => {
  switch (currency?.toUpperCase()) {
    case 'USD':
      return 'EURUSD';
    case 'EUR':
      return 'EURUSD';
    case 'GBP':
      return 'GBPUSD';
    case 'JPY':
      return 'USDJPY';
    case 'AUD':
      return 'AUDUSD';
    case 'CAD':
      return 'USDCAD';
    case 'CHF':
      return 'USDCHF';
    case 'NZD':
      return 'NZDUSD';
    default:
      return 'EURUSD';
  }
};
