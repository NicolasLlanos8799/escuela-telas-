// ============================================
// lib/emails.js — emails transaccionales de la escuela.
// ============================================
import { sendMail, renderEmail } from '@/lib/mail';
import { baseUrl } from '@/lib/settings';
import { formatMoney } from '@/lib/money';
import { formatDateAR, monthLabel, capitalize } from '@/lib/dates';

const link = (path) => `${baseUrl()}${path}`;

export async function sendEnrollmentEmail(settings, { to, clientName, studentName, enrollments, docsMissing }) {
  const pending = enrollments.some((e) => e.status === 'pending');
  const paragraphs = [
    `Hola ${clientName}, recibimos la inscripción de ${studentName}.`,
    pending
      ? 'Las clases de competencia quedan pendientes hasta que la profe confirme el lugar. Te avisamos apenas esté aprobado.'
      : 'Ya tiene su lugar reservado: el grupo y el horario quedan fijos para todo el año.',
  ];
  if (docsMissing.length) {
    paragraphs.push(`Todavía falta subir: ${docsMissing.join(' y ')}. Podés hacerlo desde "Mis alumnas" cuando lo tengas.`);
  }
  paragraphs.push(`Las cuotas se abonan del 1 al ${settings.fee_due_day} de cada mes desde "Mis cuotas".`);
  return sendMail({
    to,
    subject: `Inscripción recibida — ${studentName}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: 'Inscripción recibida',
      paragraphs,
      rows: enrollments.map((e) => [e.status === 'pending' ? 'Pendiente de aprobación' : 'Inscripta', e.label]),
      button: { href: link('/account/cuotas'), label: 'Ver mis cuotas' },
    }),
  });
}

export async function sendEnrollmentApprovedEmail(settings, { to, clientName, studentName, label }) {
  return sendMail({
    to,
    subject: `Inscripción aprobada — ${studentName}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: '¡Lugar confirmado!',
      paragraphs: [`Hola ${clientName}, ${studentName} ya tiene su lugar confirmado.`, label,
        `Ya podés ver y pagar la cuota del mes (vence el ${settings.fee_due_day}).`],
      button: { href: link('/account/cuotas'), label: 'Ver mis cuotas' },
    }),
  });
}

export async function sendBajaEmail(settings, { to, clientName, studentName, label }) {
  return sendMail({
    to,
    subject: `Baja registrada — ${studentName}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: 'Baja registrada',
      paragraphs: [
        `Hola ${clientName}, registramos la baja de ${studentName} en:`,
        label,
        'Dejamos de generar cuotas de los meses siguientes. Si todavía tenés la cuota del mes en curso sin abonar, sigue disponible en "Mis cuotas". Si fue un error, escribinos y la anotamos de nuevo.',
      ],
    }),
  });
}

/** Aviso de cuotas agrupado por familia. kind: 'open' | 'last' | 'overdue' */
export async function sendFeeReminderEmail(settings, { to, clientName, kind, items }) {
  const total = items.reduce((s, i) => s + i.total, 0);
  const copy = {
    open: {
      subject: 'Ya podés abonar la cuota del mes',
      title: 'Cuota del mes disponible',
      lead: `Hola ${clientName}, ya está disponible la cuota de ${monthLabel(items[0].period)}. Podés abonarla hasta el ${settings.fee_due_day}.`,
    },
    last: {
      subject: '⏰ Hoy vence la cuota',
      title: 'Hoy es el último día para abonar',
      lead: `Hola ${clientName}, hoy es el último día para abonar sin recargo. Pasada la fecha se suma un recargo.`,
    },
    overdue: {
      subject: 'Cuota vencida — se aplica recargo',
      title: 'La cuota está vencida',
      lead: `Hola ${clientName}, la fecha de pago pasó y todavía figura impaga. Ahora se aplica el recargo; podés abonarla igual desde "Mis cuotas".`,
    },
  }[kind];
  return sendMail({
    to,
    subject: `${copy.subject} — ${settings.business_name}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: copy.title,
      paragraphs: [copy.lead],
      rows: [
        ...items.map((i) => [i.studentName, `${i.description} — ${formatMoney(i.total)}${i.overdue ? ' (con recargo)' : ''}`]),
        ...(items.length > 1 ? [['Total', formatMoney(total)]] : []),
      ],
      button: { href: link('/account/cuotas'), label: 'Pagar ahora' },
      footer: `Vencimiento: ${formatDateAR(items[0].due_date)}.`,
    }),
  });
}

export async function sendPaymentReceivedEmail(settings, { to, clientName, studentName, fee }) {
  return sendMail({
    to,
    subject: `Pago recibido — ${studentName}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: '¡Pago recibido!',
      paragraphs: [`Hola ${clientName}, registramos el pago de la cuota de ${capitalize(monthLabel(fee.period))}. ¡Gracias!`],
      rows: [
        ['Alumna', studentName],
        ['Clase', fee.description],
        ['Importe', formatMoney(fee.paid_amount ?? fee.amount)],
        ['Medio', fee.paid_method || '—'],
      ],
    }),
  });
}

export async function sendTransferRejectedEmail(settings, { to, clientName, studentName, fee, note }) {
  return sendMail({
    to,
    subject: `No pudimos confirmar tu transferencia — ${studentName}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: 'Transferencia sin confirmar',
      paragraphs: [
        `Hola ${clientName}, no pudimos confirmar la transferencia de la cuota de ${monthLabel(fee.period)} (${studentName}).`,
        note ? `Motivo: ${note}` : '',
        'Podés volver a subir el comprobante desde "Mis cuotas".',
      ].filter(Boolean),
      button: { href: link('/account/cuotas'), label: 'Ir a Mis cuotas' },
    }),
  });
}
