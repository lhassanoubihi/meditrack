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

module.exports = router;
