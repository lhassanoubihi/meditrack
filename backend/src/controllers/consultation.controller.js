const consultationService = require('../services/consultation.service');

async function create(req, res, next) {
  try {
    const consultation = await consultationService.createConsultation(req.body, req.user);
    return res.status(201).json({
      status: 'success',
      message: 'Consultation médicale enregistrée avec succès',
      data: { consultation }
    });
  } catch (err) {
    return next(err);
  }
}

async function list(req, res, next) {
  try {
    const result = await consultationService.listConsultations(req.query, req.user);
    return res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const consultation = await consultationService.getConsultationById(req.params.id, req.user);
    return res.status(200).json({
      status: 'success',
      data: { consultation }
    });
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const consultation = await consultationService.updateConsultation(
      req.params.id,
      req.body,
      req.user
    );
    return res.status(200).json({
      status: 'success',
      message: 'Consultation médicale mise à jour avec succès',
      data: { consultation }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  create,
  list,
  getById,
  update
};
