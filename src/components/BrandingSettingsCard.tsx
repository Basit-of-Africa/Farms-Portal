/** Settings → Branding: the company's name, website, colour and logo. */
import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Card } from './dashboard/kit';
import BrandFields, { BrandValues } from './BrandFields';
import { PreparedLogo } from '../lib/logoImage';
import { useBranding } from '../lib/branding';
import { toast } from './ui/sonner';
import type { SystemSettings } from '../types';

type AdminSettings = SystemSettings & { hasBrandLogo?: boolean };

export default function BrandingSettingsCard({ token, settings, onSaved }: { token: string; settings: AdminSettings; onSaved: () => void }) {
  const { branding, set } = useBranding();
  const initial = (): BrandValues => ({
    companyName: settings.companyName || '',
    websiteUrl: (settings.websiteUrl || '').replace(/^https?:\/\//, ''),
    brandColor: settings.brandColor || branding.brandColor,
    logoPreview: settings.hasBrandLogo ? branding.logoUrl : null
  });
  const [values, setValues] = useState<BrandValues>(initial);
  // undefined: logo unchanged; null: remove it; otherwise the new logo and icons
  const [logo, setLogo] = useState<PreparedLogo | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setValues(initial());
    setLogo(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.companyName, settings.websiteUrl, settings.brandColor, settings.hasBrandLogo]);

  const dirty =
    logo !== undefined ||
    values.companyName !== (settings.companyName || '') ||
    values.websiteUrl !== (settings.websiteUrl || '').replace(/^https?:\/\//, '') ||
    values.brandColor !== (settings.brandColor || branding.brandColor);

  const save = async () => {
    setError(null);
    setSaving(true);
    try {
      const body: Record<string, string> = {
        companyName: values.companyName,
        websiteUrl: values.websiteUrl,
        brandColor: values.brandColor
      };
      if (logo === null) Object.assign(body, { brandLogo: '', brandIcon192: '', brandIcon512: '' });
      else if (logo) Object.assign(body, logo);
      const res = await fetch('/api/admin/branding', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'The branding could not be saved.');
      set({ ...branding, ...data });
      setLogo(undefined);
      toast.success('Branding saved.');
      onSaved();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      title="Company and look"
      subtitle="How the portal, its emails and statements present your company."
      action={
        <button
          type="button"
          onClick={save}
          disabled={!dirty || saving}
          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-brand-solid px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving && <Loader2 className="size-4 animate-spin" />} Save branding
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        {error && (
          <div role="alert" className="rounded-lg bg-utility-red-50 px-4 py-3 text-sm text-utility-red-700 ring-1 ring-utility-red-200 ring-inset">
            {error}
          </div>
        )}
        <BrandFields
          idPrefix="settings-brand"
          value={values}
          onChange={(c) => setValues(v => ({ ...v, ...c }))}
          onLogo={setLogo}
        />
      </div>
    </Card>
  );
}
