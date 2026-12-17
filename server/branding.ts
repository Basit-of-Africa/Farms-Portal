/**
 * Company branding: names, website, colour and logo, stored in the system
 * settings so one codebase can run a portal for any company.
 */
import fs from 'fs';
import path from 'path';
import type { SystemSettings } from '../src/types';

/** The brand colour the built-in theme was designed around (Untitled UI brand-600). */
export const DEFAULT_BRAND_COLOR = '#1f6a45';

export const DEFAULT_PORTAL_NAME = 'Investor portal';

/**
 * Databases created before branding moved into settings all belong to the
 * first customer. They get these values once, so their portal looks the same.
 */
export const LEGACY_BRAND = {
  companyName: 'Adubiaro Farms',
  websiteUrl: 'https://www.adubiarofarms.com',
  senderName: 'Adubiaro Farms',
  senderEmail: 'noreply@adubiaro.com',
  assetsDir: path.join(process.cwd(), 'server', 'legacy-brand')
};

/** Icons used until a company uploads its own logo. */
export const DEFAULT_ICONS_DIR = path.join(process.cwd(), 'server', 'default-brand');

/** Raw size limits for stored images (they are kept base64-encoded in settings). */
export const LOGO_MAX_BYTES = 200 * 1024;
export const ICON_MAX_BYTES = { 192: 40 * 1024, 512: 120 * 1024 } as const;

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** The company's name for emails, PDFs and the sign-in page. */
export function brandName(settings: Partial<SystemSettings> | undefined): string {
  return (settings?.companyName || '').trim() || (settings?.portalName || '').trim() || DEFAULT_PORTAL_NAME;
}

export function portalName(settings: Partial<SystemSettings> | undefined): string {
  return (settings?.portalName || '').trim() || DEFAULT_PORTAL_NAME;
}

/** A filesystem-safe prefix for downloads, e.g. "acme-farms". */
export function fileSlug(settings: Partial<SystemSettings> | undefined): string {
  const slug = brandName(settings).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return slug || 'portal';
}

/** "#1F6A45", "1f6a45" or "#1f6" → "#1f6a45"; anything else → null. */
export function normaliseHex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let v = value.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{3}$/.test(v)) v = v.split('').map(c => c + c).join('');
  return /^[0-9a-f]{6}$/.test(v) ? `#${v}` : null;
}

/** A website address with a scheme, or null if it does not look like one. */
export function normaliseWebsite(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  if (!v) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) return null;
    return url.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

/** The website without the scheme, for display: "www.example.com". */
export function websiteLabel(url: string | undefined): string {
  return (url || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
}

export interface ParsedImage {
  mime: string;
  buffer: Buffer;
}

/** Decodes a PNG, JPEG or WebP data URL within a size limit. SVG is refused (it can carry scripts). */
export function parseImageDataUrl(value: unknown, maxBytes: number): ParsedImage | null {
  if (typeof value !== 'string') return null;
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value.trim());
  if (!m || !IMAGE_TYPES.includes(m[1])) return null;
  const buffer = Buffer.from(m[2], 'base64');
  if (buffer.length === 0 || buffer.length > maxBytes) return null;
  // Check the file really is the type it claims to be
  const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8;
  const isWebp = buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  const ok = (m[1] === 'image/png' && isPng) || (m[1] === 'image/jpeg' && isJpeg) || (m[1] === 'image/webp' && isWebp);
  return ok ? { mime: m[1], buffer } : null;
}

/**
 * The dark colour used for the phone status bar and installed-app splash:
 * the default theme keeps its original value, other brand colours are darkened.
 */
export function themeColor(settings: Partial<SystemSettings> | undefined): string {
  const hex = normaliseHex(settings?.brandColor) || DEFAULT_BRAND_COLOR;
  if (hex === DEFAULT_BRAND_COLOR) return '#1b4332';
  const n = parseInt(hex.slice(1), 16);
  const dark = (c: number) => Math.round(c * 0.6).toString(16).padStart(2, '0');
  return `#${dark(n >> 16)}${dark((n >> 8) & 255)}${dark(n & 255)}`;
}

