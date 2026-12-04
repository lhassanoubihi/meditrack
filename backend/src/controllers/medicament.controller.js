const medicamentService = require('../services/medicament.service');

async function list(req, res, next) {
  try {
    const result = await medicamentService.listMedicaments({
      search: req.query.search,
      lowStockOnly: req.query.lowStockOnly,
      page: req.query.page,
      limit: req.query.limit,
      includeInactive: req.query.includeInactive
    });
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
    const medicament = await medicamentService.getMedicamentById(req.params.id);
    return res.status(200).json({
      status: 'success',
      data: { medicament }
    });
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const medicament = await medicamentService.createMedicament(req.body, req.user.id);
    return res.status(201).json({
      status: 'success',
      message: 'Médicament ajouté au stock avec succès',
      data: { medicament }
    });
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const medicament = await medicamentService.updateMedicament(
      req.params.id,
      req.body,
      req.user.id
    );
    return res.status(200).json({
      status: 'success',
      message: 'Médicament mis à jour avec succès',
      data: { medicament }
    });
  } catch (err) {
    return next(err);
  }
}

async function remove(req, res, next) {
  try {
    const medicament = await medicamentService.deleteMedicament(req.params.id);
    return res.status(200).json({
      status: 'success',
      message: 'Médicament supprimé du stock',
      data: { medicament }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  list,
  getById,
  create,
  update,
  remove
};
