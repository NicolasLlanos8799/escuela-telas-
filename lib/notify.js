// ============================================
// lib/notify.js — avisos a la dueña (email + push). Nunca lanza.
// ============================================
import { sendMail, renderEmail } from '@/lib/mail';
import { notifyAdminPush } from '@/lib/push';
import { baseUrl } from '@/lib/settings';

export async function notifyOwner(settings, { subject, title, paragraphs, rows, path = '/admin', push }) {
  try {
    if (settings.notify_owner_email && settings.notify_owner_email_enabled !== false) {
      await sendMail({
        to: settings.notify_owner_email,
        subject,
        businessName: settings.business_name,
        html: renderEmail({
          businessName: settings.business_name,
          title,
          paragraphs,
          rows,
          button: { href: `${baseUrl()}${path}`, label: 'Abrir el panel' },
        }),
      });
    }
    if (push) await notifyAdminPush({ ...push, url: path });
  } catch (err) {
    console.error('[notify] error avisando a la dueña:', err);
  }
}
