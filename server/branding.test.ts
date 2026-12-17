import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { SystemSettings } from '../src/types';
import {
  brandIndexHtml,
  websiteLabel,
  DEFAULT_BRAND_COLOR,
  brandName,
  buildManifest,
  iconMimeType,
  fileSlug,
  migrateBranding,
  normaliseHex,
  normaliseWebsite,
  parseImageDataUrl,
  publicBranding,
  themeColor,
  validateBranding
} from './branding';

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);
const pngDataUrl = `data:image/png;base64,${PNG_1PX.toString('base64')}`;

function settings(extra: Partial<SystemSettings> = {}): SystemSettings {
  return {
    databaseMode: 'auto',
    simulatedLatency: 0,
    enableNotifications: true,
    enableEmailSimulation: true,
    minimumPayoutRoi: 2.5,
    allowedCrops: [],
    portalName: 'Adubiaro Farm Portal',
    logoText: 'ADUBIARO',
    accentColor: 'emerald',
    announcementBanner: '',
    bannerType: 'none',
    ...extra
  };
}

test('colours and websites are normalised or refused', () => {
  assert.equal(normaliseHex('#1F6A45'), '#1f6a45');
  assert.equal(normaliseHex('abc'), '#aabbcc');
  assert.equal(normaliseHex('red'), null);
  assert.equal(normaliseWebsite('www.example.com'), 'https://www.example.com');
  assert.equal(normaliseWebsite('http://example.com/'), 'http://example.com');
  assert.equal(normaliseWebsite(''), '');
  assert.equal(normaliseWebsite('javascript:alert(1)'), null);
  assert.equal(normaliseWebsite('not a site'), null);
});

test('only real PNG, JPEG or WebP images under the limit are accepted', () => {
  assert.ok(parseImageDataUrl(pngDataUrl, 1024));
  assert.equal(parseImageDataUrl(pngDataUrl, 10), null, 'too large');
  assert.equal(parseImageDataUrl(`data:image/svg+xml;base64,${Buffer.from('<svg/>').toString('base64')}`, 1024), null, 'SVG');
  assert.equal(parseImageDataUrl(`data:image/jpeg;base64,${PNG_1PX.toString('base64')}`, 1024), null, 'PNG labelled as JPEG');
  assert.equal(parseImageDataUrl('https://example.com/logo.png', 1024), null);
});

test('an existing portal keeps its branding when it is migrated', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-'));
  fs.writeFileSync(path.join(dir, 'logo.png'), PNG_1PX);
  fs.writeFileSync(path.join(dir, 'icon-192.png'), PNG_1PX);
  const s = settings({ brevoSenderEmail: 'office@adubiaro.com' });

  assert.equal(migrateBranding(s, dir), true);
  assert.equal(s.setupCompleted, true);
  assert.equal(s.companyName, 'Adubiaro Farms');
  assert.equal(s.websiteUrl, 'https://www.adubiarofarms.com');
  assert.equal(s.brandColor, DEFAULT_BRAND_COLOR);
  assert.equal(s.brandLogo, pngDataUrl);
  assert.equal(s.brandIcon192, pngDataUrl);
  assert.equal(s.brandIcon512, undefined, 'a missing file is skipped');
  assert.equal(s.brevoSenderEmail, 'office@adubiaro.com', 'saved sender kept');
  assert.equal(s.brevoSenderName, 'Adubiaro Farms', 'old fallback saved');
  assert.equal(s.privacy?.controllerName, 'Adubiaro Farms');
  assert.equal(publicBranding(s).setupRequired, false);

  assert.equal(migrateBranding(s, dir), false, 'runs once');
});

test('a new install is left for the setup screen', () => {
  const s = settings({ portalName: 'Investor portal', logoText: '', setupCompleted: false });
  assert.equal(migrateBranding(s), false);
  assert.equal(s.companyName, undefined);
  const b = publicBranding(s);
  assert.equal(b.setupRequired, true);
  assert.equal(b.companyName, 'Investor portal');
  assert.equal(b.logoUrl, null);
});

