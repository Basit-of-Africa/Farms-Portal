/**
 * Turns one brand colour into the shades the app uses: Untitled UI's
 * brand-50…950 palette and the --brand-* variables in index.css.
 *
 * The default colour keeps the hand-picked shades in theme.css and index.css,
 * so a portal using it looks exactly as designed.
 */

export const DEFAULT_BRAND_COLOR = '#1f6a45';

type RGB = [number, number, number];

function hexToRgb(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

const toHex = ([r, g, b]: RGB) => '#' + [r, g, b].map(c => Math.round(c).toString(16).padStart(2, '0')).join('');

/** Mixes a colour towards white (amount > 0) or black (amount < 0); amount is 0…1. */
function mix(rgb: RGB, amount: number): RGB {
  const target = amount > 0 ? 255 : 0;
  const t = Math.abs(amount);
  return rgb.map(c => c + (target - c) * t) as RGB;
}

/** Untitled UI palette steps, with the brand colour as step 600. */
const PALETTE: [string, number][] = [
  ['50', 0.93], ['100', 0.85], ['200', 0.7], ['300', 0.5], ['400', 0.3], ['500', 0.12],
  ['600', 0], ['700', -0.2], ['800', -0.37], ['900', -0.48], ['950', -0.68]
];

/** The --brand-* shades used by the menu and older screens. */
const SHADES: [string, number][] = [
  ['ink', -0.8], ['deep', -0.5], ['dark', -0.37], ['mid', 0], ['hover', 0.12], ['light', 0.3],
  ['soft', 0.5], ['pale', 0.62], ['mist', 0.78], ['tint', 0.9]
];

export interface BrandShades {
  palette: Record<string, string>;
  shades: Record<string, string>;
}

export function brandShades(hex: string): BrandShades | null {
  const base = hexToRgb(hex);
  if (!base) return null;
  return {
    palette: Object.fromEntries(PALETTE.map(([k, a]) => [k, toHex(mix(base, a))])),
    shades: Object.fromEntries(SHADES.map(([k, a]) => [k, toHex(mix(base, a))]))
  };
}

const ORIGINAL_SHADES: Record<string, string> = {
  ink: '#07140e', deep: '#143427', dark: '#1b4332', mid: '#2d6a4f', hover: '#40916c', light: '#52b788',
  soft: '#74c69d', pale: '#a9c7b6', mist: '#cfe3d7', tint: '#e8f5e9'
};

/** A named shade as [r, g, b], for places that cannot use CSS (such as PDFs). */
export function brandRgb(hex: string, shade: keyof typeof ORIGINAL_SHADES): RGB {
  const value = isDefaultColor(hex) ? ORIGINAL_SHADES[shade] : brandShades(hex)?.shades[shade] || ORIGINAL_SHADES[shade];
  return hexToRgb(value) as RGB;
}

export function isDefaultColor(hex: string | undefined): boolean {
  return !hex || hex.toLowerCase() === DEFAULT_BRAND_COLOR;
}

/** Applies the brand colour to the page, or removes any override for the default colour. */
export function applyBrandColor(hex: string | undefined, root: HTMLElement = document.documentElement) {
  const keys = [...PALETTE.map(([k]) => `--color-brand-${k}`), ...SHADES.map(([k]) => `--brand-${k}`)];
  const shades = isDefaultColor(hex) ? null : brandShades(hex as string);
  if (!shades) {
    keys.forEach(k => root.style.removeProperty(k));
    return;
  }
  Object.entries(shades.palette).forEach(([k, v]) => root.style.setProperty(`--color-brand-${k}`, v));
  Object.entries(shades.shades).forEach(([k, v]) => root.style.setProperty(`--brand-${k}`, v));
}
