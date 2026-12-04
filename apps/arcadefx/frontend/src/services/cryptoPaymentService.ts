/**
 * ArcadeFX Binance USDT (TRC20) Payment Frontend Service
 */

import { supabase } from '../lib/supabase';
import { CryptoPaymentConfig, CryptoInvoice, AdminCryptoStats } from '../types/cryptoPayment';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

async function getAuthHeader(): Promise<Record<string, string>> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export const CryptoPaymentService = {
  /**
   * Fetch verified public config & branding assets
   */
  async getConfig(): Promise<CryptoPaymentConfig> {
    const res = await fetch(`${API_BASE_URL}/payments/crypto/config`);
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to load crypto payment configuration.');
    }
    return data;
  },

  /**
   * Create a new invoice for purchasing a plan
   */
  async createInvoice(planCode: string, interval: 'month' | 'year' = 'month'): Promise<CryptoInvoice> {
    const authHeaders = await getAuthHeader();
    const res = await fetch(`${API_BASE_URL}/payments/crypto/invoice`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({ planCode, interval })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to create payment invoice.');
    }
    return data.invoice;
  },

  /**
   * Fetch invoice details & live verification status
   */
  async getInvoice(invoiceId: string): Promise<CryptoInvoice> {
    const authHeaders = await getAuthHeader();
    const res = await fetch(`${API_BASE_URL}/payments/crypto/invoice/${invoiceId}`, {
      headers: authHeaders
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to fetch invoice.');
    }
    return data.invoice;
  },

  /**
   * Submit transaction hash (TXID) for blockchain verification
   */
  async submitTransactionHash(
    invoiceId: string,
    txHash: string
  ): Promise<{ success: boolean; invoice: CryptoInvoice; message: string }> {
    const authHeaders = await getAuthHeader();
    const res = await fetch(`${API_BASE_URL}/payments/crypto/invoice/${invoiceId}/submit-hash`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({ txHash })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || data.message || 'Verification failed. Please check the TXID.');
    }
    return data;
  },

  /**
   * Fetch user's crypto payment history
   */
  async getUserHistory(): Promise<CryptoInvoice[]> {
    const authHeaders = await getAuthHeader();
    const res = await fetch(`${API_BASE_URL}/payments/crypto/history`, {
      headers: authHeaders
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to fetch payment history.');
    }
    return data.invoices || [];
  },

  // =========================================================================
  // Admin Endpoints
  // =========================================================================

  async adminGetInvoices(statusFilter: string = 'all'): Promise<CryptoInvoice[]> {
    const authHeaders = await getAuthHeader();
    const res = await fetch(`${API_BASE_URL}/payments/crypto/admin/invoices?status=${statusFilter}`, {
      headers: authHeaders
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to fetch admin invoices.');
    }
    return data.invoices || [];
  },

  async adminGetStats(): Promise<AdminCryptoStats> {
    const authHeaders = await getAuthHeader();
    const res = await fetch(`${API_BASE_URL}/payments/crypto/admin/stats`, {
      headers: authHeaders
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to fetch payment stats.');
    }
    return data.stats;
  },

  async adminGetConfig(): Promise<CryptoPaymentConfig> {
    const authHeaders = await getAuthHeader();
    const res = await fetch(`${API_BASE_URL}/payments/crypto/admin/config`, {
      headers: authHeaders
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to fetch admin config.');
    }
    return data.config;
  },

  async adminUpdateConfig(updates: Partial<CryptoPaymentConfig>): Promise<CryptoPaymentConfig> {
    const authHeaders = await getAuthHeader();
    const res = await fetch(`${API_BASE_URL}/payments/crypto/admin/config`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify(updates)
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to update admin config.');
    }
    return data.config;
  },

  async adminReconcileInvoice(
    invoiceId: string,
    action: 'FORCE_CONFIRM' | 'FORCE_FAIL' | 'FLAG_REVIEW',
    notes: string
  ): Promise<CryptoInvoice> {
    const authHeaders = await getAuthHeader();
    const res = await fetch(`${API_BASE_URL}/payments/crypto/admin/invoices/${invoiceId}/reconcile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({ action, notes })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to reconcile invoice.');
    }
    return data.invoice;
  }
};
