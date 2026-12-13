import React, { useEffect, useState } from 'react';
import { Farm, User } from '../types';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Field, FormActions, SavedNotice, controlClass, textareaClass } from './ui/fields';
import { FormError } from './ui/form';

/** Event that opens this dialog: window.dispatchEvent(new Event(OPEN_FARM_UPDATE_EVENT)) */
export const OPEN_FARM_UPDATE_EVENT = 'open-farm-update';

const UPDATE_TYPES: { value: string; label: string }[] = [
  { value: 'general', label: 'General' },
  { value: 'planting', label: 'Planting' },
  { value: 'growth', label: 'Growth' },
  { value: 'maintenance', label: 'Maintenance' },
  { value: 'harvest', label: 'Harvest' },
  { value: 'weather', label: 'Weather' },
  { value: 'pest', label: 'Pests or disease' },
  { value: 'milestone', label: 'Milestone' }
];

interface FarmUpdateDialogProps {
  token: string;
  onPosted: () => void;
}

/** Lets an admin post an update to an estate's owners (optionally to some of them only). */
export default function FarmUpdateDialog({ token, onPosted }: FarmUpdateDialogProps) {
  const [open, setOpen] = useState(false);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [farmId, setFarmId] = useState('');
  const [owners, setOwners] = useState<User[]>([]);
  const [title, setTitle] = useState('');
  const [updateType, setUpdateType] = useState('general');
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [onlySome, setOnlySome] = useState(false);
  const [recipientIds, setRecipientIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    const handler = () => {
      setOpen(true);
      setSaved(null);
      setError(null);
    };
    window.addEventListener(OPEN_FARM_UPDATE_EVENT, handler);
    return () => window.removeEventListener(OPEN_FARM_UPDATE_EVENT, handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    fetch('/api/farms', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => (res.ok ? res.json() : []))
      .then((list: Farm[]) => {
        setFarms(list);
        setFarmId(id => id || list[0]?.id || '');
      })
      .catch(() => setError('Could not load the estates. Close this and try again.'));
  }, [open, token]);

  useEffect(() => {
    if (!open || !farmId) return;
    setRecipientIds([]);
    fetch(`/api/farms/${farmId}/investors`, { headers: { Authorization: `Bearer ${token}` } })
      .then(res => (res.ok ? res.json() : []))
      .then(setOwners)
      .catch(() => setOwners([]));
  }, [open, farmId, token]);

  const toggleRecipient = (id: string) =>
    setRecipientIds(ids => (ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (onlySome && recipientIds.length === 0) {
      setError('Choose at least one owner, or send it to everyone.');
      return;
    }
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const form = new FormData();
      form.append('title', title);
      form.append('updateType', updateType);
      form.append('body', body);
      if (photo) form.append('image', photo);
      form.append('caption', caption);
      form.append('isPublished', 'true');
      if (onlySome) form.append('targetInvestorIds', JSON.stringify(recipientIds));

      const res = await fetch(`/api/updates/farm/${farmId}/new`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'The update could not be posted. Please try again.');

      setSaved(onlySome ? `Posted. ${recipientIds.length} ${recipientIds.length === 1 ? 'owner has' : 'owners have'} been emailed.` : 'Posted. The estate’s owners have been emailed.');
      setTitle('');
      setBody('');
      setPhoto(null);
      setCaption('');
      setOnlySome(false);
      setRecipientIds([]);
      onPosted();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-xl overflow-y-auto rounded-xl">
        <DialogHeader>
          <DialogTitle>Post a farm update</DialogTitle>
          <DialogDescription>The estate’s owners see it on their dashboard and get an email.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <SavedNotice message={saved} />
          <FormError message={error} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field id="update-farm" label="Estate">
              <select id="update-farm" value={farmId} onChange={e => setFarmId(e.target.value)} className={controlClass}>
                {farms.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </Field>
            <Field id="update-type" label="Type">
              <select id="update-type" value={updateType} onChange={e => setUpdateType(e.target.value)} className={controlClass}>
                {UPDATE_TYPES.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field id="update-title" label="Headline">
            <input id="update-title" type="text" required placeholder="e.g. Second weeding finished" value={title} onChange={e => setTitle(e.target.value)} className={controlClass} />
          </Field>
          <Field id="update-body" label="What happened">
            <textarea id="update-body" rows={4} required value={body} onChange={e => setBody(e.target.value)} className={textareaClass} />
          </Field>
          <Field id="update-photo" label="Photo" optional>
            <input
              id="update-photo"
              type="file"
              accept="image/*"
              onChange={e => setPhoto(e.target.files?.[0] || null)}
              className="w-full text-sm text-foreground file:mr-3 file:h-9 file:px-3 file:rounded-md file:border file:border-input file:bg-card file:text-sm file:font-semibold file:text-foreground hover:file:bg-muted file:cursor-pointer"
            />
          </Field>
          {photo && (
            <Field id="update-caption" label="Photo caption" optional>
              <input id="update-caption" type="text" value={caption} onChange={e => setCaption(e.target.value)} className={controlClass} />
            </Field>
          )}

          <fieldset className="flex flex-col gap-1">
            <legend className="text-sm font-medium text-foreground mb-1.5">Send to</legend>
            <label className="flex items-center gap-2.5 text-sm text-foreground min-h-[32px] cursor-pointer">
              <input type="radio" name="update-audience" checked={!onlySome} onChange={() => setOnlySome(false)} className="h-4 w-4 accent-[var(--primary)]" />
              Everyone who owns a farm in this estate
            </label>
            <label className="flex items-center gap-2.5 text-sm text-foreground min-h-[32px] cursor-pointer">
              <input type="radio" name="update-audience" checked={onlySome} onChange={() => setOnlySome(true)} className="h-4 w-4 accent-[var(--primary)]" />
              Only some owners
            </label>
          </fieldset>
          {onlySome && (
            <div className="rounded-lg border border-border max-h-44 overflow-y-auto divide-y divide-border">
              {owners.length === 0 ? (
                <p className="p-3 text-sm text-muted-foreground">Nobody owns a farm in this estate yet.</p>
              ) : (
                owners.map(o => (
                  <label key={o.id} className="flex items-center gap-2.5 px-3 min-h-[40px] text-sm text-foreground cursor-pointer hover:bg-muted/50">
                    <input type="checkbox" checked={recipientIds.includes(o.id)} onChange={() => toggleRecipient(o.id)} className="h-4 w-4 accent-[var(--primary)]" />
                    {o.name}
                  </label>
                ))
              )}
            </div>
          )}

          <FormActions submitLabel="Post update" busy={busy} busyLabel="Posting…" onCancel={() => setOpen(false)} disabled={!farmId} />
        </form>
      </DialogContent>
    </Dialog>
  );
}
