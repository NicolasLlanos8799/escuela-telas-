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
      subject: 'Hoy vence la cuota',
      title: 'Hoy es el último día para abonar',
      lead: `Hola ${clientName}, hoy es el último día para abonar sin recargo. Pasada la fecha se suma un recargo (${settings.surcharge_type === 'percent' ? `${settings.surcharge_value}%` : formatMoney(settings.surcharge_value)} hasta el ${settings.surcharge_tier1_until_day}, y ${settings.surcharge_type === 'percent' ? `${settings.surcharge2_value}%` : formatMoney(settings.surcharge2_value)} hasta el ${settings.block_after_day}). Pasado el ${settings.block_after_day} no se puede ingresar a clase hasta abonar.`,
    },
    overdue: {
      subject: 'Cuota vencida — se aplica recargo',
      title: 'La cuota está vencida',
      lead: `Hola ${clientName}, la fecha de pago pasó y todavía figura impaga. Ahora se aplica el recargo; podés abonarla igual desde "Mis cuotas". Recordá que pasado el día ${settings.block_after_day} no se puede ingresar a clase hasta abonar.`,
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

// ── v2: lista de espera, renovación, acceso de profes ──────────────────────

export async function sendWaitlistOfferEmail(settings, { to, clientName, studentName, label, schedule, expiresAt, hours }) {
  return sendMail({
    to,
    subject: `¡Se liberó un lugar! — ${studentName}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: '¡Se liberó un lugar!',
      paragraphs: [
        `Hola ${clientName}, se liberó un lugar para ${studentName} en el grupo en el que estaba en lista de espera.`,
        `Te lo reservamos por ${hours} horas: tenés que inscribirla antes de ${expiresAt}. Pasado ese plazo el lugar pasa a la siguiente persona de la lista.`,
      ],
      rows: [['Clase', label], ['Horario', schedule]],
      button: { href: link('/account/inscripcion'), label: 'Inscribirme ahora' },
    }),
  });
}

export async function sendRenewalOpenEmail(settings, { to, clientName, year, students }) {
  return sendMail({
    to,
    subject: `Renovación ${year} abierta — ${settings.business_name}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: `Renovación ${year}`,
      paragraphs: [
        `Hola ${clientName}, ya podés asegurar el lugar de ${students.join(' y ')} para ${year}, en el mismo grupo y horario, con un solo paso.`,
        'Mientras la renovación está abierta, las alumnas actuales tienen prioridad sobre las nuevas inscripciones.',
      ],
      button: { href: link('/account/renovar'), label: `Renovar para ${year}` },
    }),
  });
}

export async function sendInviteEmail(settings, { to, name, url, kind }) {
  const isTeacher = kind === 'teacher';
  return sendMail({
    to,
    subject: isTeacher ? `Tu acceso al panel de profes — ${settings.business_name}` : `Creá tu contraseña — ${settings.business_name}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: isTeacher ? 'Tu acceso como profe' : 'Entrá a tu cuenta',
      paragraphs: isTeacher
        ? [`Hola ${name}, te dimos acceso al panel de profes para que veas tus grupos, tus alumnas y el estado de las cuotas de tus clases.`, 'Elegí tu contraseña con el botón. El enlace vale 7 días.']
        : [`Hola ${name}, la escuela cargó tu inscripción. Creá tu contraseña para ver las cuotas, pagarlas y ver los datos de tus alumnas.`, 'El enlace vale 7 días.'],
      button: { href: url, label: 'Elegir mi contraseña' },
    }),
  });
}

// ── clase de prueba ─────────────────────────────────────────────────────────

const trialLink = (t) => link(`/prueba/${t.token}`);
const trialWord = (t) => (t.kind === 'suelta' ? 'clase suelta' : 'clase de prueba');

export async function sendTrialBookedEmail(settings, { trial }) {
  return sendMail({
    to: trial.email,
    subject: `Reservaste tu ${trialWord(trial)} — ${settings.business_name}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: `Reservaste tu ${trialWord(trial)}`,
      paragraphs: [
        `Hola ${trial.full_name.split(' ')[0]}, anotamos tu ${trialWord(trial)}. Para confirmar tu lugar, abonala antes de la clase y subí el comprobante desde el botón de abajo.`,
        settings.payment_instructions || 'Consultá a la escuela los datos para transferir.',
        trial.kind === 'suelta' ? '' : 'Si después decidís inscribirte, lo que pagaste se descuenta de la inscripción.',
      ].filter(Boolean),
      rows: [['Clase', trial.label], ['Día', formatDateAR(String(trial.class_date).slice(0, 10))], ...(Number(trial.inscription_amount) > 0 ? [['Clase suelta', formatMoney(Number(trial.amount) - Number(trial.inscription_amount))], ['Inscripción', formatMoney(trial.inscription_amount)]] : []), ['Importe', formatMoney(trial.amount)]],
      button: { href: trialLink(trial), label: 'Subir comprobante' },
    }),
  });
}

export async function sendTrialPaidEmail(settings, { trial }) {
  return sendMail({
    to: trial.email,
    subject: `${trial.kind === 'suelta' ? 'Clase suelta' : 'Clase de prueba'} confirmada — ${settings.business_name}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: `¡Tu ${trialWord(trial)} está confirmada!`,
      paragraphs: [`Hola ${trial.full_name.split(' ')[0]}, recibimos tu pago. ¡Te esperamos!`],
      rows: [['Clase', trial.label], ['Día', formatDateAR(String(trial.class_date).slice(0, 10))]],
      button: { href: trialLink(trial), label: 'Ver mi reserva' },
    }),
  });
}

export async function sendTrialRejectedEmail(settings, { trial, note }) {
  return sendMail({
    to: trial.email,
    subject: `No pudimos confirmar tu pago — ${settings.business_name}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: 'Pago sin confirmar',
      paragraphs: [
        `Hola ${trial.full_name.split(' ')[0]}, no pudimos confirmar el pago de tu ${trialWord(trial)}.`,
        note ? `Motivo: ${note}` : '',
        'Podés volver a subir el comprobante desde tu reserva.',
      ].filter(Boolean),
      button: { href: trialLink(trial), label: 'Ir a mi reserva' },
    }),
  });
}

/** Recordatorio de documentación faltante (certificado médico / DNI), agrupado por familia. */
export async function sendDocsReminderEmail(settings, { to, clientName, items }) {
  return sendMail({
    to,
    subject: `Falta documentación — ${settings.business_name}`,
    businessName: settings.business_name,
    html: renderEmail({
      businessName: settings.business_name,
      title: 'Falta subir documentación',
      paragraphs: [
        `Hola ${clientName}, todavía nos falta documentación. Podés subirla desde tu cuenta sacando una foto o eligiéndola de la galería. Para poder participar de las clases necesitamos tenerla.`,
      ],
      rows: items.map((i) => [i.studentName, i.missing.join(' y ')]),
      button: { href: link('/account/alumnas'), label: 'Subir documentación' },
    }),
  });
}
