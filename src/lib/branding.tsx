import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { applyBrandColor, DEFAULT_BRAND_COLOR } from './brandTheme';

/** The company's branding, as served by GET /api/branding. */
export interface Branding {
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

const FALLBACK: Branding = {
  companyName: '',
  portalName: 'Investor portal',
  websiteUrl: '',
  websiteLabel: '',
  brandColor: DEFAULT_BRAND_COLOR,
  logoUrl: null,
  iconUrl: '/brand/icon-192.png',
  themeColor: '#1b4332',
  setupRequired: false
};

const CACHE_KEY = 'portal_branding';

function cached(): Branding | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? { ...FALLBACK, ...JSON.parse(raw), setupRequired: false } : null;
  } catch {
    return null;
  }
}

interface BrandingState {
  branding: Branding;
  /** True once the server has answered (the cached copy is shown until then) */
  loaded: boolean;
  refresh: () => Promise<void>;
  /** Use branding the server already returned, e.g. after setup */
  set: (b: Branding) => void;
}

const BrandingContext = createContext<BrandingState>({
  branding: FALLBACK,
  loaded: false,
  refresh: async () => {},
  set: () => {}
});

function setHeadLink(rel: string, href: string) {
  let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    document.head.appendChild(link);
  }
  if (link.getAttribute('href') !== href) link.href = href;
}

/** Applies the branding to the browser tab, the app icon and the colours. */
function applyToPage(b: Branding) {
  document.title = b.companyName ? `${b.companyName} portal` : b.portalName;
  setHeadLink('icon', b.iconUrl);
  setHeadLink('apple-touch-icon', b.iconUrl);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', b.themeColor);
  applyBrandColor(b.brandColor);
}

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBranding] = useState<Branding>(() => cached() || FALLBACK);
  const [loaded, setLoaded] = useState(false);

  const set = useCallback((b: Branding) => {
    setBranding(b);
    setLoaded(true);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(b));
    } catch {
      /* private mode */
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/branding', { cache: 'no-store' });
      if (res.ok) set({ ...FALLBACK, ...(await res.json()) });
      else setLoaded(true);
    } catch {
      setLoaded(true);
    }
  }, [set]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    applyToPage(branding);
  }, [branding]);

  return <BrandingContext.Provider value={{ branding, loaded, refresh, set }}>{children}</BrandingContext.Provider>;
}

export function useBranding() {
  return useContext(BrandingContext);
}

/** The company's name, or the portal's name when no company name is set. */
export function displayName(b: Branding): string {
  return b.companyName || b.portalName;
}

/** A filesystem-safe prefix for downloads, e.g. "acme-farms". */
export function fileSlug(b: Branding): string {
  const slug = displayName(b).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return slug || 'portal';
}
