const express = require('express');
const ordonnanceController = require('../controllers/ordonnance.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { auditLogger } = require('../middlewares/audit.middleware');

const router = express.Router();

router.use(authenticate);

router.post(
  '/',
  authorize('medecin', 'admin'),
  auditLogger('ORDONNANCE_CREATE', 'Ordonnance'),
  ordonnanceController.create
);

router.get(
  '/',
  authorize('medecin', 'admin', 'pharmacien', 'infirmier', 'patient'),
  ordonnanceController.list
);

router.get(
  '/:id/pdf',
  authorize('medecin', 'admin', 'pharmacien', 'infirmier', 'patient'),
  auditLogger('ORDONNANCE_PDF_DOWNLOAD', 'Ordonnance'),
  ordonnanceController.downloadPdf
);

router.get(
  '/:id',
  authorize('medecin', 'admin', 'pharmacien', 'infirmier', 'patient'),
  auditLogger('ORDONNANCE_VIEW', 'Ordonnance'),
  ordonnanceController.getById
);

router.patch(
  '/:id/statut',
  authorize('pharmacien', 'admin'),
  ordonnanceController.updateStatus
);

router.patch(
  '/:id/status',
  authorize('pharmacien', 'admin'),
  ordonnanceController.updateStatus
);

module.exports = router;
