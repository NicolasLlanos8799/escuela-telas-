// ============================================
// lib/mail.js
// Envío de emails con Resend + plantilla común.
//
// OJO: el SDK de Resend NO lanza excepción cuando la API rechaza el envío
// (key inválida, dominio sin verificar, rate limit): resuelve con
// `{ data, error }`. Por eso sendMail() lee `error` y devuelve { ok, error };
// un try/catch solo no detectaría nada. Nunca lanza.
// ============================================
import { Resend } from 'resend';
import { escapeHtml as esc } from '@/lib/escapeHtml';

export function isEmailConfigured() {
  const key = process.env.RESEND_API_KEY || '';
  return /^re_[A-Za-z0-9_]{20,}$/.test(key) && !/tu_api_key|example|xxxx/i.test(key);
}

export function fromAddress(businessName) {
  const domain = (process.env.EMAIL_DOMAIN || '').trim();
  const real = domain && !/example\.com|tu-dominio/i.test(domain);
  const name = String(businessName || 'IFA Acrobacias').replace(/[<>"]/g, '');
  return real ? `${name} <noreply@${domain}>` : `${name} <onboarding@resend.dev>`;
}

let client = null;

/** @returns {Promise<{ok: boolean, error?: string, skipped?: boolean}>} */
export async function sendMail({ to, subject, html, businessName, replyTo }) {
  if (!to) return { ok: false, error: 'sin destinatario' };
  if (!isEmailConfigured()) {
    console.log(`[mail] Resend no configurado — no se envía "${subject}" a ${to}`);
    return { ok: false, skipped: true, error: 'email no configurado' };
  }
  try {
    client = client || new Resend(process.env.RESEND_API_KEY);
    const { error } = await client.emails.send({
      from: fromAddress(businessName),
      to,
      subject,
      html,
      ...(replyTo ? { reply_to: replyTo } : {}),
    });
    if (error) {
      console.error('[mail] Resend rechazó el envío:', error);
      return { ok: false, error: error.message || String(error) };
    }
    return { ok: true };
  } catch (err) {
    console.error('[mail] error enviando:', err);
    return { ok: false, error: err.message };
  }
}

// ── Plantilla ────────────────────────────────────────────────

const BRAND = '#8737bd';

/**
 * @param {{businessName:string, preheader?:string, title:string, paragraphs?:string[],
 *          rows?:Array<[string,string]>, button?:{href:string,label:string}, footer?:string}} p
 * paragraphs y rows se escapan acá; para HTML ya armado usar `rawHtml`.
 */
export function renderEmail({ businessName, title, paragraphs = [], rows = [], button, footer, rawHtml = '' }) {
  const body = paragraphs
    .map((t) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#17131b;">${esc(t).replace(/\n/g, '<br>')}</p>`)
    .join('');
  const table = rows.length
    ? `<table width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px;border-collapse:collapse;">${rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:8px 0;border-bottom:1px solid #ece8e1;font-size:13px;color:#17131b99;width:38%;">${esc(k)}</td><td style="padding:8px 0;border-bottom:1px solid #ece8e1;font-size:14px;color:#17131b;font-weight:600;">${esc(v)}</td></tr>`
        )
        .join('')}</table>`
    : '';
  const btn = button
    ? `<p style="margin:22px 0;text-align:center;"><a href="${esc(button.href)}" style="display:inline-block;background:${BRAND};color:#fff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 26px;border-radius:999px;">${esc(button.label)}</a></p>`
    : '';
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#fbf9f5;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px;"><tr><td align="center">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border-radius:16px;overflow:hidden;">
<tr><td style="background:${BRAND};padding:18px 24px;color:#fff;font-size:17px;font-weight:700;letter-spacing:.02em;">${esc(businessName)}</td></tr>
<tr><td style="padding:26px 24px 20px;">
<h1 style="margin:0 0 16px;font-size:20px;color:#8737bd;">${esc(title)}</h1>
${body}${table}${rawHtml}${btn}
</td></tr>
${footer ? `<tr><td style="padding:0 24px 22px;font-size:12px;color:#17131b99;line-height:1.5;">${esc(footer)}</td></tr>` : ''}
</table></td></tr></table></body></html>`;
}