/** A short stable tag that changes when the logo or icons change, for cache-busting URLs. */
export function brandVersion(settings: Partial<SystemSettings> | undefined): string {
  const s = `${settings?.brandLogo?.length || 0}:${(settings?.brandLogo || '').slice(-24)}:${(settings?.brandIcon512 || '').slice(-24)}`;
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export interface PublicBranding {
  companyName: string;
  portalName: string;
  websiteUrl: string;
  websiteLabel: string;
  brandColor: string;
  logoUrl: string | null;
  iconUrl: string;
  themeColor: string;
  setupRequired: boolean;
}

/** What anyone, signed in or not, may know about the portal's branding. */
export function publicBranding(settings: Partial<SystemSettings> | undefined): PublicBranding {
  const v = brandVersion(settings);
  return {
    companyName: brandName(settings),
    portalName: portalName(settings),
    websiteUrl: settings?.websiteUrl || '',
    websiteLabel: websiteLabel(settings?.websiteUrl),
    brandColor: normaliseHex(settings?.brandColor) || DEFAULT_BRAND_COLOR,
    logoUrl: settings?.brandLogo ? `/brand/logo?v=${v}` : null,
    iconUrl: `/brand/icon-192.png?v=${v}`,
    themeColor: themeColor(settings),
    setupRequired: settings?.setupCompleted === false
  };
}

function readAsDataUrl(file: string, mime: string): string | undefined {
  try {
    return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
  } catch {
    return undefined;
  }
}

/**
 * Brings settings saved before branding existed up to date. A database with no
 * setupCompleted flag predates the setup screen, so it is an existing portal:
 * it is marked as set up and given the first customer's branding, unless it
 * already has its own. Returns true if anything changed.
 */
export function migrateBranding(settings: SystemSettings, assetsDir = LEGACY_BRAND.assetsDir): boolean {
  if (settings.setupCompleted !== undefined) return false;
  settings.setupCompleted = true;
  if (!settings.companyName) settings.companyName = LEGACY_BRAND.companyName;
  if (settings.websiteUrl === undefined) settings.websiteUrl = LEGACY_BRAND.websiteUrl;
  if (!settings.brandColor) settings.brandColor = DEFAULT_BRAND_COLOR;
  if (!settings.brandLogo) settings.brandLogo = readAsDataUrl(path.join(assetsDir, 'logo.png'), 'image/png');
  if (!settings.brandIcon192) settings.brandIcon192 = readAsDataUrl(path.join(assetsDir, 'icon-192.png'), 'image/png');
  if (!settings.brandIcon512) settings.brandIcon512 = readAsDataUrl(path.join(assetsDir, 'icon-512.png'), 'image/png');
  // Older versions fell back to these sender details when none were saved
  if (!settings.brevoSenderName) settings.brevoSenderName = LEGACY_BRAND.senderName;
  if (!settings.brevoSenderEmail) settings.brevoSenderEmail = LEGACY_BRAND.senderEmail;
  if (!settings.smtpFrom) settings.smtpFrom = `${LEGACY_BRAND.senderName} <${LEGACY_BRAND.senderEmail}>`;
  if (!settings.privacy?.controllerName) {
    settings.privacy = { ...(settings.privacy || {}), controllerName: settings.companyName } as SystemSettings['privacy'];
  }
  return true;
}

export interface BrandingInput {
  companyName?: unknown;
  portalName?: unknown;
  websiteUrl?: unknown;
  brandColor?: unknown;
  /** A data URL to set, '' to remove, or undefined to leave as it is */
  brandLogo?: unknown;
  brandIcon192?: unknown;
  brandIcon512?: unknown;
}

/**
 * Checks branding sent by an admin and returns the settings to change, or an
 * error to show. Fields that are not sent are left alone.
 */
export function validateBranding(input: BrandingInput): { changes: Partial<SystemSettings>; error?: string } {
  const changes: Partial<SystemSettings> = {};
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);

  if (input.companyName !== undefined) {
    const v = text(input.companyName, 80);
    if (!v) return { changes, error: 'Enter the company name.' };
    changes.companyName = v;
  }
  if (input.portalName !== undefined) {
    const v = text(input.portalName, 80);
    if (!v) return { changes, error: 'Enter a name for the portal.' };
    changes.portalName = v;
  }
  if (input.websiteUrl !== undefined) {
    const v = normaliseWebsite(input.websiteUrl);
    if (v === null) return { changes, error: 'Enter the website as an address, such as www.example.com, or leave it empty.' };
    changes.websiteUrl = v;
  }
  if (input.brandColor !== undefined) {
    const v = normaliseHex(input.brandColor);
    if (!v) return { changes, error: 'Choose a brand colour, such as #1f6a45.' };
    changes.brandColor = v;
  }
  const images: [keyof BrandingInput, 'brandLogo' | 'brandIcon192' | 'brandIcon512', number, string][] = [
    ['brandLogo', 'brandLogo', LOGO_MAX_BYTES, 'The logo'],
    ['brandIcon192', 'brandIcon192', ICON_MAX_BYTES[192], 'The app icon'],
    ['brandIcon512', 'brandIcon512', ICON_MAX_BYTES[512], 'The app icon']
  ];
  for (const [key, field, max, label] of images) {
    const v = input[key];
    if (v === undefined) continue;
    if (v === '' || v === null) {
      changes[field] = '';
      continue;
    }
    if (!parseImageDataUrl(v, max)) {
      return { changes, error: `${label} must be a PNG, JPEG or WebP image under ${Math.round(max / 1024)} KB.` };
    }
    changes[field] = (v as string).trim();
  }
  return { changes };
}

