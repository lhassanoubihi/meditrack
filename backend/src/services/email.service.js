const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const env = require('../config/env');
const { User, EMAIL_REGEX } = require('../models/User.model');
const { Patient } = require('../models/Patient.model');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEmailLayout({ title, badge, intro, rows, footerNote }) {
  const rowsHtml = rows
    .map(
      ([label, val]) =>
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#475569;font-weight:600;width:36%;">${escapeHtml(
          label
        )}</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;">${escapeHtml(
          val
        )}</td></tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif;color:#1e293b;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="background:#0f2b46;color:#ffffff;padding:20px 24px;">
      <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.8px;color:#5eead4;">${escapeHtml(badge)}</div>
      <h1 style="margin:6px 0 0;font-size:20px;">${escapeHtml(title)}</h1>
    </div>
    <div style="padding:22px 24px;">
      <p style="margin:0 0 16px;font-size:14px;line-height:1.5;">${escapeHtml(intro)}</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;background:#f8fafc;border-radius:6px;overflow:hidden;">
        ${rowsHtml}
      </table>
      <p style="margin:18px 0 0;font-size:12px;color:#64748b;">${escapeHtml(footerNote)}</p>
    </div>
    <div style="background:#f8fafc;padding:12px 24px;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;">
      MediTrack — Plateforme de Gestion Médicale · Notification automatique
    </div>
  </div>
