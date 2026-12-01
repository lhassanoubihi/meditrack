const mongoose = require('mongoose');
const { AppError } = require('../middlewares/errorHandler.middleware');
const { RendezVous } = require('../models/RendezVous.model');
const smsService = require('../services/sms.service');

async function sendTestSms(req, res, next) {
  try {
    const result = await smsService.sendSms({
      to: req.body.to,
      body: req.body.body || 'MediTrack : SMS de test (mode Twilio test).'
    });

    return res.status(200).json({
      status: 'success',
      message: result.sent
        ? 'SMS envoyé avec succès'
        : 'Échec SMS géré sans blocage de l\'application',
      data: { sms: result }
    });
  } catch (err) {
    return next(err);
  }
}

async function sendRendezVousReminder(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      throw new AppError('Identifiant de rendez-vous invalide', 400);
    }

    let query = RendezVous.findById(id);
    if (query && typeof query.populate === 'function') {
      query = query
        .populate('doctorId', 'firstName lastName')
        .populate('patientId', 'firstName lastName contact');
    }

    const rdv = await query;
    if (!rdv) {
      throw new AppError('Rendez-vous introuvable', 404);
    }

    const result = await smsService.sendAppointmentReminderSms(rdv, {
      phone: req.body?.phone
    });

    return res.status(200).json({
      status: 'success',
      message: result.sent
        ? 'Rappel SMS envoyé au patient'
        : 'Rappel SMS non envoyé (échec non bloquant)',
      data: { sms: result }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  sendTestSms,
  sendRendezVousReminder
};
