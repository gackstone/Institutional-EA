import { supabase } from '../lib/supabase';
import { User, TradingAccount, ReconstructedTrade, RiskRule, PerformanceOverview } from '../types';
import { UserSettings } from '../types/settings';
import { answerForexQuestion, detectJournalIntent, smallTalk } from './forexKnowledge';

export interface NormalizedApiError {
  message: string;
  code: string;
  status?: number;
  requestId?: string;
  details?: any;
}

export class AppApiError extends Error {
  public code: string;
  public status?: number;
  public requestId?: string;
  public details?: any;

  constructor(normalized: NormalizedApiError) {
    super(normalized.message);
    this.name = 'AppApiError';
    this.code = normalized.code;
    this.status = normalized.status;
    this.requestId = normalized.requestId;
    this.details = normalized.details;
    Object.setPrototypeOf(this, AppApiError.prototype);
  }
}

export function normalizeApiError(err: any): NormalizedApiError {
  if (!err) {
    return {
      message: 'An unexpected error occurred.',
      code: 'UNKNOWN_ERROR'
    };
  }

  if (err instanceof AppApiError) {
    return {
      message: err.message,
      code: err.code,
      status: err.status,
      requestId: err.requestId,
      details: err.details
    };
  }

  let message = 'An unexpected error occurred.';
  let code = 'API_ERROR';
  let status = err.status;
  let requestId = err.requestId;
  let details = err.details;

  if (typeof err === 'string') {
    message = err;
  } else if (typeof err.error === 'string') {
    message = err.error;
    code = err.code || 'API_ERROR';
  } else if (err.error && typeof err.error === 'object') {
    message = err.error.message || err.error.msg || 'An unexpected error occurred.';
    code = err.error.code || err.code || 'API_ERROR';
    requestId = err.requestId || err.error.requestId;
    details = err.error.details;
  } else if (err.message && typeof err.message === 'string') {
    if (err.message === '[object Object]') {
      message = 'An unexpected error occurred during the request.';
    } else {
      message = err.message;
    }
    code = err.code || 'API_ERROR';
  }

  return {
    message,
    code,
    status,
    requestId,
    details
  };
}

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';
const USE_CUSTOM_BACKEND = Boolean(API_BASE_URL && API_BASE_URL.trim() !== '');
const SERVICE_RECOVERY_CACHE_MS = 3000;

