/**
 * Prepares an uploaded logo in the browser: a resized logo for the sign-in
 * page and emails, and square app icons (the logo centred on white), all small
 * enough to store with the portal's settings.
 */

export interface PreparedLogo {
  brandLogo: string;
  brandIcon192: string;
  brandIcon512: string;
}

/** Limits match the server's (server/branding.ts), with a little room for base64 rounding. */
const LOGO_MAX = 190 * 1024;
const ICON_MAX: Record<192 | 512, number> = { 192: 38 * 1024, 512: 115 * 1024 };

const dataUrlBytes = (url: string) => Math.floor(((url.length - url.indexOf(',') - 1) * 3) / 4);

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file could not be opened as an image. Use a PNG, JPEG, WebP or SVG file.'));
    };
    img.src = url;
  });
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('This browser cannot prepare images.');
  ctx.imageSmoothingQuality = 'high';
  return { c, ctx };
}

function naturalSize(img: HTMLImageElement) {
  // SVGs without a size report 0; draw them at a sensible size
  return { w: img.naturalWidth || 800, h: img.naturalHeight || 400 };
}

/** The logo, at most 900×450, as PNG (or WebP if the PNG is too large). */
function makeLogo(img: HTMLImageElement): string {
  const { w, h } = naturalSize(img);
  let scale = Math.min(1, 900 / w, 450 / h);
  for (let attempt = 0; attempt < 6; attempt++) {
    const { c, ctx } = canvas(w * scale, h * scale);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const png = c.toDataURL('image/png');
    if (dataUrlBytes(png) <= LOGO_MAX) return png;
    const webp = c.toDataURL('image/webp', 0.9);
    if (webp.startsWith('data:image/webp') && dataUrlBytes(webp) <= LOGO_MAX) return webp;
    scale *= 0.75;
  }
  throw new Error('That logo is too detailed to store. Try a simpler or smaller file.');
}

/** A square icon: the logo centred on white with a margin. */
function makeIcon(img: HTMLImageElement, size: 192 | 512): string {
  const { w, h } = naturalSize(img);
  const { c, ctx } = canvas(size, size);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  const box = size * 0.84;
  const scale = Math.min(box / w, box / h);
  const dw = w * scale;
  const dh = h * scale;
  ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
  const png = c.toDataURL('image/png');
  if (dataUrlBytes(png) <= ICON_MAX[size]) return png;
  const jpeg = c.toDataURL('image/jpeg', 0.9);
  if (dataUrlBytes(jpeg) <= ICON_MAX[size]) return jpeg;
  return c.toDataURL('image/jpeg', 0.75);
}

export async function prepareLogo(file: File): Promise<PreparedLogo> {
  if (!/^image\//.test(file.type)) throw new Error('Choose an image file: PNG, JPEG, WebP or SVG.');
  if (file.size > 10 * 1024 * 1024) throw new Error('That file is over 10 MB. Choose a smaller image.');
  const img = await loadImage(file);
  return { brandLogo: makeLogo(img), brandIcon192: makeIcon(img, 192), brandIcon512: makeIcon(img, 512) };
}
