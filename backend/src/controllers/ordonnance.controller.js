const ordonnanceService = require('../services/ordonnance.service');

async function create(req, res, next) {
  try {
    const ordonnance = await ordonnanceService.createOrdonnance(req.body, req.user);
    return res.status(201).json({
      status: 'success',
      message: 'Ordonnance numérique enregistrée avec succès',
      data: { ordonnance }
    });
  } catch (err) {
    return next(err);
  }
}

async function list(req, res, next) {
  try {
    const result = await ordonnanceService.listOrdonnances(req.query, req.user);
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
    const ordonnance = await ordonnanceService.getOrdonnanceById(req.params.id, req.user);
    return res.status(200).json({
      status: 'success',
      data: { ordonnance }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  create,
  list,
  getById
};
