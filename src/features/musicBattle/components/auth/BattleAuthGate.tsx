import React, { useState } from 'react';
import { Lock, LogIn, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import { NlStagLoader } from '../../../../components/common/NlStagLoader';
import { useAuthActionsOptional, useAuthSessionOptional } from '../../../../context/AuthContext';

export interface BattleAuthGateProps {
  children: React.ReactNode;
}

const GoogleGlyph: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    className="w-4 h-4 shrink-0"
    aria-hidden="true"
  >
    <path
      fill="currentColor"
      d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.49-1.73 4.37-5.27 4.37-3.17 0-5.76-2.63-5.76-5.89s2.59-5.89 5.76-5.89c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.08 14.69 3.15 12.17 3.15 7.21 3.15 3.2 7.18 3.2 12.15s4.01 9 8.97 9c5.18 0 8.61-3.64 8.61-8.77 0-.59-.06-1.04-.14-1.28Z"
    />
  </svg>
);

export const BattleAuthGate: React.FC<BattleAuthGateProps> = ({ children }) => {
  const auth = useAuthSessionOptional();
  const authActions = useAuthActionsOptional();
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // E2E / Offline bypass safety: when Supabase auth is not configured, allow entry immediately.
  if (!auth || !auth.isConfigured || !authActions) {
    return <>{children}</>;
  }

  if (auth.loading) {
    return (
      <div className="relative z-20 min-h-[60dvh] flex items-center justify-center px-4">
        <NlStagLoader variant="compact" label="Verifying NL account..." />
      </div>
    );
  }

  if (auth.user) {
    return <>{children}</>;
  }

  const handleGoogleSignIn = async (): Promise<void> => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    const res = await authActions.signInWithOAuth('google');
    if (res.error) {
      setErrorMsg(res.error);
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault();
    const cleanEmail = email.trim();
    if (
      authMode === 'signin' &&
      cleanEmail.length >= 6 &&
      !cleanEmail.includes('@') &&
      password.length === 0
    ) {
      setBusy(true);
      setErrorMsg(null);
      setStatusMsg(null);
      const res = await authActions.signInWithAdminPasscode(cleanEmail);
      setBusy(false);
      if (res.ok) {
        setEmail('');
        return;
      }
      setErrorMsg('Enter a valid email address and a password of at least 6 characters.');
      return;
    }

    if (!cleanEmail || password.length < 6) {
      setErrorMsg('Enter a valid email address and a password of at least 6 characters.');
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);

    if (authMode === 'signin') {
      const res = await authActions.signInWithPassword(cleanEmail, password);
      if (res.error) {
        setErrorMsg(res.error);
      }
      setBusy(false);
      return;
    }

    const res = await authActions.signUpWithPassword(cleanEmail, password, displayName.trim() || undefined);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not create account.');
    } else {
      setStatusMsg('Account created. If email confirmation is enabled, check your inbox or sign in now.');
    }
    setBusy(false);
  };

  return (
    <section
      aria-label="Music Battle Sign In Gate"
      className="relative z-20 min-h-[calc(100dvh-116px)] w-full flex items-center justify-center px-3 sm:px-4 py-6 sm:py-10"
    >
      <div className="gm-auth-gate-card w-full max-w-md p-6 sm:p-8 flex flex-col items-center text-center gap-5">
        <div className="flex flex-col items-center gap-2">
          <span className="w-12 h-12 rounded-xl bg-[#16120b] border border-[#D4AF37]/50 inline-flex items-center justify-center text-[#F3DF9C]">
            <ShieldCheck className="w-6 h-6" aria-hidden="true" />
          </span>
          <h1 className="gm-display-title text-3xl sm:text-4xl">MUSIC BATTLE</h1>
          <p className="text-sm text-[#C0C0C0] max-w-sm leading-relaxed">
            Sign in with your NL account to compete and rank live.
          </p>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="w-full rounded-lg border border-[#8B0000]/75 bg-[#8B0000]/20 px-3.5 py-2.5 text-xs text-[#F5F5F5] text-left"
          >
            {errorMsg}
          </div>
        ) : null}

        {statusMsg ? (
          <div
            role="status"
            className="w-full rounded-lg border border-[#228B22]/65 bg-[#228B22]/20 px-3.5 py-2.5 text-xs text-[#F5F5F5] text-left"
          >
            {statusMsg}
          </div>
        ) : null}

        <div className="w-full flex flex-col gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogleSignIn()}
            className="gm-cta-gold w-full min-h-[46px] px-4 py-2.5 inline-flex items-center justify-center gap-2.5 text-sm cursor-pointer"
          >
            <GoogleGlyph />
            <span>Continue with Google</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setShowEmailForm((prev) => !prev);
              setErrorMsg(null);
            }}
            className="gm-hud-btn w-full min-h-[44px] justify-center text-xs sm:text-sm"
          >
            <Mail className="w-4 h-4 text-[#F3DF9C]" aria-hidden="true" />
            <span>Email / Password or Sign Up</span>
          </button>
        </div>

        {showEmailForm ? (
          <form
            noValidate
            onSubmit={(e) => void handleEmailSubmit(e)}
            className="w-full pt-3 border-t border-[#D4AF37]/25 space-y-3 text-left"
          >
            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Authentication mode">
              <button
                type="button"
                aria-pressed={authMode === 'signin'}
                data-active={authMode === 'signin' ? 'true' : 'false'}
                onClick={() => {
                  setAuthMode('signin');
                  setErrorMsg(null);
                }}
                className="nl-mb-chrome-chip min-h-[44px] md:min-h-[38px] text-xs font-mono font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                aria-pressed={authMode === 'signup'}
                data-active={authMode === 'signup' ? 'true' : 'false'}
                onClick={() => {
                  setAuthMode('signup');
                  setErrorMsg(null);
                }}
                className="nl-mb-chrome-chip min-h-[44px] md:min-h-[38px] text-xs font-mono font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign Up</span>
              </button>
            </div>

            {authMode === 'signup' ? (
              <label className="block space-y-1">
                <span className="block text-[11px] font-mono uppercase tracking-wider text-[#C0C0C0]">
                  Display Name
                </span>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={40}
                  placeholder="Your arena name"
                  autoComplete="nickname"
                  className="gm-auth-input"
                />
              </label>
            ) : null}

            <label className="block space-y-1">
              <span className="block text-[11px] font-mono uppercase tracking-wider text-[#C0C0C0]">
                Email
              </span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                className="gm-auth-input"
              />
            </label>

            <label className="block space-y-1">
              <span className="block text-[11px] font-mono uppercase tracking-wider text-[#C0C0C0]">
                Password
              </span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                className="gm-auth-input"
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="gm-cta-crimson w-full min-h-[44px] inline-flex items-center justify-center gap-2 text-xs font-mono font-bold uppercase tracking-wider cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{busy ? 'Authenticating...' : authMode === 'signin' ? 'Sign In' : 'Create Account'}</span>
            </button>
          </form>
        ) : null}

        <button
          type="button"
          onClick={() => authActions.openAuthModal()}
          className="max-md:min-h-[44px] max-md:inline-flex max-md:items-center text-xs font-mono text-[#C0C0C0] hover:text-[#F3DF9C] underline underline-offset-4 cursor-pointer"
        >
          Open full NL Sign-In modal
        </button>
      </div>
    </section>
  );
};
