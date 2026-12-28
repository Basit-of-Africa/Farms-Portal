/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Emails sent by the portal: one plain, email-client-safe layout (tables and
 * inline styles only) with a matching plain-text version.
 */

const COLORS = {
  page: '#f4f4f0',
  card: '#ffffff',
  border: '#e4e4dc',
  text: '#1f2420',
  muted: '#5f665f',
  brand: '#143427',
  panel: '#f8f7f2'
};

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmailDetail {
  label: string;
  value: string;
  /** A secret (e.g. a temporary password): shown in a monospace box and redacted in stored copies */
  credential?: boolean;
}

export interface EmailContent {
  portalName: string;
  /** Absolute URL of the logo shown above the card; the portal name is shown instead when missing */
  logoUrl?: string;
  /** Short summary that email apps show next to the subject */
  preheader: string;
  heading: string;
  /** Paragraphs before the details box (plain text) */
  intro: string[];
  details?: EmailDetail[];
  button?: { label: string; url: string };
  /** Paragraphs after the button (plain text) */
  outro?: string[];
  /** Small print at the bottom (plain text) */
  footer: string;
}

/**
 * The company's logo, served next to the page the email links to. None when
 * the company has no logo, or for addresses that aren't http(s).
 */
export function logoUrlFor(link: string, hasLogo = true): string | undefined {
  if (!hasLogo) return undefined;
  try {
    const u = new URL(link);
    return /^https?:$/.test(u.protocol) ? `${u.origin}/brand/logo` : undefined;
  } catch {
    return undefined;
  }
}

/** Builds the HTML and plain-text versions of an email. */
export function renderEmail(c: EmailContent): { html: string; text: string } {
  const p = (t: string) =>
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${COLORS.text};">${escapeHtml(t)}</p>`;

  const detailsHtml = c.details?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 24px;border:1px solid ${COLORS.border};border-radius:6px;background:${COLORS.panel};">
        ${c.details
          .map(
            (d, i) => `<tr>
          <td style="padding:12px 16px;${i ? `border-top:1px solid ${COLORS.border};` : ''}font-size:13px;color:${COLORS.muted};width:40%;">${escapeHtml(d.label)}</td>
          <td style="padding:12px 16px;${i ? `border-top:1px solid ${COLORS.border};` : ''}font-size:15px;color:${COLORS.text};font-weight:600;">${
            d.credential
              ? `<span data-credential="1" style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',monospace;font-size:16px;letter-spacing:0.5px;">${escapeHtml(d.value)}</span>`
              : escapeHtml(d.value)
          }</td>
        </tr>`
          )
          .join('')}
      </table>`
    : '';

  const buttonHtml = c.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px;"><tr>
        <td style="border-radius:6px;background:${COLORS.brand};">
          <a href="${escapeHtml(c.button.url)}" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:6px;">${escapeHtml(c.button.label)}</a>
        </td></tr></table>
      <p style="margin:0 0 24px;font-size:13px;line-height:1.5;color:${COLORS.muted};">Or copy this address into your browser:<br><a href="${escapeHtml(c.button.url)}" style="color:${COLORS.brand};word-break:break-all;">${escapeHtml(c.button.url)}</a></p>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(c.heading)}</title></head>
<body style="margin:0;padding:0;background:${COLORS.page};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(c.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page};font-family:${FONT};">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
      <tr><td style="padding:0 4px 16px;font-size:15px;font-weight:700;color:${COLORS.brand};">${c.logoUrl
        ? `<img src="${escapeHtml(c.logoUrl)}" width="112" alt="${escapeHtml(c.portalName)}" style="display:block;width:112px;max-width:112px;height:auto;border:0;">`
        : escapeHtml(c.portalName)}</td></tr>
      <tr><td style="background:${COLORS.card};border:1px solid ${COLORS.border};border-radius:8px;padding:32px;">
        <h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;font-weight:700;color:${COLORS.text};">${escapeHtml(c.heading)}</h1>
        ${c.intro.map(p).join('')}
        ${detailsHtml}
        ${buttonHtml}
        ${(c.outro || []).map(p).join('')}
      </td></tr>
      <tr><td style="padding:16px 4px 0;font-size:12px;line-height:1.5;color:${COLORS.muted};">${escapeHtml(c.footer)}</td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;

  const text = [
    c.heading,
    '',
    ...c.intro.flatMap(t => [t, '']),
    ...(c.details || []).map(d => `${d.label}: ${d.value}`),
    ...(c.details?.length ? [''] : []),
    ...(c.button ? [`${c.button.label}: ${c.button.url}`, ''] : []),
    ...(c.outro || []).flatMap(t => [t, '']),
    '--',
    c.footer
  ].join('\n');

  return { html, text };
}

export interface LoginDetailsInput {
  /** False when the company has no logo to show */
  hasLogo?: boolean;
  portalName: string;
  name: string;
  username: string;
  tempPassword: string;
  signInUrl: string;
  /** Where to get help; leave empty if there is none */
  contactEmail?: string;
  /** True if the person has signed in before (this is a reset) */
  hasSignedInBefore: boolean;
}

