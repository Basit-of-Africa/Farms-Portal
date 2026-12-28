/**
 * First-run setup for a new portal: the setup code, the company's branding,
 * the first admin account and (optionally) email sending. Shown until it is
 * finished; existing portals never see it.
 */
import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Loader2 } from 'lucide-react';
import { CheckCircle } from '@untitledui/icons';
import { cx } from '@/utils/cx';
import BrandFields, { BrandValues, FieldLabel, fieldInputCls } from './BrandFields';
import { PreparedLogo } from '../lib/logoImage';
import { useBranding } from '../lib/branding';
import { DEFAULT_BRAND_COLOR, applyBrandColor } from '../lib/brandTheme';
import { passwordSchema } from '../lib/schemas';
import type { User } from '../types';

type Step = 'code' | 'company' | 'admin' | 'email';
const STEPS: { id: Step; label: string }[] = [
  { id: 'code', label: 'Setup code' },
  { id: 'company', label: 'Your company' },
  { id: 'admin', label: 'Your account' },
  { id: 'email', label: 'Emails' }
];

const primaryBtn =
  'inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-brand-solid px-5 text-md font-semibold text-white shadow-xs hover:bg-brand-solid_hover disabled:cursor-not-allowed disabled:opacity-60';
const backBtn = 'inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-tertiary hover:bg-primary_hover hover:text-secondary';

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err: any = new Error(data.error || 'Something went wrong. Please try again.');
    err.step = data.step;
    throw err;
  }
  return data;
}

function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-lg bg-utility-red-50 px-3.5 py-3 text-sm text-utility-red-700 ring-1 ring-utility-red-200 ring-inset">
      {message}
    </div>
  );
}

