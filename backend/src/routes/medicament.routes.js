const express = require('express');
const medicamentController = require('../controllers/medicament.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticate);

router.get(
  '/',
  authorize('pharmacien', 'admin', 'medecin', 'infirmier'),
  medicamentController.list
);

router.get(
  '/:id',
  authorize('pharmacien', 'admin', 'medecin', 'infirmier'),
  medicamentController.getById
);

router.post(
  '/',
  authorize('pharmacien', 'admin'),
  medicamentController.create
);

router.put(
  '/:id',
  authorize('pharmacien', 'admin'),
  medicamentController.update
);

router.delete(
  '/:id',
  authorize('pharmacien', 'admin'),
  medicamentController.remove
);

module.exports = router;