</body>
</html>`;
}

function buildConfirmationEmailTemplate({
  patientName = 'Patient',
  doctorName = 'Votre médecin',
  specialite = '',
  date,
  startTime,
  endTime = '',
  reason = ''
}) {
  const slotLabel = endTime ? `${startTime} – ${endTime}` : startTime;
  const doctorLabel = specialite ? `Dr. ${doctorName} (${specialite})` : `Dr. ${doctorName}`;
  const subject = `MediTrack — Confirmation de votre rendez-vous du ${date} à ${startTime}`;
  const text = [
    `Bonjour ${patientName},`,
    `Votre rendez-vous médical a été confirmé.`,
    `Médecin : ${doctorLabel}`,
    `Date : ${date}`,
    `Horaire : ${slotLabel}`,
    reason ? `Motif : ${reason}` : null,
    'Merci de vous présenter 10 minutes avant l’horaire prévu.'
  ]
    .filter(Boolean)
    .join('\n');

  const rows = [
    ['Patient', patientName],
    ['Médecin', doctorLabel],
    ['Date', date],
    ['Créneau', slotLabel],
    ['Statut', 'Confirmé']
  ];
  if (reason) {
    rows.push(['Motif', reason]);
  }

  const html = buildEmailLayout({
    badge: 'Confirmation de rendez-vous',
    title: 'Votre rendez-vous MediTrack est confirmé',
    intro: `Bonjour ${patientName}, votre demande de rendez-vous médical a été validée par le praticien.`,
    rows,
    footerNote:
      'Merci de vous présenter 10 minutes avant le début de la consultation. En cas d’empêchement, vous pouvez annuler depuis votre espace patient.'
  });

  return { subject, text, html };
}

function buildReminderEmailTemplate({
  patientName = 'Patient',
  doctorName = 'Votre médecin',
  specialite = '',
  date,
  startTime,
  endTime = ''
}) {
  const slotLabel = endTime ? `${startTime} – ${endTime}` : startTime;
  const doctorLabel = specialite ? `Dr. ${doctorName} (${specialite})` : `Dr. ${doctorName}`;
  const subject = `MediTrack — Rappel J-1 : rendez-vous demain (${date} à ${startTime})`;
  const text = [
    `Bonjour ${patientName},`,
    `Ceci est un rappel automatique pour votre rendez-vous médical prévu demain :`,
    `Médecin : ${doctorLabel}`,
    `Date : ${date}`,
    `Horaire : ${slotLabel}`,
    'À demain sur MediTrack.'
  ].join('\n');

  const html = buildEmailLayout({
    badge: 'Rappel automatique J-1',
    title: 'Rappel : votre rendez-vous médical est demain',
    intro: `Bonjour ${patientName}, nous vous rappelons votre rendez-vous confirmé prévu dans moins de 24 heures.`,
    rows: [
      ['Patient', patientName],
      ['Médecin', doctorLabel],
      ['Date', date],
      ['Créneau', slotLabel]
    ],
    footerNote:
      'Pensez à apporter votre pièce d’identité (CIN) ainsi que vos ordonnances ou examens récents.'
  });

  return { subject, text, html };
}

function createTransporter(mode) {
  const effectiveMode = (mode || env.emailMode || 'test').toLowerCase();
  const hasSmtp = Boolean(env.smtpHost);

  if (effectiveMode === 'smtp' && hasSmtp) {
    const config = {
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure
    };
    if (env.smtpUser && env.smtpPass) {
      config.auth = {
        user: env.smtpUser,
        pass: env.smtpPass
      };
    }
    return { mode: 'smtp', transporter: nodemailer.createTransport(config) };
  }

  return {
    mode: 'test',
    transporter: nodemailer.createTransport({ jsonTransport: true })
  };
}

/**
 * Envoie un email via Nodemailer (mode SMTP ou jsonTransport en test).
 * Ne lève jamais d'exception pour rester strictement non bloquant (BNF-04).
 */
async function sendEmail({ to, subject, text, html, mode, transporter } = {}) {
  const normalizedTo = typeof to === 'string' ? to.trim().toLowerCase() : '';
  const cleanSubject = typeof subject === 'string' ? subject.trim() : '';

  if (!normalizedTo || !EMAIL_REGEX.test(normalizedTo)) {
    return {
      sent: false,
      mode: (mode || env.emailMode || 'test').toLowerCase(),
      messageId: null,
      to: to || null,
      subject: cleanSubject,
      error: 'Adresse email destinataire invalide ou absente'
    };
  }

  if (!cleanSubject) {
    return {
      sent: false,
      mode: (mode || env.emailMode || 'test').toLowerCase(),
      messageId: null,
      to: normalizedTo,
      subject: '',
      error: "L'objet de l'email est obligatoire"
    };
  }

  const resolved = transporter
    ? { mode: (mode || env.emailMode || 'custom').toLowerCase(), transporter }
    : createTransporter(mode);

  try {
    const info = await resolved.transporter.sendMail({
      from: env.emailFrom,
      to: normalizedTo,
      subject: cleanSubject,
      text: text || '',
      html: html || ''
    });

    return {
      sent: true,
      mode: resolved.mode,
      messageId: info?.messageId || `meditrack-${Date.now()}`,
      to: normalizedTo,
      subject: cleanSubject,
      error: null
    };
  } catch (err) {
    const errorMessage = err?.message || "Erreur inconnue lors de l'envoi email";
    if (env.nodeEnv !== 'test') {
      console.warn(`[MediTrack Email] Échec non bloquant vers ${normalizedTo}: ${errorMessage}`);
    }
    return {
      sent: false,
      mode: resolved.mode,
      messageId: null,
      to: normalizedTo,
      subject: cleanSubject,
      error: errorMessage
    };
  }
}

function canQueryModel(model, methodName) {
  return Boolean(
    model &&
      typeof model[methodName] === 'function' &&
      (mongoose.connection.readyState === 1 || model[methodName]._isMockFunction)
  );
}

async function resolveRendezVousContacts(rendezVous, overrides = {}) {
  let patientObj =
    rendezVous?.patientId && typeof rendezVous.patientId === 'object' && rendezVous.patientId.firstName
      ? rendezVous.patientId
      : rendezVous?.patient || null;

  if (!patientObj && rendezVous?.patientId && canQueryModel(Patient, 'findById')) {
    patientObj = await Patient.findById(rendezVous.patientId);
  }

  let email = overrides.to || patientObj?.contact?.email || '';
  if (!email && patientObj?.userId && canQueryModel(User, 'findById')) {
    const linkedUser = await User.findById(patientObj.userId);
    email = linkedUser?.email || '';
  }

  let doctorObj =
    rendezVous?.doctorId && typeof rendezVous.doctorId === 'object' && rendezVous.doctorId.firstName
      ? rendezVous.doctorId
      : rendezVous?.doctor || null;

  if (!doctorObj && rendezVous?.doctorId && canQueryModel(User, 'findById')) {
    doctorObj = await User.findById(rendezVous.doctorId);
  }

  const patientName =
    overrides.patientName ||
    (patientObj ? `${patientObj.firstName || ''} ${patientObj.lastName || ''}`.trim() : 'Patient');
  const doctorName =
    overrides.doctorName ||
    (doctorObj ? `${doctorObj.firstName || ''} ${doctorObj.lastName || ''}`.trim() : 'Votre médecin');
  const specialite = overrides.specialite ?? doctorObj?.specialite ?? '';

  return {
    to: email,
    patientName: patientName || 'Patient',
    doctorName: doctorName || 'Votre médecin',
    specialite
  };
}

async function sendAppointmentConfirmationEmail(rendezVous, options = {}) {
  try {
    if (!rendezVous) {
      return { sent: false, mode: options.mode || env.emailMode, messageId: null, to: null, error: 'Rendez-vous manquant' };
    }

    const contacts = await resolveRendezVousContacts(rendezVous, options);
    const tpl = buildConfirmationEmailTemplate({
      patientName: contacts.patientName,
      doctorName: contacts.doctorName,
      specialite: contacts.specialite,
      date: rendezVous.date,
      startTime: rendezVous.startTime,
      endTime: rendezVous.endTime,
      reason: rendezVous.reason
    });

    return await sendEmail({
      to: contacts.to,
      subject: tpl.subject,
      text: tpl.text,
      html: tpl.html,
      mode: options.mode,
      transporter: options.transporter
    });
  } catch (err) {
    return {
      sent: false,
      mode: options.mode || env.emailMode,
      messageId: null,
      to: options.to || null,
      error: err?.message || 'Erreur non bloquante confirmation email'
    };
  }
}

async function sendAppointmentReminderEmail(rendezVous, options = {}) {
  try {
    if (!rendezVous) {
      return { sent: false, mode: options.mode || env.emailMode, messageId: null, to: null, error: 'Rendez-vous manquant' };
    }

    const contacts = await resolveRendezVousContacts(rendezVous, options);
    const tpl = buildReminderEmailTemplate({
      patientName: contacts.patientName,
      doctorName: contacts.doctorName,
      specialite: contacts.specialite,
      date: rendezVous.date,
      startTime: rendezVous.startTime,
      endTime: rendezVous.endTime
    });

    const result = await sendEmail({
      to: contacts.to,
      subject: tpl.subject,
      text: tpl.text,
      html: tpl.html,
      mode: options.mode,
      transporter: options.transporter
    });

    if (result.sent && typeof rendezVous.save === 'function') {
      rendezVous.reminderEmailSent = true;
      await rendezVous.save();
    }

    return result;
  } catch (err) {
    return {
      sent: false,
      mode: options.mode || env.emailMode,
      messageId: null,
      to: options.to || null,
      error: err?.message || 'Erreur non bloquante rappel email'
    };
  }
}

module.exports = {
  escapeHtml,
  buildConfirmationEmailTemplate,
  buildReminderEmailTemplate,
  createTransporter,
  sendEmail,
  resolveRendezVousContacts,
  sendAppointmentConfirmationEmail,
  sendAppointmentReminderEmail
};
