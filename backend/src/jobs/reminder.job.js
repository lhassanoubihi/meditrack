const cron = require('node-cron');
const env = require('../config/env');
const { RendezVous } = require('../models/RendezVous.model');
const emailService = require('../services/email.service');
const smsService = require('../services/sms.service');

let scheduledTask = null;

function formatDateYMD(dateObj) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTomorrowDateString(referenceDate = new Date()) {
  const next = new Date(referenceDate.getTime());
  next.setDate(next.getDate() + 1);
  return formatDateYMD(next);
}

/**
 * Exécute la tournée de rappels J-1 (24 h avant) pour tous les rendez-vous confirmés
 * n'ayant pas encore reçu d'email de rappel.
 */
async function runAppointmentRemindersJob({
  referenceDate = new Date(),
  emailOptions = {},
  smsOptions = {},
  includeSms = true
} = {}) {
  const targetDate = getTomorrowDateString(referenceDate);

  let query = RendezVous.find({
    date: targetDate,
    status: 'confirme',
    reminderEmailSent: { $ne: true }
  });

  if (query && typeof query.populate === 'function') {
    query = query
      .populate('doctorId', 'firstName lastName specialite email')
      .populate('patientId', 'firstName lastName contact userId');
  }

  const appointments = (await query) || [];
  let emailsSent = 0;
  let emailsFailed = 0;
  let smsSent = 0;
  const results = [];

  for (const rdv of appointments) {
    const emailResult = await emailService.sendAppointmentReminderEmail(rdv, emailOptions);
    if (emailResult.sent) {
      emailsSent += 1;
    } else {
      emailsFailed += 1;
    }

    let smsResult = null;
    if (includeSms && !rdv.reminderSmsSent) {
      smsResult = await smsService.sendAppointmentReminderSms(rdv, smsOptions);
      if (smsResult.sent) {
        smsSent += 1;
      }
    }

    results.push({
      rendezVousId: String(rdv._id || ''),
      date: rdv.date,
      startTime: rdv.startTime,
      email: emailResult,
      sms: smsResult
    });
  }

  return {
    targetDate,
    totalFound: appointments.length,
    emailsSent,
    emailsFailed,
    smsSent,
    results
  };
}

function startReminderScheduler({
  cronExpression = env.reminderCronExpression,
  scheduled = true
} = {}) {
  if (!env.reminderCronEnabled) {
    return null;
  }

  if (scheduledTask) {
    return scheduledTask;
  }

  const expr = cron.validate(cronExpression) ? cronExpression : '0 8 * * *';
  scheduledTask = cron.schedule(
    expr,
    () => {
      runAppointmentRemindersJob().catch((err) => {
        if (env.nodeEnv !== 'test') {
          console.warn('[MediTrack Cron] Échec non bloquant de la tâche de rappel J-1:', err.message);
        }
      });
    },
    { scheduled }
  );

  return scheduledTask;
}

function stopReminderScheduler() {
  if (scheduledTask) {
    if (typeof scheduledTask.stop === 'function') {
      scheduledTask.stop();
    }
    scheduledTask = null;
  }
}

module.exports = {
  getTomorrowDateString,
  runAppointmentRemindersJob,
  startReminderScheduler,
  stopReminderScheduler
};
