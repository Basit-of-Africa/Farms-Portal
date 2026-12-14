/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Upload, Camera, Trash2, Loader2, X } from 'lucide-react';
import { ChevronRight, Plus, RefreshCw01, Upload01 } from '@untitledui/icons';
import { Badge } from '@/components/base/badges/badges';
import { cx } from '@/utils/cx';
import { PageTitle } from './ui/summary';
import { Card, EmptyNote, MetricCard, compactNaira } from './dashboard/kit';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { User, Farm } from '../types';
import CommentsSection from './CommentsSection';
import { getRelativeTime } from '../utils/time';
import { readJsonResponse, shrinkImage, emailOutcome } from '../lib/utils';
import { farmUpdateSchema, FarmUpdateInput, farmDocumentSchema, FarmDocumentInput } from '../lib/schemas';
import { Button } from './ui/button';
import { Input, NativeSelect, Textarea } from './ui/input';
import { Checkbox } from './ui/checkbox';
import { Label } from './ui/label';
import { FormField } from './ui/form';
import { toast } from './ui/sonner';

interface ManagerDashboardProps {
  user: User;
  token: string;
  onSelectFarm: (farmId: string) => void;
  triggerRefreshSignal: () => void;
  refreshSignal: number;
}

const secondaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-secondary shadow-xs ring-1 ring-primary ring-inset hover:bg-primary_hover cursor-pointer disabled:opacity-50';
const primaryBtn = 'inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand-solid px-3.5 text-sm font-semibold text-white shadow-xs hover:bg-brand-solid_hover cursor-pointer';

const UPDATE_TYPE_LABEL: Record<string, string> = {
  general: 'General update',
  planting: 'Planting',
  growth: 'Growth report',
  harvest: 'Harvest',
  maintenance: 'Maintenance',
  weather: 'Weather',
  pest: 'Pest control',
  milestone: 'Milestone'
};

const DOC_CATEGORY_LABEL: Record<string, string> = {
  report: 'Report',
  certificate: 'Certificate',
  legal: 'Legal document',
  other: 'Other'
};

