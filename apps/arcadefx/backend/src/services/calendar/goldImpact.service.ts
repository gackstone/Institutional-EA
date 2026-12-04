/**
 * GoldImpactService
 * Evaluates macroeconomic announcements for potential material impact on Spot Gold (XAUUSD).
 *
 * Gold has strong inverse correlations with:
 * 1. US Real Treasury Yields & 10Y Bond Yields (Opportunity cost of holding non-yielding bullion).
 * 2. US Dollar Index (DXY).
 * 3. Hawkish FOMC Rate Policy Expectations.
 *
 * Provides nuanced classifications:
 * - 'BULLISH': Potentially bullish for gold (e.g. softer inflation, cooling labor, dovish Fed)
 * - 'BEARISH': Potentially bearish for gold (e.g. hotter inflation, strong NFP, hawkish Fed)
 * - 'HIGH_VOLATILITY': High two-way volatility / uncertain direction (e.g. FOMC Rate Decision, Powell Presser)
 */

export interface GoldImpactAssessment {
  isGoldRelevant: boolean;
  bias: 'BULLISH' | 'BEARISH' | 'HIGH_VOLATILITY' | 'NEUTRAL';
  classificationLabel: string;
  historicalTendency: string;
  economicRationale: string;
  keyLevelNotice?: string;
}

