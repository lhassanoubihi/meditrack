const rendezvousService = require('../services/rendezvous.service');
const { runAppointmentRemindersJob } = require('../jobs/reminder.job');

async function listDoctors(req, res, next) {
  try {
    const doctors = await rendezvousService.listDoctors();
    return res.status(200).json({
      status: 'success',
      data: { doctors }
    });
  } catch (err) {
    return next(err);
  }
}

async function getSlots(req, res, next) {
  try {
    const result = await rendezvousService.getAvailableSlots({
      doctorId: req.query.doctorId,
      date: req.query.date
    });
    return res.status(200).json({
      status: 'success',
      data: result
    });
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const rendezVous = await rendezvousService.createRendezVous(req.body, req.user);
    return res.status(201).json({
      status: 'success',
      message: 'Rendez-vous réservé avec succès (en attente de confirmation)',
      data: { rendezVous }
    });
  } catch (err) {
    return next(err);
  }
}

async function list(req, res, next) {
  try {
    const result = await rendezvousService.listRendezVous(req.query, req.user);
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
    const rendezVous = await rendezvousService.getRendezVousById(req.params.id, req.user);
    return res.status(200).json({
      status: 'success',
      data: { rendezVous }
    });
  } catch (err) {
    return next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const rendezVous = await rendezvousService.updateRendezVousStatus(
      req.params.id,
      {
        status: req.body.status || req.body.statut,
        note: req.body.note
      },
      req.user
    );
    return res.status(200).json({
      status: 'success',
      message: `Statut du rendez-vous mis à jour (${rendezVous.status})`,
      data: { rendezVous }
    });
  } catch (err) {
    return next(err);
  }
}

async function triggerReminders(req, res, next) {
  try {
    const summary = await runAppointmentRemindersJob();
    return res.status(200).json({
      status: 'success',
      message: 'Tâche de rappels J-1 exécutée avec succès',
      data: summary
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listDoctors,
  getSlots,
  create,
  list,
  getById,
  updateStatus,
  triggerReminders
};
