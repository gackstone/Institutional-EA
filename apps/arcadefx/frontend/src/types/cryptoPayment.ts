/**
 * ArcadeFX Binance USDT (TRC20) Payment Types
 */

export type CryptoInvoiceStatus =
  | 'CREATED'
  | 'AWAITING_PAYMENT'
  | 'PAYMENT_DETECTED'
  | 'VERIFYING'
  | 'CONFIRMED'
  | 'EXPIRED'
  | 'UNDERPAID'
  | 'OVERPAID'
  | 'FAILED'
  | 'MANUAL_REVIEW';

export interface CryptoInvoice {
  id: string;
  userId: string;
  planCode: string;
  interval: 'month' | 'year';
  priceUsd: number;
  amountUsdt: number;
  receivingAddress: string;
  network: string;
  tokenContract: string;
  txHash?: string;
  status: CryptoInvoiceStatus;
  amountReceivedUsdt: number;
  blockchainBlock?: number;
  blockchainTimestamp?: string;
  confirmedAt?: string;
  expiresAt: string;
  subscriptionActivated: boolean;
  subscriptionId?: string;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CryptoPaymentConfig {
  providerDisplay: string;
  asset: string;
  network: string;
  blockchain: string;
  receivingAddress: string;
  tokenContract: string;
  description: string;
  enabled: boolean;
  expiryMinutes: number;
  qrCodeUrl: string;
  logoUrl: string;
  instructions: string[];
  warning: string;
}

export interface AdminCryptoStats {
  totalConfirmedUsdt: number;
  confirmedCount: number;
  pendingCount: number;
  failedCount: number;
  manualReviewCount: number;
}