export default function ManagerDashboard({ user, token, onSelectFarm, triggerRefreshSignal, refreshSignal }: ManagerDashboardProps) {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [loading, setLoading] = useState(true);
  const [farmId, setFarmId] = useState('');
  const [feed, setFeed] = useState<any[]>([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedLimit, setFeedLimit] = useState(5);
  const [dialog, setDialog] = useState<null | 'update' | 'doc'>(null);
  const [insights, setInsights] = useState<Record<string, { invested: number; farms: number }>>({});

  const auth = { Authorization: `Bearer ${token}` };

  const fetchFeed = async () => {
    try {
      setFeedLoading(true);
      const res = await fetch('/api/updates/manager', { headers: auth });
      if (res.ok) {
        const data = await res.json();
        data.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setFeed(data);
      }
    } finally {
      setFeedLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await fetch('/api/farms', { headers: auth });
        if (!res.ok) throw new Error('We could not load your farms.');
        const data = await res.json();
        setFarms(data);
        setFarmId(id => id || data[0]?.id || '');
      } catch (err: any) {
        toast.error(err.message);
      } finally {
        setLoading(false);
      }
    })();
    fetchFeed();
    fetch('/api/admin/users/insights', { headers: auth })
      .then(r => (r.ok ? r.json() : {}))
      .then(setInsights)
      .catch(() => setInsights({}));
  }, [token, refreshSignal]);

  const since30 = Date.now() - 30 * 24 * 3600 * 1000;
  const recentCount = feed.filter(u => new Date(u.createdAt).getTime() >= since30).length;
  const lastPosted = feed[0]?.createdAt as string | undefined;
  const totalPlots = farms.reduce((n, f) => n + (f.totalPlots || 0), 0);
  const investorRows = Object.values(insights).filter(i => i.farms > 0);
  const capital = investorRows.reduce((n, i) => n + (i.invested || 0), 0);
  const updatesByFarm = useMemo(() => {
    const m = new Map<string, string>();
    feed.forEach(u => { if (!m.has(u.farmId)) m.set(u.farmId, u.createdAt); });
    return m;
  }, [feed]);
  const close = () => setDialog(null);
  const farmPicker = (
    <FormField id="mgr-farm" label="Estate">
      <NativeSelect value={farmId} onChange={e => setFarmId(e.target.value)}>
        {farms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
      </NativeSelect>
    </FormField>
  );

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center p-12" role="status" aria-label="Loading">
        <Loader2 className="h-8 w-8 animate-spin text-fg-quaternary" />
      </div>
    );
  }

  return (
    <div id="manager-dashboard-container" className="flex flex-col gap-6">
      <PageTitle
        title="Overview"
        subtitle="Post updates and documents for the estates you manage. Owners on the estate are notified."
        actions={farms.length > 0 && (
          <>
            <button type="button" className={secondaryBtn} onClick={() => setDialog('doc')}><Upload01 className="size-4" /> Upload document</button>
            <button type="button" className={primaryBtn} onClick={() => setDialog('update')}><Plus className="size-4" /> Post update</button>
          </>
        )}
      />

      {farms.length === 0 ? (
        <Card>
          <EmptyNote>No estates are assigned to you yet. An administrator needs to assign you before you can post updates.</EmptyNote>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <MetricCard label="Estates" value={farms.length} footnote={`${totalPlots} ${totalPlots === 1 ? 'farm' : 'farms'} in total`} />
            <MetricCard label="Owners" value={investorRows.length} footnote="Investors with a farm on your estates" />
            <MetricCard label="Capital invested" value={compactNaira(capital)} footnote="On the estates you manage" />
            <MetricCard
              label="Updates, last 30 days"
              value={recentCount}
              tone={recentCount === 0 ? 'warning' : undefined}
              footnote={lastPosted ? `Last posted ${getRelativeTime(lastPosted)}` : 'Nothing posted yet'}
            />
          </div>

          <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
            <div className="order-2 flex min-w-0 flex-1 flex-col gap-6 xl:order-none">
              <Card
                title="Recent updates"
                subtitle="What owners see on their dashboards"
                action={
                  <button type="button" className={secondaryBtn} onClick={fetchFeed} disabled={feedLoading} aria-label="Refresh updates">
                    <RefreshCw01 className={cx('size-4', feedLoading && 'animate-spin')} />
                  </button>
                }
                bodyClassName="p-0 md:p-0"
              >
                {feed.length === 0 ? (
                  <EmptyNote>{feedLoading ? 'Loading…' : 'No updates posted yet. Use "Post update" to share news from the farm.'}</EmptyNote>
                ) : (
                  <ul className="divide-y divide-secondary">
                    {feed.slice(0, feedLimit).map(up => (
                      <li key={up.id} className="flex flex-col gap-3 px-4 py-5 md:px-6">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                          <span className="font-semibold text-primary">{up.farmName}</span>
                          <span className="text-tertiary" title={new Date(up.createdAt).toLocaleString()}>· {getRelativeTime(up.createdAt)}</span>
                          <span className="ml-auto flex gap-1.5">
                            <Badge type="color" color="gray" size="sm">{UPDATE_TYPE_LABEL[up.updateType] || up.updateType}</Badge>
                            {up.targetInvestorIds?.length > 0 && <Badge type="color" color="brand" size="sm">Selected owners</Badge>}
                          </span>
                        </div>
                        <div>
                          <h3 className="font-semibold text-primary">{up.title}</h3>
                          <p className="mt-1 whitespace-pre-line text-sm text-secondary">{up.body}</p>
                        </div>
                        {up.photos?.[0] && (
                          <figure>
                            <img src={up.photos[0].image || up.photos[0].url} alt={up.photos[0].caption || `Photo from ${up.title}`} referrerPolicy="no-referrer" loading="lazy" className="h-48 w-full max-w-xl rounded-lg object-cover ring-1 ring-secondary" />
                            {up.photos[0].caption && <figcaption className="mt-1 text-xs text-tertiary">{up.photos[0].caption}</figcaption>}
                          </figure>
                        )}
                        <p className="text-xs text-tertiary">Posted by {up.postedByName}</p>
                        <CommentsSection updateId={up.id} comments={up.comments} currentUser={user} token={token} onCommentAdded={fetchFeed} />
                      </li>
                    ))}
                  </ul>
                )}
                {feed.length > feedLimit && (
                  <div className="border-t border-secondary px-4 py-3 md:px-6">
                    <button type="button" className={secondaryBtn} onClick={() => setFeedLimit(n => n + 5)}>Show older updates</button>
                  </div>
                )}
              </Card>
            </div>

            <div className="order-1 flex w-full min-w-0 flex-col gap-6 xl:order-none xl:w-[380px] xl:shrink-0">
              <Card title="Your estates" bodyClassName="p-0 md:p-0">
                <ul className="divide-y divide-secondary">
                  {farms.map(farm => {
                    const last = updatesByFarm.get(farm.id);
                    const stale = !last || new Date(last).getTime() < since30;
                    return (
                      <li key={farm.id}>
                        <button
                          type="button"
                          onClick={() => onSelectFarm(farm.id)}
                          className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-primary_hover md:px-6 cursor-pointer"
                        >
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-primary">{farm.name}</span>
                            <span className="block truncate text-sm text-tertiary">{[farm.location, farm.state].filter(Boolean).join(', ')} · {farm.totalPlots || 0} farms</span>
                            <span className={cx('mt-0.5 block text-xs', stale ? 'text-warning-primary' : 'text-tertiary')}>
                              {last ? `Last update ${getRelativeTime(last)}` : 'No updates yet'}
                            </span>
                          </span>
                          <ChevronRight className="size-4 shrink-0 text-fg-quaternary" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </div>
          </div>
        </>
      )}

      <Dialog open={dialog === 'update'} onOpenChange={o => !o && close()}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Post an update</DialogTitle>
            <DialogDescription>Share progress, harvest news or problems. Owners on the estate see it and get an email.</DialogDescription>
          </DialogHeader>
          {farmPicker}
          <PostUpdateForm key={`u-${farmId}`} farmId={farmId} token={token} onCancel={close} onPosted={() => { close(); fetchFeed(); triggerRefreshSignal(); }} />
        </DialogContent>
      </Dialog>

      <Dialog open={dialog === 'doc'} onOpenChange={o => !o && close()}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Upload a document</DialogTitle>
            <DialogDescription>Shared with every owner on the estate. Only an administrator can upload financial documents.</DialogDescription>
          </DialogHeader>
          {farmPicker}
          <UploadDocumentForm key={`d-${farmId}`} farmId={farmId} token={token} onCancel={close} onUploaded={() => { close(); triggerRefreshSignal(); }} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Post an update (with optional photo from file or camera, optional targeting)
// ---------------------------------------------------------------------------

function PostUpdateForm({ farmId, token, onPosted, onCancel }: { farmId: string; token: string; onPosted: () => void; onCancel: () => void }) {
  const form = useForm<FarmUpdateInput>({ resolver: zodResolver(farmUpdateSchema), defaultValues: { title: '', updateType: 'general', body: '', caption: '' } });
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [investors, setInvestors] = useState<User[]>([]);
  const [targeted, setTargeted] = useState(false);
  const [targetIds, setTargetIds] = useState<string[]>([]);

  useEffect(() => {
    if (!farmId) return;
    fetch(`/api/farms/${farmId}/investors`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => (r.ok ? r.json() : []))
      .then(setInvestors)
      .catch(() => setInvestors([]));
  }, [farmId]);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  };
  useEffect(() => stopCamera, []);
  useEffect(() => {
    if (preview && preview.startsWith('blob:')) return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraOn(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError('We could not open the camera. Check that your browser has permission to use it.');
    }
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      blob => {
        if (!blob) return;
        const file = new File([blob], `field-photo-${Date.now()}.jpg`, { type: 'image/jpeg' });
        setPhoto(file);
        setPreview(URL.createObjectURL(file));
        if (!form.getValues('caption')) form.setValue('caption', `Photo taken ${new Date().toLocaleString()}`);
        stopCamera();
      },
      'image/jpeg',
      0.85
    );
  };

  const clearPhoto = () => {
    setPhoto(null);
    setPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const submit = async (values: FarmUpdateInput) => {
    if (targeted && targetIds.length === 0) {
      toast.error('Choose at least one owner, or untick "Only selected owners".');
      return;
    }
    const fd = new FormData();
    fd.append('title', values.title);
    fd.append('body', values.body);
    fd.append('updateType', values.updateType);
    try {
      if (photo) {
        fd.append('photos', await shrinkImage(photo));
        fd.append('captions[0]', values.caption || '');
      }
      if (targeted) fd.append('targetInvestorIds', JSON.stringify(targetIds));
      const res = await fetch(`/api/updates/farm/${farmId}/new`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
      const data = await readJsonResponse(res);
      const note = `Update posted. ${emailOutcome(data.emailed, data.emailFailed)}`;
      if (data.emailFailed) toast.warning(note);
      else toast.success(note);
      form.reset({ title: '', updateType: values.updateType, body: '', caption: '' });
      clearPhoto();
      setTargeted(false);
      setTargetIds([]);
      onPosted();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const e = form.formState.errors;
  return (
    <>
        <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField id="up-title" label="Title" error={e.title}>
              <Input placeholder="e.g. Harvest of block A completed" {...form.register('title')} />
            </FormField>
            <FormField id="up-type" label="Type of update">
              <NativeSelect {...form.register('updateType')}>
                {Object.entries(UPDATE_TYPE_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <FormField id="up-body" label="What happened?" error={e.body}>
            <Textarea rows={4} {...form.register('body')} />
          </FormField>

          <div className="flex flex-col gap-2">
            <Label>Photo (optional)</Label>
            {preview ? (
              <div className="relative rounded-xl overflow-hidden border border-border max-w-md">
                <img src={preview} alt="Selected photo" className="w-full max-h-56 object-cover" />
                <Button type="button" size="sm" variant="secondary" className="absolute top-2 right-2" onClick={clearPhoto}><Trash2 /> Remove</Button>
              </div>
            ) : cameraOn ? (
              <div className="relative rounded-xl overflow-hidden bg-black max-w-md aspect-video">
                <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                <div className="absolute bottom-3 inset-x-0 flex justify-center gap-2">
                  <Button type="button" size="sm" onClick={capture}><Camera /> Take photo</Button>
                  <Button type="button" size="sm" variant="secondary" onClick={stopCamera}><X /> Cancel</Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}><Upload /> Choose a photo</Button>
                <Button type="button" variant="outline" onClick={startCamera}><Camera /> Use camera</Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  aria-label="Choose a photo"
                  onChange={ev => {
                    const f = ev.target.files?.[0] || null;
                    setPhoto(f);
                    setPreview(f ? URL.createObjectURL(f) : null);
                  }}
                />
              </div>
            )}
            {cameraError && <p role="alert" className="text-sm text-destructive">{cameraError}</p>}
            {photo && (
              <FormField id="up-caption" label="Photo caption" error={e.caption}>
                <Input placeholder="e.g. Loading harvested bunches, block A" {...form.register('caption')} />
              </FormField>
            )}
          </div>

          <div className="rounded-xl border border-border p-4 flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <Checkbox id="up-targeted" checked={targeted} onCheckedChange={v => { setTargeted(!!v); if (!v) setTargetIds([]); }} className="mt-0.5" />
              <Label htmlFor="up-targeted" className="leading-snug cursor-pointer">
                Only selected owners
                <span className="block font-normal text-muted-foreground mt-0.5">Otherwise every owner on this estate sees it.</span>
              </Label>
            </div>
            {targeted &&
              (investors.length === 0 ? (
                <p className="text-sm text-warning">No one owns a farm on this estate yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                  {investors.map(inv => {
                    const checked = targetIds.includes(inv.id);
                    return (
                      <label key={inv.id} className={`flex items-center gap-3 rounded-lg border p-2.5 text-sm cursor-pointer ${checked ? 'border-brand bg-accent/40' : 'border-border hover:bg-muted/50'}`}>
                        <Checkbox checked={checked} onCheckedChange={v => setTargetIds(ids => (v ? [...ids, inv.id] : ids.filter(id => id !== inv.id)))} />
                        <span className="min-w-0">
                          <span className="block font-semibold truncate">{inv.name}</span>
                          <span className="block text-xs text-muted-foreground truncate">{inv.email}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ))}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Loader2 className="animate-spin" />} Post update
            </Button>
          </DialogFooter>
        </form>
    </>
  );
}

// ---------------------------------------------------------------------------
// Upload a farm-wide document
// ---------------------------------------------------------------------------

function UploadDocumentForm({ farmId, token, onUploaded, onCancel }: { farmId: string; token: string; onUploaded: () => void; onCancel: () => void }) {
  const form = useForm<FarmDocumentInput>({ resolver: zodResolver(farmDocumentSchema), defaultValues: { title: '', category: 'report', description: '' } });
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const submit = async (values: FarmDocumentInput) => {
    if (!file) {
      setFileError('Choose the file to upload.');
      return;
    }
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', values.title);
    fd.append('category', values.category);
    fd.append('visibility', 'farm');
    fd.append('description', values.description || '');
    try {
      const res = await fetch(`/api/documents/farm/${farmId}/upload`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'The document could not be uploaded.');
      toast.success(`"${data.title}" uploaded. Investors on this farm can now download it.`);
      form.reset({ title: '', category: values.category, description: '' });
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      onUploaded();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const e = form.formState.errors;
  return (
    <>
        <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField id="doc-title" label="Title" error={e.title}>
              <Input placeholder="e.g. Soil test report, June" {...form.register('title')} />
            </FormField>
            <FormField id="doc-cat" label="Category">
              <NativeSelect {...form.register('category')}>
                {Object.entries(DOC_CATEGORY_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </NativeSelect>
            </FormField>
          </div>
          <FormField id="doc-file" label="File" error={fileError ? { message: fileError } : undefined}>
            <Input
              ref={fileRef}
              type="file"
              className="h-auto py-2 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-primary file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-brand-secondary"
              onChange={ev => {
                setFile(ev.target.files?.[0] || null);
                setFileError(null);
              }}
            />
          </FormField>
          <FormField id="doc-desc" label="Description (optional)" error={e.description}>
            <Textarea rows={2} {...form.register('description')} />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Loader2 className="animate-spin" />} Upload
            </Button>
          </DialogFooter>
        </form>
    </>
  );
}
