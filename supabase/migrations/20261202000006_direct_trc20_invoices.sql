-- Authenticated direct USDT TRC20 invoices with transactional manual approval.
-- Existing subscription/payment history is retained; legacy rows remain readable.

CREATE TABLE IF NOT EXISTS public.payment_invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_reference text NOT NULL UNIQUE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.plans(id) ON DELETE RESTRICT,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  expected_amount numeric(12,2) NOT NULL CHECK (expected_amount > 0),
  currency text NOT NULL DEFAULT 'USDT' CHECK (currency = 'USDT'),
  network text NOT NULL DEFAULT 'TRON (TRC20)' CHECK (network = 'TRON (TRC20)'),
  receiving_address text NOT NULL CHECK (receiving_address = 'TPP26iUrsJmstHVGh38rHYBipo6drZvj9D'),
  transaction_hash text UNIQUE CHECK (transaction_hash IS NULL OR transaction_hash ~ '^[A-Fa-f0-9]{64}$'),
  reported_amount numeric(20,6) CHECK (reported_amount IS NULL OR reported_amount > 0),
  payment_date timestamptz,
  status text NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (status IN ('PENDING_PAYMENT','SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED','EXPIRED','CANCELLED')),
  expires_at timestamptz NOT NULL,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS invoice_id uuid REFERENCES public.payment_invoices(id) ON DELETE SET NULL;
ALTER TABLE public.payments ALTER COLUMN amount TYPE numeric(20,6);
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_amount_check;
ALTER TABLE public.payments ADD CONSTRAINT payments_amount_check CHECK (amount > 0) NOT VALID;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.payments'::regclass
      AND conname = 'payments_trc20_txid_check'
  ) THEN
    ALTER TABLE public.payments ADD CONSTRAINT payments_trc20_txid_check
      CHECK (invoice_id IS NULL OR transaction_reference ~ '^[A-Fa-f0-9]{64}$') NOT VALID;
  END IF;
END;
$$;
CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_invoice_txid ON public.payments (lower(transaction_reference)) WHERE invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payment_invoices_user_created ON public.payment_invoices(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_invoices_review_queue ON public.payment_invoices(status, submitted_at DESC);

INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
VALUES ('installers','installers',false,104857600,ARRAY['application/octet-stream','application/x-msdownload','application/vnd.microsoft.portable-executable'])
ON CONFLICT (id) DO UPDATE SET public=false;

ALTER TABLE public.payment_invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payment_invoices_select_own_or_admin ON public.payment_invoices;
CREATE POLICY payment_invoices_select_own_or_admin ON public.payment_invoices
  FOR SELECT USING (auth.uid() = user_id OR public.is_admin());
REVOKE ALL ON public.payment_invoices FROM anon, authenticated;
GRANT SELECT ON public.payment_invoices TO authenticated;
GRANT ALL ON public.payment_invoices TO service_role;
CREATE TABLE IF NOT EXISTS public.payment_review_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id uuid NOT NULL REFERENCES public.payments(id) ON DELETE CASCADE,
  admin_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.payment_review_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payment_review_notes_admin_read ON public.payment_review_notes;
CREATE POLICY payment_review_notes_admin_read ON public.payment_review_notes FOR SELECT USING (public.is_admin());
REVOKE ALL ON public.payment_review_notes FROM anon, authenticated;
GRANT SELECT ON public.payment_review_notes TO authenticated;
GRANT ALL ON public.payment_review_notes TO service_role;
-- Clients may no longer insert payment rows directly; authenticated Edge Functions call service-only RPCs.
DROP POLICY IF EXISTS "payments_insert_own_submitted_only" ON public.payments;

CREATE OR REPLACE FUNCTION public.create_payment_invoice(p_user_id uuid, p_reference text)
RETURNS public.payment_invoices LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_plan public.plans%ROWTYPE; v_invoice public.payment_invoices%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=p_user_id) THEN RAISE EXCEPTION 'Account profile not found'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::text, 913));
  UPDATE public.payment_invoices SET status='EXPIRED', updated_at=now()
   WHERE user_id=p_user_id AND status='PENDING_PAYMENT' AND expires_at<=now();
  IF EXISTS (SELECT 1 FROM public.payment_invoices WHERE user_id=p_user_id AND status IN ('PENDING_PAYMENT','SUBMITTED','UNDER_REVIEW')) THEN
    RAISE EXCEPTION 'An open invoice already exists';
  END IF;
  SELECT * INTO v_plan FROM public.plans WHERE slug='institutional-ea-pro-monthly' AND is_active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Subscription plan is unavailable'; END IF;
  INSERT INTO public.payment_invoices(invoice_reference,user_id,plan_id,expected_amount,receiving_address,expires_at)
  VALUES (p_reference,p_user_id,v_plan.id,v_plan.price,'TPP26iUrsJmstHVGh38rHYBipo6drZvj9D',now()+interval '30 minutes')
  RETURNING * INTO v_invoice;
  INSERT INTO public.audit_logs(user_id,actor_id,action,resource_type,resource_id,metadata)
  VALUES(p_user_id,p_user_id,'payment.invoice_created','payment_invoice',v_invoice.id::text,
    jsonb_build_object('reference',v_invoice.invoice_reference,'amount',v_invoice.expected_amount,'network',v_invoice.network));
  RETURN v_invoice;