export default function SetupScreen({ onDone }: { onDone: (token: string, user: User) => void }) {
  const { set } = useBranding();
  const [step, setStep] = useState<Step>('code');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [code, setCode] = useState('');
  const [brand, setBrand] = useState<BrandValues>({ companyName: '', websiteUrl: '', brandColor: DEFAULT_BRAND_COLOR, logoPreview: null });
  const [logo, setLogo] = useState<PreparedLogo | null>(null);
  const [admin, setAdmin] = useState({ name: '', username: 'admin', email: '', password: '', confirm: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [emailChoice, setEmailChoice] = useState<'later' | 'brevo'>('later');
  const [brevo, setBrevo] = useState({ apiKey: '', senderEmail: '' });

  const index = STEPS.findIndex(s => s.id === step);
  const go = (s: Step) => {
    setError(null);
    setStep(s);
    window.scrollTo(0, 0);
  };

  const checkCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!code.trim()) return setError('Enter the setup code.');
    setBusy(true);
    try {
      await postJson('/api/setup/check-code', { code });
      go('company');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const nextFromCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (!brand.companyName.trim()) return setError('Enter the company name.');
    applyBrandColor(brand.brandColor);
    go('admin');
  };

  const nextFromAdmin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!admin.name.trim()) return setError('Enter your name.');
    if (!/^[a-z0-9._-]{3,32}$/i.test(admin.username.trim())) return setError('Choose a username of 3 to 32 letters, numbers, dots, dashes or underscores.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admin.email.trim())) return setError('Enter a valid email address.');
    const pw = passwordSchema.safeParse(admin.password);
    if (!pw.success) return setError(pw.error.issues[0].message);
    if (admin.password !== admin.confirm) return setError('The two passwords do not match.');
    go('email');
  };

  const finish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const data = await postJson('/api/setup/complete', {
        code,
        companyName: brand.companyName,
        websiteUrl: brand.websiteUrl,
        brandColor: brand.brandColor,
        ...(logo || {}),
        admin: { name: admin.name, username: admin.username, email: admin.email, password: admin.password },
        email: emailChoice === 'brevo'
          ? { serviceType: 'brevo', brevoApiKey: brevo.apiKey, brevoSenderEmail: brevo.senderEmail }
          : { serviceType: 'later' }
      });
      if (data.branding) set(data.branding);
      onDone(data.token, data.user);
    } catch (err: any) {
      setError(err.message);
      if (err.step && err.step !== step) setStep(err.step);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div id="setup-stage" className="min-h-screen bg-secondary px-4 py-8 sm:px-8">
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-6">
        <header>
          <h1 className="text-display-xs font-semibold text-primary">Set up your portal</h1>
          <p className="mt-1 text-md text-tertiary">A few details and your investors' portal is ready. You can change all of this later in Settings.</p>
        </header>

        <ol className="grid grid-cols-4 gap-2" aria-label="Setup steps">
          {STEPS.map((s, i) => (
            <li key={s.id} aria-current={s.id === step ? 'step' : undefined} className="flex flex-col gap-2">
              <span className={cx('h-1 rounded-full', i <= index ? 'bg-brand-solid' : 'bg-quaternary')} />
              <span className={cx('flex items-center gap-1 text-xs font-medium sm:text-sm', i === index ? 'text-brand-secondary' : 'text-tertiary')}>
                {i < index && <CheckCircle className="size-4 shrink-0" aria-hidden="true" />}
                {s.label}
              </span>
            </li>
          ))}
        </ol>

        <div className="rounded-2xl bg-primary px-5 py-6 shadow-xs ring-1 ring-secondary ring-inset sm:px-8 sm:py-8">
          {step === 'code' && (
            <form onSubmit={checkCode} className="flex flex-col gap-5" noValidate>
              <div>
                <h2 className="text-lg font-semibold text-primary">Enter the setup code</h2>
                <p className="mt-1 text-sm text-tertiary">
                  This makes sure only the person who installed the portal can set it up. The code is in the server log (look for "setup code"), or it is the <code className="rounded bg-secondary px-1">SETUP_CODE</code> value if one was set.
                </p>
              </div>
              <ErrorBox message={error} />
              <FieldLabel label="Setup code" htmlFor="setup-code">
                <input
                  id="setup-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  className={cx(fieldInputCls, 'h-11 font-mono tracking-widest uppercase')}
                  placeholder="e.g. 3F9A1C7E"
                />
              </FieldLabel>
              <div className="flex justify-end">
                <button id="btn-setup-code" type="submit" disabled={busy} className={primaryBtn}>
                  {busy && <Loader2 className="size-5 animate-spin" />} Continue
                </button>
              </div>
            </form>
          )}

          {step === 'company' && (
            <form onSubmit={nextFromCompany} className="flex flex-col gap-5" noValidate>
              <div>
                <h2 className="text-lg font-semibold text-primary">Your company</h2>
                <p className="mt-1 text-sm text-tertiary">Investors see this on the sign-in page, in emails and on their statements.</p>
              </div>
              <ErrorBox message={error} />
              <BrandFields idPrefix="setup-brand" value={brand} onChange={(c) => setBrand(b => ({ ...b, ...c }))} onLogo={setLogo} />
              <div className="flex justify-end">
                <button id="btn-setup-company" type="submit" className={primaryBtn}>Continue</button>
              </div>
            </form>
          )}

          {step === 'admin' && (
            <form onSubmit={nextFromAdmin} className="flex flex-col gap-5" noValidate>
              <div>
                <h2 className="text-lg font-semibold text-primary">Your admin account</h2>
                <p className="mt-1 text-sm text-tertiary">You'll use this to sign in and add investors, estates and payouts.</p>
              </div>
              <ErrorBox message={error} />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <FieldLabel label="Your name" htmlFor="setup-name">
                  <input id="setup-name" autoComplete="name" value={admin.name} onChange={(e) => setAdmin({ ...admin, name: e.target.value })} className={fieldInputCls} />
                </FieldLabel>
                <FieldLabel label="Email" htmlFor="setup-email">
                  <input id="setup-email" type="email" autoComplete="email" value={admin.email} onChange={(e) => setAdmin({ ...admin, email: e.target.value })} className={fieldInputCls} />
                </FieldLabel>
                <FieldLabel label="Username" htmlFor="setup-username" hint="What you type to sign in.">
                  <input id="setup-username" autoComplete="username" autoCapitalize="none" value={admin.username} onChange={(e) => setAdmin({ ...admin, username: e.target.value })} className={fieldInputCls} />
                </FieldLabel>
                <div className="hidden md:block" />
                <FieldLabel label="Password" htmlFor="setup-password" hint="At least 8 characters, with a letter and a number.">
                  <div className="relative">
                    <input
                      id="setup-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={admin.password}
                      onChange={(e) => setAdmin({ ...admin, password: e.target.value })}
                      className={cx(fieldInputCls, 'pr-11')}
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
                </FieldLabel>
                <FieldLabel label="Repeat password" htmlFor="setup-confirm">
                  <input
                    id="setup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={admin.confirm}
                    onChange={(e) => setAdmin({ ...admin, confirm: e.target.value })}
                    className={fieldInputCls}
                  />
                </FieldLabel>
              </div>
              <div className="flex justify-between">
                <button type="button" onClick={() => go('company')} className={backBtn}><ArrowLeft className="size-4" /> Back</button>
                <button id="btn-setup-admin" type="submit" className={primaryBtn}>Continue</button>
              </div>
            </form>
          )}

          {step === 'email' && (
            <form onSubmit={finish} className="flex flex-col gap-5" noValidate>
              <div>
                <h2 className="text-lg font-semibold text-primary">Emails to investors</h2>
                <p className="mt-1 text-sm text-tertiary">The portal emails investors their login details, payout notices and farm updates. You can set this up now or later.</p>
              </div>
              <ErrorBox message={error} />
              <div className="flex flex-col gap-3" role="radiogroup" aria-label="Email sending">
                {([
                  ['brevo', 'Send emails with Brevo', 'Recommended. You need a Brevo account, its API key and a sender address you have verified there.'],
                  ['later', 'Set up later', "Until then, emails are recorded under Messages but not sent."]
                ] as const).map(([id, title, desc]) => (
                  <label
                    key={id}
                    className={cx(
                      'flex cursor-pointer items-start gap-3 rounded-xl p-4 ring-1 ring-inset',
                      emailChoice === id ? 'bg-brand-primary_alt ring-2 ring-brand' : 'ring-secondary hover:bg-primary_hover'
                    )}
                  >
                    <input type="radio" name="email-choice" checked={emailChoice === id} onChange={() => setEmailChoice(id)} className="mt-1 size-4 accent-[var(--color-brand-600)]" />
                    <span>
                      <span className="block text-sm font-semibold text-primary">{title}</span>
                      <span className="block text-sm text-tertiary">{desc}</span>
                    </span>
                  </label>
                ))}
              </div>
              {emailChoice === 'brevo' && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <FieldLabel label="Brevo API key" htmlFor="setup-brevo-key">
                    <input id="setup-brevo-key" type="password" autoComplete="off" value={brevo.apiKey} onChange={(e) => setBrevo({ ...brevo, apiKey: e.target.value })} className={fieldInputCls} placeholder="xkeysib-…" />
                  </FieldLabel>
                  <FieldLabel label="Send from" htmlFor="setup-brevo-sender" hint="Must be verified in your Brevo account.">
                    <input id="setup-brevo-sender" type="email" value={brevo.senderEmail} onChange={(e) => setBrevo({ ...brevo, senderEmail: e.target.value })} className={fieldInputCls} placeholder="noreply@yourcompany.com" />
                  </FieldLabel>
                </div>
              )}
              <div className="flex justify-between">
                <button type="button" onClick={() => go('admin')} className={backBtn}><ArrowLeft className="size-4" /> Back</button>
                <button id="btn-setup-finish" type="submit" disabled={busy} className={primaryBtn}>
                  {busy && <Loader2 className="size-5 animate-spin" />} Finish setup
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
