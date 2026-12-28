// Shared by the server and browser Sentry set-ups. Farm owners' emails and phone
// numbers must never reach Sentry, so they are masked in every error message,
// breadcrumb and log before anything is sent.

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// Phone numbers as the portal stores and people type them: international (+234 803 123 4567,
// +44 7510 654043) or Nigerian local (0803 123 4567). Plain long numbers such as timestamps,
// amounts and IDs are left alone, so errors stay readable.
const PHONE = /\+\d{1,3}[\s-]?\d(?:[\s-]?\d){6,13}\b|\b0[789][01](?:[\s-]?\d){8}\b/g;

export function scrubText(text: string): string {
  return text.replace(EMAIL, '[email]').replace(PHONE, '[phone]');
}

/** Masks emails and phone numbers in every string inside a value (objects and arrays included). */
export function scrubDeep<T>(value: T, depth = 0): T {
  if (typeof value === 'string') return scrubText(value) as unknown as T;
  if (!value || typeof value !== 'object' || depth > 8) return value;
  if (Array.isArray(value)) return value.map(v => scrubDeep(v, depth + 1)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = scrubDeep(v, depth + 1);
  return out as T;
}

/** Terms added to Sentry's built-in denylist for headers, cookies and query parameters. */
export const EXTRA_DENY = ['forwarded', '-ip', 'remote-', 'via', '-user', 'email', 'phone', 'name'];