/**
 * The web app manifest for installing the portal as an app, built from the
 * branding so each company's app has its own name and icon.
 */
/** The image type of a stored icon, read from its data URL; the default icons are PNG. */
export function iconMimeType(dataUrl: string | undefined): string {
  const m = /^data:(image\/(?:png|jpeg|webp));base64,/i.exec(dataUrl || '');
  return m ? m[1].toLowerCase() : 'image/png';
}

export function buildManifest(settings: Partial<SystemSettings> | undefined) {
  const v = brandVersion(settings);
  const name = portalName(settings);
  return {
    name,
    short_name: (settings?.companyName || name).slice(0, 24),
    description: `Investor and manager portal for ${brandName(settings)}`,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    // With a logo, the load screen is white like the icon's own background, so
    // the logo shows on its own instead of inside a white square. The default
    // icon is a green tile, which sits on the brand colour instead.
    background_color: settings?.brandLogo ? '#ffffff' : themeColor(settings),
    theme_color: themeColor(settings),
    icons: [
      { src: `/brand/icon-512.png?v=${v}`, sizes: '512x512', type: iconMimeType(settings?.brandIcon512), purpose: 'any' },
      { src: `/brand/icon-192.png?v=${v}`, sizes: '192x192', type: iconMimeType(settings?.brandIcon192), purpose: 'any' }
    ]
  };
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/**
 * Writes the company's name, icon and colour into the page itself, so the
 * browser tab and link previews are right before the app has loaded.
 */
export function brandIndexHtml(html: string, settings: SystemSettings): string {
  const b = publicBranding(settings);
  const title = escapeHtml(b.companyName ? `${b.companyName} portal` : b.portalName);
  const icon = escapeHtml(b.iconUrl);
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/(<meta name="theme-color" content=")[^"]*(")/, `$1${escapeHtml(b.themeColor)}$2`)
    .replace(/(<link rel="icon" type=")[^"]*(")/, `$1${iconMimeType(settings.brandIcon192)}$2`)
    .replace(/(<link rel="(?:icon|apple-touch-icon)"[^>]*href=")[^"]*(")/g, `$1${icon}$2`);
}