export class GoldImpactService {
  /**
   * Evaluates an economic event for XAUUSD market sensitivity
   */
  public static assessEvent(
    title: string,
    currency: string,
    actual?: string | null,
    forecast?: string | null,
    previous?: string | null
  ): GoldImpactAssessment {
    const isUSD = currency?.toUpperCase() === 'USD';
    const upperTitle = title.toUpperCase();

    // Check if event is relevant to gold
    const isCPI = isUSD && (upperTitle.includes('CPI') || upperTitle.includes('CONSUMER PRICE'));
    const isPPI = isUSD && upperTitle.includes('PPI');
    const isPCE = isUSD && (upperTitle.includes('PCE') || upperTitle.includes('PERSONAL CONSUMPTION'));
    const isNFP = isUSD && (upperTitle.includes('NON-FARM') || upperTitle.includes('PAYROLL') || upperTitle.includes('NFP'));
    const isUnemployment = isUSD && (upperTitle.includes('UNEMPLOYMENT') || upperTitle.includes('JOBLESS CLAIMS'));
    const isFOMC = isUSD && (upperTitle.includes('FOMC') || upperTitle.includes('FED FUNDS') || upperTitle.includes('INTEREST RATE') || upperTitle.includes('POWELL'));
    const isGDP = isUSD && upperTitle.includes('GDP');
    const isYields = isUSD && (upperTitle.includes('BOND AUCTION') || upperTitle.includes('TREASURY') || upperTitle.includes('10-YEAR'));

    if (!isCPI && !isPPI && !isPCE && !isNFP && !isUnemployment && !isFOMC && !isGDP && !isYields) {
      return {
        isGoldRelevant: false,
        bias: 'NEUTRAL',
        classificationLabel: 'Standard Market Impact',
        historicalTendency: 'No direct historical XAUUSD beta sensitivity observed.',
        economicRationale: 'Event primarily affects regional currency crosses rather than gold bullion.'
      };
    }

    // Helper to parse numeric values
    const parseNum = (val?: string | null): number | null => {
      if (!val) return null;
      const cleaned = val.replace(/[^0-9.-]/g, '');
      const num = parseFloat(cleaned);
      return isNaN(num) ? null : num;
    };

    const actNum = parseNum(actual);
    const fcNum = parseNum(forecast);
    const hasRelease = actNum !== null && fcNum !== null;

    // 1. FOMC Rate Decisions & Jerome Powell Speeches
    if (isFOMC) {
      return {
        isGoldRelevant: true,
        bias: 'HIGH_VOLATILITY',
        classificationLabel: 'High Volatility / Uncertain Direction',
        historicalTendency: 'Rapid whipsaws during the 14:00 statement release and 14:30 press conference.',
        economicRationale: 'Fed rate decisions directly recalibrate real yields and dollar liquidity. Two-way headline volatility is typical.',
        keyLevelNotice: 'Observe initial 15-minute range breakout before committing directional capital.'
      };
    }

    // 2. Inflation Metrics (CPI, Core CPI, PPI, Core PCE)
    if (isCPI || isPPI || isPCE) {
      if (hasRelease) {
        if (actNum < fcNum) {
          return {
            isGoldRelevant: true,
            bias: 'BULLISH',
            classificationLabel: 'Potentially Bullish for Gold',
            historicalTendency: 'Gold rallies as lower inflation reduces Fed terminal rate projections.',
            economicRationale: `Actual reading (${actual}) came in cooler than expected (${forecast}), suppressing Treasury yields and the DXY.`
          };
        } else if (actNum > fcNum) {
          return {
            isGoldRelevant: true,
            bias: 'BEARISH',
            classificationLabel: 'Potentially Bearish for Gold',
            historicalTendency: 'Gold faces selling pressure as stubborn inflation supports higher-for-longer yields.',
            economicRationale: `Actual inflation reading (${actual}) exceeded consensus (${forecast}), lifting Treasury yields and bolstering the US Dollar.`
          };
        }
      }

      return {
        isGoldRelevant: true,
        bias: 'HIGH_VOLATILITY',
        classificationLabel: 'High Volatility / Direction Dependent',
        historicalTendency: 'Major XAUUSD catalysts; deviation > 0.2% from forecast creates 15-40 dollar moves.',
        economicRationale: 'Cooler inflation typically weakens the USD and boosts bullion; hotter inflation pressures gold.'
      };
    }

    // 3. Labor Data (Non-Farm Payrolls & Unemployment)
    if (isNFP || isUnemployment) {
      if (hasRelease) {
        // For NFP: higher actual = stronger economy -> Bearish for Gold
        // For Unemployment: higher actual = weaker economy -> Bullish for Gold
        const isHigherGoldBullish = isUnemployment;
        const diff = actNum - fcNum;

        if ((isHigherGoldBullish && diff > 0) || (!isHigherGoldBullish && diff < 0)) {
          return {
            isGoldRelevant: true,
            bias: 'BULLISH',
            classificationLabel: 'Potentially Bullish for Gold',
            historicalTendency: 'Gold advances on softer labor data prompting dovish Fed expectations.',
            economicRationale: `Labor print (${actual}) softened relative to forecast (${forecast}), reducing Treasury yields and dollar strength.`
          };
        } else if ((isHigherGoldBullish && diff < 0) || (!isHigherGoldBullish && diff > 0)) {
          return {
            isGoldRelevant: true,
            bias: 'BEARISH',
            classificationLabel: 'Potentially Bearish for Gold',
            historicalTendency: 'Gold drops on hot employment reports as rate-cut bets are pushed back.',
            economicRationale: `Resilient labor print (${actual} vs ${forecast} forecast) supports US dollar strength and real yields.`
          };
        }
      }

      return {
        isGoldRelevant: true,
        bias: 'HIGH_VOLATILITY',
        classificationLabel: 'High Volatility / Labor Catalyst',
        historicalTendency: 'First Friday of the month NFP drives average 25-50 point intraday ranges on Gold.',
        economicRationale: 'Labor market tightness is a principal pillar of FOMC monetary policy.'
      };
    }

    // 4. US GDP & Treasury Bond Auctions
    if (isGDP || isYields) {
      return {
        isGoldRelevant: true,
        bias: 'HIGH_VOLATILITY',
        classificationLabel: 'Moderate to High Volatility',
        historicalTendency: 'Direct impact on 10Y real yields; heavy demand at auction reduces yields, supporting Gold.',
        economicRationale: 'Sovereign debt pricing and macro growth establish the foundational macro floor for XAUUSD.'
      };
    }

    return {
      isGoldRelevant: true,
      bias: 'NEUTRAL',
      classificationLabel: 'Monitored Gold Catalyst',
      historicalTendency: 'Secondary correlation with spot gold.',
      economicRationale: 'Monitored for unexpected headline surprises affecting broader financial markets.'
    };
  }
}
