const disponibiliteService = require('../services/disponibilite.service');

async function list(req, res, next) {
  try {
    const disponibilites = await disponibiliteService.listDisponibilites(
      {
        doctorId: req.query.doctorId,
        dayOfWeek: req.query.dayOfWeek,
        includeInactive: req.query.includeInactive
      },
      req.user
    );
    return res.status(200).json({
      status: 'success',
      data: { disponibilites }
    });
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const disponibilite = await disponibiliteService.createDisponibilite(req.body, req.user);
    return res.status(201).json({
      status: 'success',
      message: 'Disponibilité enregistrée avec succès',
      data: { disponibilite }
    });
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const disponibilite = await disponibiliteService.updateDisponibilite(
      req.params.id,
      req.body,
      req.user
    );
    return res.status(200).json({
      status: 'success',
      message: 'Disponibilité mise à jour avec succès',
      data: { disponibilite }
    });
  } catch (err) {
    return next(err);
  }
}

async function remove(req, res, next) {
  try {
    const disponibilite = await disponibiliteService.deleteDisponibilite(req.params.id, req.user);
    return res.status(200).json({
      status: 'success',
      message: 'Disponibilité supprimée avec succès',
      data: { disponibilite }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  list,
  create,
  update,
  remove
};
