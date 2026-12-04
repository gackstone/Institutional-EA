export type SubscriptionInterval = 'month' | 'year';

export interface SubscriptionSelection {
  planSlug: 'institutional-ea-pro-monthly' | 'institutional-ea-pro-annual';
  interval: SubscriptionInterval;
  paymentMethod: 'usdt-trc20';
}

export interface SubscriptionSelectionResult {
  selection: SubscriptionSelection | null;
  error: string | null;
}

const SUPPORTED_PLANS: Record<string, SubscriptionSelection['planSlug']> = {
  'institutional-ea-pro-monthly': 'institutional-ea-pro-monthly',
  'institutional-ea-pro-annual': 'institutional-ea-pro-annual',
  'pro-monthly': 'institutional-ea-pro-monthly',
  'pro-annual': 'institutional-ea-pro-annual',
  pro: 'institutional-ea-pro-monthly',
};

export function resolveSubscriptionSelection(params: URLSearchParams): SubscriptionSelectionResult {
  const rawPlan = params.get('plan');
  const rawMethod = params.get('payment_method');
  const planSlug = rawPlan ? SUPPORTED_PLANS[rawPlan] : 'institutional-ea-pro-monthly';

  if (rawPlan && !planSlug) {
    return { selection: null, error: 'That package is not available. Choose a package from the pricing page.' };
  }
  if (rawMethod && rawMethod !== 'usdt-trc20') {
    return { selection: null, error: 'That payment method is not available yet. Binance USDT (TRC20) is currently supported.' };
  }

  const resolvedPlan = planSlug || 'institutional-ea-pro-monthly';
  return {
    selection: {
      planSlug: resolvedPlan,
      interval: resolvedPlan.endsWith('-annual') ? 'year' : 'month',
      paymentMethod: 'usdt-trc20',
    },
    error: null,
  };
}

export function subscriptionPath(selection: SubscriptionSelection, extra: URLSearchParams = new URLSearchParams()): string {
  const params = new URLSearchParams(extra);
  params.set('plan', selection.planSlug);
  params.set('payment_method', selection.paymentMethod);
  return `/subscription?${params.toString()}`;
}
