-- Add the published annual tier and a plan-aware direct TRC20 invoice RPC.
-- Existing monthly plans, subscriptions, payments and invoices are retained.

ALTER TABLE public.plans DROP CONSTRAINT IF EXISTS plans_billing_interval_check;
ALTER TABLE public.plans ADD CONSTRAINT plans_billing_interval_check
  CHECK (billing_interval IN ('monthly', 'annual')) NOT VALID;
ALTER TABLE public.plans VALIDATE CONSTRAINT plans_billing_interval_check;

ALTER TABLE public.subscriptions DROP CONSTRAINT IF EXISTS subscriptions_billing_interval_check;
ALTER TABLE public.subscriptions ADD CONSTRAINT subscriptions_billing_interval_check
  CHECK (billing_interval IN ('monthly', 'annual')) NOT VALID;
ALTER TABLE public.subscriptions VALIDATE CONSTRAINT subscriptions_billing_interval_check;

INSERT INTO public.plans (
  slug, name, price, currency, billing_interval, duration_days, description, is_active
)
VALUES (
  'institutional-ea-pro-annual',
  'Institutional EA Pro Annual',
  300.00,
  'USD',
  'annual',
  365,
  'Full Institutional EA Pro access for 365 days with Windows Companion, MT5 integration, cloud synchronization, analytics, configuration management, and updates.',
  true
)
ON CONFLICT (slug) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.plans
    WHERE slug='institutional-ea-pro-annual' AND price=300.00 AND currency='USD'
      AND billing_interval='annual' AND duration_days=365 AND is_active
  ) THEN
    RAISE EXCEPTION 'Annual plan slug already exists with different or inactive terms; inspect the existing plan before enabling annual checkout';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_payment_invoice_v2(
  p_user_id uuid,
  p_reference text,
  p_plan_slug text
)
RETURNS public.payment_invoices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan public.plans%ROWTYPE;
  v_invoice public.payment_invoices%ROWTYPE;
  v_customer_email text;
BEGIN
  IF p_plan_slug NOT IN ('institutional-ea-pro-monthly', 'institutional-ea-pro-annual') THEN
    RAISE EXCEPTION 'Unsupported subscription package';
  END IF;

  SELECT lower(trim(email)) INTO v_customer_email
  FROM public.profiles
  WHERE id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Account profile not found'; END IF;
  IF v_customer_email IS NULL OR char_length(v_customer_email) NOT BETWEEN 3 AND 320 THEN
    RAISE EXCEPTION 'Account email is unavailable for the invoice';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 913));
  UPDATE public.payment_invoices SET status='EXPIRED', updated_at=now()
    WHERE user_id=p_user_id AND status='PENDING_PAYMENT' AND expires_at<=now();
  IF EXISTS (
    SELECT 1 FROM public.payment_invoices
    WHERE user_id=p_user_id AND status IN ('PENDING_PAYMENT','SUBMITTED','UNDER_REVIEW')
  ) THEN
    RAISE EXCEPTION 'An open invoice already exists';
  END IF;

  SELECT * INTO v_plan
  FROM public.plans
  WHERE slug=p_plan_slug AND is_active
  FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Selected subscription plan is unavailable'; END IF;

  INSERT INTO public.payment_invoices(
    invoice_reference, user_id, customer_email, plan_id, expected_amount, duration_days,
    receiving_address, token_contract, expires_at
  )
  VALUES (
    p_reference, p_user_id, v_customer_email, v_plan.id, v_plan.price, v_plan.duration_days,
    'TPP26iUrsJmstHVGh38rHYBipo6drZvj9D', 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
    now()+interval '30 minutes'
  )
  RETURNING * INTO v_invoice;

  INSERT INTO public.audit_logs(user_id,actor_id,action,resource_type,resource_id,metadata)
  VALUES(p_user_id,p_user_id,'payment.invoice_created','payment_invoice',v_invoice.id::text,
    jsonb_build_object(
      'reference',v_invoice.invoice_reference,
      'amount',v_invoice.expected_amount,
      'duration_days',v_invoice.duration_days,
      'plan_slug',p_plan_slug,
      'network',v_invoice.network,
      'token_contract',v_invoice.token_contract
    ));
  RETURN v_invoice;
END;
$$;

REVOKE ALL ON FUNCTION public.create_payment_invoice_v2(uuid,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_payment_invoice_v2(uuid,text,text) TO service_role;
