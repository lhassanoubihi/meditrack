const https = require('https');
const querystring = require('querystring');
const env = require('../config/env');

const E164_REGEX = /^\+[1-9]\d{7,14}$/;

function normalizePhoneNumber(rawPhone) {
  if (typeof rawPhone !== 'string') {
    return null;
  }
  const cleaned = rawPhone.replace(/[\s().-]+/g, '').trim();
  if (!cleaned) {
    return null;
  }

  let normalized = cleaned;
  if (/^0[5-7]\d{8}$/.test(cleaned)) {
    normalized = `+212${cleaned.slice(1)}`;
  } else if (/^00\d{8,15}$/.test(cleaned)) {
    normalized = `+${cleaned.slice(2)}`;
  }

  return E164_REGEX.test(normalized) ? normalized : null;
}

function defaultTwilioTransport({ accountSid, authToken, from, to, body }) {
  return new Promise((resolve, reject) => {
    const postData = querystring.stringify({ From: from, To: to, Body: body });
    const auth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');

    const req = https.request(
      {
        hostname: 'api.twilio.com',
        path: `/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(postData)
        },
        timeout: 8000
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => {
          raw += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = raw ? JSON.parse(raw) : {};
            if (res.statusCode >= 200 && res.statusCode < 300) {
              return resolve({ sid: parsed.sid || 'SM_LIVE_OK' });
            }
            return reject(
              new Error(parsed.message || `Twilio HTTP ${res.statusCode}`)
            );
          } catch (parseErr) {
            return reject(parseErr);
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Délai dépassé lors de l\'appel Twilio'));
    });
    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

/**
 * Envoie un SMS via Twilio (mode `test` simulé ou mode `twilio` réel).
 * Ne lève jamais d'exception afin qu'un échec réseau SMS ne bloque pas le flux métier.
 * @param {object} params
 * @param {string} params.to - Numéro destinataire (format local marocain ou E.164).
 * @param {string} params.body - Contenu du message.
 * @param {string} [params.mode] - Surcharge du mode (`test` | `twilio`).
 * @param {Function} [params.transport] - Transport HTTP injectable pour les tests.
 * @returns {Promise<object>} Résultat de l'envoi (`sent`, `mode`, `sid`, `to`).
 */
async function sendSms({ to, body, mode, transport } = {}) {
  const effectiveMode = (mode || env.smsMode || 'test').toLowerCase();
  const normalizedTo = normalizePhoneNumber(to);
  const messageBody = typeof body === 'string' ? body.trim() : '';

  if (!normalizedTo) {
    return {
      sent: false,
      mode: effectiveMode,
      sid: null,
      to: to || null,
      error: 'Numéro de téléphone destinataire invalide'
    };
  }

  if (!messageBody) {
    return {
      sent: false,
      mode: effectiveMode,
      sid: null,
      to: normalizedTo,
      error: 'Le contenu du SMS est vide'
    };
  }

  const hasCredentials = Boolean(env.twilioAccountSid && env.twilioAuthToken);
  if (effectiveMode !== 'live' || (!hasCredentials && !transport)) {
    return {
      sent: true,
      mode: 'test',
      sid: `SM_TEST_${Date.now()}`,
      to: normalizedTo,
      body: messageBody,
      error: null
    };
  }

  try {
    const sender = transport || defaultTwilioTransport;
    const response = await sender({
      accountSid: env.twilioAccountSid,
      authToken: env.twilioAuthToken,
      from: env.twilioFromNumber,
      to: normalizedTo,
      body: messageBody
    });

    return {
      sent: true,
      mode: 'live',
      sid: response?.sid || `SM_LIVE_${Date.now()}`,
      to: normalizedTo,
      body: messageBody,
      error: null
    };
  } catch (err) {
    const errorMessage = err?.message || 'Erreur inconnue lors de l\'envoi SMS Twilio';
    if (env.nodeEnv !== 'test') {
      console.warn(`[MediTrack SMS] Échec non bloquant vers ${normalizedTo}: ${errorMessage}`);
    }
    return {
      sent: false,
      mode: effectiveMode,
      sid: null,
      to: normalizedTo,
      error: errorMessage
    };
  }
}

function formatAppointmentReminderBody({ date, startTime, doctorName }) {
  const docLabel = doctorName ? `avec Dr. ${doctorName}` : 'à la clinique MediTrack';
  return `MediTrack — Rappel : vous avez rendez-vous le ${date} à ${startTime} ${docLabel}.`;
}

async function sendAppointmentReminderSms(rendezVous, { phone, doctorName, mode, transport } = {}) {
  try {
    if (!rendezVous) {
      return { sent: false, mode: mode || env.smsMode, sid: null, to: null, error: 'Rendez-vous manquant' };
    }

    const targetPhone =
      phone ||
      rendezVous.patientId?.contact?.phone ||
      rendezVous.patient?.contact?.phone ||
      '';

    const resolvedDoctor =
      doctorName ||
      (rendezVous.doctorId && typeof rendezVous.doctorId === 'object'
        ? `${rendezVous.doctorId.firstName || ''} ${rendezVous.doctorId.lastName || ''}`.trim()
        : '');

    const body = formatAppointmentReminderBody({
      date: rendezVous.date,
      startTime: rendezVous.startTime,
      doctorName: resolvedDoctor
    });

    const result = await sendSms({ to: targetPhone, body, mode, transport });

    if (result.sent && typeof rendezVous.save === 'function') {
      rendezVous.reminderSmsSent = true;
      await rendezVous.save();
    }

    return result;
  } catch (err) {
    return {
      sent: false,
      mode: mode || env.smsMode,
      sid: null,
      to: phone || null,
      error: err?.message || 'Erreur non bloquante lors du rappel SMS'
    };
  }
}

module.exports = {
  normalizePhoneNumber,
  sendSms,
  formatAppointmentReminderBody,
  sendAppointmentReminderSms
};
