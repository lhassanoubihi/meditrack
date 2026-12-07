const ordonnanceService = require('../services/ordonnance.service');
const ordonnancePdfService = require('../services/ordonnancePdf.service');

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

async function downloadPdf(req, res, next) {
  try {
    const ordonnance = await ordonnanceService.getOrdonnanceById(req.params.id, req.user);
    const pdfBuffer = await ordonnancePdfService.generateOrdonnancePdfBuffer(ordonnance);
    const filename = ordonnancePdfService.buildOrdonnancePdfFilename(ordonnance);
    const disposition = String(req.query.inline || '').toLowerCase() === 'true'
      ? 'inline'
      : 'attachment';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${filename}"`);
    res.setHeader('Content-Length', String(pdfBuffer.length));
    res.setHeader('Cache-Control', 'no-store');

    return res.status(200).send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const ordonnance = await ordonnanceService.updateOrdonnanceStatus(
      req.params.id,
      {
        status: req.body.status || req.body.statut,
        note: req.body.note
      },
      req.user
    );
    return res.status(200).json({
      status: 'success',
      message: `Statut de l'ordonnance mis à jour (${ordonnance.status})`,
      data: { ordonnance }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  create,
  list,
  getById,
  downloadPdf,
  updateStatus
};