END; $$;

CREATE OR REPLACE FUNCTION public.submit_payment_invoice(
  p_user_id uuid,p_invoice_id uuid,p_txid text,p_amount numeric,p_paid_at timestamptz,p_confirmed boolean
) RETURNS public.payment_invoices LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_invoice public.payment_invoices%ROWTYPE; v_payment public.payments%ROWTYPE; v_sub public.subscriptions%ROWTYPE;
BEGIN
  IF p_txid !~ '^[A-Fa-f0-9]{64}$' THEN RAISE EXCEPTION 'Transaction hash must be 64 hexadecimal characters'; END IF;
  IF p_amount IS NULL OR p_amount<=0 THEN RAISE EXCEPTION 'Reported amount must be greater than zero'; END IF;
  IF p_paid_at IS NULL OR p_paid_at>now()+interval '1 day' THEN RAISE EXCEPTION 'Invalid payment date'; END IF;
  IF p_confirmed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Network and wallet confirmation is required'; END IF;
  SELECT * INTO v_invoice FROM public.payment_invoices WHERE id=p_invoice_id FOR UPDATE;
  IF NOT FOUND OR v_invoice.user_id<>p_user_id THEN RAISE EXCEPTION 'Invoice not found'; END IF;
  IF v_invoice.status<>'PENDING_PAYMENT' THEN RAISE EXCEPTION 'Invoice is not awaiting payment'; END IF;
  IF v_invoice.expires_at<=now() THEN
    UPDATE public.payment_invoices SET status='EXPIRED',updated_at=now() WHERE id=p_invoice_id;
    RAISE EXCEPTION 'Invoice has expired';
  END IF;
  IF EXISTS (SELECT 1 FROM public.payment_invoices WHERE lower(transaction_hash)=lower(p_txid)) OR
     EXISTS (SELECT 1 FROM public.payments WHERE lower(transaction_reference)=lower(p_txid)) THEN
    RAISE EXCEPTION 'Transaction hash has already been submitted';
  END IF;
  INSERT INTO public.payments(user_id,provider,network,asset,amount,transaction_reference,payment_date,status,invoice_id)
    VALUES(p_user_id,'Binance','TRON (TRC20)','USDT',p_amount,p_txid,p_paid_at,'submitted',p_invoice_id) RETURNING * INTO v_payment;
  SELECT * INTO v_sub FROM public.subscriptions WHERE id=v_payment.subscription_id;
  UPDATE public.payment_invoices SET subscription_id=v_payment.subscription_id,transaction_hash=p_txid,
    reported_amount=p_amount,payment_date=p_paid_at,status='SUBMITTED',submitted_at=now(),updated_at=now()
    WHERE id=p_invoice_id RETURNING * INTO v_invoice;
  INSERT INTO public.audit_logs(user_id,actor_id,action,resource_type,resource_id,metadata)
    VALUES(p_user_id,p_user_id,'payment.submitted','payment_invoice',p_invoice_id::text,
      jsonb_build_object('payment_id',v_payment.id,'txid',p_txid,'reported_amount',p_amount));
  RETURN v_invoice;
END; $$;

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
    IF lower(v_payment.transaction_reference)<>lower(v_invoice.transaction_hash) OR v_invoice.reported_amount<>v_invoice.expected_amount THEN
      RAISE EXCEPTION 'Submitted TXID or amount does not match invoice';
    END IF;
    IF EXISTS(SELECT 1 FROM public.payments WHERE id<>p_payment_id AND lower(transaction_reference)=lower(v_payment.transaction_reference)) THEN
      RAISE EXCEPTION 'Transaction hash has already been credited';
    END IF;
    SELECT * INTO v_plan FROM public.plans WHERE id=v_invoice.plan_id;
    SELECT * INTO v_sub FROM public.subscriptions WHERE id=v_payment.subscription_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Subscription record not found'; END IF;
    v_start:=CASE WHEN v_sub.status='active' AND v_sub.expires_at>v_now THEN coalesce(v_sub.started_at,v_now) ELSE v_now END;
    v_expiry:=CASE WHEN v_sub.status='active' AND v_sub.expires_at>v_now THEN v_sub.expires_at ELSE v_now END + make_interval(days=>v_plan.duration_days);
    UPDATE public.subscriptions SET status='active',started_at=v_start,expires_at=v_expiry,amount=v_plan.price,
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

-- These RPCs are callable only by trusted Edge Functions using the service role.
-- Revoke only after the functions exist; REVOKE against a missing function aborts the migration.
REVOKE ALL ON FUNCTION public.create_payment_invoice(uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_payment_invoice(uuid,uuid,text,numeric,timestamptz,boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.review_payment_invoice(uuid,uuid,text,text,boolean) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_payment_invoice(uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.submit_payment_invoice(uuid,uuid,text,numeric,timestamptz,boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.review_payment_invoice(uuid,uuid,text,text,boolean) TO service_role;
