// SMTP email sender. Graceful no-op if SMTP env vars are missing.
import nodemailer, { type Transporter } from 'nodemailer';

let _transporter: Transporter | null | undefined;

function getTransporter(): Transporter | null {
  if (_transporter !== undefined) return _transporter;
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT ? parseInt(process.env.SMTP_PORT, 10) : 587;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) {
    _transporter = null;
    return null;
  }
  _transporter = nodemailer.createTransport({
    host, port,
    secure: port === 465,
    auth: { user, pass },
  });
  return _transporter;
}

export type SendEmailInput = {
  to: string;
  subject: string;
  text?: string;
  html?: string;
};

/** Send an email if SMTP is configured. Always returns — never throws. */
export async function sendEmail(input: SendEmailInput): Promise<{ ok: boolean; reason?: string }> {
  const t = getTransporter();
  if (!t) return { ok: false, reason: 'SMTP not configured' };
  try {
    const from = process.env.SMTP_FROM || `Dhanam FI <${process.env.SMTP_USER}>`;
    await t.sendMail({ from, to: input.to, subject: input.subject, text: input.text, html: input.html });
    return { ok: true };
  } catch (e: any) {
    console.error('[email] send failed', e?.message ?? e);
    return { ok: false, reason: e?.message ?? 'Unknown' };
  }
}

/** Build a basic branded email shell. */
export function brandHtml(title: string, body: string, ctaText?: string, ctaUrl?: string): string {
  const baseUrl = process.env.NEXTAUTH_URL || '';
  const logoUrl = baseUrl ? `${baseUrl}/icons/logo-dhanam.png` : '';
  return `
<!doctype html>
<html><body style="font-family: -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; background:#f1f4f8; margin:0; padding:20px;">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:8px; overflow:hidden;">
    <tr>
      <td style="background:#000000; color:#ffffff; padding:18px 22px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0">
          <tr>
            ${logoUrl ? `<td style="padding-right:12px; vertical-align:middle;"><img src="${logoUrl}" alt="Dhanam" width="36" height="36" style="display:block; border-radius:4px;" /></td>` : ''}
            <td style="vertical-align:middle;">
              <strong style="font-size:16px; color:#ffffff;">Dhanam FI</strong>
              <div style="font-size:11px; color:#ffffff; opacity:.7;">Dhanam Investment and Finance Private Limited</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:22px;">
        <h1 style="font-size:18px; margin:0 0 12px 0; color:#0F172A;">${escapeHtml(title)}</h1>
        <div style="font-size:14px; color:#334155; line-height:1.55;">${body}</div>
        ${ctaText && ctaUrl
          ? `<p style="margin:22px 0 6px 0;">
                <a href="${escapeAttr(ctaUrl)}"
                   style="display:inline-block; background:#0B2545; color:#ffffff; padding:9px 16px; border-radius:6px; text-decoration:none; font-weight:600;">
                   ${escapeHtml(ctaText)}
                </a>
             </p>` : ''}
      </td>
    </tr>
    <tr>
      <td style="background:#f8fafc; padding:14px 22px; font-size:11px; color:#64748b;">
        Confidential — for internal use of Dhanam Investment and Finance Private Limited only.
      </td>
    </tr>
  </table>
</body></html>`;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
function escapeAttr(s: string): string { return escapeHtml(s); }