/** The "login details" email sent to new investors and by "Send login details". */
export function loginDetailsEmail(i: LoginDetailsInput): { subject: string; html: string; text: string } {
  const firstName = (i.name || '').trim().split(/\s+/)[0] || 'there';
  const intro = i.hasSignedInBefore
    ? [
        `Hello ${firstName},`,
        `Here are new login details for the ${i.portalName}. The password you used before no longer works.`
      ]
    : [
        `Hello ${firstName},`,
        `An account has been set up for you on the ${i.portalName}. You can use it to see your farms, your payouts and updates from the estate.`
      ];
  const help = i.contactEmail
    ? `If you weren't expecting this email or need help signing in, contact us at ${i.contactEmail}.`
    : `If you weren't expecting this email, you can ignore it.`;

  const { html, text } = renderEmail({
    portalName: i.portalName,
    logoUrl: logoUrlFor(i.signInUrl, i.hasLogo !== false),
    preheader: `Your username and temporary password for the ${i.portalName}.`,
    heading: i.hasSignedInBefore ? 'Your new login details' : 'Your login details',
    intro,
    details: [
      { label: 'Username', value: i.username },
      { label: 'Temporary password', value: i.tempPassword, credential: true }
    ],
    button: { label: 'Sign in', url: i.signInUrl },
    outro: [
      'When you sign in, you will be asked to choose your own password.',
      help,
      'We will never ask you for your password by phone, text or email.'
    ],
    footer: `${i.portalName}. This email contains login details, so please do not forward it.`
  });

  return {
    subject: i.hasSignedInBefore ? `Your new login details for the ${i.portalName}` : `Your login details for the ${i.portalName}`,
    html,
    text
  };
}

export interface PasswordResetInput {
  /** False when the company has no logo to show */
  hasLogo?: boolean;
  portalName: string;
  name: string;
  username: string;
  /** The one-time link to choose a new password */
  resetUrl: string;
  /** Minutes until the link stops working */
  expiresInMinutes: number;
  contactEmail?: string;
}

/** The email sent from "Forgot password?" on the sign-in page. */
export function passwordResetEmail(i: PasswordResetInput): { subject: string; html: string; text: string } {
  const firstName = (i.name || '').trim().split(/\s+/)[0] || 'there';
  const expiry = i.expiresInMinutes % 60 === 0
    ? `${i.expiresInMinutes / 60} hour${i.expiresInMinutes === 60 ? '' : 's'}`
    : `${i.expiresInMinutes} minutes`;
  const { html, text } = renderEmail({
    portalName: i.portalName,
    logoUrl: logoUrlFor(i.resetUrl, i.hasLogo !== false),
    preheader: `Choose a new password for the ${i.portalName}. The link works for ${expiry}.`,
    heading: 'Reset your password',
    intro: [
      `Hello ${firstName},`,
      `We received a request to reset the password for your ${i.portalName} account.`
    ],
    details: [{ label: 'Username', value: i.username }],
    button: { label: 'Choose a new password', url: i.resetUrl },
    outro: [
      `The link works once and stops working after ${expiry}.`,
      i.contactEmail
        ? `If you didn't ask to reset your password, you can ignore this email and your password won't change. If you're worried, contact us at ${i.contactEmail}.`
        : `If you didn't ask to reset your password, you can ignore this email and your password won't change.`,
      'We will never ask you for your password by phone, text or email.'
    ],
    footer: `${i.portalName}. This email contains a link to your account, so please do not forward it.`
  });
  return { subject: `Reset your password for the ${i.portalName}`, html, text };
}

export interface PayoutNoticeItem {
  label: string; // e.g. "Q1 2027 · Adubiaro Estate, A-01"
  amount: number;
  status: string; // paid | pending | overdue | partial
  date: string; // YYYY-MM-DD
}

const naira = (n: number) => `₦${Number(n || 0).toLocaleString('en-NG')}`;
const longDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
};

/** One email to an investor listing payouts added or changed for them. */
export function payoutNoticeEmail(i: {
  portalName: string;
  /** False when the company has no logo to show */
  hasLogo?: boolean;
  name: string;
  items: PayoutNoticeItem[];
  portalUrl: string;
  contactEmail?: string;
}): { subject: string; html: string; text: string } {
  const firstName = (i.name || '').trim().split(/\s+/)[0] || 'there';
  const one = i.items.length === 1;
  const describe = (it: PayoutNoticeItem) =>
    it.status === 'paid'
      ? `${naira(it.amount)}, paid ${longDate(it.date)}`
      : `${naira(it.amount)}, ${it.status === 'overdue' ? 'was due' : 'due'} ${longDate(it.date)}`;

  const { html, text } = renderEmail({
    portalName: i.portalName,
    logoUrl: i.portalUrl ? logoUrlFor(i.portalUrl, i.hasLogo !== false) : undefined,
    preheader: one ? `${i.items[0].label}: ${describe(i.items[0])}` : `${i.items.length} payouts have been recorded for you.`,
    heading: one ? 'A payout has been recorded for you' : `${i.items.length} payouts have been recorded for you`,
    intro: [`Hello ${firstName},`, `We have recorded the following ${one ? 'payout' : 'payouts'} on the ${i.portalName}.`],
    details: i.items.map(it => ({ label: it.label, value: describe(it) })),
    button: i.portalUrl ? { label: 'See your payouts', url: i.portalUrl } : undefined,
    outro: [
      i.contactEmail
        ? `If anything here doesn't look right, contact us at ${i.contactEmail}.`
        : `If anything here doesn't look right, reply to this email.`
    ],
    footer: `${i.portalName}. You are receiving this because you own a farm on the portal.`
  });

  return {
    subject: one ? `Payout recorded: ${i.items[0].label}` : `${i.items.length} payouts recorded for you`,
    html,
    text
  };
}
