const express = require('express');
const smsController = require('../controllers/sms.controller');
const { authenticate, authorize } = require('../middlewares/auth.middleware');

const router = express.Router();

router.use(authenticate, authorize('admin', 'medecin'));

router.post('/test', smsController.sendTestSms);
router.post('/reminder/:id', smsController.sendRendezVousReminder);

module.exports = router;
