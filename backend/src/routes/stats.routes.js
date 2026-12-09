const express = require('express');
const statsController = require('../controllers/stats.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticate);

router.get(
  '/dashboard',
  authorize('medecin', 'admin'),
  statsController.getDashboard
);

router.get(
  '/specialites',
  authorize('admin', 'medecin'),
  statsController.getSpecialtyStats
);

router.get(
  '/specialties',
  authorize('admin', 'medecin'),
  statsController.getSpecialtyStats
);

module.exports = router;
