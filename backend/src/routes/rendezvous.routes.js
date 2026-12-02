const express = require('express');
const rendezvousController = require('../controllers/rendezvous.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticate);

// Liste des médecins actifs & calcul des créneaux disponibles
router.get(
  '/doctors',
  authorize('patient', 'admin', 'medecin', 'infirmier'),
  rendezvousController.listDoctors
);

router.get(
  '/slots',
  authorize('patient', 'admin', 'medecin', 'infirmier'),
  rendezvousController.getSlots
);

// Liste, création et consultation des rendez-vous
router.get(
  '/',
  authorize('patient', 'admin', 'medecin', 'infirmier'),
  rendezvousController.list
);

router.post(
  '/',
  authorize('patient', 'admin', 'medecin', 'infirmier'),
  rendezvousController.create
);

router.post(
  '/reminders/run',
  authorize('admin'),
  rendezvousController.triggerReminders
);

router.get(
  '/:id',
  authorize('patient', 'admin', 'medecin', 'infirmier'),
  rendezvousController.getById
);

router.patch(
  '/:id/statut',
  authorize('medecin', 'admin', 'infirmier', 'patient'),
  rendezvousController.updateStatus
);

module.exports = router;
