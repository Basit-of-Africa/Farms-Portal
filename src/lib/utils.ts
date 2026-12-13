/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merges class names, letting later Tailwind classes override earlier ones. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const formatNaira = (n: number | string | null | undefined) => `₦${Number(n || 0).toLocaleString('en-NG')}`;


/** Tracks the portal's dark-mode class on <html>. */
export function useIsDark() {
  const [dark, setDark] = useState(() => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));
  useEffect(() => {
    const observer = new MutationObserver(() => setDark(document.documentElement.classList.contains('dark')));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

/** Chart colours, validated for contrast/chroma against each theme's card surface. */
export const chartTheme = (dark: boolean) => ({
  series: dark ? '#40A872' : '#2E7D52',
  grid: dark ? '#33302d' : '#ebe8e0',
  axis: dark ? '#a8a29e' : '#5b6b62',
  surface: dark ? '#1c1917' : '#ffffff'
});

/** Auto-generated farm numbers (e.g. "P-AB12-3") mean nothing to people, so hide them. */
export const plotLabel = (n: string | null | undefined) => (!n || /^P-[A-Z0-9]{1,6}-\d+(-\d+)?$/i.test(n) ? '—' : n);

/**
 * Reads a JSON reply from the portal API. If the reply is empty or not JSON
 * (e.g. the hosting layer cut the request short), throws an error with a
 * plain explanation instead of the browser's "Unexpected end of JSON input".
 */
export async function readJsonResponse<T = any>(res: Response): Promise<T> {
  const text = await res.text();
  let data: any = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok || data === null) {
    if (data?.error) throw new Error(data.error);
    if (res.status === 413) throw new Error('The photo or file is too large to upload. Choose a smaller one and try again.');
    if (res.status === 502 || res.status === 503 || res.status === 504 || (res.ok && data === null)) {
      throw new Error('The server took too long to reply. It may still have gone through: check before trying again.');
    }
    throw new Error(`The server could not complete this (error ${res.status}). Please try again.`);
  }
  return data as T;
}

/**
 * Shrinks a large photo (longest side 1600px, JPEG) before upload so phone
 * photos stay well under upload limits. Other files are returned unchanged.
 */
export async function shrinkImage(file: File, maxSide = 1600, quality = 0.82): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size < 1024 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

/** "4 investors were emailed." plus a note when some emails failed. */
export function emailOutcome(sent?: number, failed?: number): string {
  const s = Number(sent) || 0;
  const f = Number(failed) || 0;
  const sentText = s === 1 ? '1 investor was emailed.' : `${s} investors were emailed.`;
  if (!f) return sentText;
  return `${sentText} ${f} ${f === 1 ? 'email' : 'emails'} could not be sent; see the email outbox for the reason.`;
}
