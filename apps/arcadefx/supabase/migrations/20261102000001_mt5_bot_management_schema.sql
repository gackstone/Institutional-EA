-- =============================================================================
-- Migration: 20261102000001_mt5_bot_management_schema.sql
-- Description: MT5 Bot Management, Subscriptions, Entitlements, Commands,
--              Telemetry, Security & Auditing Schema
-- Target: Supabase PostgreSQL (Idempotent & Safe Rerun Compatible)
-- =============================================================================

BEGIN;

-- Ensure helper function exists for service-role and admin check
CREATE OR REPLACE FUNCTION public.is_service_or_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN (
    current_setting('request.jwt.claim.role', true) = 'service_role'
    OR auth.role() = 'service_role'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 1. Subscription Plans Catalog
CREATE TABLE IF NOT EXISTS public.plans (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  price_monthly_cents INTEGER NOT NULL DEFAULT 0,
  price_annual_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  max_instances INTEGER NOT NULL DEFAULT 1,
  max_accounts INTEGER NOT NULL DEFAULT 1,
  features_json TEXT NOT NULL DEFAULT '{}',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_plans_code ON public.plans(code);
CREATE INDEX IF NOT EXISTS idx_plans_active ON public.plans(is_active);

-- 2. User Subscriptions
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES public.plans(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused')),
  billing_provider TEXT NOT NULL DEFAULT 'manual' CHECK (billing_provider IN ('stripe', 'manual', 'mpesa', 'paystack')),
  provider_customer_id TEXT,
  provider_subscription_id TEXT,
  current_period_start TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  current_period_end TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '30 days'),
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
  canceled_at TIMESTAMPTZ,
  trial_start TIMESTAMPTZ,
  trial_end TIMESTAMPTZ,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_user_status ON public.subscriptions(user_id, status);

-- 3. Computed / Cached Feature Entitlements
CREATE TABLE IF NOT EXISTS public.entitlements (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  subscription_id TEXT REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  max_instances INTEGER NOT NULL DEFAULT 1,
  max_accounts INTEGER NOT NULL DEFAULT 1,
  can_trade INTEGER NOT NULL DEFAULT 0,
  features_json TEXT NOT NULL DEFAULT '{}',
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '30 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_entitlements_user ON public.entitlements(user_id);

-- 4. Bot Instances (MT5-OO1 Runners)
CREATE TABLE IF NOT EXISTS public.bot_instances (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  account_id TEXT REFERENCES public.trading_accounts(id) ON DELETE SET NULL,
  instance_name TEXT NOT NULL,
  device_token_hash TEXT,
  mode TEXT NOT NULL DEFAULT 'DEMO' CHECK (mode IN ('DEMO', 'LIVE', 'PROP')),
  status TEXT NOT NULL DEFAULT 'OFFLINE' CHECK (status IN ('ONLINE', 'OFFLINE', 'STALE')),
  engine_version TEXT NOT NULL DEFAULT '1.0.0',
  symbol_set TEXT NOT NULL DEFAULT '["EURUSD"]',
  last_heartbeat_at TIMESTAMPTZ,
  last_error TEXT,
  uptime_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_bot_instances_user ON public.bot_instances(user_id);
CREATE INDEX IF NOT EXISTS idx_bot_instances_account ON public.bot_instances(account_id);
CREATE INDEX IF NOT EXISTS idx_bot_instances_status ON public.bot_instances(status);

-- 5. Rotating Hashed Device Tokens
CREATE TABLE IF NOT EXISTS public.device_tokens (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  instance_id TEXT REFERENCES public.bot_instances(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  is_revoked INTEGER NOT NULL DEFAULT 0,
  rotated_at TIMESTAMPTZ,
  last_used_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '90 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_device_tokens_hash ON public.device_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_device_tokens_instance ON public.device_tokens(instance_id);

-- 6. Signed Safe Bot Commands (Cloud to Agent)
CREATE TABLE IF NOT EXISTS public.bot_commands (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  instance_id TEXT NOT NULL REFERENCES public.bot_instances(id) ON DELETE CASCADE,
  command_type TEXT NOT NULL CHECK (command_type IN ('start', 'stop', 'pause', 'resume', 'close_all', 'kill_switch', 'update_config')),
  payload_json TEXT NOT NULL DEFAULT '{}',
  signature TEXT NOT NULL,
  nonce TEXT NOT NULL,
  idempotency_key TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'DELIVERED', 'EXECUTED', 'FAILED')),
  executed_at TIMESTAMPTZ,
  result_json TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '5 minutes')
);
CREATE INDEX IF NOT EXISTS idx_bot_commands_instance_status ON public.bot_commands(instance_id, status);

-- 7. Bot Events & Telemetry Stream
CREATE TABLE IF NOT EXISTS public.bot_events (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  instance_id TEXT NOT NULL REFERENCES public.bot_instances(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  dedup_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_bot_events_instance_created ON public.bot_events(instance_id, created_at DESC);

-- 8. Safe Configuration Profiles with Versioning
CREATE TABLE IF NOT EXISTS public.bot_configs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  instance_id TEXT NOT NULL REFERENCES public.bot_instances(id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 1,
  symbols_enabled TEXT NOT NULL DEFAULT '["EURUSD"]',
  session_filters TEXT NOT NULL DEFAULT '{"london": true, "new_york": true, "asian": false}',
  risk_percent NUMERIC(5, 2) NOT NULL DEFAULT 1.00,
  max_trades_per_day INTEGER NOT NULL DEFAULT 5,
  notifications_json TEXT NOT NULL DEFAULT '{"telegram": false, "email": true}',
  is_active INTEGER NOT NULL DEFAULT 1,
  rollback_from_version INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_bot_configs_instance_version UNIQUE(instance_id, version)
);
CREATE INDEX IF NOT EXISTS idx_bot_configs_instance ON public.bot_configs(instance_id);

-- 9. Local Machine Hard Risk Limits Snapshot
CREATE TABLE IF NOT EXISTS public.risk_limits_local_snapshot (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  instance_id TEXT UNIQUE NOT NULL REFERENCES public.bot_instances(id) ON DELETE CASCADE,
  max_risk_pct_ceiling NUMERIC(5, 2) NOT NULL,
  max_lots_ceiling NUMERIC(6, 2) NOT NULL,
  max_drawdown_pct_ceiling NUMERIC(5, 2) NOT NULL,
  live_trading_allowed_locally INTEGER NOT NULL DEFAULT 0,
  snapshot_hash TEXT NOT NULL,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_risk_limits_instance ON public.risk_limits_local_snapshot(instance_id);

-- 10. Terms of Service & Risk Disclosure Versioned Acceptances
CREATE TABLE IF NOT EXISTS public.tos_acceptances (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  tos_version TEXT NOT NULL,
  privacy_version TEXT NOT NULL,
  risk_disclosure_version TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_tos_acceptances_user_version UNIQUE(user_id, tos_version)
);
CREATE INDEX IF NOT EXISTS idx_tos_acceptances_user ON public.tos_acceptances(user_id);

-- 11. Optional TOTP Two-Factor Authentication
CREATE TABLE IF NOT EXISTS public.user_2fa (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT UNIQUE NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  secret_encrypted TEXT NOT NULL,
  is_enabled INTEGER NOT NULL DEFAULT 0,
  backup_codes_hash TEXT NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_user_2fa_user ON public.user_2fa(user_id);

-- =============================================================================
-- Row Level Security (RLS) Configuration
-- =============================================================================

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_commands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_limits_local_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tos_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_2fa ENABLE ROW LEVEL SECURITY;

-- 1. Plans Policies (Readable by authenticated users & service role; writable only by service/admin)
DROP POLICY IF EXISTS "Plans readable by authenticated users" ON public.plans;
DROP POLICY IF EXISTS "Plans writable by service or admin" ON public.plans;

CREATE POLICY "Plans readable by authenticated users" ON public.plans
  FOR SELECT TO authenticated, anon
  USING (is_active = 1 OR is_service_or_admin());

CREATE POLICY "Plans writable by service or admin" ON public.plans
  FOR ALL TO authenticated
  USING (is_service_or_admin())
  WITH CHECK (is_service_or_admin());

-- 2. Subscriptions Policies (Users read own subscriptions; service/admin manages)
DROP POLICY IF EXISTS "Users read own subscriptions" ON public.subscriptions;
DROP POLICY IF EXISTS "Service manages subscriptions" ON public.subscriptions;

CREATE POLICY "Users read own subscriptions" ON public.subscriptions
  FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Service manages subscriptions" ON public.subscriptions
  FOR ALL TO authenticated
  USING (is_service_or_admin())
  WITH CHECK (is_service_or_admin());

-- 3. Entitlements Policies (Users read own entitlements; service/admin manages)
DROP POLICY IF EXISTS "Users read own entitlements" ON public.entitlements;
DROP POLICY IF EXISTS "Service manages entitlements" ON public.entitlements;

CREATE POLICY "Users read own entitlements" ON public.entitlements
  FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Service manages entitlements" ON public.entitlements
  FOR ALL TO authenticated
  USING (is_service_or_admin())
  WITH CHECK (is_service_or_admin());

-- 4. Bot Instances Policies (Users manage own instances)
DROP POLICY IF EXISTS "Users CRUD own bot instances" ON public.bot_instances;
DROP POLICY IF EXISTS "Users read own bot instances" ON public.bot_instances;
DROP POLICY IF EXISTS "Users insert own bot instances" ON public.bot_instances;
DROP POLICY IF EXISTS "Users update own bot instances" ON public.bot_instances;
DROP POLICY IF EXISTS "Users delete own bot instances" ON public.bot_instances;

CREATE POLICY "Users read own bot instances" ON public.bot_instances
  FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users insert own bot instances" ON public.bot_instances
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users update own bot instances" ON public.bot_instances
  FOR UPDATE TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin())
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users delete own bot instances" ON public.bot_instances
  FOR DELETE TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

-- 5. Device Tokens Policies (Users manage own device tokens; securely scoped)
DROP POLICY IF EXISTS "Users CRUD own device tokens" ON public.device_tokens;
DROP POLICY IF EXISTS "Users read own device tokens" ON public.device_tokens;
DROP POLICY IF EXISTS "Users insert own device tokens" ON public.device_tokens;
DROP POLICY IF EXISTS "Users update own device tokens" ON public.device_tokens;
DROP POLICY IF EXISTS "Users delete own device tokens" ON public.device_tokens;

CREATE POLICY "Users read own device tokens" ON public.device_tokens
  FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users insert own device tokens" ON public.device_tokens
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users update own device tokens" ON public.device_tokens
  FOR UPDATE TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin())
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users delete own device tokens" ON public.device_tokens
  FOR DELETE TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

-- 6. Bot Commands Policies (Users manage commands for own instances)
DROP POLICY IF EXISTS "Users CRUD own bot commands" ON public.bot_commands;
DROP POLICY IF EXISTS "Users read own bot commands" ON public.bot_commands;
DROP POLICY IF EXISTS "Users insert own bot commands" ON public.bot_commands;
DROP POLICY IF EXISTS "Users update own bot commands" ON public.bot_commands;
DROP POLICY IF EXISTS "Users delete own bot commands" ON public.bot_commands;

CREATE POLICY "Users read own bot commands" ON public.bot_commands
  FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users insert own bot commands" ON public.bot_commands
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users update own bot commands" ON public.bot_commands
  FOR UPDATE TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin())
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users delete own bot commands" ON public.bot_commands
  FOR DELETE TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

-- 7. Bot Events Policies (Users read own events; users & service insert telemetry)
DROP POLICY IF EXISTS "Users read own bot events" ON public.bot_events;
DROP POLICY IF EXISTS "Users insert own bot events" ON public.bot_events;
DROP POLICY IF EXISTS "Service manages bot events" ON public.bot_events;

CREATE POLICY "Users read own bot events" ON public.bot_events
  FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users insert own bot events" ON public.bot_events
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Service manages bot events" ON public.bot_events
  FOR ALL TO authenticated
  USING (is_service_or_admin())
  WITH CHECK (is_service_or_admin());

-- 8. Bot Configs Policies (Users manage own configurations)
DROP POLICY IF EXISTS "Users CRUD own bot configs" ON public.bot_configs;
DROP POLICY IF EXISTS "Users read own bot configs" ON public.bot_configs;
DROP POLICY IF EXISTS "Users insert own bot configs" ON public.bot_configs;
DROP POLICY IF EXISTS "Users update own bot configs" ON public.bot_configs;
DROP POLICY IF EXISTS "Users delete own bot configs" ON public.bot_configs;

CREATE POLICY "Users read own bot configs" ON public.bot_configs
  FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users insert own bot configs" ON public.bot_configs
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users update own bot configs" ON public.bot_configs
  FOR UPDATE TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin())
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users delete own bot configs" ON public.bot_configs
  FOR DELETE TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

-- 9. Risk Limits Local Snapshot Policies (Users read own snapshot; insert/update authorized)
DROP POLICY IF EXISTS "Users read own risk snapshots" ON public.risk_limits_local_snapshot;
DROP POLICY IF EXISTS "Users insert own risk snapshots" ON public.risk_limits_local_snapshot;
DROP POLICY IF EXISTS "Users update own risk snapshots" ON public.risk_limits_local_snapshot;

CREATE POLICY "Users read own risk snapshots" ON public.risk_limits_local_snapshot
  FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users insert own risk snapshots" ON public.risk_limits_local_snapshot
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users update own risk snapshots" ON public.risk_limits_local_snapshot
  FOR UPDATE TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin())
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

-- 10. TOS Acceptances Policies (Users read and record own acceptances)
DROP POLICY IF EXISTS "Users read own tos acceptances" ON public.tos_acceptances;
DROP POLICY IF EXISTS "Users insert own tos acceptances" ON public.tos_acceptances;

CREATE POLICY "Users read own tos acceptances" ON public.tos_acceptances
  FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users insert own tos acceptances" ON public.tos_acceptances
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

-- 11. User 2FA Policies (Strictly user-isolated; sensitive 2FA never exposed)
DROP POLICY IF EXISTS "Users manage own 2fa" ON public.user_2fa;
DROP POLICY IF EXISTS "Users read own 2fa" ON public.user_2fa;
DROP POLICY IF EXISTS "Users insert own 2fa" ON public.user_2fa;
DROP POLICY IF EXISTS "Users update own 2fa" ON public.user_2fa;
DROP POLICY IF EXISTS "Users delete own 2fa" ON public.user_2fa;

CREATE POLICY "Users read own 2fa" ON public.user_2fa
  FOR SELECT TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users insert own 2fa" ON public.user_2fa
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users update own 2fa" ON public.user_2fa
  FOR UPDATE TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin())
  WITH CHECK (auth.uid()::text = user_id OR is_service_or_admin());

CREATE POLICY "Users delete own 2fa" ON public.user_2fa
  FOR DELETE TO authenticated
  USING (auth.uid()::text = user_id OR is_service_or_admin());

COMMIT;
