/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Eye, EyeOff, ArrowLeft, Sprout, ChevronRight } from 'lucide-react';
import { useBranding, displayName } from '../lib/branding';
import { loginSchema, LoginInput, passwordSchema } from '../lib/schemas';

interface LoginProps {
  onLoginSuccess: (token: string, user: any) => void;
}

const inputClass =
  'block h-11 w-full rounded-lg bg-primary px-3.5 text-md text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder outline-none focus:ring-2 focus:ring-brand aria-[invalid=true]:ring-error';

const primaryBtn =
  'inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-solid px-4 text-md font-semibold text-white shadow-xs hover:bg-brand-solid_hover disabled:cursor-not-allowed disabled:opacity-70';
const linkBtn = 'cursor-pointer text-sm font-semibold text-brand-secondary hover:text-brand-secondary_hover';

function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-lg bg-utility-red-50 px-3.5 py-3 text-sm text-utility-red-700 ring-1 ring-utility-red-200 ring-inset">
      {message}
    </div>
  );
}

async function postJson(url: string, body: unknown) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}

interface DemoAccount { role: string; label: string; description: string; username: string; demoKey: string }

/** On the demo portal only: one tap signs in as an admin, an investor or a farm manager. */
function DemoSignIn({ onLoginSuccess }: { onLoginSuccess: LoginProps['onLoginSuccess'] }) {
  const [accounts, setAccounts] = useState<DemoAccount[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch('/api/demo')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (live && Array.isArray(d?.accounts)) setAccounts(d.accounts); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  if (!accounts.length) return null;

  const signIn = async (a: DemoAccount) => {
    setBusy(a.username);
    setError(null);
    try {
      const data = await postJson('/api/auth/login', { username: a.username, password: a.demoKey });
      onLoginSuccess(data.token, data.user);
    } catch (err: any) {
      setError(err.message);
      setBusy(null);
    }
  };

  return (
    <div id="demo-sign-in" className="mt-6 flex flex-col gap-3">
      <div className="rounded-lg bg-brand-primary px-3.5 py-3 text-sm text-brand-secondary ring-1 ring-brand ring-inset">
        This is a demo with a made-up company. Choose a view to explore. Changes are cleared every night.
      </div>
      <ErrorBox message={error} />
      {accounts.map(a => (
        <button
          key={a.username}
          id={`demo-${a.role}`}
          type="button"
          disabled={!!busy}
          onClick={() => signIn(a)}
          className="flex w-full cursor-pointer items-center gap-3 rounded-lg bg-primary px-4 py-3 text-left shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover disabled:cursor-not-allowed disabled:opacity-70"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-md font-semibold text-primary">Continue as {a.label.toLowerCase()}</span>
            <span className="block text-sm text-tertiary">{a.description}</span>
          </span>
          {busy === a.username
            ? <Loader2 className="size-5 shrink-0 animate-spin text-fg-quaternary" aria-hidden="true" />
            : <ChevronRight className="size-5 shrink-0 text-fg-quaternary" aria-hidden="true" />}
        </button>
      ))}
      <div className="mt-2 flex items-center gap-3 text-sm text-tertiary">
        <span className="h-px flex-1 bg-border-secondary" aria-hidden="true" />
        or sign in with a username
        <span className="h-px flex-1 bg-border-secondary" aria-hidden="true" />
      </div>
    </div>
  );
}

/** "Forgot password?": asks for the username or email and sends the reset link. */
function ForgotPasswordForm({ onBack }: { onBack: () => void }) {
  const [identifier, setIdentifier] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const { branding } = useBranding();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) return setError('Enter your username or email address.');
    setBusy(true);
    setError(null);
    try {
      const data = await postJson('/api/auth/forgot-password', { identifier: identifier.trim() });
      setSentMessage(data.message || 'If that matches an account, we have emailed a link to choose a new password.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1 className="text-center text-display-xs font-semibold text-primary">Reset your password</h1>
      <p className="mt-2 text-center text-md text-tertiary">
        Enter your username or email address and we'll email you a link to choose a new password.
      </p>
      {sentMessage ? (
        <div className="mt-8 flex flex-col gap-5">
          <div role="status" className="rounded-lg bg-utility-green-50 px-3.5 py-3 text-sm text-utility-green-700 ring-1 ring-utility-green-200 ring-inset">
            {sentMessage}
          </div>
          <p className="text-sm text-tertiary">The link works once and stops working after an hour. Didn't get it? Wait a couple of minutes and ask again, or contact the {displayName(branding)} team.</p>
          <button type="button" onClick={onBack} className={primaryBtn}>Back to sign in</button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 flex flex-col gap-5" noValidate>
          <ErrorBox message={error} />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="id-identifier" className="text-sm font-medium text-secondary">Username or email</label>
            <input
              id="id-identifier"
              autoComplete="username"
              autoCapitalize="none"
              autoFocus
              placeholder="Enter your username or email"
              value={identifier}
              onChange={e => setIdentifier(e.target.value)}
              className={inputClass}
            />
          </div>
          <button id="btn-send-reset" type="submit" disabled={busy} className={primaryBtn}>
            {busy && <Loader2 className="size-5 animate-spin" aria-hidden="true" />}
            Email me a link
          </button>
          <button type="button" onClick={onBack} className={`${linkBtn} self-center`}>Back to sign in</button>
        </form>
      )}
    </>
  );
}

/** The page the reset email links to: choose a new password, then you're signed in. */
function ResetPasswordForm({ token, onLoginSuccess, onRequestNew }: { token: string; onLoginSuccess: LoginProps['onLoginSuccess']; onRequestNew: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkDead, setLinkDead] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = passwordSchema.safeParse(password);
    if (!check.success) return setError(check.error.issues[0]?.message || 'Choose a stronger password.');
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    setError(null);
    try {
      const data = await postJson('/api/auth/reset-password', { token, newPassword: password });
      window.history.replaceState(null, '', '/');
      onLoginSuccess(data.token, data.user);
    } catch (err: any) {
      setError(err.message);
      if (/expired|already been used/i.test(err.message)) setLinkDead(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1 className="text-center text-display-xs font-semibold text-primary">Choose a new password</h1>
      <p className="mt-2 text-center text-md text-tertiary">Use at least 8 characters, with at least one letter and one number.</p>
      <form onSubmit={submit} className="mt-8 flex flex-col gap-5" noValidate>
        <ErrorBox message={error} />
        {linkDead ? (
          <button type="button" onClick={onRequestNew} className={primaryBtn}>Ask for a new link</button>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="id-new-password" className="text-sm font-medium text-secondary">New password</label>
              <div className="relative">
                <input
                  id="id-new-password"
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  autoFocus
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className={`${inputClass} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShow(v => !v)}
                  aria-label={show ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-fg-quaternary hover:text-fg-quaternary_hover"
                >
                  {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="id-confirm-password" className="text-sm font-medium text-secondary">Type it again</label>
              <input
                id="id-confirm-password"
                type={show ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                className={inputClass}
              />
            </div>
            <button id="btn-reset" type="submit" disabled={busy} className={primaryBtn}>
              {busy && <Loader2 className="size-5 animate-spin" aria-hidden="true" />}
              Save password and sign in
            </button>
          </>
        )}
      </form>
    </>
  );
}

export default function Login({ onLoginSuccess }: LoginProps) {
  const resetToken = window.location.pathname === '/reset-password'
    ? new URLSearchParams(window.location.search).get('token') || ''
    : '';
  const [mode, setMode] = useState<'signin' | 'forgot' | 'reset'>(resetToken ? 'reset' : 'signin');
  const { branding, loaded } = useBranding();
  const company = displayName(branding);
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const backToSignIn = () => {
    if (window.location.pathname !== '/') window.history.replaceState(null, '', '/');
    setMode('signin');
  };
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Sign-in failed. Please try again.');
      onLoginSuccess(data.token, data.user);
    } catch (err: any) {
      setServerError(err.message || 'Sign-in failed. Please try again.');
    }
  };

  return (
    <div id="login-stage" className="flex min-h-screen bg-secondary">
      {/* Form side */}
      <div className="flex w-full flex-col px-4 py-8 sm:px-8 lg:w-1/2 lg:px-16">
        {branding.websiteUrl ? (
          <a
            href={branding.websiteUrl}
            className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-brand-secondary hover:text-brand-secondary_hover"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to {branding.websiteLabel}
          </a>
        ) : (
          <span className="h-5" aria-hidden="true" />
        )}

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[440px] rounded-2xl bg-primary px-6 py-8 shadow-xs ring-1 ring-secondary ring-inset sm:px-8 sm:py-10">
            {branding.logoUrl ? (
              <img src={branding.logoUrl} alt={company} className="mx-auto mb-5 h-24 w-auto max-w-full object-contain" />
            ) : loaded ? (
              <div className="mb-6 flex flex-col items-center gap-3">
                <span className="flex size-12 items-center justify-center rounded-xl bg-brand-solid text-white">
                  <Sprout className="size-6" aria-hidden="true" />
                </span>
                <span className="text-lg font-semibold text-primary">{company}</span>
              </div>
            ) : (
              <div className="mx-auto mb-5 h-24" aria-hidden="true" />
            )}
            {mode === 'forgot' && <ForgotPasswordForm onBack={backToSignIn} />}
            {mode === 'reset' && (
              <ResetPasswordForm
                token={resetToken}
                onLoginSuccess={onLoginSuccess}
                onRequestNew={() => { window.history.replaceState(null, '', '/'); setMode('forgot'); }}
              />
            )}
            {mode === 'signin' && <>
            <h1 className="text-center text-display-xs font-semibold text-primary">Welcome back</h1>
            <p className="mt-2 text-center text-md text-tertiary">Sign in to your {branding.companyName ? `${branding.companyName} ` : ''}investor portal.</p>

            <DemoSignIn onLoginSuccess={onLoginSuccess} />

            <form onSubmit={handleSubmit(onSubmit)} className="mt-8 flex flex-col gap-5" noValidate>
              <ErrorBox message={serverError} />

              <div className="flex flex-col gap-1.5">
                <label htmlFor="id-username" className="text-sm font-medium text-secondary">Username</label>
                <input
                  id="id-username"
                  autoComplete="username"
                  autoCapitalize="none"
                  placeholder="Enter your username"
                  aria-invalid={!!errors.username}
                  className={inputClass}
                  {...register('username')}
                />
                {errors.username && <p className="text-sm text-error-primary">{errors.username.message}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="id-password" className="text-sm font-medium text-secondary">Password</label>
                <div className="relative">
                  <input
                    id="id-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    aria-invalid={!!errors.password}
                    className={`${inputClass} pr-11`}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-fg-quaternary hover:text-fg-quaternary_hover"
                  >
                    {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                  </button>
                </div>
                {errors.password && <p className="text-sm text-error-primary">{errors.password.message}</p>}
              </div>

              <div className="-mt-1 flex justify-end">
                <button type="button" onClick={() => { setServerError(null); setMode('forgot'); }} className={linkBtn}>
                  Forgot password?
                </button>
              </div>

              <button
                id="btn-submit"
                type="submit"
                disabled={isSubmitting}
                className={`mt-1 ${primaryBtn}`}
              >
                {isSubmitting && <Loader2 className="size-5 animate-spin" aria-hidden="true" />}
                Sign in
              </button>
            </form>
            </>}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-tertiary">
          <span>© {new Date().getFullYear()} {company}</span>
          <a href="/privacy" className="font-medium text-tertiary underline underline-offset-4 hover:text-secondary">Privacy notice</a>
        </div>
      </div>

      {/* Brand side */}
      <div
        className="relative hidden overflow-hidden bg-brand-section lg:flex lg:w-1/2 lg:items-center lg:justify-center"
        aria-hidden="true"
      >
        <div
          className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, white 1px, transparent 1px), linear-gradient(to bottom, white 1px, transparent 1px)',
            backgroundSize: '48px 48px'
          }}
        />
        <div className="relative max-w-xl px-10 text-center">
          <h2 className="text-display-sm font-semibold text-white">Your farmland, in one place</h2>
          <p className="mt-4 text-lg text-white/80">
            See what you own, when your next payout is due, and the latest news from the estate managers.
          </p>
        </div>
      </div>
    </div>
  );
}
