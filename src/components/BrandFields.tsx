/**
 * The company's branding fields: name, website, colour and logo. Used by
 * Settings → Branding and by the first-run setup screen.
 */
import React, { useRef, useState } from 'react';
import { Trash01, Upload01 } from '@untitledui/icons';
import { Loader2 } from 'lucide-react';
import { cx } from '@/utils/cx';
import { prepareLogo, PreparedLogo } from '../lib/logoImage';
import { DEFAULT_BRAND_COLOR, brandShades } from '../lib/brandTheme';

export interface BrandValues {
  companyName: string;
  websiteUrl: string;
  brandColor: string;
  /** What to show as the current logo: a URL or a data URL, or null for none */
  logoPreview: string | null;
}

/** A few starting points; any colour can be typed or picked. */
const PRESETS = [DEFAULT_BRAND_COLOR, '#0e7490', '#1d4ed8', '#7c3aed', '#be123c', '#c2410c', '#a16207', '#334155'];

export const fieldInputCls =
  'h-10 w-full rounded-lg bg-primary px-3 text-sm text-primary shadow-xs ring-1 ring-primary ring-inset placeholder:text-placeholder focus:outline-hidden focus:ring-2 focus:ring-brand';

export function FieldLabel({ label, hint, htmlFor, children }: { label: string; hint?: React.ReactNode; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-secondary">{label}</label>
      {children}
      {hint && <span className="text-sm text-tertiary">{hint}</span>}
    </div>
  );
}

const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v);

export default function BrandFields({
  value,
  onChange,
  onLogo,
  idPrefix = 'brand'
}: {
  value: BrandValues;
  onChange: (changes: Partial<BrandValues>) => void;
  /** Called with the prepared logo and icons, or null when the logo is removed */
  onLogo: (logo: PreparedLogo | null) => void;
  idPrefix?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [hexText, setHexText] = useState(value.brandColor);

  const setColor = (hex: string) => {
    setHexText(hex);
    if (isHex(hex)) onChange({ brandColor: hex.toLowerCase() });
  };

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setLogoError(null);
    setBusy(true);
    try {
      const prepared = await prepareLogo(file);
      onLogo(prepared);
      onChange({ logoPreview: prepared.brandLogo });
    } catch (err: any) {
      setLogoError(err.message || 'That logo could not be used.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const shades = brandShades(isHex(value.brandColor) ? value.brandColor : DEFAULT_BRAND_COLOR);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FieldLabel label="Company name" htmlFor={`${idPrefix}-company`} hint="Shown on the sign-in page, in emails and on statements.">
          <input
            id={`${idPrefix}-company`}
            type="text"
            value={value.companyName}
            onChange={(e) => onChange({ companyName: e.target.value })}
            className={fieldInputCls}
            placeholder="e.g. Green Valley Farms"
            maxLength={80}
          />
        </FieldLabel>
        <FieldLabel label="Website (optional)" htmlFor={`${idPrefix}-website`} hint="The sign-in page links back to it.">
          <input
            id={`${idPrefix}-website`}
            type="text"
            inputMode="url"
            value={value.websiteUrl}
            onChange={(e) => onChange({ websiteUrl: e.target.value })}
            className={fieldInputCls}
            placeholder="www.example.com"
          />
        </FieldLabel>
      </div>

      <FieldLabel label="Logo" hint="PNG, JPEG, WebP or SVG. It is also used, on a white square, as the app icon.">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex h-24 w-full items-center justify-center rounded-lg bg-secondary px-4 ring-1 ring-secondary ring-inset sm:w-56">
            {value.logoPreview ? (
              <img src={value.logoPreview} alt="Current logo" className="max-h-20 max-w-full object-contain" />
            ) : (
              <span className="text-sm text-tertiary">No logo yet</span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileRef}
              id={`${idPrefix}-logo`}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="sr-only"
              onChange={(e) => choose(e.target.files?.[0])}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover disabled:opacity-50"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Upload01 className="size-4" />}
              {value.logoPreview ? 'Choose another logo' : 'Upload logo'}
            </button>
            {value.logoPreview && (
              <button
                type="button"
                onClick={() => { onLogo(null); onChange({ logoPreview: null }); }}
                className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-tertiary hover:bg-primary_hover hover:text-secondary"
              >
                <Trash01 className="size-4" /> Remove
              </button>
            )}
          </div>
        </div>
        {logoError && <p role="alert" className="text-sm text-error-primary">{logoError}</p>}
      </FieldLabel>

      <FieldLabel label="Brand colour" htmlFor={`${idPrefix}-color-hex`} hint="Used for buttons, the side menu and charts.">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Pick a brand colour"
              value={isHex(value.brandColor) ? value.brandColor : DEFAULT_BRAND_COLOR}
              onChange={(e) => setColor(e.target.value)}
              className="size-10 cursor-pointer rounded-lg border-0 bg-transparent p-0"
            />
            <input
              id={`${idPrefix}-color-hex`}
              type="text"
              value={hexText}
              onChange={(e) => setColor(e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`)}
              aria-invalid={!isHex(hexText)}
              className={cx(fieldInputCls, 'w-28 font-mono')}
              maxLength={7}
            />
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Suggested colours">
            {PRESETS.map(c => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Use ${c}`}
                aria-pressed={value.brandColor === c}
                className={cx('size-7 cursor-pointer rounded-full ring-offset-2 ring-offset-bg-primary', value.brandColor === c ? 'ring-2 ring-fg-secondary' : 'ring-1 ring-black/10')}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>
        {shades && (
          <div className="mt-1 flex items-center gap-3" aria-hidden="true">
            <span className="flex h-9 w-28 items-center rounded-lg px-3 text-xs font-semibold text-white" style={{ backgroundColor: shades.shades.deep }}>
              Side menu
            </span>
            <span className="inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-semibold text-white" style={{ backgroundColor: shades.palette['600'] }}>
              Button
            </span>
            <span className="text-sm font-semibold" style={{ color: shades.palette['700'] }}>Link</span>
          </div>
        )}
      </FieldLabel>
    </div>
  );
}
