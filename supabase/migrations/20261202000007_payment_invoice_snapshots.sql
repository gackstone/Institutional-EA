-- Snapshot the email, price-plan duration, and USDT token contract on each invoice.
-- Additive and safe for deployments that have already applied the initial invoice migration.

DO $$
BEGIN
  IF to_regclass('public.payment_invoices') IS NULL THEN
    RAISE EXCEPTION 'Missing prerequisite public.payment_invoices; apply 20261202000006_direct_trc20_invoices.sql successfully first'
      USING ERRCODE = '55000';
  END IF;
END;
$$;

ALTER TABLE public.payment_invoices
  ADD COLUMN IF NOT EXISTS customer_email text,
  ADD COLUMN IF NOT EXISTS duration_days integer,
  ADD COLUMN IF NOT EXISTS token_contract text;

UPDATE public.payment_invoices AS invoice
SET customer_email = lower(trim(profile.email)),
    duration_days = plan.duration_days,
    token_contract = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'
FROM public.profiles AS profile, public.plans AS plan
WHERE profile.id = invoice.user_id
  AND plan.id = invoice.plan_id
  AND (invoice.customer_email IS NULL OR invoice.duration_days IS NULL OR invoice.token_contract IS NULL);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.payment_invoices
    WHERE customer_email IS NULL OR duration_days IS NULL OR token_contract IS NULL
  ) THEN
    RAISE EXCEPTION 'Could not backfill required payment invoice snapshots';
  END IF;
END;
$$;

ALTER TABLE public.payment_invoices
  ALTER COLUMN customer_email SET NOT NULL,
  ALTER COLUMN duration_days SET NOT NULL,
  ALTER COLUMN token_contract SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_invoices_customer_email_check') THEN
    ALTER TABLE public.payment_invoices ADD CONSTRAINT payment_invoices_customer_email_check
      CHECK (char_length(trim(customer_email)) BETWEEN 3 AND 320);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_invoices_duration_days_check') THEN
    ALTER TABLE public.payment_invoices ADD CONSTRAINT payment_invoices_duration_days_check
      CHECK (duration_days > 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_invoices_token_contract_check') THEN
    ALTER TABLE public.payment_invoices ADD CONSTRAINT payment_invoices_token_contract_check
      CHECK (token_contract = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t');
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_payment_invoice(p_user_id uuid, p_reference text)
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
  WHERE slug='institutional-ea-pro-monthly' AND is_active
  FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Subscription plan is unavailable'; END IF;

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
      'network',v_invoice.network,
      'token_contract',v_invoice.token_contract
    ));
  RETURN v_invoice;
END;
$$;

