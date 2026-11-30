const express = require('express');
const disponibiliteController = require('../controllers/disponibilite.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/', authenticate, disponibiliteController.list);

router.post(
  '/',
  authenticate,
  authorize('medecin', 'admin'),
  disponibiliteController.create
);

router.put(
  '/:id',
  authenticate,
  authorize('medecin', 'admin'),
  disponibiliteController.update
);

router.delete(
  '/:id',
  authenticate,
  authorize('medecin', 'admin'),
  disponibiliteController.remove
);

module.exports = router;
