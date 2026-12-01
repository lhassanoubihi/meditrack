const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const env = require('../src/config/env');
const smsService = require('../src/services/sms.service');
const { RendezVous } = require('../src/models/RendezVous.model');

const ACTOR_ID = '507f1f77bcf86cd799439011';
const RDV_ID = '507f1f77bcf86cd799439044';

const signToken = (role = 'admin', sub = ACTOR_ID) =>
  jwt.sign({ sub, email: `${role}@meditrack.ma`, role }, env.jwtSecret, { expiresIn: '1h' });

describe('US-20 — Service SMS Twilio (mode test) & Gestion d\'échec non bloquante', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('normalizePhoneNumber', () => {
    it('normalizes Moroccan local numbers and E.164 numbers, rejecting invalid input', () => {
      expect(smsService.normalizePhoneNumber('06 12 34 56 78')).toBe('+212612345678');
      expect(smsService.normalizePhoneNumber('07-11-22-33-44')).toBe('+212711223344');
      expect(smsService.normalizePhoneNumber('+212600000001')).toBe('+212600000001');
      expect(smsService.normalizePhoneNumber('00212600000001')).toBe('+212600000001');
      expect(smsService.normalizePhoneNumber('abc')).toBeNull();
      expect(smsService.normalizePhoneNumber('')).toBeNull();
    });
  });

  describe('sendSms (test mode & fail-safe live mode)', () => {
    it('simulates SMS delivery cleanly in test mode', async () => {
      const result = await smsService.sendSms({
        to: '0612345678',
        body: 'Rappel de votre rendez-vous MediTrack',
        mode: 'test'
      });

      expect(result.sent).toBe(true);
      expect(result.mode).toBe('test');
      expect(result.to).toBe('+212612345678');
      expect(result.sid).toMatch(/^SM_TEST_/);
      expect(result.error).toBeNull();
    });

    it('never throws when Twilio transport fails in live mode (non-blocking)', async () => {
      const failingTransport = jest.fn().mockRejectedValue(new Error('Twilio 503 Unavailable'));

      const result = await smsService.sendSms({
        to: '+212612345678',
        body: 'Test live failure',
        mode: 'live',
        transport: failingTransport
      });

      expect(failingTransport).toHaveBeenCalledTimes(1);
      expect(result.sent).toBe(false);
      expect(result.error).toMatch(/Twilio 503/i);
    });

    it('returns non-blocking error on invalid phone or empty body', async () => {
      const badPhone = await smsService.sendSms({ to: '123', body: 'Hello' });
      expect(badPhone.sent).toBe(false);
      expect(badPhone.error).toMatch(/invalide/i);

      const emptyBody = await smsService.sendSms({ to: '0612345678', body: '   ' });
      expect(emptyBody.sent).toBe(false);
      expect(emptyBody.error).toMatch(/vide/i);
    });
  });

  describe('sendAppointmentReminderSms & REST endpoints (/api/sms)', () => {
    it('sends reminder SMS and marks reminderSmsSent=true on appointment', async () => {
      const rdv = {
        date: '2026-12-12',
        startTime: '10:30',
        doctorId: { firstName: 'Nadia', lastName: 'Berrada' },
        patientId: { contact: { phone: '0661223344' } },
        reminderSmsSent: false,
        save: jest.fn().mockResolvedValue(true)
      };

      const res = await smsService.sendAppointmentReminderSms(rdv, { mode: 'test' });
      expect(res.sent).toBe(true);
      expect(rdv.reminderSmsSent).toBe(true);
      expect(rdv.save).toHaveBeenCalledTimes(1);
    });

    it('protects /api/sms endpoints with RBAC and responds 200 even on non-blocking SMS failure', async () => {
      const unauth = await request(app).post('/api/sms/test').send({ to: '0612345678' });
      expect(unauth.statusCode).toBe(401);

      const patientForbidden = await request(app)
        .post('/api/sms/test')
        .set('Authorization', `Bearer ${signToken('patient')}`)
        .send({ to: '0612345678' });
      expect(patientForbidden.statusCode).toBe(403);

      const okRes = await request(app)
        .post('/api/sms/test')
        .set('Authorization', `Bearer ${signToken('admin')}`)
        .send({ to: '0612345678', body: 'Rappel RDV demain 09h00' });
      expect(okRes.statusCode).toBe(200);
      expect(okRes.body.data.sms.sent).toBe(true);

      const rdvDoc = {
        _id: RDV_ID,
        date: '2026-12-15',
        startTime: '14:00',
        doctorId: { firstName: 'Omar', lastName: 'Alami' },
        patientId: { contact: { phone: 'invalid-phone' } },
        reminderSmsSent: false,
        save: jest.fn()
      };
      jest.spyOn(RendezVous, 'findById').mockReturnValue({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockResolvedValue(rdvDoc)
        })
      });

      const nonBlockingRes = await request(app)
        .post(`/api/sms/reminder/${RDV_ID}`)
        .set('Authorization', `Bearer ${signToken('medecin')}`);
      expect(nonBlockingRes.statusCode).toBe(200);
      expect(nonBlockingRes.body.data.sms.sent).toBe(false);
    });
  });
});
