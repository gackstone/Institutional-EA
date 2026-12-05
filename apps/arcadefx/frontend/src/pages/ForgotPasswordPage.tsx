import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Mail, CheckCircle2, ArrowLeft, Loader2 } from 'lucide-react';
import { AuthLayout } from '../components/auth/AuthLayout';
import { REGISTRATION_URL } from '../config/appConfig';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSubmitted, setIsSubmitted] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    setError(null);
    setIsLoading(true);
    try {
      const redirectUrl = `${window.location.origin}/reset-password`;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: redirectUrl,
      });

      if (resetError) {
        throw resetError;
      }

      setIsSubmitted(true);
    } catch (err: any) {
      setError(err.message || 'Failed to dispatch password recovery email. Please check the address and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout
      title="RESET PASSWORD"
      subtitle="Enter your email to receive recovery instructions"
      metaTitle="Forgot Password — Arcade Fx Trading OS"
      metaDescription="Reset your Arcade Fx trading account password to regain access to your automated MT5 trade journals and performance metrics."
      canonicalPath="/forgot-password"
    >
      {/* Success Notification Card */}
      {isSubmitted ? (
        <div className="space-y-5 animate-in fade-in duration-300">
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-content-primary space-y-2">
            <div className="flex items-center space-x-2 font-bold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Recovery Link Dispatched</span>
            </div>
            <p className="text-[12px] leading-relaxed text-content-secondary">
              We have sent password recovery instructions to <strong className="text-content-primary">{email}</strong>. Please check your inbox and follow the secure link.
            </p>
          </div>

          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setIsSubmitted(false);
                setEmail('');
              }}
              className="w-full h-11 rounded-xl bg-surface-secondary hover:bg-surface border border-border text-content-primary text-xs font-semibold transition cursor-pointer"
            >
              Send to another email
            </button>

            <Link
              to="/login"
              className="flex items-center justify-center gap-2 w-full h-11 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold transition shadow-xs cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Log In</span>
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Error Message */}
          {error && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-xl bg-danger/10 border border-danger/30 text-xs text-danger font-medium animate-in fade-in duration-200"
            >
              {error}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* E-mail Input */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-content-secondary uppercase tracking-wider block">
                Email Address
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-content-muted absolute left-3.5 pointer-events-none" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full h-11 sm:h-12 bg-surface-secondary border border-border text-content-primary placeholder:text-content-muted rounded-xl pl-10 pr-4 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all shadow-2xs"
                />
              </div>
            </div>

            {/* Primary Submit Button */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full h-11 sm:h-12 rounded-xl bg-primary hover:bg-primary-hover active:scale-[0.99] text-white font-extrabold text-xs uppercase tracking-wider shadow-sm disabled:opacity-50 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Dispatching Link...</span>
                  </>
                ) : (
                  <span>Send Recovery Link</span>
                )}
              </button>
            </div>
          </form>

          {/* Switch back to Log In */}
          <div className="pt-6 text-xs text-content-secondary font-medium flex items-center justify-between border-t border-border mt-5">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-primary hover:text-primary-hover hover:underline font-bold transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Log In</span>
            </Link>

            <a
              href={REGISTRATION_URL}
              className="text-content-muted hover:text-content-primary transition"
            >
              Need an account?
            </a>
          </div>
        </>
      )}
    </AuthLayout>
  );
};

export default ForgotPasswordPage;
