const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const env = require('../src/config/env');
const { User } = require('../src/models/User.model');
const { Patient } = require('../src/models/Patient.model');
const { RendezVous } = require('../src/models/RendezVous.model');
const {
  generateSlotsFromWindows,
  isValidCalendarDate
} = require('../src/services/rendezvous.service');

const DOCTOR_ID = '507f1f77bcf86cd799439021';
const PATIENT_USER_ID = '507f1f77bcf86cd799439031';
const PATIENT_DOC_ID = '507f1f77bcf86cd799439041';
const ADMIN_ID = '507f1f77bcf86cd799439011';

// Prochain lundi futur garanti (évite tout échec lié à la date du jour ou dimanche fermé)
function getNextWeekdayDate(targetDay = 1) {
  const dt = new Date();
  dt.setDate(dt.getDate() + 1);
  while (dt.getDay() !== targetDay) {
    dt.setDate(dt.getDate() + 1);
  }
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const FUTURE_MONDAY = getNextWeekdayDate(1);
const FUTURE_SUNDAY = getNextWeekdayDate(0);

const signToken = (role, sub, email) =>
  jwt.sign({ sub, email: email || `${role}@meditrack.ma`, role }, env.jwtSecret, {
    expiresIn: '1h'
  });

const makeDoctor = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(DOCTOR_ID),
  firstName: 'Salma',
  lastName: 'Bennani',
  email: 'medecin@meditrack.ma',
  role: 'medecin',
  specialite: 'Cardiologie',
  isActive: true,
  ...overrides
});

const makePatient = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(PATIENT_DOC_ID),
  userId: new mongoose.Types.ObjectId(PATIENT_USER_ID),
  firstName: 'Youssef',
  lastName: 'El Amrani',
  cin: 'CD123456',
  isArchived: false,
  ...overrides
});

