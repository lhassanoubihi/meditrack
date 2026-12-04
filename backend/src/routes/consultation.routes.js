const express = require('express');
const consultationController = require('../controllers/consultation.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');
const { auditLogger } = require('../middlewares/audit.middleware');

const router = express.Router();

router.use(authenticate);

router.post(
  '/',
  authorize('medecin', 'admin'),
  auditLogger('CONSULTATION_CREATE', 'Consultation'),
  consultationController.create
);

router.get(
  '/',
  authorize('medecin', 'admin', 'infirmier', 'patient'),
  consultationController.list
);

router.get(
  '/:id',
  authorize('medecin', 'admin', 'infirmier', 'patient'),
  auditLogger('CONSULTATION_VIEW', 'Consultation'),
  consultationController.getById
);

router.put(
  '/:id',
  authorize('medecin', 'admin'),
  auditLogger('CONSULTATION_UPDATE', 'Consultation'),
  consultationController.update
);

module.exports = router;
