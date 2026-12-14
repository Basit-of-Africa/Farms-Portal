/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { loginSchema, LoginInput } from '../lib/schemas';

interface LoginProps {
  onLoginSuccess: (token: string, user: any) => void;
}

const inputClass =
  'block h-11 w-full rounded-lg bg-primary px-3.5 text-md text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder outline-none focus:ring-2 focus:ring-brand aria-[invalid=true]:ring-error';

export default function Login({ onLoginSuccess }: LoginProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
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
        <a
          href="https://www.adubiarofarms.com"
          className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-brand-secondary hover:text-brand-secondary_hover"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to adubiarofarms.com
        </a>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[440px] rounded-2xl bg-primary px-6 py-8 shadow-xs ring-1 ring-secondary ring-inset sm:px-8 sm:py-10">
            <img src="/logo.png" alt="Adubiaro Farms" width={444} height={317} className="mx-auto mb-5 h-24 w-auto" />
            <h1 className="text-center text-display-xs font-semibold text-primary">Welcome back</h1>
            <p className="mt-2 text-center text-md text-tertiary">Sign in to your Adubiaro investor portal.</p>

            <form onSubmit={handleSubmit(onSubmit)} className="mt-8 flex flex-col gap-5" noValidate>
              {serverError && (
                <div role="alert" className="rounded-lg bg-utility-red-50 px-3.5 py-3 text-sm text-utility-red-700 ring-1 ring-utility-red-200 ring-inset">
                  {serverError}
                </div>
              )}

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
                <button
                  type="button"
                  onClick={() => setShowHelp(v => !v)}
                  aria-expanded={showHelp}
                  className="cursor-pointer text-sm font-semibold text-brand-secondary hover:text-brand-secondary_hover"
                >
                  Forgot password?
                </button>
              </div>
              {showHelp && (
                <p className="-mt-2 rounded-lg bg-secondary px-3.5 py-3 text-sm text-tertiary">
                  Contact the Adubiaro team and we will email you new login details. For your safety, passwords can't be reset from this page.
                </p>
              )}

              <button
                id="btn-submit"
                type="submit"
                disabled={isSubmitting}
                className="mt-1 inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-solid px-4 text-md font-semibold text-white shadow-xs hover:bg-brand-solid_hover disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSubmitting && <Loader2 className="size-5 animate-spin" aria-hidden="true" />}
                Sign in
              </button>
            </form>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm text-tertiary">
          <span>© {new Date().getFullYear()} Adubiaro Farms</span>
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