describe('US-16 / MED-23 — Réservation de rendez-vous en ligne & calcul des créneaux libres', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    if (mongoose.models.Disponibilite) {
      delete mongoose.models.Disponibilite;
    }
  });

  describe('Utilitaires horaires & dates', () => {
    it('validates real calendar dates and rejects impossible dates', () => {
      expect(isValidCalendarDate('2026-12-05')).toBe(true);
      expect(isValidCalendarDate('2026-02-30')).toBe(false);
      expect(isValidCalendarDate('05-12-2026')).toBe(false);
    });

    it('generates sorted non-overlapping slots from availability windows', () => {
      const slots = generateSlotsFromWindows([
        { startTime: '14:00', endTime: '15:00', slotDurationMinutes: 30 },
        { startTime: '09:00', endTime: '10:00', slotDurationMinutes: 30 }
      ]);
      expect(slots.map((s) => `${s.startTime}-${s.endTime}`)).toEqual([
        '09:00-09:30',
        '09:30-10:00',
        '14:00-14:30',
        '14:30-15:00'
      ]);
    });
  });

  describe('GET /api/rendezvous/doctors', () => {
    it('returns active doctors list for authenticated patient and rejects pharmacien (403) / unauth (401)', async () => {
      const unauth = await request(app).get('/api/rendezvous/doctors');
      expect(unauth.statusCode).toBe(401);

      const forbidden = await request(app)
        .get('/api/rendezvous/doctors')
        .set('Authorization', `Bearer ${signToken('pharmacien', ADMIN_ID)}`);
      expect(forbidden.statusCode).toBe(403);

      jest.spyOn(User, 'find').mockReturnValue({
        sort: jest.fn().mockResolvedValue([makeDoctor()])
      });

      const res = await request(app)
        .get('/api/rendezvous/doctors')
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.doctors).toHaveLength(1);
      expect(res.body.data.doctors[0].specialite).toBe('Cardiologie');
    });
  });

  describe('GET /api/rendezvous/slots', () => {
    it('returns 400 for invalid doctorId or invalid date', async () => {
      const token = signToken('patient', PATIENT_USER_ID);
      const badDoc = await request(app)
        .get(`/api/rendezvous/slots?doctorId=bad-id&date=${FUTURE_MONDAY}`)
        .set('Authorization', `Bearer ${token}`);
      expect(badDoc.statusCode).toBe(400);

      const badDate = await request(app)
        .get(`/api/rendezvous/slots?doctorId=${DOCTOR_ID}&date=2026-02-31`)
        .set('Authorization', `Bearer ${token}`);
      expect(badDate.statusCode).toBe(400);
    });

    it('returns 404 when doctor does not exist or is not an active medecin', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(null);
      const res = await request(app)
        .get(`/api/rendezvous/slots?doctorId=${DOCTOR_ID}&date=${FUTURE_MONDAY}`)
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);
      expect(res.statusCode).toBe(404);
    });

    it('computes default slots and marks already booked slots as unavailable', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(makeDoctor());
      jest.spyOn(RendezVous, 'find').mockResolvedValue([
        { startTime: '09:30', status: 'en_attente' },
        { startTime: '14:00', status: 'confirme' }
      ]);

      const res = await request(app)
        .get(`/api/rendezvous/slots?doctorId=${DOCTOR_ID}&date=${FUTURE_MONDAY}`)
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.scheduleSource).toBe('default');
      expect(res.body.data.availableSlots).toContain('09:00');
      expect(res.body.data.availableSlots).not.toContain('09:30');
      expect(res.body.data.availableSlots).not.toContain('14:00');

      const slot0930 = res.body.data.slots.find((s) => s.startTime === '09:30');
      expect(slot0930.available).toBe(false);
    });

    it('returns empty slots on Sunday under default schedule', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(makeDoctor());
      jest.spyOn(RendezVous, 'find').mockResolvedValue([]);

      const res = await request(app)
        .get(`/api/rendezvous/slots?doctorId=${DOCTOR_ID}&date=${FUTURE_SUNDAY}`)
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.slots).toEqual([]);
      expect(res.body.data.availableSlots).toEqual([]);
    });

    it('uses custom Disponibilite model dynamically when registered', async () => {
      mongoose.models.Disponibilite = {
        find: jest.fn().mockResolvedValue([
          { dayOfWeek: 1, startTime: '10:00', endTime: '11:00', slotDurationMinutes: 20 }
        ])
      };
      jest.spyOn(User, 'findById').mockResolvedValue(makeDoctor());
      jest.spyOn(RendezVous, 'find').mockResolvedValue([]);

      const res = await request(app)
        .get(`/api/rendezvous/slots?doctorId=${DOCTOR_ID}&date=${FUTURE_MONDAY}`)
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.scheduleSource).toBe('disponibilite');
      expect(res.body.data.availableSlots).toEqual(['10:00', '10:20', '10:40']);
    });
  });

  describe('POST /api/rendezvous', () => {
    it('creates a booking with initial status "en_attente" for authenticated patient (201)', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(makeDoctor());
      jest.spyOn(RendezVous, 'find').mockResolvedValue([]);
      jest.spyOn(RendezVous, 'findOne').mockResolvedValue(null);
      jest.spyOn(Patient, 'findOne').mockResolvedValue(makePatient());

      const createdRdv = new RendezVous({
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        date: FUTURE_MONDAY,
        startTime: '09:00',
        endTime: '09:30',
        durationMinutes: 30,
        reason: 'Contrôle cardiologie',
        status: 'en_attente',
        statusHistory: [{ status: 'en_attente', changedBy: PATIENT_USER_ID, note: 'Demande de rendez-vous créée' }],
        createdBy: PATIENT_USER_ID
      });
      const createSpy = jest.spyOn(RendezVous, 'create').mockResolvedValue(createdRdv);

      const res = await request(app)
        .post('/api/rendezvous')
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID, 'patient@meditrack.ma')}`)
        .send({
          doctorId: DOCTOR_ID,
          date: FUTURE_MONDAY,
          startTime: '09:00',
          reason: 'Contrôle cardiologie'
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.status).toBe('success');
      expect(res.body.data.rendezVous.status).toBe('en_attente');
      expect(res.body.data.rendezVous.endTime).toBe('09:30');
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'en_attente',
          startTime: '09:00',
          endTime: '09:30'
        })
      );
    });

    it('returns 409 Conflict when the chosen slot is already booked', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(makeDoctor());
      jest.spyOn(RendezVous, 'find').mockResolvedValue([{ startTime: '09:00', status: 'confirme' }]);

      const res = await request(app)
        .post('/api/rendezvous')
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`)
        .send({
          doctorId: DOCTOR_ID,
          date: FUTURE_MONDAY,
          startTime: '09:00'
        });

      expect(res.statusCode).toBe(409);
      expect(res.body.message).toMatch(/déjà réservé/i);
    });

    it('returns 400 for past dates or slots outside doctor schedule', async () => {
      const token = signToken('patient', PATIENT_USER_ID);
      const pastRes = await request(app)
        .post('/api/rendezvous')
        .set('Authorization', `Bearer ${token}`)
        .send({
          doctorId: DOCTOR_ID,
          date: '2020-01-15',
          startTime: '09:00'
        });
      expect(pastRes.statusCode).toBe(400);

      jest.spyOn(User, 'findById').mockResolvedValue(makeDoctor());
      jest.spyOn(RendezVous, 'find').mockResolvedValue([]);
      const badSlot = await request(app)
        .post('/api/rendezvous')
        .set('Authorization', `Bearer ${token}`)
        .send({
          doctorId: DOCTOR_ID,
          date: FUTURE_MONDAY,
          startTime: '22:00'
        });
      expect(badSlot.statusCode).toBe(400);
    });

    it('returns 404 when authenticated patient has no linked patient dossier', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(makeDoctor());
      jest.spyOn(RendezVous, 'find').mockResolvedValue([]);
      jest.spyOn(Patient, 'findOne').mockResolvedValue(null);

      const res = await request(app)
        .post('/api/rendezvous')
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`)
        .send({
          doctorId: DOCTOR_ID,
          date: FUTURE_MONDAY,
          startTime: '09:00'
        });

      expect(res.statusCode).toBe(404);
    });

    it('allows staff (admin) to book for a specified patientId (201)', async () => {
      jest.spyOn(User, 'findById').mockResolvedValue(makeDoctor());
      jest.spyOn(RendezVous, 'find').mockResolvedValue([]);
      jest.spyOn(RendezVous, 'findOne').mockResolvedValue(null);
      jest.spyOn(Patient, 'findById').mockResolvedValue(makePatient());
      jest.spyOn(RendezVous, 'create').mockResolvedValue(
        new RendezVous({
          patientId: PATIENT_DOC_ID,
          doctorId: DOCTOR_ID,
          date: FUTURE_MONDAY,
          startTime: '10:00',
          endTime: '10:30',
          status: 'en_attente',
          createdBy: ADMIN_ID
        })
      );

      const res = await request(app)
        .post('/api/rendezvous')
        .set('Authorization', `Bearer ${signToken('admin', ADMIN_ID)}`)
        .send({
          patientId: PATIENT_DOC_ID,
          doctorId: DOCTOR_ID,
          date: FUTURE_MONDAY,
          startTime: '10:00'
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.data.rendezVous.status).toBe('en_attente');
    });
  });

  describe('GET /api/rendezvous & GET /api/rendezvous/:id', () => {
    it('lists appointments scoped to the authenticated patient', async () => {
      jest.spyOn(Patient, 'findOne').mockResolvedValue(makePatient());
      const sample = new RendezVous({
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        date: FUTURE_MONDAY,
        startTime: '09:00',
        endTime: '09:30',
        status: 'en_attente',
        createdBy: PATIENT_USER_ID
      });

      const chain = {
        populate: jest.fn().mockReturnThis(),
        sort: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue([sample])
      };
      const findSpy = jest.spyOn(RendezVous, 'find').mockReturnValue(chain);
      jest.spyOn(RendezVous, 'countDocuments').mockResolvedValue(1);

      const res = await request(app)
        .get('/api/rendezvous')
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.rendezVous).toHaveLength(1);
      expect(findSpy).toHaveBeenCalledWith(
        expect.objectContaining({ patientId: expect.anything() })
      );
    });

    it('rejects access (403) when a doctor tries to view another doctor appointment', async () => {
      const otherDoctorId = '507f1f77bcf86cd799439099';
      const rdv = new RendezVous({
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        date: FUTURE_MONDAY,
        startTime: '09:00',
        endTime: '09:30',
        status: 'en_attente',
        createdBy: PATIENT_USER_ID
      });
      jest.spyOn(RendezVous, 'findById').mockReturnValue({
        populate: jest.fn().mockReturnThis(),
        then: (resolve) => resolve(rdv)
      });

      const res = await request(app)
        .get(`/api/rendezvous/${rdv._id}`)
        .set('Authorization', `Bearer ${signToken('medecin', otherDoctorId)}`);

      expect(res.statusCode).toBe(403);
    });
  });
});
