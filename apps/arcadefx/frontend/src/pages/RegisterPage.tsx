import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Lock, Mail, Eye, EyeOff, Loader2 } from 'lucide-react';
import { trackEvent } from '../services/analytics';
import { AuthLayout } from '../components/auth/AuthLayout';
import { resolveSubscriptionSelection, subscriptionPath } from '../utils/subscriptionSelection';
import { REGISTRATION_URL } from '../config/appConfig';

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedRedirect = searchParams.get('redirect');
  const selectionResult = resolveSubscriptionSelection(searchParams);
  const defaultRedirect = selectionResult.selection && (searchParams.has('plan') || searchParams.has('payment_method'))
    ? subscriptionPath(selectionResult.selection)
    : '/#pricing';
  const redirectUrl = requestedRedirect?.startsWith('/') && !requestedRedirect.startsWith('//') ? requestedRedirect : defaultRedirect;
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [agreedToTerms, setAgreedToTerms] = useState<boolean>(false);
  const [isAgeConfirmed, setIsAgeConfirmed] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectionResult.error) {
      setError(selectionResult.error);
      return;
    }
    if (!isAgeConfirmed) {
      setError('You must confirm that you are at least 18 years of age.');
      return;
    }
    if (!agreedToTerms) {
      setError('You must read and agree to the draft Terms of Service and Risk Disclosures.');
      return;
    }

    setError(null);
    setIsLoading(true);
    try {
      const res = await register({
        email,
        password,
        firstName: 'Trader',
        lastName: '',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        currency: 'USD',
      });

      trackEvent('register');

      if (res.requiresEmailConfirmation) {
        navigate(`/welcome?emailPending=true&redirect=${encodeURIComponent(redirectUrl)}`);
      } else {
        navigate(redirectUrl === '/dashboard' ? '/welcome' : redirectUrl);
      }
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOAuth = (provider: 'google' | 'facebook' | 'twitter') => {
    alert(`Social sign-up with ${provider.charAt(0).toUpperCase() + provider.slice(1)} is configured via your connected Supabase OAuth project.`);
  };

  return (
    <AuthLayout
      title="SIGN UP"
      subtitle="Start automating your MetaTrader 5 performance journals"
      metaTitle="Sign Up — Arcade Fx Trading OS"
      metaDescription="Create your Arcade Fx account to automate MetaTrader 5 trade journaling, evaluate setup expectancies, and maintain psychological discipline."
      canonicalPath="/register"
    >
      {/* Error Message */}
      {(searchParams.has('plan') || searchParams.has('payment_method')) && selectionResult.selection && (
        <div className="mb-4 rounded-xl border border-primary/25 bg-primary/5 p-3.5 text-xs text-content-secondary" role="status">
          Selected package: <strong className="text-content-primary">{selectionResult.selection.interval === 'year' ? 'Annual · $300 USD' : 'Monthly · $50 USD'}</strong>
          <span className="block mt-1">Payment method: Binance USDT (TRC20). You can change your package before checkout.</span>
        </div>
      )}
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

        {/* Password Input with Visibility Toggle */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-content-secondary uppercase tracking-wider block">
            Create Password
          </label>
          <div className="relative flex items-center">
            <Lock className="w-4 h-4 text-content-muted absolute left-3.5 pointer-events-none" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full h-11 sm:h-12 bg-surface-secondary border border-border text-content-primary placeholder:text-content-muted rounded-xl pl-10 pr-11 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition-all shadow-2xs"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3.5 p-1 text-content-muted hover:text-content-primary transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Age Gate Checkbox */}
        <div className="pt-1">
          <label className="flex items-start gap-2.5 select-none cursor-pointer text-xs text-content-secondary">
            <input
              type="checkbox"
              required
              checked={isAgeConfirmed}
              onChange={e => setIsAgeConfirmed(e.target.checked)}
              className="w-4 h-4 mt-0.5 rounded text-primary bg-surface-secondary border border-border focus:ring-2 focus:ring-primary/30 accent-primary cursor-pointer shrink-0"
            />
            <span className="text-[11px] sm:text-xs text-content-secondary leading-normal">
              I confirm that I am at least <strong className="text-content-primary">18 years of age</strong> and not a resident of any restricted or sanctioned country.
            </span>
          </label>
        </div>

        {/* Terms of Service & Risk Disclaimer Checkbox */}
        <div className="pt-1">
          <label className="flex items-start gap-2.5 select-none cursor-pointer text-xs text-content-secondary">
            <input
              type="checkbox"
              required
              checked={agreedToTerms}
              onChange={e => setAgreedToTerms(e.target.checked)}
              className="w-4 h-4 mt-0.5 rounded text-primary bg-surface-secondary border border-border focus:ring-2 focus:ring-primary/30 accent-primary cursor-pointer shrink-0"
            />
            <span className="text-[11px] sm:text-xs text-content-muted leading-normal">
              I accept the{' '}
              <Link to="/terms" target="_blank" className="text-primary hover:text-primary-hover underline font-semibold transition">
                Terms of Service
              </Link>
              ,{' '}
              <Link to="/disclaimer" target="_blank" className="text-primary hover:text-primary-hover underline font-semibold transition">
                Risk Disclaimer
              </Link>
              , and{' '}
              <Link to="/privacy" target="_blank" className="text-primary hover:text-primary-hover underline font-semibold transition">
                Privacy Policy
              </Link>
              .
            </span>
          </label>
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
                <span>Creating Account...</span>
              </>
            ) : (
              <span>Create Account</span>
            )}
          </button>
        </div>
      </form>

      {/* Social OAuth Icons Row */}
      <div className="pt-5 border-t border-border mt-5">
        <div className="text-center mb-3">
          <span className="text-[11px] font-semibold text-content-muted uppercase tracking-wider">
            Or sign up with
          </span>
        </div>
        <div className="flex items-center justify-center gap-3">
          {/* Facebook */}
          <button
            type="button"
            onClick={() => handleOAuth('facebook')}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#1877F2] hover:bg-[#166fe5] flex items-center justify-center text-white text-base font-bold shadow-xs hover:scale-105 active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            aria-label="Continue with Facebook"
          >
            f
          </button>
          {/* Google */}
          <button
            type="button"
            onClick={() => handleOAuth('google')}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-surface-secondary border border-border shadow-xs hover:bg-surface flex items-center justify-center hover:scale-105 active:scale-95 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            aria-label="Continue with Google"
          >
            <svg className="w-4.5 h-4.5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
          </button>
          {/* Twitter / X */}
          <button
            type="button"
            onClick={() => handleOAuth('twitter')}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-surface-secondary border border-border text-content-primary shadow-xs hover:bg-surface hover:scale-105 active:scale-95 flex items-center justify-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
            aria-label="Continue with Twitter"
          >
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
          </button>
        </div>
      </div>

      {/* Switch to Sign In */}
      <div className="pt-5 text-center text-xs text-content-secondary font-medium">
        Have an account?{' '}
        <a href={REGISTRATION_URL} className="text-primary hover:text-primary-hover hover:underline font-bold transition">
          Log in
        </a>
      </div>
    </AuthLayout>
  );
};

export default RegisterPage;