REVOKE ALL ON FUNCTION public.create_payment_invoice(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_payment_invoice(uuid,text) TO service_role;


-- Keep the approved subscription duration and payment amount tied to the invoice snapshot.
CREATE OR REPLACE FUNCTION public.review_payment_invoice(
  p_admin_id uuid,p_payment_id uuid,p_decision text,p_notes text,p_verified boolean
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_payment public.payments%ROWTYPE; v_invoice public.payment_invoices%ROWTYPE; v_plan public.plans%ROWTYPE;
        v_sub public.subscriptions%ROWTYPE; v_now timestamptz:=now(); v_start timestamptz; v_expiry timestamptz;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_admin_id AND role='admin') THEN RAISE EXCEPTION 'Administrator privileges required'; END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('under_review','approve','reject') THEN RAISE EXCEPTION 'Invalid decision'; END IF;
  SELECT * INTO v_payment FROM public.payments WHERE id=p_payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Invoice payment not found'; END IF;
  IF v_payment.user_id=p_admin_id THEN RAISE EXCEPTION 'Administrators cannot review their own payment'; END IF;
  IF v_payment.invoice_id IS NULL THEN
    IF v_payment.status NOT IN ('submitted','under_review','pending') OR v_payment.activation_applied THEN RAISE EXCEPTION 'Legacy payment is already finalized'; END IF;
    IF p_decision='under_review' THEN
      UPDATE public.payments SET status='under_review' WHERE id=p_payment_id;
      INSERT INTO public.audit_logs(user_id,actor_id,action,resource_type,resource_id,metadata)
        VALUES(v_payment.user_id,p_admin_id,'payment.legacy_marked_under_review','payment',p_payment_id::text,jsonb_build_object('txid',v_payment.transaction_reference));
      RETURN jsonb_build_object('ok',true,'status','UNDER_REVIEW','payment_id',p_payment_id);
    END IF;
    IF length(trim(coalesce(p_notes,'')))<12 THEN RAISE EXCEPTION 'Verification notes must contain at least 12 characters'; END IF;
    SELECT * INTO v_sub FROM public.subscriptions WHERE id=v_payment.subscription_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Legacy subscription record not found'; END IF;
    SELECT * INTO v_plan FROM public.plans WHERE id=v_sub.plan_id;
    IF p_decision='approve' THEN
      IF p_verified IS DISTINCT FROM true OR v_payment.transaction_reference !~ '^[A-Fa-f0-9]{64}$' THEN
        RAISE EXCEPTION 'Manual TRON verification is required for a valid transaction hash';
      END IF;
      IF v_payment.amount<>v_plan.price OR EXISTS(SELECT 1 FROM public.payments WHERE id<>p_payment_id AND lower(transaction_reference)=lower(v_payment.transaction_reference)) THEN
        RAISE EXCEPTION 'Payment amount is incorrect or transaction hash has already been used';
      END IF;
      v_start:=CASE WHEN v_sub.status='active' AND v_sub.expires_at>v_now THEN coalesce(v_sub.started_at,v_now) ELSE v_now END;
      v_expiry:=CASE WHEN v_sub.status='active' AND v_sub.expires_at>v_now THEN v_sub.expires_at ELSE v_now END + make_interval(days=>v_plan.duration_days);
      UPDATE public.subscriptions SET status='active',started_at=v_start,expires_at=v_expiry,amount=v_plan.price,currency=v_plan.currency,
        billing_interval=v_plan.billing_interval,updated_at=v_now WHERE id=v_sub.id;
      UPDATE public.payments SET status='approved',reviewed_at=v_now,reviewed_by=p_admin_id,activation_applied=true WHERE id=p_payment_id;
      INSERT INTO public.audit_logs(user_id,actor_id,action,resource_type,resource_id,metadata)
        VALUES(v_payment.user_id,p_admin_id,'payment.legacy_approved_subscription_activated','payment',p_payment_id::text,
          jsonb_build_object('txid',v_payment.transaction_reference,'subscription_id',v_sub.id,'expires_at',v_expiry));
      INSERT INTO public.payment_review_notes(payment_id,admin_id,note) VALUES(p_payment_id,p_admin_id,trim(p_notes));
      RETURN jsonb_build_object('ok',true,'status','APPROVED','payment_id',p_payment_id,'subscription_id',v_sub.id,'expires_at',v_expiry);
    END IF;
    UPDATE public.payments SET status='rejected',reviewed_at=v_now,reviewed_by=p_admin_id,rejection_reason=trim(p_notes) WHERE id=p_payment_id;
    UPDATE public.subscriptions SET status='payment_rejected',updated_at=v_now WHERE id=v_sub.id AND status<>'active';
    INSERT INTO public.audit_logs(user_id,actor_id,action,resource_type,resource_id,metadata)
      VALUES(v_payment.user_id,p_admin_id,'payment.legacy_rejected','payment',p_payment_id::text,jsonb_build_object('reason',trim(p_notes)));
    INSERT INTO public.payment_review_notes(payment_id,admin_id,note) VALUES(p_payment_id,p_admin_id,trim(p_notes));
    RETURN jsonb_build_object('ok',true,'status','REJECTED','payment_id',p_payment_id);
  END IF;
  SELECT * INTO v_invoice FROM public.payment_invoices WHERE id=v_payment.invoice_id FOR UPDATE;
  IF NOT FOUND OR v_invoice.status NOT IN ('SUBMITTED','UNDER_REVIEW') THEN RAISE EXCEPTION 'Invoice is already finalized or unavailable'; END IF;
  IF p_decision='under_review' THEN
    UPDATE public.payments SET status='under_review' WHERE id=p_payment_id;
    UPDATE public.payment_invoices SET status='UNDER_REVIEW',updated_at=v_now WHERE id=v_invoice.id;
    INSERT INTO public.audit_logs(user_id,actor_id,action,resource_type,resource_id,metadata)
      VALUES(v_invoice.user_id,p_admin_id,'payment.marked_under_review','payment_invoice',v_invoice.id::text,
        jsonb_build_object('payment_id',p_payment_id,'txid',v_invoice.transaction_hash));
    RETURN jsonb_build_object('ok',true,'status','UNDER_REVIEW','invoice_id',v_invoice.id);
  END IF;
  IF length(trim(coalesce(p_notes,'')))<12 THEN RAISE EXCEPTION 'Verification notes must contain at least 12 characters'; END IF;
  IF p_decision='approve' THEN
    IF p_verified IS DISTINCT FROM true THEN RAISE EXCEPTION 'Confirm manual on-chain verification before approval'; END IF;
    IF lower(v_payment.transaction_reference)<>lower(v_invoice.transaction_hash) OR v_invoice.reported_amount<>v_invoice.expected_amount OR v_invoice.token_contract<>'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t' THEN
      RAISE EXCEPTION 'Submitted TXID or amount does not match invoice';
    END IF;
    IF EXISTS(SELECT 1 FROM public.payments WHERE id<>p_payment_id AND lower(transaction_reference)=lower(v_payment.transaction_reference)) THEN
      RAISE EXCEPTION 'Transaction hash has already been credited';
    END IF;
    SELECT * INTO v_plan FROM public.plans WHERE id=v_invoice.plan_id;
    SELECT * INTO v_sub FROM public.subscriptions WHERE id=v_payment.subscription_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Subscription record not found'; END IF;
    v_start:=CASE WHEN v_sub.status='active' AND v_sub.expires_at>v_now THEN coalesce(v_sub.started_at,v_now) ELSE v_now END;
    v_expiry:=CASE WHEN v_sub.status='active' AND v_sub.expires_at>v_now THEN v_sub.expires_at ELSE v_now END + make_interval(days=>v_invoice.duration_days);
    UPDATE public.subscriptions SET status='active',started_at=v_start,expires_at=v_expiry,amount=v_invoice.expected_amount,
      currency=v_plan.currency,billing_interval=v_plan.billing_interval,plan_id=v_plan.id,updated_at=v_now WHERE id=v_sub.id;
    UPDATE public.payments SET status='approved',reviewed_at=v_now,reviewed_by=p_admin_id,
      activation_applied=true WHERE id=p_payment_id;
    UPDATE public.payment_invoices SET status='APPROVED',reviewed_at=v_now,reviewed_by=p_admin_id,updated_at=v_now WHERE id=v_invoice.id;
    INSERT INTO public.audit_logs(user_id,actor_id,action,resource_type,resource_id,metadata)
      VALUES(v_invoice.user_id,p_admin_id,'payment.approved_subscription_activated','payment_invoice',v_invoice.id::text,
        jsonb_build_object('payment_id',p_payment_id,'txid',v_invoice.transaction_hash,'expected_amount',v_invoice.expected_amount,
          'subscription_id',v_sub.id,'expires_at',v_expiry));
    INSERT INTO public.payment_review_notes(payment_id,admin_id,note) VALUES(p_payment_id,p_admin_id,trim(p_notes));
    RETURN jsonb_build_object('ok',true,'status','APPROVED','payment_id',p_payment_id,'subscription_id',v_sub.id,'expires_at',v_expiry);
  END IF;
  UPDATE public.payments SET status='rejected',reviewed_at=v_now,reviewed_by=p_admin_id,rejection_reason=trim(p_notes) WHERE id=p_payment_id;
  UPDATE public.payment_invoices SET status='REJECTED',reviewed_at=v_now,reviewed_by=p_admin_id,rejection_reason=trim(p_notes),updated_at=v_now WHERE id=v_invoice.id;
  UPDATE public.subscriptions SET status='payment_rejected',updated_at=v_now WHERE id=v_payment.subscription_id AND status<>'active';
  INSERT INTO public.audit_logs(user_id,actor_id,action,resource_type,resource_id,metadata)
    VALUES(v_invoice.user_id,p_admin_id,'payment.rejected','payment_invoice',v_invoice.id::text,
      jsonb_build_object('payment_id',p_payment_id,'txid',v_invoice.transaction_hash,'reason',trim(p_notes)));
  INSERT INTO public.payment_review_notes(payment_id,admin_id,note) VALUES(p_payment_id,p_admin_id,trim(p_notes));
  RETURN jsonb_build_object('ok',true,'status','REJECTED','payment_id',p_payment_id);
END; $$;
