import React, { useState } from 'react';
import { ArrowLeft, Droplets, Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAuthErrorMessage } from '../lib/firebase';

type AuthMode = 'signin' | 'signup' | 'reset';

const LOGIN_HERO_SRC = '/src/assets/images/aqua_login_hero_1798697036667.jpg';

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

interface LoginPageProps {
  initialMode?: 'signin' | 'signup';
  onModeChange?: (mode: 'signin' | 'signup') => void;
}

export function LoginPage({ initialMode = 'signin', onModeChange }: LoginPageProps) {
  const { signInWithEmail, signUpWithEmail, signInWithGoogle, sendResetEmail } = useAuth();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [heroError, setHeroError] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
    setInfoMessage(null);
    if (next === 'signin' || next === 'signup') {
      onModeChange?.(next);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!email.trim()) {
      setError('Enter your email address.');
      return;
    }

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        await sendResetEmail(email);
        setInfoMessage(
          `Password reset link sent to ${email.trim()}. Check your inbox and spam folder.`
        );
      } catch (err) {
        setError(getAuthErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'signup' && fullName.trim().length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail(fullName, email, password);
      }
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfoMessage(null);
    setGoogleSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const isBusy = submitting || googleSubmitting;

  return (
    <div className="min-h-screen bg-[#070D14] text-slate-100 grid lg:grid-cols-12 items-stretch">
      {/* Left Architectural Image Panel */}
      <aside className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-between overflow-hidden bg-[#0A131F] border-r border-slate-800/70">
        {!heroError ? (
          <img
            src={LOGIN_HERO_SRC}
            alt="Calm dark municipal water basin at dusk with concentric ripples"
            referrerPolicy="no-referrer"
            onError={() => setHeroError(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#0F2438] via-[#091522] to-[#050A10]"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#050A10]/95 via-[#070D14]/45 to-[#050A10]/65"
        />

        <div className="relative z-10 p-10 xl:p-12">
          <div className="inline-flex items-center gap-2.5 text-slate-100">
            <Droplets className="w-5 h-5 text-sky-400 shrink-0" />
            <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap">
              Aqua Connect
            </span>
          </div>
        </div>

        <div className="relative z-10 p-10 xl:p-12 max-w-xl">
          <h1 className="text-4xl xl:text-5xl font-semibold tracking-tight text-slate-50 leading-[1.12] mb-5">
            Report water issues. Track every repair.
          </h1>
          <p className="text-base text-slate-300 leading-relaxed mb-8">
            Submit leaks, outages, low pressure, or water quality complaints directly to your
            municipal water board and follow real-time dispatch updates from one place.
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400 border-t border-slate-700/60 pt-5">
            <span>Direct ticket tracking</span>
            <span aria-hidden="true">·</span>
            <span>Ward-level dispatch</span>
            <span aria-hidden="true">·</span>
            <span>Verified resident updates</span>
          </div>
        </div>
      </aside>

      {/* Right Authentication Form Panel */}
      <main className="lg:col-span-6 xl:col-span-5 flex flex-col justify-between px-6 py-8 sm:px-10 lg:px-14 xl:px-16 bg-[#070D14]">
        {/* Mobile wordmark */}
        <div className="flex items-center justify-between lg:justify-end">
          <div className="inline-flex lg:hidden items-center gap-2 text-slate-100">
            <Droplets className="w-5 h-5 text-sky-400 shrink-0" />
            <span className="font-display text-base font-semibold tracking-tight whitespace-nowrap">
              Aqua Connect
            </span>
          </div>
          <span className="text-xs text-slate-500 font-mono whitespace-nowrap">
            Resident Portal
          </span>
        </div>

        <div className="w-full max-w-sm mx-auto my-10">
          {mode === 'reset' ? (
            <div className="mb-7">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors mb-5 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to sign in
              </button>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-50 mb-2">
                Reset your password
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                Enter the email address registered with your account and we will send a password
                reset link.
              </p>
            </div>
          ) : (
            <div className="mb-7">
              <h2 className="text-2xl font-semibold tracking-tight text-slate-50 mb-2">
                {mode === 'signin' ? 'Sign in to Aqua Connect' : 'Create your account'}
              </h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                {mode === 'signin'
                  ? 'Access your submitted water complaints and live status updates.'
                  : 'Register as a resident to file and monitor municipal water reports.'}
              </p>

              {/* Segmented mode switch */}
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 gap-1 p-1 mt-6 rounded-lg bg-[#0E1722] border border-slate-800/80"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  onClick={() => switchMode('signin')}
                  className={`py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'signin'
                      ? 'bg-[#172536] text-slate-50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signup'}
                  onClick={() => switchMode('signup')}
                  className={`py-2 px-3 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'signup'
                      ? 'bg-[#172536] text-slate-50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Create account
                </button>
              </div>
            </div>
          )}

          {mode !== 'reset' && (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isBusy}
                className="w-full h-11 inline-flex items-center justify-center gap-2.5 px-4 rounded-lg border border-slate-700/80 bg-[#0D1622] hover:bg-[#132030] text-sm font-medium text-slate-100 transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
              >
                {googleSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                ) : (
                  <GoogleMark />
                )}
                Continue with Google
              </button>

              <div className="relative my-6 flex items-center">
                <div className="flex-1 border-t border-slate-800" />
                <span className="px-3 text-xs text-slate-500 whitespace-nowrap">
                  or continue with email
                </span>
                <div className="flex-1 border-t border-slate-800" />
              </div>
            </>
          )}

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200 leading-relaxed"
            >
              {error}
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="mb-5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 leading-relaxed"
            >
              {infoMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'signup' && (
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Full name
                </label>
                <input
                  id="auth-fullname"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0D1622] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none transition-colors"
                  required
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                maxLength={160}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full h-11 px-3.5 rounded-lg bg-[#0D1622] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none transition-colors"
                required
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-slate-300"
                  >
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-xs text-sky-400 hover:text-sky-300 transition-colors whitespace-nowrap"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signin' ? 'Enter your password' : 'At least 6 characters'}
                    className="w-full h-11 pl-3.5 pr-11 rounded-lg bg-[#0D1622] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-0 top-0 h-11 w-11 inline-flex items-center justify-center text-slate-400 hover:text-slate-200 transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full h-11 mt-2 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'signin' && 'Sign in'}
              {mode === 'signup' && 'Create account'}
              {mode === 'reset' && 'Send reset link'}
            </button>
          </form>

          {mode === 'signup' && (
            <p className="mt-4 text-xs text-slate-400 leading-relaxed">
              After creating an account, check your inbox to verify your email address before
              submitting complaints. Google Sign-in accounts are verified automatically.
            </p>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 border-t border-slate-800/60 pt-5">
          <span>Aqua Connect</span>
          <span>Secured by Firebase Authentication</span>
        </footer>
      </main>
    </div>
  );
}
