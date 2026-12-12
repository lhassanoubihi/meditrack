const express = require('express');
const healthRoutes = require('./health.routes');
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const patientRoutes = require('./patient.routes');
const auditRoutes = require('./audit.routes');
const disponibiliteRoutes = require('./disponibilite.routes');
const rendezvousRoutes = require('./rendezvous.routes');
const smsRoutes = require('./sms.routes');
const medicamentRoutes = require('./medicament.routes');
const consultationRoutes = require('./consultation.routes');
const ordonnanceRoutes = require('./ordonnance.routes');
const statsRoutes = require('./stats.routes');

const router = express.Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/patients', patientRoutes);
router.use('/audit-logs', auditRoutes);
router.use('/disponibilites', disponibiliteRoutes);
router.use('/rendezvous', rendezvousRoutes);
router.use('/sms', smsRoutes);
router.use('/medicaments', medicamentRoutes);
router.use('/consultations', consultationRoutes);
router.use('/ordonnances', ordonnanceRoutes);
router.use('/stats', statsRoutes);

module.exports = router;