test('branding changes are checked', () => {
  assert.match(validateBranding({ companyName: '  ' }).error || '', /company name/);
  assert.match(validateBranding({ brandColor: 'green' }).error || '', /colour/);
  assert.match(validateBranding({ websiteUrl: 'ftp://x' }).error || '', /website/);
  assert.match(validateBranding({ brandLogo: 'data:image/png;base64,AAAA' }).error || '', /logo/);
  const ok = validateBranding({ companyName: ' Acme Farms ', websiteUrl: 'acme.ng', brandColor: '#C2410C', brandLogo: pngDataUrl });
  assert.equal(ok.error, undefined);
  assert.deepEqual(ok.changes, { companyName: 'Acme Farms', websiteUrl: 'https://acme.ng', brandColor: '#c2410c', brandLogo: pngDataUrl });
  assert.deepEqual(validateBranding({ brandLogo: '' }).changes, { brandLogo: '' }, 'empty removes the logo');
});

test('names, file names, theme colour and app manifest follow the branding', () => {
  const s = settings({ companyName: 'Acme Farms & Co', portalName: 'Acme investor portal', brandColor: '#c2410c' });
  assert.equal(brandName(s), 'Acme Farms & Co');
  assert.equal(fileSlug(s), 'acme-farms-co');
  assert.equal(themeColor(s), '#742707');
  const m = buildManifest(s);
  assert.equal(m.name, 'Acme investor portal');
  assert.equal(m.short_name, 'Acme Farms & Co');
  assert.equal(m.background_color, '#742707', 'without a logo the load screen keeps the brand colour');
  assert.equal(buildManifest({ ...s, brandLogo: 'data:image/png;base64,AA==' }).background_color, '#ffffff', 'with a logo the load screen is white, like the icon');
  assert.equal(m.theme_color, '#742707');
  assert.equal(themeColor(settings()), '#1b4332', 'the default theme keeps its original value');
});

test('websiteLabel drops the scheme, www and trailing slash', () => {
  assert.equal(websiteLabel('https://www.adubiarofarms.com/'), 'adubiarofarms.com');
  assert.equal(websiteLabel('http://example.org/about'), 'example.org/about');
});

test('brandIndexHtml writes the company name, icon and colour into the page', () => {
  const html = '<title>Investor portal</title><link rel="icon" type="image/png" href="/brand/icon-192.png" /><meta name="theme-color" content="#1B4332" /><link rel="apple-touch-icon" href="/brand/icon-192.png" />';
  const out = brandIndexHtml(html, { companyName: 'Kola <Ridge>', brandColor: '#b45309', setupCompleted: true } as SystemSettings);
  assert.match(out, /<title>Kola &lt;Ridge&gt; portal<\/title>/);
  assert.match(out, /content="#6c3205"/);
  assert.equal((out.match(/href="\/brand\/icon-192\.png\?v=/g) || []).length, 2);
});

test('icons are declared with the image type they are stored as', () => {
  const jpeg = 'data:image/jpeg;base64,AA==';
  const png = 'data:image/png;base64,AA==';
  assert.equal(iconMimeType(jpeg), 'image/jpeg');
  assert.equal(iconMimeType(undefined), 'image/png', 'the default icons are PNG');
  const m = buildManifest(settings({ brandIcon512: jpeg, brandIcon192: png }));
  assert.deepEqual(m.icons.map(i => i.type), ['image/jpeg', 'image/png']);
  const html = '<link rel="icon" type="image/png" href="/x.png" /><link rel="apple-touch-icon" href="/x.png" />';
  assert.match(brandIndexHtml(html, { brandIcon192: jpeg, setupCompleted: true } as SystemSettings), /rel="icon" type="image\/jpeg"/);
});