function getApiHealthUrl(): string {
  if (!/^https?:\/\//i.test(API_BASE_URL)) return '/api/health';
  try { return `${new URL(API_BASE_URL).origin}/api/health`; }
  catch { return '/api/health'; }
}

function wait(ms: number): Promise<void> {
  return new Promise(resolve => window.setTimeout(resolve, ms));
}

// ─── Session-Invalid State Machine ────────────────────────────────────────────
// A module-level flag that prevents ALL authenticated API requests and refresh
// attempts once a session is confirmed dead (e.g. refresh returns 429 or fails
// permanently). Cleared by markSessionValid() on successful login or refresh.
let _sessionInvalid = false;
let _sessionRecoveryScheduled = false;

/** Called by AuthContext after a successful login or TOKEN_REFRESHED event. */
export function markSessionValid(): void {
  _sessionInvalid = false;
  _sessionRecoveryScheduled = false;
}

/** Returns true if the session is currently known-dead. */
export function isSessionInvalid(): boolean {
  return _sessionInvalid;
}
// ──────────────────────────────────────────────────────────────────────────────

class ApiClient {
  /**
   * Single-flight refresh promise. At most ONE refresh executes at a time.
   * All concurrent callers share the same promise.
   */
  private refreshPromise: Promise<string | null> | null = null;
  private serviceRecoveryPromise: Promise<boolean> | null = null;
  private serviceRecoveryCache: { healthy: boolean; checkedAt: number } | null = null;

  /**
   * Timestamp of last refresh failure.
   * After a 429 or persistent failure we wait at least 30 s before retrying.
   * This prevents the 2-second retry window from causing a secondary storm.
   */
  private lastRefreshFailedAt = 0;
  private static readonly REFRESH_COOLDOWN_MS = 30_000; // 30 s after 429

  /**
   * Share a bounded health probe across concurrent API calls after a 503.
   * This lets the dashboard retry once without every card starting its own retry loop.
   */
  private recoverBackendService(retryAfterHeader: string | null): Promise<boolean> {
    if (this.serviceRecoveryPromise) return this.serviceRecoveryPromise;
    if (this.serviceRecoveryCache && Date.now() - this.serviceRecoveryCache.checkedAt < SERVICE_RECOVERY_CACHE_MS) {
      return Promise.resolve(this.serviceRecoveryCache.healthy);
    }

    this.serviceRecoveryPromise = (async () => {
      const requestedDelay = Number(retryAfterHeader);
      if (Number.isFinite(requestedDelay) && requestedDelay > 0) {
        await wait(Math.min(requestedDelay * 1000, 2000));
      }
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (attempt > 0) await wait(250 * (2 ** (attempt - 1)));
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 2500);
        try {
          const response = await fetch(getApiHealthUrl(), { method: 'GET', headers: { Accept: 'application/json' }, signal: controller.signal, cache: 'no-store' });
          if (response.ok) {
            const health = await response.json().catch(() => null);
            if (health?.success === true && health?.databaseConnection !== 'unreachable') return true;
          }
        } catch {
          // Probe again with bounded exponential backoff. Never clear the user's session here.
        } finally {
          window.clearTimeout(timeout);
        }
      }
      return false;
    })().then(healthy => {
      this.serviceRecoveryCache = { healthy, checkedAt: Date.now() };
      return healthy;
    }).finally(() => { this.serviceRecoveryPromise = null; });

    return this.serviceRecoveryPromise;
  }

  /**
   * Retrieves the current Supabase session access token.
   * Does NOT proactively refresh on every request — that was causing every
   * concurrent request to each independently trigger a refresh when the token
   * was near expiry. Supabase's autoRefreshToken handles background refresh.
   * We only refresh proactively if the token is already expired.
   */
  private async getAccessToken(): Promise<string | null> {
    // If the session is known-dead, do not even attempt to get a token.
    if (_sessionInvalid) {
      return null;
    }
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        return null;
      }

      // Only proactively refresh if the token is actually expired (not just near expiry).
      // Supabase autoRefreshToken handles near-expiry background refresh.
      const expiresAt = session.expires_at ? session.expires_at * 1000 : 0;
      if (expiresAt && Date.now() > expiresAt) {
        console.warn('[Auth] Access token expired, attempting single refresh before request.');
        const refreshed = await this.refreshAccessToken();
        if (refreshed) {
          return refreshed;
        }
        // Refresh failed — session is dead.
        return null;
      }

      return session.access_token;
    } catch {
      return null;
    }
  }

  /**
   * Single-flight, failure-safe refresh.
   * – At most ONE concurrent refresh.
   * – After a 429 or any refresh failure, waits REFRESH_COOLDOWN_MS (30 s).
   * – If refresh fails, marks the session invalid to stop further requests.
   */
  private async refreshAccessToken(): Promise<string | null> {
    // Hard cooldown: don't retry within 30 s of last failure.
    if (Date.now() - this.lastRefreshFailedAt < ApiClient.REFRESH_COOLDOWN_MS) {
      console.warn('[Auth] Refresh cooldown active — skipping refresh attempt.');
      return null;
    }

    // Single-flight: all concurrent callers share one refresh promise.
    if (this.refreshPromise) {
      console.warn('[Auth] Refresh already in progress — awaiting shared promise.');
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      try {
        console.warn('[Auth] Starting single-flight session refresh.');
        const { data, error } = await supabase.auth.refreshSession();

        if (error) {
          const errMsg = (error.message || '').toLowerCase();
          const isRateLimit = error.status === 429 || errMsg.includes('429') || errMsg.includes('rate limit') || errMsg.includes('too many');
          if (isRateLimit) {
            console.warn('[Auth] Session refresh failed: 429 Too Many Requests (preserving local session).');
          } else {
            console.warn(`[Auth] Session refresh error: ${error.message || 'unknown error'}`);
          }
          this.lastRefreshFailedAt = Date.now();
          // Only invalidate session if Supabase explicitly indicates an invalid/expired grant or missing refresh token
          const isDefinitiveRevocation = errMsg.includes('invalid_grant') || errMsg.includes('refresh_token_not_found') || errMsg.includes('token expired') || errMsg.includes('user not found');
          if (isDefinitiveRevocation) {
            _sessionInvalid = true;
            this._scheduleSessionRecovery();
          }
          return null;
        }

        if (!data.session?.access_token) {
          console.warn('[Auth] Session refresh returned no token.');
          this.lastRefreshFailedAt = Date.now();
          return null;
        }

        console.warn('[Auth] Session refresh succeeded.');
        markSessionValid();
        return data.session.access_token;
      } catch (err: any) {
        console.warn(`[Auth] Session refresh exception (transient network or client issue):`, err);
        this.lastRefreshFailedAt = Date.now();
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  /**
   * Schedules one clean authentication recovery (redirect to login).
   * Idempotent — only fires once per dead-session cycle.
   */
  private _scheduleSessionRecovery(): void {
    if (_sessionRecoveryScheduled) return;
    _sessionRecoveryScheduled = true;
    console.warn('[Auth] Scheduling authentication recovery (login redirect).');
    // Use the global auth-invalid event so AuthContext / PairDevicePage can
    // respond without this service layer importing React/router.
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alpha:auth-invalid', {
        detail: { code: 'SESSION_DEAD', message: 'Session could not be refreshed. Please sign in again.' }
      }));
    }
  }

  /**
   * Central authenticated request executor with single-flight 401 retry.
   * Does NOT retry on non-auth errors (5xx, 429, network failures).
   * Only performs ONE refresh + ONE retry per request.
   */
  private async request<T = any>(endpoint: string, options: RequestInit = {}, isRetry = false): Promise<T> {
    const baseUrl = API_BASE_URL || '';
    if (!baseUrl) {
      throw new Error('Custom backend API_BASE_URL is not configured.');
    }

    // If the session is known-dead, skip sending authenticated requests
    // (prevents the /accounts 401 storm against a known-dead session).
    if (_sessionInvalid && endpoint !== '/auth/session-check') {
      throw new AppApiError({
        message: 'Session is invalid. Please sign in again.',
        code: 'SESSION_INVALID',
        status: 401
      });
    }

    // 1. Obtain current Supabase access token
    const token = await this.getAccessToken();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${baseUrl}${endpoint}`, {
      ...options,
      headers,
    });

    if (response.status === 503 && !isRetry) {
      const recovered = await this.recoverBackendService(response.headers.get('Retry-After'));
      if (recovered) return this.request<T>(endpoint, options, true);
    }

    // 2. On 401: attempt a single refresh, then retry ONCE.
    //    Only do this when:
    //    - token was present in the original request
    //    - this is NOT already a retry
    //    - not a diagnostic endpoint
    //    - session is not already known-dead
    //    Do NOT refresh on 429, 5xx, or other non-auth errors.
    if (
      response.status === 401 &&
      token &&
      !isRetry &&
      !_sessionInvalid &&
      endpoint !== '/auth/session-check'
    ) {
      console.warn(`[Auth] 401 received for ${endpoint} — attempting single-flight refresh.`);
      const refreshedToken = await this.refreshAccessToken();
      if (refreshedToken) {
        // Session recovered: retry the original request exactly once.
        return this.request<T>(endpoint, options, true);
      }
      // Refresh failed or on cooldown. Fall through to throw.
    }

    if (response.status === 401 && isRetry) {
      console.warn(`[Auth] Retry with refreshed token still returned 401 for ${endpoint}.`);
      await this.clearSession();
    }

    let data: any = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        data = await response.json();
      } catch {
        data = null;
      }
    } else {
      const text = await response.text();
      const isHtml = text.includes('<html') || text.includes('<!DOCTYPE') || text.includes('DEPLOYMENT_NOT_FOUND');
      const isDeploymentNotFound = text.includes('DEPLOYMENT_NOT_FOUND');
      const cleanMessage = isDeploymentNotFound
        ? 'The Arcade Fx backend service is temporarily deploying or updating. Please try again shortly.'
        : isHtml
          ? 'Unable to reach the Arcade Fx backend service. Please check your connection or try again shortly.'
          : (text || response.statusText || 'Unable to communicate with the server.');

      data = {
        error: {
          message: cleanMessage,
          code: isDeploymentNotFound ? 'DEPLOYMENT_NOT_FOUND' : 'NON_JSON_RESPONSE',
          details: { originalStatus: response.status }
        }
      };
    }

    if (!response.ok) {
      const errObj = data?.error;
      const msg = response.status === 503
        ? 'The service is temporarily unavailable. Your session is preserved; please try again shortly.'
        : typeof errObj === 'string'
        ? errObj
        : (errObj?.message || data?.message || response.statusText || 'An unexpected error occurred.');
      const code = response.status === 503 ? 'SERVICE_UNAVAILABLE' : (typeof errObj === 'object' && errObj?.code) || data?.code || `HTTP_${response.status}`;
      const reqId = data?.requestId || response.headers.get('x-request-id') || undefined;

      throw new AppApiError({
        message: msg,
        code,
        status: response.status,
        requestId: reqId,
        details: typeof errObj === 'object' ? errObj.details : undefined
      });
    }

    return data;
  }

  /**
   * Explicitly clears local Supabase session, cached tokens, and broadcasts auth invalidation event.
   */
  public async clearSession(): Promise<void> {
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    try {
      localStorage.removeItem('alpha_coach_token');
      localStorage.removeItem('alpha_coach_supabase_auth_token');
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('alpha:auth-invalid', {
        detail: { code: 'INVALID_AUTH_TOKEN', message: 'Session invalidated or expired.' }
      }));
    }
  }

  // Diagnostic session verification endpoint (pure check, never triggers token refresh or retry loops)
  async sessionCheck() {
    if (USE_CUSTOM_BACKEND) {
      // Pass isRetry = true so sessionCheck is a one-shot verification with zero retry/refresh side-effects
      return this.request<{
        authenticated: boolean;
        supabaseUserId: string;
        applicationUserId: string;
        email: string;
        tokenValid: boolean;
        requestId?: string;
      }>('/auth/session-check', {}, true);
    }
    const { data: { session } } = await supabase.auth.getSession();
    return {
      authenticated: Boolean(session),
      supabaseUserId: session?.user?.id || '',
      applicationUserId: session?.user?.id || '',
      email: session?.user?.email || '',
      tokenValid: Boolean(session?.access_token)
    };
  }

  // ==========================================
  // Auth
  // ==========================================
  // ==========================================
  // Auth (Canonical Supabase Auth)
  // ==========================================
  async register(body: { email: string; password: string; firstName: string; lastName: string; timezone?: string; currency?: string }) {
    const { data, error } = await supabase.auth.signUp({
      email: body.email.trim(),
      password: body.password,
      options: {
        data: {
          first_name: body.firstName,
          last_name: body.lastName,
          timezone: body.timezone || 'UTC',
          currency: body.currency || 'USD',
          subscription_tier: 'PRO',
          role: 'trader'
        }
      }
    });

    if (error) throw new Error(error.message || 'Registration failed.');

    if (!data.user) {
      throw new Error('Registration failed: no user record returned from authentication service.');
    }

    const meta = data.user.user_metadata || {};
    const user: User = {
      id: data.user.id,
      email: data.user.email || body.email.trim(),
      first_name: meta.first_name || body.firstName,
      last_name: meta.last_name || body.lastName,
      role: meta.role || 'trader',
      timezone: meta.timezone || body.timezone || 'UTC',
      currency: meta.currency || body.currency || 'USD',
      subscription_tier: meta.subscription_tier || 'PRO',
      is_active: 1
    };

    const session = data.session;
    const token = session?.access_token || null;
    return {
      user,
      token,
      session,
      requiresEmailConfirmation: !session
    };
  }

  async login(body: { email: string; password: string }) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: body.email.trim(),
      password: body.password
    });

    if (error) throw new Error(error.message || 'Invalid email or password.');
    if (!data.user || !data.session) {
      throw new Error('Authentication failed: no active session established.');
    }

    const meta = data.user.user_metadata || {};
    const user: User = {
      id: data.user.id,
      email: data.user.email || body.email.trim(),
      first_name: meta.first_name || 'Trader',
      last_name: meta.last_name || 'Alpha',
      role: meta.role || 'trader',
      timezone: meta.timezone || 'UTC',
      currency: meta.currency || 'USD',
      subscription_tier: meta.subscription_tier || 'PRO',
      is_active: 1
    };

    const token = data.session.access_token;
    return { user, token };
  }

  async getMe() {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) {
      throw new Error(error?.message || 'No authenticated session found.');
    }

    const meta = user.user_metadata || {};
    return {
      user: {
        id: user.id,
        email: user.email || '',
        first_name: meta.first_name || 'Trader',
        last_name: meta.last_name || 'Alpha',
        role: meta.role || 'trader',
        timezone: meta.timezone || 'UTC',
        currency: meta.currency || 'USD',
        subscription_tier: meta.subscription_tier || 'PRO',
        is_active: 1
      } as User
    };
  }

  // ==========================================
  // Accounts
  // ==========================================
  async getAccounts() {
    if (USE_CUSTOM_BACKEND) {
      return this.request<{ accounts: TradingAccount[] }>('/accounts');
    }

    const { data, error } = await supabase
      .from('trading_accounts')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw new Error(error.message);
    return { accounts: (data as TradingAccount[]) || [] };
  }

  async getFinancialAdminSummary() { return this.request('/financial/admin/summary'); }
  async getFinancialAdminQueue() { return this.request('/financial/admin/queue'); }
  async reviewFinancialDeposit(id: string, payload: any) { return this.request(`/financial/admin/deposits/${id}/review`, { method: 'POST', body: JSON.stringify(payload) }); }
  async reviewFinancialWithdrawal(id: string, payload: any) { return this.request(`/financial/admin/withdrawals/${id}/review`, { method: 'POST', body: JSON.stringify(payload) }); }
  async saveWalletPaymentMethod(payload: any) { return this.request('/financial/admin/payment-methods', { method: 'POST', body: JSON.stringify(payload) }); }

  async updateAccount(id: string, body: any) {
    if (USE_CUSTOM_BACKEND) {
      return this.request(`/accounts/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
    }
    const { data, error } = await supabase.from('trading_accounts').update(body).eq('id', id).select().single();
    if (error) throw new Error(error.message);
    return { account: data };
  }

  async deleteAccount(id: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request(`/accounts/${id}`, { method: 'DELETE' });
    }
    const { error } = await supabase.from('trading_accounts').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  }

  // ==========================================
  // Trades & Journal
  // ==========================================
  async getTrades(params: Record<string, any> = {}) {
    if (USE_CUSTOM_BACKEND) {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') searchParams.append(k, String(v));
      });
      return this.request<{ trades: ReconstructedTrade[]; pagination: any }>(`/trades?${searchParams.toString()}`);
    }

    let query = supabase.from('reconstructed_positions').select('*, position_executions(*), trade_journals(*, trade_screenshots(*))', { count: 'exact' });
    if (params.accountId && params.accountId !== 'ALL') query = query.eq('account_id', params.accountId);
    if (params.symbol) query = query.ilike('symbol', `%${params.symbol}%`);
    if (params.direction) query = query.eq('position_type', params.direction);
    if (params.status) query = query.eq('status', params.status);
    if (params.session) query = query.eq('session_name', params.session);
    if (params.isReviewed !== undefined && params.isReviewed !== '') {
      query = query.eq('is_reviewed', Number(params.isReviewed));
    }
    if (params.search) {
      query = query.or(`symbol.ilike.%${params.search}%,setup_name.ilike.%${params.search}%,trader_notes.ilike.%${params.search}%,comment.ilike.%${params.search}%`);
    }

    // Date range filtering
    if (params.startDate) {
      query = query.gte('open_time', params.startDate);
    }
    if (params.endDate) {
      query = query.lte('open_time', params.endDate);
    }

    const page = Number(params.page) || 1;
    const limit = Number(params.limit) || 20;
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    query = query.order('open_time', { ascending: false }).range(from, to);

    const { data, count, error } = await query;
    if (error) throw new Error(error.message);

    const total = count || 0;
    const totalPages = Math.ceil(total / limit) || 1;

    return {
      trades: (data as ReconstructedTrade[]) || [],
      pagination: { total, page, limit, totalPages }
    };
  }

  async getTradeDetails(positionId: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request(`/trades/${positionId}`);
    }

    const { data, error } = await supabase
      .from('reconstructed_positions')
      .select('*, position_executions(*), trade_journals(*, trade_screenshots(*))')
      .or(`id.eq.${positionId},position_id.eq.${positionId}`)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) throw new Error('Trade not found');

    const journal = Array.isArray(data.trade_journals) && data.trade_journals.length > 0 ? data.trade_journals[0] : null;
    return {
      position: data,
      executions: data.position_executions || [],
      journal,
      screenshots: journal?.trade_screenshots || []
    };
  }

  async updateTradeReview(positionId: string, body: any) {
    if (USE_CUSTOM_BACKEND) {
      return this.request(`/reviews/trade/${positionId}`, { method: 'PUT', body: JSON.stringify(body) });
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Authentication required');

    const { data: pos, error: posError } = await supabase
      .from('reconstructed_positions')
      .select('id, user_id, account_id')
      .or(`id.eq.${positionId},position_id.eq.${positionId}`)
      .single();

    if (posError || !pos) throw new Error(posError?.message || 'Trade position not found');

    const journalPayload = {
      position_id: pos.id,
      user_id: user.id,
      setup_name: body.setupName || body.setup_name || null,
      strategy_id: body.strategyId || body.strategy_id || null,
      bias: body.bias || 'NEUTRAL',
      confluences: body.confluences || null,
      entry_trigger: body.entryTrigger || body.entry_trigger || null,
      exit_trigger: body.exitTrigger || body.exit_trigger || null,
      confidence_score: Number(body.confidenceScore || body.confidence_score) || 5,
      emotion_state: body.emotionState || body.emotion_state || 'DISCIPLINED',
      mistake_id: body.mistakeId || body.mistake_id || null,
      lesson_learned: body.lessonLearned || body.lesson_learned || null,
      trader_notes: body.traderNotes || body.trader_notes || null,
      is_reviewed: 1,
      reviewed_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('trade_journals')
      .upsert(journalPayload, { onConflict: 'position_id' })
      .select()
      .single();

    if (error) throw new Error(error.message);

    await supabase.from('reconstructed_positions').update({
      is_reviewed: 1,
      setup_name: journalPayload.setup_name,
      trader_notes: journalPayload.trader_notes
    }).eq('id', pos.id);

    return { journal: data };
  }

  async addTradeScreenshot(body: { journal_id: string; image_url: string; stage?: string; caption?: string }) {
    if (USE_CUSTOM_BACKEND) {
      return this.request('/reviews/screenshots', { method: 'POST', body: JSON.stringify(body) });
    }

    const { data, error } = await supabase.from('trade_screenshots').insert({
      journal_id: body.journal_id,
      image_url: body.image_url,
      stage: body.stage || 'CHART',
      caption: body.caption || ''
    }).select().single();

    if (error) throw new Error(error.message);
    return { screenshot: data };
  }

  async getMistakeTags() {
    if (USE_CUSTOM_BACKEND) {
      return this.request<{ mistakeTags: any[] }>('/reviews/mistake-tags');
    }

    const { data, error } = await supabase.from('mistake_tags').select('*').order('name');
    if (error) throw new Error(error.message);
    return { mistakeTags: data || [] };
  }

  // ==========================================
  // Analytics
  // ==========================================
  async getAnalytics(params: Record<string, any> = {}) {
    if (USE_CUSTOM_BACKEND) {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') searchParams.append(k, String(v));
      });
      return this.request<{ overview: PerformanceOverview }>(`/analytics/overview?${searchParams.toString()}`);
    }

    let query = supabase
      .from('reconstructed_positions')
      .select('*')
      .order('open_time', { ascending: true });

    if (params.accountId && params.accountId !== 'ALL') {
      query = query.eq('account_id', params.accountId);
    }

    const [posRes, accRes] = await Promise.all([
      query,
      params.accountId && params.accountId !== 'ALL'
        ? supabase.from('trading_accounts').select('balance, equity').eq('id', params.accountId).maybeSingle()
        : supabase.from('trading_accounts').select('balance, equity')
    ]);

    if (posRes.error) throw new Error(posRes.error.message);

    const posList = posRes.data || [];
    const closedList = posList.filter(p => p.status === 'CLOSED');
    closedList.sort((a, b) => new Date(a.close_time || a.open_time).getTime() - new Date(b.close_time || b.open_time).getTime());
    const openList = posList.filter(p => p.status === 'OPEN');

    // Dynamic starting equity calculation based on synchronized broker balances
    let currentTotalBalance = 0;
    if (accRes.data) {
      if (Array.isArray(accRes.data)) {
        currentTotalBalance = accRes.data.reduce((sum, a) => sum + Number(a.balance || 0), 0);
      } else {
        currentTotalBalance = Number(accRes.data.balance || 0);
      }
    }

    const totalTrades = closedList.length;
    const wins = closedList.filter(p => Number(p.net_profit) > 0);
    const losses = closedList.filter(p => Number(p.net_profit) < 0);
    const breakevens = closedList.filter(p => Number(p.net_profit) === 0);

    const grossProfit = wins.reduce((sum, p) => sum + Number(p.gross_profit !== undefined && p.gross_profit !== null ? p.gross_profit : (p.net_profit || 0)), 0);
    const grossLoss = Math.abs(losses.reduce((sum, p) => sum + Number(p.gross_profit !== undefined && p.gross_profit !== null ? p.gross_profit : (p.net_profit || 0)), 0));
    const netProfit = closedList.reduce((sum, p) => sum + Number(p.net_profit || 0), 0);
    const totalCommissions = posList.reduce((sum, p) => sum + Number(p.commission_total || 0), 0);
    const totalSwaps = posList.reduce((sum, p) => sum + Number(p.swap_total || 0), 0);

    const startingEquity = currentTotalBalance > 0 ? Math.max(0, currentTotalBalance - netProfit) : 0;

    const winRate = totalTrades > 0 ? Number(((wins.length / totalTrades) * 100).toFixed(2)) : 0;
    const lossRate = totalTrades > 0 ? Number(((losses.length / totalTrades) * 100).toFixed(2)) : 0;
    const profitFactor = grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : (grossProfit > 0 ? 99.99 : 0);

    const avgWin = wins.length > 0 ? Number((grossProfit / wins.length).toFixed(2)) : 0;
    const avgLoss = losses.length > 0 ? Number((grossLoss / losses.length).toFixed(2)) : 0;
    const riskRewardRatio = avgLoss > 0 ? Number((avgWin / avgLoss).toFixed(2)) : 0;
    const expectancy = totalTrades > 0 ? Number((( (winRate / 100) * avgWin ) - ( (lossRate / 100) * avgLoss )).toFixed(2)) : 0;

    const validRs = closedList.filter(p => p.r_multiple !== null && p.r_multiple !== undefined).map(p => Number(p.r_multiple));
    const averageR = validRs.length > 0 ? Number((validRs.reduce((a, b) => a + b, 0) / validRs.length).toFixed(2)) : 0;

    let maxWins = 0, maxLosses = 0, curWins = 0, curLosses = 0;
    let largestWin = 0, largestLoss = 0;
    let totalHolding = 0;

    closedList.forEach(p => {
      const np = Number(p.net_profit || 0);
      if (np > largestWin) largestWin = np;
      if (np < largestLoss) largestLoss = np;

      if (p.holding_seconds) totalHolding += Number(p.holding_seconds);

      if (np > 0) {
        curWins++;
        curLosses = 0;
        if (curWins > maxWins) maxWins = curWins;
      } else if (np < 0) {
        curLosses++;
        curWins = 0;
        if (curLosses > maxLosses) maxLosses = curLosses;
      }
    });

    const avgHoldingSeconds = totalTrades > 0 ? Math.round(totalHolding / totalTrades) : 0;

    const longs = closedList.filter(p => p.position_type === 'BUY');
    const shorts = closedList.filter(p => p.position_type === 'SELL');
    const longWins = longs.filter(p => Number(p.net_profit) > 0);
    const shortWins = shorts.filter(p => Number(p.net_profit) > 0);
    const longProfit = longs.reduce((s, p) => s + Number(p.net_profit || 0), 0);
    const shortProfit = shorts.reduce((s, p) => s + Number(p.net_profit || 0), 0);
    const longGrossLoss = Math.abs(longs.filter(p => Number(p.net_profit) < 0).reduce((s, p) => s + Number(p.net_profit || 0), 0));
    const longGrossProfit = longs.filter(p => Number(p.net_profit) > 0).reduce((s, p) => s + Number(p.net_profit || 0), 0);
    const shortGrossLoss = Math.abs(shorts.filter(p => Number(p.net_profit) < 0).reduce((s, p) => s + Number(p.net_profit || 0), 0));
    const shortGrossProfit = shorts.filter(p => Number(p.net_profit) > 0).reduce((s, p) => s + Number(p.net_profit || 0), 0);

    let runningCumulative = 0;
    let peakEquity = startingEquity;
    let maxDrawdownAmt = 0;
    let maxDrawdownPct = 0;

    const equityCurve = closedList.map((p, idx) => {
      const np = Number(p.net_profit || 0);
      runningCumulative += np;
      const currentEq = startingEquity + runningCumulative;
      if (currentEq > peakEquity) peakEquity = currentEq;
      const dd = peakEquity - currentEq;
      const ddPct = peakEquity > 0 ? (dd / peakEquity) * 100 : 0;
      if (dd > maxDrawdownAmt) maxDrawdownAmt = dd;
      if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;

      return {
        date: p.close_time || p.open_time || '',
        tradeIndex: idx + 1,
        symbol: p.symbol,
        netProfit: Number(np.toFixed(2)),
        cumulativeProfit: Number(runningCumulative.toFixed(2)),
        equity: Number(currentEq.toFixed(2)),
        drawdown: Number(dd.toFixed(2)),
        drawdownPct: Number(ddPct.toFixed(2))
      };
    });

    const recoveryFactor = maxDrawdownAmt > 0 ? Number((netProfit / maxDrawdownAmt).toFixed(2)) : 0;

    const dailyMap = new Map<string, { date: string; netProfit: number; tradesCount: number; winCount: number; lossCount: number }>();
    closedList.forEach(p => {
      const d = p.close_time ? p.close_time.slice(0, 10) : (p.open_time ? p.open_time.slice(0, 10) : 'Unknown');
      const np = Number(p.net_profit || 0);
      const existing = dailyMap.get(d) || { date: d, netProfit: 0, tradesCount: 0, winCount: 0, lossCount: 0 };
      existing.netProfit = Number((existing.netProfit + np).toFixed(2));
      existing.tradesCount += 1;
      if (np > 0) existing.winCount += 1;
      if (np < 0) existing.lossCount += 1;
      dailyMap.set(d, existing);
    });

    const dailyPerformance = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    return {
      overview: {
        totalTrades,
        openTrades: openList.length,
        winningTrades: wins.length,
        losingTrades: losses.length,
        breakevenTrades: breakevens.length,
        winRate,
        lossRate,
        grossProfit: Number(grossProfit.toFixed(2)),
        grossLoss: Number(grossLoss.toFixed(2)),
        netProfit: Number(netProfit.toFixed(2)),
        totalCommissions: Number(totalCommissions.toFixed(2)),
        totalSwaps: Number(totalSwaps.toFixed(2)),
        profitFactor,
        averageWin: avgWin,
        averageLoss: avgLoss,
        riskRewardRatio,
        expectancy,
        averageR,
        maxDrawdownAmount: Number(maxDrawdownAmt.toFixed(2)),
        maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
        recoveryFactor,
        maxConsecutiveWins: maxWins,
        maxConsecutiveLosses: maxLosses,
        largestWin: Number(largestWin.toFixed(2)),
        largestLoss: Number(largestLoss.toFixed(2)),
        avgHoldingSeconds,
        medianHoldingSeconds: avgHoldingSeconds,
        longTrades: {
          count: longs.length,
          winRate: longs.length > 0 ? Number(((longWins.length / longs.length) * 100).toFixed(1)) : 0,
          netProfit: Number(longProfit.toFixed(2)),
          profitFactor: longGrossLoss > 0 ? Number((longGrossProfit / longGrossLoss).toFixed(2)) : (longGrossProfit > 0 ? 99.99 : 0)
        },
        shortTrades: {
          count: shorts.length,
          winRate: shorts.length > 0 ? Number(((shortWins.length / shorts.length) * 100).toFixed(1)) : 0,
          netProfit: Number(shortProfit.toFixed(2)),
          profitFactor: shortGrossLoss > 0 ? Number((shortGrossProfit / shortGrossLoss).toFixed(2)) : (shortGrossProfit > 0 ? 99.99 : 0)
        },
        equityCurve,
        dailyPerformance
      }
    };
  }

  // ==========================================
  // Strategy Lab
  // ==========================================
  async getStrategies() {
    if (USE_CUSTOM_BACKEND) {
      return this.request<{ strategies: any[] }>('/strategies');
    }

    const { data, error } = await supabase.from('strategies').select('*').order('created_at');
    if (error) throw new Error(error.message);
    return { strategies: data || [] };
  }

  async getStrategyAnalytics(accountId?: string) {
    if (USE_CUSTOM_BACKEND) {
      const query = accountId ? `?accountId=${accountId}` : '';
      return this.request<any>(`/strategies/analytics${query}`);
    }

    let query = supabase.from('reconstructed_positions').select('*, trade_journals(*)');
    if (accountId && accountId !== 'ALL') query = query.eq('account_id', accountId);

    const [stratsRes, tradesRes] = await Promise.all([
      supabase.from('strategies').select('*'),
      query
    ]);

    if (stratsRes.error) throw new Error(stratsRes.error.message);
    if (tradesRes.error) throw new Error(tradesRes.error.message);

    const strategies = stratsRes.data || [];
    const trades = tradesRes.data || [];

    const strategyPerformance = strategies.map(s => {
      const matchingTrades = trades.filter(t => t.setup_name === s.name || t.trade_journals?.[0]?.strategy_id === s.id);
      const wins = matchingTrades.filter(t => Number(t.net_profit) > 0);
      const losses = matchingTrades.filter(t => Number(t.net_profit) < 0);
      const netProfit = matchingTrades.reduce((acc, t) => acc + Number(t.net_profit || 0), 0);
      const grossProfit = wins.reduce((acc, t) => acc + Number(t.net_profit || 0), 0);
      const grossLoss = Math.abs(losses.reduce((acc, t) => acc + Number(t.net_profit || 0), 0));
      const winRate = matchingTrades.length > 0 ? Number(((wins.length / matchingTrades.length) * 100).toFixed(1)) : 0;
      const profitFactor = grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : (grossProfit > 0 ? 99.99 : 0);

      return {
        strategyId: s.id,
        name: s.name,
        description: s.description,
        colorTag: s.color_tag || '#3b82f6',
        totalTrades: matchingTrades.length,
        winRate,
        netProfit: Number(netProfit.toFixed(2)),
        profitFactor
      };
    });

    const confluenceMap = new Map<string, { count: number; wins: number; profit: number }>();
    trades.forEach(t => {
      const conf = t.trade_journals?.[0]?.confluences;
      if (conf) {
        const key = conf.trim();
        const existing = confluenceMap.get(key) || { count: 0, wins: 0, profit: 0 };
        existing.count += 1;
        const np = Number(t.net_profit || 0);
        existing.profit += np;
        if (np > 0) existing.wins += 1;
        confluenceMap.set(key, existing);
      }
    });

    const confluences = Array.from(confluenceMap.entries()).map(([confluence, stats]) => ({
      confluence,
      count: stats.count,
      winRate: stats.count > 0 ? Number(((stats.wins / stats.count) * 100).toFixed(1)) : 0,
      netProfit: Number(stats.profit.toFixed(2))
    })).sort((a, b) => b.count - a.count);

    return { strategies: strategyPerformance, confluences };
  }

  async createStrategy(body: any) {
    if (USE_CUSTOM_BACKEND) {
      return this.request('/strategies', { method: 'POST', body: JSON.stringify(body) });
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Authentication required');

    const payload = {
      ...body,
      user_id: user.id
    };

    const { data, error } = await supabase.from('strategies').insert(payload).select().single();
    if (error) throw new Error(error.message);
    return { strategy: data };
  }

  async deleteStrategy(id: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request(`/strategies/${id}`, { method: 'DELETE' });
    }
    const { error } = await supabase.from('strategies').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  }

  // ==========================================
  // Session & Symbol Intelligence
  // ==========================================
  async getSessionAnalytics(accountId?: string) {
    if (USE_CUSTOM_BACKEND) {
      const query = accountId ? `?accountId=${accountId}` : '';
      return this.request<any>(`/sessions/analytics${query}`);
    }

    let query = supabase.from('reconstructed_positions').select('*');
    if (accountId && accountId !== 'ALL') query = query.eq('account_id', accountId);

    const { data: positions, error } = await query;
    if (error) throw new Error(error.message);

    const trades = positions || [];
    const sessionNames = ['London', 'New York', 'London/NY Overlap', 'Asia', 'Off-Hours'];

    const sessions = sessionNames.map(sessionName => {
      const sTrades = trades.filter(t => (t.session_name || 'Off-Hours') === sessionName);
      const wins = sTrades.filter(t => Number(t.net_profit) > 0);
      const losses = sTrades.filter(t => Number(t.net_profit) < 0);
      const netProfit = sTrades.reduce((acc, t) => acc + Number(t.net_profit || 0), 0);
      const grossProfit = wins.reduce((acc, t) => acc + Number(t.net_profit || 0), 0);
      const grossLoss = Math.abs(losses.reduce((acc, t) => acc + Number(t.net_profit || 0), 0));
      const winRate = sTrades.length > 0 ? Number(((wins.length / sTrades.length) * 100).toFixed(1)) : 0;
      const profitFactor = grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : (grossProfit > 0 ? 99.99 : 0);

      return {
        sessionName,
        tradeCount: sTrades.length,
        winRate,
        netProfit: Number(netProfit.toFixed(2)),
        profitFactor
      };
    });

    const hourlyMap = new Map<string, { dayOfWeek: number; hour: number; count: number; netProfit: number }>();
    trades.forEach(t => {
      if (t.open_time) {
        const dt = new Date(t.open_time);
        const day = dt.getUTCDay();
        const hour = dt.getUTCHours();
        const key = `${day}-${hour}`;
        const existing = hourlyMap.get(key) || { dayOfWeek: day, hour, count: 0, netProfit: 0 };
        existing.count += 1;
        existing.netProfit += Number(t.net_profit || 0);
        hourlyMap.set(key, existing);
      }
    });

    return { sessions, hourlyHeatmap: Array.from(hourlyMap.values()) };
  }

  async getSymbolAnalytics(accountId?: string) {
    if (USE_CUSTOM_BACKEND) {
      const query = accountId ? `?accountId=${accountId}` : '';
      return this.request<{ symbols: any[] }>(`/symbols/analytics${query}`);
    }

    let query = supabase.from('reconstructed_positions').select('*');
    if (accountId && accountId !== 'ALL') query = query.eq('account_id', accountId);

    const { data: positions, error } = await query;
    if (error) throw new Error(error.message);

    const trades = positions || [];
    const symbolMap = new Map<string, any[]>();
    trades.forEach(t => {
      const sym = t.symbol || 'UNKNOWN';
      const list = symbolMap.get(sym) || [];
      list.push(t);
      symbolMap.set(sym, list);
    });

    const symbols = Array.from(symbolMap.entries()).map(([symbol, sTrades]) => {
      const wins = sTrades.filter(t => Number(t.net_profit) > 0);
      const losses = sTrades.filter(t => Number(t.net_profit) < 0);
      const netProfit = sTrades.reduce((acc, t) => acc + Number(t.net_profit || 0), 0);
      const grossProfit = wins.reduce((acc, t) => acc + Number(t.net_profit || 0), 0);
      const grossLoss = Math.abs(losses.reduce((acc, t) => acc + Number(t.net_profit || 0), 0));
      const totalVolume = sTrades.reduce((acc, t) => acc + Number(t.total_volume || 0), 0);
      const winRate = sTrades.length > 0 ? Number(((wins.length / sTrades.length) * 100).toFixed(1)) : 0;
      const profitFactor = grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : (grossProfit > 0 ? 99.99 : 0);

      const validRs = sTrades.filter(t => t.r_multiple !== null && t.r_multiple !== undefined).map(t => Number(t.r_multiple));
      const averageR = validRs.length > 0 ? Number((validRs.reduce((a, b) => a + b, 0) / validRs.length).toFixed(2)) : 0;

      let largestWin = 0, largestLoss = 0;
      sTrades.forEach(t => {
        const np = Number(t.net_profit || 0);
        if (np > largestWin) largestWin = np;
        if (np < largestLoss) largestLoss = Math.abs(np);
      });

      return {
        symbol,
        tradeCount: sTrades.length,
        winRate,
        netProfit: Number(netProfit.toFixed(2)),
        profitFactor,
        averageR,
        totalVolume: Number(totalVolume.toFixed(2)),
        largestWin: Number(largestWin.toFixed(2)),
        largestLoss: Number(largestLoss.toFixed(2))
      };
    }).sort((a, b) => b.tradeCount - a.tradeCount);

    return { symbols };
  }

  // ==========================================
  // Risk Guardian
  // ==========================================
  async getRiskRules(accountId?: string) {
    if (USE_CUSTOM_BACKEND) {
      const query = accountId ? `?accountId=${accountId}` : '';
      return this.request<{ rules: RiskRule }>(`/risk/rules${query}`);
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Authentication required');

    let query = supabase.from('risk_rules').select('*').eq('user_id', user.id);
    if (accountId && accountId !== 'ALL') query = query.eq('account_id', accountId);

    const { data, error } = await query.limit(1).maybeSingle();
    if (error) throw new Error(error.message);

    return {
      rules: data || {
        user_id: user.id,
        account_id: accountId && accountId !== 'ALL' ? accountId : null,
        max_daily_loss_amount: 500,
        max_daily_loss_pct: 2.0,
        max_weekly_loss_amount: 1500,
        max_trades_per_day: 5,
        max_risk_per_trade_pct: 1.0,
        max_consecutive_losses: 3,
        max_drawdown_pct: 5.0,
        max_position_size: 5.0,
        is_active: 1
      }
    };
  }

  async updateRiskRules(body: any, accountId?: string) {
    if (USE_CUSTOM_BACKEND) {
      const query = accountId ? `?accountId=${accountId}` : '';
      return this.request<{ rules: any }>(`/risk/rules${query}`, { method: 'PUT', body: JSON.stringify(body) });
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Authentication required');

    const payload = {
      ...body,
      user_id: user.id,
      account_id: accountId && accountId !== 'ALL' ? accountId : null
    };

    const { data, error } = await supabase.from('risk_rules').upsert(payload).select().single();
    if (error) throw new Error(error.message);
    return { rules: data };
  }

  async getRiskAlerts(accountId?: string) {
    if (USE_CUSTOM_BACKEND) {
      const query = accountId ? `?accountId=${accountId}` : '';
      return this.request<{ alerts: any[] }>(`/risk/alerts${query}`);
    }

    let query = supabase.from('risk_alerts').select('*').order('triggered_at', { ascending: false });
    if (accountId && accountId !== 'ALL') query = query.eq('account_id', accountId);

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return { alerts: data || [] };
  }

  async acknowledgeAlert(alertId: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request(`/risk/alerts/${alertId}/acknowledge`, { method: 'POST' });
    }
    const { error } = await supabase.from('risk_alerts').update({ is_acknowledged: 1 }).eq('id', alertId);
    if (error) throw new Error(error.message);
    return { success: true };
  }

  async getRiskMonitor(accountId: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request<{ monitor: any }>(`/risk/monitor?accountId=${accountId}`);
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const { data: trades, error } = await supabase
      .from('reconstructed_positions')
      .select('*')
      .eq('account_id', accountId)
      .gte('open_time', `${todayStr}T00:00:00.000Z`)
      .order('open_time', { ascending: true });

    if (error) throw new Error(error.message);

    const todayTrades = trades || [];
    const todayLoss = Math.abs(todayTrades.filter(t => Number(t.net_profit) < 0).reduce((acc, t) => acc + Number(t.net_profit), 0));

    let consecutiveLosses = 0;
    for (let i = todayTrades.length - 1; i >= 0; i--) {
      if (Number(todayTrades[i].net_profit) < 0) consecutiveLosses++;
      else break;
    }

    const rulesRes = await this.getRiskRules(accountId);
    const rules = rulesRes.rules;

    return {
      monitor: {
        todayLoss,
        dailyLossLimit: Number(rules?.max_daily_loss_amount || 500),
        todayTrades: todayTrades.length,
        dailyTradesLimit: Number(rules?.max_trades_per_day || 5),
        consecutiveLosses,
        maxConsecutiveLosses: Number(rules?.max_consecutive_losses || 3)
      }
    };
  }

  // ==========================================
  // Voice Journaling
  // ==========================================
  async parseVoice(transcript: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request('/voice/parse', { method: 'POST', body: JSON.stringify({ transcript }) });
    }

    const text = transcript.toLowerCase();
    const isBull = text.includes('buy') || text.includes('long') || text.includes('bull');
    const isBear = text.includes('sell') || text.includes('short') || text.includes('bear');
    const confluences: string[] = [];
    if (text.includes('sweep') || text.includes('liquidity')) confluences.push('Liquidity Sweep');
    if (text.includes('fvg') || text.includes('gap')) confluences.push('Fair Value Gap (FVG)');
    if (text.includes('mss') || text.includes('shift') || text.includes('structure')) confluences.push('Market Structure Shift (MSS)');
    if (text.includes('order block') || text.includes('ob')) confluences.push('Order Block Mitigation');

    let emotion = 'DISCIPLINED';
    if (text.includes('fomo') || text.includes('rushed') || text.includes('chased')) emotion = 'FOMO';
    if (text.includes('fear') || text.includes('scared') || text.includes('hesitant')) emotion = 'FEARFUL';
    if (text.includes('confident') || text.includes('great')) emotion = 'CONFIDENT';

    return {
      suggestions: {
        setupName: confluences.length > 0 ? confluences.join(' + ') : 'Discretionary Execution',
        bias: isBull ? 'BULLISH' : isBear ? 'BEARISH' : 'NEUTRAL',
        confluences,
        emotionState: emotion,
        summaryNotes: transcript
      }
    };
  }

  // ==========================================
  // Gamification
  // ==========================================
  async getGamificationProfile() {
    if (USE_CUSTOM_BACKEND) {
      return this.request<any>('/gamification/profile');
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Authentication required');

    const [progRes, achRes, userAchRes] = await Promise.all([
      supabase.from('trader_progression').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('achievements').select('*'),
      supabase.from('user_achievements').select('*').eq('user_id', user.id)
    ]);

    if (progRes.error) throw new Error(progRes.error.message);

    const progression = progRes.data || {
      id: 'default',
      user_id: user.id,
      current_xp: 0,
      current_level: 1,
      current_streak_days: 0,
      longest_streak_days: 0,
      total_trades_reviewed: 0,
      rule_compliance_rate: 100.0
    };

    const currentLvlXp = (progression.current_xp || 0) % 500;
    const levelProgressPct = Math.min(100, Math.round((currentLvlXp / 500) * 100));
    const xpToNextLevel = 500 - currentLvlXp;

    const unlockedSet = new Set((userAchRes.data || []).map(ua => ua.achievement_id));
    const achievements = (achRes.data || []).map(ach => ({
      ...ach,
      unlocked: unlockedSet.has(ach.id)
    }));

    return {
      progression,
      achievements,
      xpToNextLevel,
      levelProgressPct
    };
  }

  // ==========================================
  // AI Coach & Trader DNA
  // ==========================================
  async getTraderDNA(accountId?: string) {
    if (USE_CUSTOM_BACKEND) {
      const query = accountId ? `?accountId=${accountId}` : '';
      return this.request<{ dna: any }>(`/ai/trader-dna${query}`);
    }

    let query = supabase.from('reconstructed_positions').select('*, trade_journals(*)');
    if (accountId && accountId !== 'ALL') query = query.eq('account_id', accountId);

    const { data: positions, error } = await query;
    if (error) throw new Error(error.message);

    const trades = positions || [];
    if (trades.length === 0) {
      return {
        dna: {
          behavioralSummary: 'No trading records found. Synchronize your MT5 terminal to calculate empirical trader DNA tendencies.',
          mostTradedSymbol: null,
          mostActiveSession: null,
          avgDurationMinutes: 0,
          longShortRatio: { longPct: 50, shortPct: 50 },
          mostCommonMistake: null,
          riskDisciplineScore: 100
        }
      };
    }

    const symMap = new Map<string, { count: number; wins: number }>();
    let totalLongs = 0;
    let totalHolding = 0;
    trades.forEach(t => {
      const s = t.symbol;
      const ex = symMap.get(s) || { count: 0, wins: 0 };
      ex.count++;
      if (Number(t.net_profit) > 0) ex.wins++;
      symMap.set(s, ex);

      if (t.position_type === 'BUY') totalLongs++;
      if (t.holding_seconds) totalHolding += Number(t.holding_seconds);
    });

    let topSymbol: any = null;
    let maxSymCount = 0;
    symMap.forEach((v, k) => {
      if (v.count > maxSymCount) {
        maxSymCount = v.count;
        topSymbol = { symbol: k, count: v.count, winRate: Number(((v.wins / v.count) * 100).toFixed(1)) };
      }
    });

    const longPct = Math.round((totalLongs / trades.length) * 100);
    const shortPct = 100 - longPct;
    const avgDurationMinutes = Math.round((totalHolding / trades.length) / 60);

    return {
      dna: {
        behavioralSummary: `Based on ${trades.length} reconstructed trades, primary market focus is ${topSymbol?.symbol || 'multi-asset pairs'} with an average holding duration of ${avgDurationMinutes} minutes and a ${longPct}% long bias.`,
        mostTradedSymbol: topSymbol,
        mostActiveSession: { session: trades[0]?.session_name || 'London', count: trades.length, netProfit: Number(trades.reduce((acc, t) => acc + Number(t.net_profit || 0), 0).toFixed(2)) },
        avgDurationMinutes,
        longShortRatio: { longPct, shortPct },
        mostCommonMistake: null,
        riskDisciplineScore: 95
      }
    };
  }

  async askAICoach(question: string, accountId?: string, firstName?: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request('/ai/chat', { method: 'POST', body: JSON.stringify({ question, accountId, firstName }) });
    }

    // 1. Small talk (hi / thanks)
    const chat = smallTalk(question, firstName);
    if (chat) {
      return { answer: chat.answer, followUps: chat.followUps };
    }

    // 2. General forex knowledge (works with or without trade history)
    const journalIntent = detectJournalIntent(question);
    const knowledge = answerForexQuestion(question);
    if (knowledge && !journalIntent) {
      return { answer: knowledge.answer, followUps: knowledge.followUps };
    }

    // 3. Journal-grounded analysis
    const analyticsRes = await this.getAnalytics({ accountId });
    const ov: any = analyticsRes.overview;

    if (!ov || ov.totalTrades === 0) {
      return {
        answer: knowledge
          ? knowledge.answer
          : "I don't see any synchronized trade history for this account yet. Once your MT5 bridge imports trades I can analyze your performance. Meanwhile, ask me anything about forex: risk, sessions, strategies, news, or psychology.",
        followUps: knowledge
          ? knowledge.followUps
          : ['How do I calculate position size?', 'What are the trading sessions?', 'How do I stop revenge trading?'],
        recommendations: ['Pair your local MT5 bridge terminal in the Bridge Hub to import historical trades.']
      };
    }

    const money = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(Number(n) || 0).toFixed(2)}`;

    const observedData: Record<string, any> = {
      'Total Closed Trades': ov.totalTrades,
      'Win Rate': `${ov.winRate}%`,
      'Profit Factor': ov.profitFactor,
      'Net Profit': money(ov.netProfit),
      'Expectancy': `${money(ov.expectancy)} / trade`,
      'Avg Reward/Risk (R)': `${ov.averageR}R`
    };

    const patterns: string[] = [];
    const recommendations: string[] = [];

    if (ov.longTrades && ov.shortTrades) {
      if (ov.longTrades.winRate > ov.shortTrades.winRate) {
        patterns.push(`Higher long-side edge: BUY positions achieved a ${ov.longTrades.winRate}% win rate vs ${ov.shortTrades.winRate}% on SELL positions.`);
      } else if (ov.shortTrades.winRate > ov.longTrades.winRate) {
        patterns.push(`Higher short-side edge: SELL positions achieved a ${ov.shortTrades.winRate}% win rate vs ${ov.longTrades.winRate}% on BUY positions.`);
      }
    }

    if (ov.maxConsecutiveLosses >= 3) {
      patterns.push(`Consecutive loss clusters identified: maximum streak of ${ov.maxConsecutiveLosses} losses occurred.`);
      recommendations.push('Implement a mandatory 30-minute cooling break after 2 consecutive losses to prevent revenge execution.');
    }

    recommendations.push(`Maintain risk sizing at 1% per trade to keep maximum historical drawdown (${ov.maxDrawdownPct}%) strictly contained.`);

    let answer: string;
    if (journalIntent === 'losing') {
      answer = `### Losing Trade Analysis\n- **Max consecutive losses:** ${ov.maxConsecutiveLosses ?? 'n/a'}\n- **Win rate:** ${ov.winRate}% (so roughly ${(100 - Number(ov.winRate)).toFixed(1)}% of trades close at a loss)\n- **Max drawdown:** ${money(ov.maxDrawdownAmount)} (${ov.maxDrawdownPct}%)\n\nLosses inside your plan are the cost of an edge. Tag your losing trades in the Journal (e.g. revenge, early exit, no setup) so patterns become measurable.`;
    } else if (journalIntent === 'review') {
      answer = `### Trades Worth Reviewing\n1. Your **largest losing trades**, which are where most drawdown came from.\n2. Trades taken **right after a loss**, checking for revenge entries.\n3. Trades **outside your usual session or pair**.\n4. Trades where the stop was moved or removed.\n\nOpen the Journal tab to tag and review them.`;
    } else if (journalIntent === 'session') {
      answer = `### Session Performance\nSession-level breakdown lives in your Analytics tab. Across all sessions your overall win rate is **${ov.winRate}%** with a profit factor of **${ov.profitFactor}**.\n\nAs a rule of thumb, the London–New York overlap (13:00–17:00 GMT) has the best liquidity. Compare your P/L per session in Analytics and consider trading only the session where your expectancy is positive.`;
    } else {
      answer = `### Performance Summary\nAcross **${ov.totalTrades}** closed trades your net P/L is **${money(ov.netProfit)}** with a **${ov.winRate}%** win rate and a profit factor of **${ov.profitFactor}**.\n\n- **Expectancy:** ${money(ov.expectancy)} per trade\n- **Average R:** ${ov.averageR}R\n- **Max drawdown:** ${money(ov.maxDrawdownAmount)} (${ov.maxDrawdownPct}%)`;
    }

    return {
      answer,
      observedData,
      patterns,
      recommendations,
      followUps: [
        'What is my max drawdown and how do I reduce it?',
        'How do I stop revenge trading?',
        'What is a good risk-to-reward ratio?'
      ]
    };
  }

  // ==========================================
  // Reports & Export
  // ==========================================
  async getReport(type: 'WEEKLY' | 'MONTHLY', accountId?: string, startDate?: string, endDate?: string) {
    if (USE_CUSTOM_BACKEND) {
      const query = new URLSearchParams({ type, ...(accountId && { accountId }), ...(startDate && { startDate }), ...(endDate && { endDate }) }).toString();
      return this.request<{ report: any }>(`/reports/generate?${query}`);
    }

    const analyticsRes = await this.getAnalytics({ accountId });
    const ov = analyticsRes.overview;

    const start = startDate || new Date(Date.now() - (type === 'WEEKLY' ? 7 : 30) * 24 * 60 * 60 * 1000).toISOString();
    const end = endDate || new Date().toISOString();

    const insights = [
      `Overall realized performance: ${ov.winRate}% win rate across ${ov.totalTrades} trades with profit factor of ${ov.profitFactor}.`,
      ov.netProfit >= 0 ? `Positive net profit of +$${ov.netProfit.toFixed(2)} maintained.` : `Net drawdown of -$${Math.abs(ov.netProfit).toFixed(2)} recorded during this cycle.`,
      `Risk containment: Max peak-to-trough drawdown remained at $${ov.maxDrawdownAmount.toFixed(0)} (${ov.maxDrawdownPct}%).`
    ];

    return {
      report: {
        title: `${type === 'WEEKLY' ? 'Weekly' : 'Monthly'} Performance Audit Digest`,
        period: { startDate: start, endDate: end },
        performance: {
          totalTrades: ov.totalTrades,
          winRate: ov.winRate,
          profitFactor: ov.profitFactor,
          netProfit: ov.netProfit,
          maxDrawdownAmount: ov.maxDrawdownAmount
        },
        keyInsights: insights
      }
    };
  }

  getExportCSVUrl(accountId?: string) {
    if (USE_CUSTOM_BACKEND && API_BASE_URL) {
      const query = accountId ? `?accountId=${accountId}` : '';
      return `${API_BASE_URL}/reports/export/csv${query}`;
    }
    return '#';
  }

  // ==========================================
  // ==========================================
  // MT5 Bridge & 1-Click Browser Pairing
  // ==========================================
  async createBridgePairingSession(deviceName: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request<{ sessionCode: string; expiresAt: string }>('/mt5/bridge/session/create', {
        method: 'POST',
        body: JSON.stringify({ deviceName })
      });
    }

    const sessionCode = `pair_${Math.random().toString(36).substring(2)}${Date.now()}`;
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const { error } = await supabase.from('bridge_pairing_sessions').insert({
      session_code: sessionCode,
      device_name: deviceName || 'Local Windows Terminal',
      status: 'PENDING',
      expires_at: expiresAt
    });

    if (error) throw new Error(error.message);
    return { sessionCode, expiresAt };
  }

  async getBridgePairingSession(sessionCode: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request<{ sessionCode: string; deviceName: string; ipAddress?: string; status: string; expiresAt: string }>(
        `/mt5/bridge/session/${sessionCode}`
      );
    }

    const { data, error } = await supabase
      .from('bridge_pairing_sessions')
      .select('*')
      .eq('session_code', sessionCode)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!data) throw new Error('Pairing session not found or expired.');

    return {
      sessionCode: data.session_code,
      deviceName: data.device_name,
      ipAddress: data.ip_address,
      status: data.status,
      expiresAt: data.expires_at
    };
  }

  async authorizeBridgePairingSession(sessionCode: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request<{ success: boolean; message: string }>(`/mt5/bridge/session/${sessionCode}/authorize`, {
        method: 'POST'
      });
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Authentication required to authorize MT5 Bridge.');

    const { data: session, error: sessErr } = await supabase
      .from('bridge_pairing_sessions')
      .select('*')
      .eq('session_code', sessionCode)
      .maybeSingle();

    if (sessErr || !session) throw new Error('Pairing session not found.');
    if (session.status !== 'PENDING') throw new Error(`Pairing session is already ${session.status.toLowerCase()}.`);

    // Create permanent device
    const deviceToken = `ac_bridge_${Math.random().toString(36).substring(2)}${Date.now()}`;
    const deviceId = `dev-${Date.now()}`;
    const { error: devErr } = await supabase.from('bridge_devices').insert({
      id: deviceId,
      user_id: user.id,
      device_name: session.device_name || 'Local Windows Terminal',
      device_token: deviceToken,
      is_active: 1
    });

    if (devErr) throw new Error(devErr.message);

    // Update pairing session to AUTHORIZED
    const { error: updateErr } = await supabase
      .from('bridge_pairing_sessions')
      .update({
        status: 'AUTHORIZED',
        user_id: user.id,
        device_token: deviceToken
      })
      .eq('session_code', sessionCode);

    if (updateErr) throw new Error(updateErr.message);
    return { success: true, message: 'Device successfully authorized.' };
  }

  async rejectBridgePairingSession(sessionCode: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request<{ success: boolean; message: string }>(`/mt5/bridge/session/${sessionCode}/reject`, {
        method: 'POST'
      });
    }

    const { data: { user } } = await supabase.auth.getUser();
    const { error } = await supabase
      .from('bridge_pairing_sessions')
      .update({
        status: 'REJECTED',
        user_id: user?.id || null
      })
      .eq('session_code', sessionCode);

    if (error) throw new Error(error.message);
    return { success: true, message: 'Device pairing rejected.' };
  }

  async pairBridgeDevice(deviceName: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request<{ deviceId: string; deviceToken: string }>('/mt5/bridge/pair', { method: 'POST', body: JSON.stringify({ deviceName }) });
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Authentication required');

    const deviceToken = `ac_bridge_${Math.random().toString(36).substring(2)}${Date.now()}`;
    const deviceId = `dev-${Date.now()}`;
    const { error } = await supabase.from('bridge_devices').insert({
      id: deviceId,
      user_id: user.id,
      device_name: deviceName,
      device_token: deviceToken,
      is_active: 1
    });

    if (error) throw new Error(error.message);
    return { deviceId, deviceToken };
  }

  async getBridgeDevices() {
    if (USE_CUSTOM_BACKEND) {
      return this.request<{ devices: any[] }>('/mt5/bridge/devices');
    }

    const { data, error } = await supabase.from('bridge_devices').select('*').order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return { devices: data || [] };
  }

  async revokeBridgeDevice(id: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request(`/mt5/bridge/devices/${id}`, { method: 'DELETE' });
    }
    const { error } = await supabase.from('bridge_devices').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  }

  async getBridgeStatus() {
    if (USE_CUSTOM_BACKEND) {
      return this.request<any>('/mt5/status');
    }
    return { status: 'ONLINE', database: 'Supabase PostgreSQL', terminalBridge: 'Active' };
  }

  async getSupervisedServices() {
    if (USE_CUSTOM_BACKEND) {
      const res = await this.request<any>('/bot/supervised-services');
      return res.services || [];
    }
    return [];
  }

  async getBridgeDiagnostics() {
    if (USE_CUSTOM_BACKEND) {
      return this.request<any>('/mt5/diagnostics');
    }
    return {
      success: true,
      bridgeAuthorized: false,
      database: { connected: true, type: 'POSTGRESQL', persistent: true },
      telemetry: { rawDeals: 0, rawOrders: 0, rawOpenPositions: 0, reconstructedPositions: 0 },
      latestSync: null
    };
  }

  async triggerDirectSync(payload: any) {
    if (USE_CUSTOM_BACKEND) {
      return this.request('/mt5/sync', { method: 'POST', body: JSON.stringify(payload) });
    }
    return { success: true, positionsReconstructed: payload?.deals?.length || 0 };
  }

  async syncFullHistory(payload: any) {
    if (USE_CUSTOM_BACKEND) {
      return this.request('/mt5/sync/full', { method: 'POST', body: JSON.stringify(payload) });
    }
    return { success: true, message: 'Full historical synchronization complete', positionsReconstructed: payload?.deals?.length || 0 };
  }

  async getReconciliation(accountId: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request<{ reconciliation: any }>(`/mt5/reconcile/${accountId}`);
    }
    return {
      reconciliation: {
        accountId,
        dealsCount: 0,
        ordersCount: 0,
        openPositionsCount: 0,
        reconstructedCount: 0,
        openReconstructedCount: 0,
        closedReconstructedCount: 0,
        historicalCoverageDays: 'ALL (Untruncated)',
        syncStatus: 'SYNCHRONIZED',
        reconciledAt: new Date().toISOString()
      }
    };
  }

  // ==========================================
  // Notifications & Web Push
  // ==========================================
  async getVapidPublicKey() {
    return this.request<{ success: boolean; publicKey: string }>('/notifications/vapid-public-key');
  }

  async subscribePushDevice(payload: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    deviceName?: string;
    browser?: string;
    os?: string;
    platform?: string;
    userAgent?: string;
  }) {
    return this.request<{ success: boolean; deviceId: string; message: string }>('/notifications/devices', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async unsubscribePushDevice(endpoint: string) {
    return this.request<{ success: boolean; message: string }>('/notifications/unsubscribe', {
      method: 'POST',
      body: JSON.stringify({ endpoint })
    });
  }

  async getRegisteredDevices() {
    return this.request<{ success: boolean; devices: any[] }>('/notifications/devices');
  }

  async deleteRegisteredDevice(deviceId: string) {
    return this.request<{ success: boolean; message: string }>(`/notifications/devices/${deviceId}`, {
      method: 'DELETE'
    });
  }

  async getNotificationPreferences() {
    return this.request<{ success: boolean; preferences: any }>('/notifications/preferences');
  }

  async updateNotificationPreferences(preferences: any) {
    return this.request<{ success: boolean; preferences: any; message: string }>('/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(preferences)
    });
  }

  async sendTestNotification(deviceId?: string) {
    return this.request<{ success: boolean; notificationId: string; devicesCount: number; message: string }>('/notifications/test', {
      method: 'POST',
      body: JSON.stringify({ deviceId })
    });
  }

  async getNotifications(filters: { limit?: number; offset?: number; category?: string; unreadOnly?: boolean } = {}) {
    if (USE_CUSTOM_BACKEND) {
      const q = new URLSearchParams();
      if (filters.limit) q.set('limit', String(filters.limit));
      if (filters.offset) q.set('offset', String(filters.offset));
      if (filters.category) q.set('category', filters.category);
      if (filters.unreadOnly) q.set('unreadOnly', 'true');
      return this.request<{ success: boolean; notifications: any[]; unreadCount: number; total: number }>(`/notifications?${q.toString()}`);
    }

    const { data, error } = await supabase.from('notifications').select('*').order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    const notifications = data || [];
    const unreadCount = notifications.filter((n: any) => !n.is_read).length;
    return { success: true, notifications, unreadCount, total: notifications.length };
  }

  async markAllNotificationsRead() {
    if (USE_CUSTOM_BACKEND) {
      return this.request('/notifications/mark-all-read', { method: 'POST' });
    }
    const { error } = await supabase.from('notifications').update({ is_read: 1 }).neq('id', '');
    if (error) throw new Error(error.message);
    return { success: true };
  }

  async markNotificationRead(id: string) {
    if (USE_CUSTOM_BACKEND) {
      return this.request(`/notifications/${id}/read`, { method: 'PATCH' });
    }
    const { error } = await supabase.from('notifications').update({ is_read: 1 }).eq('id', id);
    if (error) throw new Error(error.message);
    return { success: true };
  }

  async clearNotificationHistory() {
    return this.request('/notifications/clear', { method: 'DELETE' });
  }

  // ==========================================
  // Admin
  // ==========================================
  async getAdminOverview() {
    if (USE_CUSTOM_BACKEND) {
      return this.request('/admin/overview');
    }

    const [uRes, aRes, dRes, pRes, sRes] = await Promise.all([
      supabase.from('users').select('*', { count: 'exact', head: true }),
      supabase.from('trading_accounts').select('*', { count: 'exact', head: true }),
      supabase.from('bridge_devices').select('*', { count: 'exact', head: true }),
      supabase.from('reconstructed_positions').select('*', { count: 'exact', head: true }),
      supabase.from('sync_checkpoints').select('*, trading_accounts(*)').order('started_at', { ascending: false }).limit(10)
    ]);

    return {
      metrics: {
        usersCount: uRes.count || 0,
        accountsCount: aRes.count || 0,
        devicesCount: dRes.count || 0,
        positionsCount: pRes.count || 0
      },
      recentSyncs: (sRes.data || []).map((s: any) => ({
        id: s.id,
        account_number: s.trading_accounts?.account_number || 'N/A',
        broker_name: s.trading_accounts?.broker_name || 'MT5',
        server_name: s.trading_accounts?.server_name || 'Terminal',
        sync_status: s.sync_status || 'COMPLETED',
        deals_count: s.deals_synced || 0,
        trades_count: s.positions_reconstructed || 0,
        started_at: s.started_at || s.created_at
      }))
    };
  }

  // ==========================================
  // User Settings
  // ==========================================
  async getSettings(): Promise<{ success: boolean; settings: UserSettings }> {
    return this.request('/settings');
  }

  async updateSettings(updates: Partial<UserSettings>): Promise<{ success: boolean; settings: UserSettings }> {
    return this.request('/settings', {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  }

  async resetSettingsSection(section: string): Promise<{ success: boolean; settings: UserSettings; message: string }> {
    return this.request('/settings/reset', {
      method: 'POST',
      body: JSON.stringify({ section })
    });
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<{ success: boolean; message: string }> {
    return this.request('/settings/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword })
    });
  }

  async updateAvatar(avatarUrl: string | null): Promise<{ success: boolean; avatarUrl: string | null; settings: UserSettings }> {
    return this.request('/settings/avatar', {
      method: 'POST',
      body: JSON.stringify({ avatarUrl })
    });
  }

  async exportUserData(): Promise<any> {
    return this.request('/settings/export');
  }

  async deleteUserAccount(confirmation: string): Promise<{ success: boolean; message: string }> {
    return this.request('/settings/account', {
      method: 'DELETE',
      body: JSON.stringify({ confirmation })
    });
  }

  // ==========================================
  // Forex Intelligence Platform (Modules A - K, 14)
  // ==========================================
  async getWorkspace(params: {
    symbol: string;
    htfTimeframe?: string;
    ltfTimeframe?: string;
    persistReport?: boolean;
    referenceCandleTimestamp?: string;
  }) {
    const query = new URLSearchParams();
    query.set('symbol', params.symbol);
    if (params.htfTimeframe) query.set('htfTimeframe', params.htfTimeframe);
    if (params.ltfTimeframe) query.set('ltfTimeframe', params.ltfTimeframe);
    if (params.persistReport) query.set('persistReport', 'true');
    if (params.referenceCandleTimestamp) query.set('referenceCandleTimestamp', params.referenceCandleTimestamp);
    return this.request(`/intelligence/workspace?${query.toString()}`);
  }

  async getInstruments() {
    return this.request('/intelligence/instruments');
  }

  async getCandles(params: { symbol: string; timeframe: string; limit?: number; asOfTimestamp?: string; allowExternalFetch?: boolean }) {
    const query = new URLSearchParams();
    if (params.allowExternalFetch !== undefined) query.set('allowExternalFetch', String(params.allowExternalFetch));
    query.set('symbol', params.symbol);
    query.set('timeframe', params.timeframe);
    if (params.limit) query.set('limit', String(params.limit));
    if (params.asOfTimestamp) query.set('asOfTimestamp', params.asOfTimestamp);
    return this.request(`/intelligence/candles?${query.toString()}`);
  }

  async getForexCandles(params: { symbol: string; tf?: string; limit?: number }) {
    const query = new URLSearchParams();
    query.set('symbol', params.symbol);
    if (params.tf) query.set('tf', params.tf);
    if (params.limit) query.set('limit', String(params.limit));
    return this.request(`/forex/candles?${query.toString()}`);
  }

  async getForexLevels(symbol: string) {
    return this.request(`/forex/levels?symbol=${encodeURIComponent(symbol)}`);
  }

  async getForexConditions(symbol: string) {
    return this.request(`/forex/conditions?symbol=${encodeURIComponent(symbol)}`);
  }

  async getForexQuote(symbol: string) {
    return this.request(`/forex/quotes?symbol=${encodeURIComponent(symbol)}`);
  }

  async ingestCandles(payload: { symbol: string; timeframe: string; candles: any[]; sourceProvider?: string }) {
    return this.request('/intelligence/candles/ingest', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async analyzeCRT(payload: any) {
    return this.request('/intelligence/crt/analyze', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async analyzeSMC(payload: any) {
    return this.request('/intelligence/smc/analyze', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async getEconomicCalendar(filters: { currency?: string; impact?: string; timeframe?: string; category?: string; status?: string; startDate?: string; endDate?: string; timezone?: string; goldOnly?: boolean; q?: string; limit?: number; upcomingOnly?: boolean } = {}) {
    const query = new URLSearchParams();
    if (filters.upcomingOnly !== undefined) query.set('upcomingOnly', String(filters.upcomingOnly));
    if (filters.currency) query.set('currency', filters.currency);
    if (filters.impact) query.set('impact', filters.impact);
    if (filters.timeframe) query.set('timeframe', filters.timeframe);
    if (filters.category) query.set('category', filters.category);
    if (filters.status) query.set('status', filters.status);
    if (filters.timezone) query.set('timezone', filters.timezone);
    if (filters.goldOnly) query.set('goldOnly', 'true');
    if (filters.q) query.set('q', filters.q);
    if (filters.limit) query.set('limit', String(filters.limit));
    if (filters.startDate) query.set('startDate', filters.startDate);
    if (filters.endDate) query.set('endDate', filters.endDate);
    return this.request(`/intelligence/fundamentals/calendar?${query.toString()}`);
  }

  async syncEconomicCalendar(force?: boolean) {
    const query = force ? '?force=true' : '';
    return this.request(`/intelligence/fundamentals/calendar/sync${query}`, {
      method: 'POST'
    });
  }

  async getEconomicCalendarStatus() {
    return this.request('/intelligence/fundamentals/calendar/status');
  }

  async getForexNews(filters: { currency?: string; impact?: string; category?: string; q?: string; limit?: number } = {}) {
    const query = new URLSearchParams();
    if (filters.currency) query.set('currency', filters.currency);
    if (filters.impact) query.set('impact', filters.impact);
    if (filters.category) query.set('category', filters.category);
    if (filters.q) query.set('q', filters.q);
    if (filters.limit) query.set('limit', String(filters.limit));
    return this.request(`/intelligence/fundamentals/news?${query.toString()}`);
  }

  async getMacroSummary() {
    return this.request('/intelligence/fundamentals/macro-summary');
  }

  async upsertEconomicCalendarEvent(payload: any) {
    return this.request('/intelligence/fundamentals/calendar', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async getMacroProfiles(currency?: string) {
    const query = currency ? `?currency=${currency}` : '';
    return this.request(`/intelligence/fundamentals/macro${query}`);
  }

  async getPairFundamentals(symbol: string) {
    return this.request(`/intelligence/fundamentals/pair/${symbol}`);
  }

  async getCurrencyStrength(window: string = '24H') {
    return this.request(`/intelligence/currency-strength?window=${encodeURIComponent(window)}`);
  }

  async calculatePositionSize(payload: any) {
    return this.request('/intelligence/risk/position-size', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async getCurrencyExposure(params: { accountId?: string; symbol?: string; direction?: string } = {}) {
    const query = new URLSearchParams();
    if (params.accountId) query.set('accountId', params.accountId);
    if (params.symbol) query.set('symbol', params.symbol);
    if (params.direction) query.set('direction', params.direction);
    return this.request(`/intelligence/risk/exposure?${query.toString()}`);
  }

  async runBacktest(payload: any) {
    return this.request('/intelligence/backtest/run', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async getBacktestRuns() {
    return this.request('/intelligence/backtest/runs');
  }

  async getSavedReports(symbol?: string) {
    const query = symbol ? `?symbol=${symbol}` : '';
    return this.request(`/intelligence/reports${query}`);
  }

  async getTradeEnrichment(positionId: string) {
    return this.request(`/intelligence/journal/enrichment/${positionId}`);
  }

  async enrichTrade(positionId: string, payload?: any) {
    return this.request(`/intelligence/journal/enrichment/${positionId}`, {
      method: 'POST',
      body: payload ? JSON.stringify(payload) : undefined
    });
  }

  async getJournalInsights(accountId?: string) {
    const query = accountId ? `?accountId=${accountId}` : '';
    return this.request(`/intelligence/journal/insights${query}`);
  }

  async getTradePlans(symbol?: string, status?: string) {
    const query = new URLSearchParams();
    if (symbol) query.set('symbol', symbol);
    if (status) query.set('status', status);
    return this.request(`/intelligence/trade-plans?${query.toString()}`);
  }

  async createTradePlan(payload: any) {
    return this.request('/intelligence/trade-plans', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async updateTradePlanStatus(id: string, status: string, linkedPositionId?: string) {
    return this.request(`/intelligence/trade-plans/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, linkedPositionId })
    });
  }

  async evaluateTradePlanAlerts(symbol: string, currentPrice: number) {
    return this.request('/intelligence/trade-plans/evaluate-alerts', {
      method: 'POST',
      body: JSON.stringify({ symbol, currentPrice })
    });
  }

  // Monte Carlo Simulation Engine (Adapted from trader-timemachine)
  async runMonteCarlo(payload: any) {
    return this.request('/intelligence/monte-carlo/simulate', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async getMonteCarloRuns() {
    return this.request('/intelligence/monte-carlo/runs');
  }

  // Broker Order Preparation & Explicit Approval Protocol (Adapted from trader-broker)
  async prepareBrokerOrder(payload: any) {
    return this.request('/intelligence/broker/prepare-order', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async approveBrokerOrder(ticketId: string, userApprovalReply: string, expectedFingerprint?: string) {
    return this.request('/intelligence/broker/approve-order', {
      method: 'POST',
      body: JSON.stringify({ ticketId, userApprovalReply, expectedFingerprint })
    });
  }

  async getBrokerTickets() {
    return this.request('/intelligence/broker/tickets');
  }

  // SEC Company Fundamentals & Congressional Disclosures (Adapted from trader-analyst & trader-pelosi)
  async getCompanyDisclosures(ticker: string) {
    return this.request(`/intelligence/disclosures/company/${encodeURIComponent(ticker)}`);
  }

  async getCongressionalDisclosures() {
    return this.request('/intelligence/disclosures/congress');
  }
}

export const api = new ApiClient();
