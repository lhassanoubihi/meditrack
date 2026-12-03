const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const cron = require('node-cron');
const app = require('../src/server');
const env = require('../src/config/env');
const { RendezVous } = require('../src/models/RendezVous.model');
const emailService = require('../src/services/email.service');
const smsService = require('../src/services/sms.service');
const {
  getTomorrowDateString,
  runAppointmentRemindersJob,
  startReminderScheduler,
  stopReminderScheduler
} = require('../src/jobs/reminder.job');

const DOCTOR_ID = '507f1f77bcf86cd799439021';
const PATIENT_DOC_ID = '507f1f77bcf86cd799439041';
const ADMIN_ID = '507f1f77bcf86cd799439011';
const PATIENT_USER_ID = '507f1f77bcf86cd799439031';

const signToken = (role, sub) =>
  jwt.sign({ sub, email: `${role}@meditrack.ma`, role }, env.jwtSecret, { expiresIn: '1h' });

describe('US-19 / MED-26 — Emails Nodemailer (confirmation & rappel J-1 via node-cron)', () => {
  afterEach(() => {
    stopReminderScheduler();
    jest.restoreAllMocks();
  });

  describe('US-19-T1 : Service email Nodemailer & templates HTML', () => {
    it('builds escaped HTML & plain text confirmation and reminder templates', () => {
      const conf = emailService.buildConfirmationEmailTemplate({
        patientName: 'Youssef <script>alert(1)</script>',
        doctorName: 'Salma Bennani',
        specialite: 'Cardiologie',
        date: '2026-12-10',
        startTime: '09:30',
        endTime: '10:00',
        reason: 'Contrôle annuel'
      });

      expect(conf.subject).toContain('2026-12-10');
      expect(conf.subject).toContain('09:30');
      expect(conf.html).toContain('Dr. Salma Bennani (Cardiologie)');
      expect(conf.html).not.toContain('<script>');
      expect(conf.html).toContain('&lt;script&gt;');
      expect(conf.text).toContain('Contrôle annuel');

      const rem = emailService.buildReminderEmailTemplate({
        patientName: 'Kenza Mansouri',
        doctorName: 'Salma Bennani',
        date: '2026-12-10',
        startTime: '14:00',
        endTime: '14:30'
      });
      expect(rem.subject).toMatch(/Rappel J-1/i);
      expect(rem.html).toContain('14:00 – 14:30');
    });

    it('sends email via Nodemailer jsonTransport in test mode and rejects invalid emails cleanly', async () => {
      const okRes = await emailService.sendEmail({
        to: 'patient@meditrack.ma',
        subject: 'Test MediTrack',
        text: 'Bonjour',
        html: '<p>Bonjour</p>',
        mode: 'test'
      });
      expect(okRes.sent).toBe(true);
      expect(okRes.mode).toBe('test');
      expect(okRes.messageId).toBeTruthy();

      const badEmail = await emailService.sendEmail({
        to: 'not-an-email',
        subject: 'Test'
      });
      expect(badEmail.sent).toBe(false);
      expect(badEmail.error).toMatch(/invalide/i);
    });

    it('handles SMTP transport failure gracefully without throwing', async () => {
      const failingTransport = {
        sendMail: jest.fn().mockRejectedValue(new Error('SMTP ECONNREFUSED'))
      };

      const res = await emailService.sendEmail({
        to: 'patient@meditrack.ma',
        subject: 'Confirmation RDV',
        text: 'OK',
        transporter: failingTransport
      });

      expect(res.sent).toBe(false);
      expect(res.error).toContain('SMTP ECONNREFUSED');
    });
  });

  describe('US-19-T2 : Envoi automatique à la confirmation du RDV', () => {
    it('triggers confirmation email automatically when doctor confirms RDV via PATCH /api/rendezvous/:id/statut', async () => {
      const rdv = new RendezVous({
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        date: '2026-12-10',
        startTime: '09:30',
        endTime: '10:00',
        status: 'en_attente',
        createdBy: PATIENT_USER_ID
      });
      jest.spyOn(rdv, 'save').mockResolvedValue(rdv);
      jest.spyOn(RendezVous, 'findById').mockResolvedValue(rdv);
      const emailSpy = jest
        .spyOn(emailService, 'sendAppointmentConfirmationEmail')
        .mockResolvedValue({ sent: true, mode: 'test', messageId: 'msg-123' });

      const res = await request(app)
        .patch(`/api/rendezvous/${rdv._id}/statut`)
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({ status: 'confirme', note: 'Confirmé par le médecin' });

      expect(res.statusCode).toBe(200);
      expect(res.body.data.rendezVous.status).toBe('confirme');
      expect(emailSpy).toHaveBeenCalledTimes(1);
      expect(emailSpy).toHaveBeenCalledWith(expect.objectContaining({ status: 'confirme' }));
    });

    it('does not block RDV confirmation (200) if email sending fails and does not send confirmation email on refusal', async () => {
      const rdvConfirm = new RendezVous({
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        date: '2026-12-10',
        startTime: '10:00',
        endTime: '10:30',
        status: 'en_attente',
        createdBy: PATIENT_USER_ID
      });
      jest.spyOn(rdvConfirm, 'save').mockResolvedValue(rdvConfirm);
      jest.spyOn(RendezVous, 'findById').mockResolvedValue(rdvConfirm);
      jest
        .spyOn(emailService, 'sendAppointmentConfirmationEmail')
        .mockRejectedValue(new Error('SMTP timeout'));

      const resConfirm = await request(app)
        .patch(`/api/rendezvous/${rdvConfirm._id}/statut`)
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({ status: 'confirme' });
      expect(resConfirm.statusCode).toBe(200);

      jest.restoreAllMocks();

      const rdvRefuse = new RendezVous({
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        date: '2026-12-10',
        startTime: '10:30',
        endTime: '11:00',
        status: 'en_attente',
        createdBy: PATIENT_USER_ID
      });
      jest.spyOn(rdvRefuse, 'save').mockResolvedValue(rdvRefuse);
      jest.spyOn(RendezVous, 'findById').mockResolvedValue(rdvRefuse);
      const emailSpy = jest.spyOn(emailService, 'sendAppointmentConfirmationEmail');

      const resRefuse = await request(app)
        .patch(`/api/rendezvous/${rdvRefuse._id}/statut`)
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({ status: 'refuse' });

      expect(resRefuse.statusCode).toBe(200);
      expect(emailSpy).not.toHaveBeenCalled();
    });
  });

  describe('US-19-T3 : Tâche planifiée node-cron de rappel J-1 & endpoint admin', () => {
    it('computes tomorrow date (J-1 target) accurately across month boundaries', () => {
      expect(getTomorrowDateString(new Date(2026, 11, 2))).toBe('2026-12-03');
      expect(getTomorrowDateString(new Date(2026, 10, 30))).toBe('2026-12-01');
    });

    it('sends J-1 email & SMS reminders for tomorrow confirmed RDVs and persists reminderEmailSent=true', async () => {
      const saveSpy = jest.fn().mockResolvedValue(true);
      const mockRdv = {
        _id: new mongoose.Types.ObjectId(),
        date: '2026-12-03',
        startTime: '09:00',
        endTime: '09:30',
        status: 'confirme',
        reminderEmailSent: false,
        reminderSmsSent: false,
        patientId: {
          firstName: 'Youssef',
          lastName: 'El Amrani',
          contact: { email: 'youssef@meditrack.ma', phone: '+212661000004' }
        },
        doctorId: {
          firstName: 'Salma',
          lastName: 'Bennani',
          specialite: 'Cardiologie'
        },
        save: saveSpy
      };

      const chain = {
        populate: jest.fn().mockReturnThis(),
        then: (resolve) => resolve([mockRdv])
      };
      const findSpy = jest.spyOn(RendezVous, 'find').mockReturnValue(chain);
      const smsSpy = jest
        .spyOn(smsService, 'sendAppointmentReminderSms')
        .mockResolvedValue({ sent: true, mode: 'test', sid: 'SM_TEST_1' });

      const summary = await runAppointmentRemindersJob({
        referenceDate: new Date(2026, 11, 2)
      });

      expect(findSpy).toHaveBeenCalledWith({
        date: '2026-12-03',
        status: 'confirme',
        reminderEmailSent: { $ne: true }
      });
      expect(summary.targetDate).toBe('2026-12-03');
      expect(summary.totalFound).toBe(1);
      expect(summary.emailsSent).toBe(1);
      expect(summary.emailsFailed).toBe(0);
      expect(summary.smsSent).toBe(1);
      expect(mockRdv.reminderEmailSent).toBe(true);
      expect(saveSpy).toHaveBeenCalled();
      expect(smsSpy).toHaveBeenCalledTimes(1);
    });

    it('schedules and stops the node-cron job cleanly', () => {
      const fakeTask = { stop: jest.fn() };
      const scheduleSpy = jest.spyOn(cron, 'schedule').mockReturnValue(fakeTask);

      const task = startReminderScheduler({ cronExpression: '0 8 * * *', scheduled: false });
      expect(scheduleSpy).toHaveBeenCalledWith(
        '0 8 * * *',
        expect.any(Function),
        { scheduled: false }
      );
      expect(task).toBe(fakeTask);

      stopReminderScheduler();
      expect(fakeTask.stop).toHaveBeenCalledTimes(1);
    });

    it('protects POST /api/rendezvous/reminders/run for admin only (401/403/200)', async () => {
      const unauth = await request(app).post('/api/rendezvous/reminders/run');
      expect(unauth.statusCode).toBe(401);

      const forbidden = await request(app)
        .post('/api/rendezvous/reminders/run')
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);
      expect(forbidden.statusCode).toBe(403);

      jest.spyOn(RendezVous, 'find').mockReturnValue({
        populate: jest.fn().mockReturnThis(),
        then: (resolve) => resolve([])
      });

      const ok = await request(app)
        .post('/api/rendezvous/reminders/run')
        .set('Authorization', `Bearer ${signToken('admin', ADMIN_ID)}`);

      expect(ok.statusCode).toBe(200);
      expect(ok.body.status).toBe('success');
      expect(ok.body.data.totalFound).toBe(0);
    });
  });
});
