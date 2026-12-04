import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Copy,
  Check,
  AlertTriangle,
  Clock,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Loader2,
  ArrowRight
} from 'lucide-react';
import { CryptoPaymentService } from '../../services/cryptoPaymentService';
import { CryptoInvoice, CryptoPaymentConfig } from '../../types/cryptoPayment';

interface BinanceUsdtCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  planCode: string;
  planName: string;
  priceUsd: number;
  interval?: 'month' | 'year';
  onSuccess?: (invoice: CryptoInvoice) => void;
}

export const BinanceUsdtCheckoutModal: React.FC<BinanceUsdtCheckoutModalProps> = ({
  isOpen,
  onClose,
  planCode,
  planName,
  priceUsd,
  interval = 'month',
  onSuccess
}) => {
  const [config, setConfig] = useState<CryptoPaymentConfig | null>(null);
  const [invoice, setInvoice] = useState<CryptoInvoice | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [submittingHash, setSubmittingHash] = useState<boolean>(false);
  const [txHashInput, setTxHashInput] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedAddress, setCopiedAddress] = useState<boolean>(false);
  const [copiedAmount, setCopiedAmount] = useState<boolean>(false);
  const [showInstructions, setShowInstructions] = useState<boolean>(false);
  const [timeLeftSec, setTimeLeftSec] = useState<number>(3600);

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Initialize or create invoice when modal opens
  useEffect(() => {
    if (!isOpen) {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      setInvoice(null);
      setErrorMsg(null);
      setTxHashInput('');
      return;
    }

    let isMounted = true;
    setLoading(true);
    setErrorMsg(null);

    async function init() {
      try {
        const cfg = await CryptoPaymentService.getConfig();
        if (isMounted) setConfig(cfg);

        const inv = await CryptoPaymentService.createInvoice(planCode, interval);
        if (isMounted) {
          setInvoice(inv);
          setLoading(false);
        }
      } catch (err: any) {
        if (isMounted) {
          setErrorMsg(err.message || 'Failed to initialize payment invoice.');
          setLoading(false);
        }
      }
    }

    init();

    return () => {
      isMounted = false;
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [isOpen, planCode, interval]);

  // Polling for invoice status updates
  useEffect(() => {
    if (!invoice || ['CONFIRMED', 'EXPIRED', 'FAILED'].includes(invoice.status)) {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      return;
    }

    pollTimerRef.current = setInterval(async () => {
      try {
        const updated = await CryptoPaymentService.getInvoice(invoice.id);
        setInvoice(updated);
        if (updated.status === 'CONFIRMED' && onSuccess) {
          onSuccess(updated);
        }
      } catch (e) {
        // silent background poll error
      }
    }, 5000);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [invoice?.id, invoice?.status, onSuccess]);

  // Expiration countdown
  useEffect(() => {
    if (!invoice?.expiresAt) return;

    const updateTimer = () => {
      const remaining = Math.max(0, Math.floor((new Date(invoice.expiresAt).getTime() - Date.now()) / 1000));
      setTimeLeftSec(remaining);
      if (remaining === 0 && invoice.status !== 'CONFIRMED') {
        setInvoice(prev => prev ? { ...prev, status: 'EXPIRED' } : null);
      }
    };

    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [invoice?.expiresAt, invoice?.status]);

  if (!isOpen) return null;

  const handleCopyAddress = () => {
    if (!invoice) return;
    navigator.clipboard.writeText(invoice.receivingAddress);
    setCopiedAddress(true);
    setTimeout(() => setCopiedAddress(false), 2000);
  };

  const handleCopyAmount = () => {
    if (!invoice) return;
    navigator.clipboard.writeText(invoice.amountUsdt.toFixed(2));
    setCopiedAmount(true);
    setTimeout(() => setCopiedAmount(false), 2000);
  };

  const handleSubmitTxHash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice || !txHashInput.trim()) return;

    setSubmittingHash(true);
    setErrorMsg(null);

    try {
      const result = await CryptoPaymentService.submitTransactionHash(invoice.id, txHashInput.trim());
      setInvoice(result.invoice);
      if (result.success && onSuccess) {
        onSuccess(result.invoice);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to verify transaction hash.');
    } finally {
      setSubmittingHash(false);
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-xl my-auto rounded-2xl bg-surface border border-border shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header with Binance Pay Branding */}
        <div className="px-5 py-4 border-b border-border bg-surface-secondary/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-8 w-auto flex items-center justify-center rounded-lg bg-[#F3BA2F] p-1.5 shadow-xs">
              <img
                src="/assets/payments/binance-pay-logo.png"
                alt="Binance Pay"
                className="h-5 w-auto object-contain"
                onError={e => {
                  // Fallback in case of path issue
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-extrabold text-content-primary">
                  Binance – USDT (TRC20)
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                  TRON Mainnet
                </span>
              </div>
              <p className="text-[11px] text-content-secondary">
                Direct wallet transfer to ArcadeFX receiving vault
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-content-muted hover:text-content-primary hover:bg-surface-secondary transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-content-muted">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <span className="text-xs font-mono font-medium">Generating unique payment invoice...</span>
            </div>
          ) : errorMsg && !invoice ? (
            <div className="p-4 rounded-xl bg-danger-soft border border-danger/30 text-danger text-xs flex items-start gap-3">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <span className="font-bold">Payment Error</span>
                <p>{errorMsg}</p>
              </div>
            </div>
          ) : invoice?.status === 'CONFIRMED' ? (
            /* SUCCESS STATE */
            <div className="py-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-500/10 border-2 border-emerald-500 text-emerald-500 flex items-center justify-center mx-auto animate-bounce">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <div className="space-y-1">
                <h4 className="text-xl font-extrabold text-content-primary">Payment Confirmed!</h4>
                <p className="text-xs text-content-secondary max-w-md mx-auto">
                  Your payment of <strong className="text-content-primary">{invoice.amountReceivedUsdt} USDT</strong> has been independently verified on TRON Mainnet.
                </p>
              </div>
              <div className="p-4 rounded-xl bg-surface-secondary border border-border text-left text-xs font-mono space-y-1.5 max-w-md mx-auto">
                <div className="flex justify-between">
                  <span className="text-content-muted">Subscription Plan:</span>
                  <span className="text-content-primary font-bold">{planName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-content-muted">Transaction ID:</span>
                  <a
                    href={`https://tronscan.org/#/transaction/${invoice.txHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline truncate max-w-[200px]"
                  >
                    {invoice.txHash}
                  </a>
                </div>
                <div className="flex justify-between">
                  <span className="text-content-muted">Entitlement Status:</span>
                  <span className="text-emerald-500 font-bold">ACTIVE &amp; LICENSED</span>
                </div>
              </div>
              <button
                onClick={onClose}
                className="w-full py-3 px-4 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2"
              >
                <span>Access Your Pro Trading Terminal</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <>
              {/* Order Summary & Expiration Badge */}
              <div className="p-3.5 rounded-xl bg-surface-secondary border border-border flex items-center justify-between">
                <div>
                  <span className="text-[10px] uppercase font-bold text-content-muted tracking-wider">
                    Purchasing Subscription
                  </span>
                  <h4 className="text-sm font-extrabold text-content-primary">
                    {planName} ({interval === 'year' ? 'Annual Plan' : 'Monthly Plan'})
                  </h4>
                </div>
                <div className="text-right">
                  <div className="text-base font-extrabold font-mono text-content-primary">
                    {invoice?.amountUsdt.toFixed(2)} USDT
                  </div>
                  <div className="text-[11px] text-content-muted">≈ ${priceUsd.toFixed(2)} USD</div>
                </div>
              </div>

              {/* Strict Network Warning */}
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
                <div className="text-[11px] leading-relaxed">
                  <strong className="block font-bold">STRICT NETWORK REQUIREMENT:</strong>
                  Only send USDT using the <strong>TRON (TRC20)</strong> network. Transfers sent using ERC20, BEP20, Solana or other blockchains will be permanently lost.
                </div>
              </div>

              {/* QR Code & Transfer Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                {/* Authentic Binance Deposit QR Code */}
                <div className="flex flex-col items-center justify-center p-3 rounded-2xl bg-white border border-border shadow-xs">
                  <img
                    src="/assets/payments/binance-usdt-qr.png"
                    alt="Binance USDT TRC20 Deposit QR"
                    className="w-44 h-44 object-contain"
                  />
                  <div className="mt-2 text-center">
                    <span className="text-[10px] font-mono text-zinc-600 font-semibold uppercase tracking-wider block">
                      Scan via Binance App
                    </span>
                  </div>
                </div>

                {/* Amount & Address Copy Cards */}
                <div className="space-y-3">
                  {/* Amount to send */}
                  <div className="p-3 rounded-xl bg-surface border border-border space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-content-secondary font-medium">
                      <span>Exact Amount Due:</span>
                      <button
                        onClick={handleCopyAmount}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-primary hover:underline"
                      >
                        {copiedAmount ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedAmount ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <div className="text-lg font-mono font-extrabold text-content-primary">
                      {invoice?.amountUsdt.toFixed(2)} <span className="text-xs text-primary font-bold">USDT</span>
                    </div>
                  </div>

                  {/* Receiving Address */}
                  <div className="p-3 rounded-xl bg-surface border border-border space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-content-secondary font-medium">
                      <span>Receiving Address (TRC20):</span>
                      <button
                        onClick={handleCopyAddress}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-primary hover:underline"
                      >
                        {copiedAddress ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedAddress ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <div className="text-xs font-mono font-semibold text-content-primary break-all select-all bg-surface-secondary p-1.5 rounded-lg border border-border/50">
                      {invoice?.receivingAddress}
                    </div>
                  </div>

                  {/* Invoice Expiry Timer */}
                  <div className="flex items-center justify-between text-[11px] text-content-muted px-1">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-amber-500" />
                      <span>Invoice expires in:</span>
                    </span>
                    <span className={`font-mono font-bold ${timeLeftSec < 300 ? 'text-danger animate-pulse' : 'text-content-primary'}`}>
                      {formatTimer(timeLeftSec)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Instructions Accordion */}
              <div className="rounded-xl border border-border bg-surface-secondary/40 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowInstructions(!showInstructions)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-content-primary hover:bg-surface-secondary transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-primary" />
                    <span>How to pay using Binance (Step-by-Step)</span>
                  </span>
                  {showInstructions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showInstructions && (
                  <div className="p-4 pt-2 text-[11px] text-content-secondary space-y-2 border-t border-border bg-surface">
                    <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed">
                      <li>Open the <strong>Binance mobile application</strong> or web portal.</li>
                      <li>Go to <strong>Wallets</strong> → <strong>Withdraw</strong> (or open <strong>Binance Pay</strong>).</li>
                      <li>Select <strong>USDT</strong> as the asset.</li>
                      <li>Choose <strong>Send via Crypto Network</strong>.</li>
                      <li>Scan the QR code above or paste the receiving address: <code className="text-content-primary font-mono select-all">TPP26iUrsJmstHVGh38rHYBipo6drZvj9D</code></li>
                      <li>Select network: <strong>TRON (TRC20)</strong>.</li>
                      <li>Enter amount: <strong>{invoice?.amountUsdt.toFixed(2)} USDT</strong> (+ standard Binance TRON fee so ArcadeFX receives the full amount).</li>
                      <li>Confirm the withdrawal and copy the <strong>Transaction Hash (TXID)</strong> once completed.</li>
                    </ol>
                  </div>
                )}
              </div>

              {/* Transaction Hash Submission Form */}
              <form onSubmit={handleSubmitTxHash} className="space-y-3 pt-2 border-t border-border">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-content-primary block">
                    Submit Transaction Hash (TXID) for Instant Verification
                  </label>
                  <p className="text-[11px] text-content-secondary">
                    Paste the 64-character TRON transaction ID generated by Binance once your transfer broadcasts.
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={txHashInput}
                    onChange={e => setTxHashInput(e.target.value)}
                    placeholder="e.g. 9b12a8... (64 hex characters)"
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-surface border border-border focus:border-primary focus:ring-1 focus:ring-primary text-xs font-mono text-content-primary placeholder:text-content-muted outline-hidden"
                  />
                  <button
                    type="submit"
                    disabled={submittingHash || !txHashInput.trim() || invoice?.status === 'EXPIRED'}
                    className="px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-50 text-white text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 shrink-0"
                  >
                    {submittingHash ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Verify &amp; Activate</span>
                      </>
                    )}
                  </button>
                </div>

                {errorMsg && (
                  <p className="text-[11px] text-danger font-medium flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </p>
                )}
              </form>

              {/* Status Pills */}
              <div className="pt-2 flex items-center justify-between text-[11px] text-content-muted border-t border-border">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                  <span>Invoice Status: <strong className="text-content-primary uppercase font-mono">{invoice?.status}</strong></span>
                </div>
                <span className="text-[10px] text-content-muted font-mono">Invoice ID: {invoice?.id.slice(0, 16)}...</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
