const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const env = require('../src/config/env');
const { User } = require('../src/models/User.model');
const { Patient } = require('../src/models/Patient.model');
const { Disponibilite } = require('../src/models/Disponibilite.model');
const {
  RendezVous,
  ACTIVE_RDV_STATUSES,
  UNIQUE_ACTIVE_SLOT_INDEX_NAME
} = require('../src/models/RendezVous.model');

const DOCTOR_A_ID = '507f1f77bcf86cd799439021';
const DOCTOR_B_ID = '507f1f77bcf86cd799439022';
const PATIENT_1_USER = '507f1f77bcf86cd799439031';
const PATIENT_2_USER = '507f1f77bcf86cd799439032';
const PATIENT_1_DOC = '507f1f77bcf86cd799439041';
const PATIENT_2_DOC = '507f1f77bcf86cd799439042';

function getNextWeekdayDate(targetDay = 2) {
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

const FUTURE_TUESDAY = getNextWeekdayDate(2);

const signToken = (role, sub, email) =>
  jwt.sign({ sub, email: email || `${role}@meditrack.ma`, role }, env.jwtSecret, {
    expiresIn: '1h'
  });

const makeDoctor = (id, firstName = 'Salma') => ({
  _id: new mongoose.Types.ObjectId(id),
  firstName,
  lastName: 'Bennani',
  email: `${firstName.toLowerCase()}@meditrack.ma`,
  role: 'medecin',
  specialite: 'Cardiologie',
  isActive: true
});

describe('US-21 / MED-28 — Anti double réservation (Index unique partiel, 409 Conflict & concurrence)', () => {
  beforeEach(() => {
    jest.spyOn(Disponibilite, 'find').mockResolvedValue([]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('declares a partial unique compound index on (doctorId, date, startTime) for active statuses', () => {
    const indexes = RendezVous.schema.indexes();
    const uniqueSlotIndex = indexes.find(
      ([fields, options]) =>
        fields.doctorId === 1 &&
        fields.date === 1 &&
        fields.startTime === 1 &&
        options &&
        options.unique === true
    );

    expect(uniqueSlotIndex).toBeDefined();
    const [, options] = uniqueSlotIndex;
    expect(options.name).toBe(UNIQUE_ACTIVE_SLOT_INDEX_NAME);
    expect(options.partialFilterExpression).toEqual({
      status: { $in: [...ACTIVE_RDV_STATUSES] }
    });
  });

  it('prevents concurrent double booking on the same (doctor, date, slot): 1 succeeds (201) and 1 fails (409)', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(makeDoctor(DOCTOR_A_ID));
    jest.spyOn(RendezVous, 'find').mockResolvedValue([]);
    jest.spyOn(RendezVous, 'findOne').mockResolvedValue(null);
    jest.spyOn(Patient, 'findOne').mockImplementation(async (query) => {
      const uid = String(query?.$or?.[0]?.userId || '');
      if (uid === PATIENT_2_USER) {
        return { _id: new mongoose.Types.ObjectId(PATIENT_2_DOC), firstName: 'Kenza', lastName: 'Mansouri' };
      }
      return { _id: new mongoose.Types.ObjectId(PATIENT_1_DOC), firstName: 'Youssef', lastName: 'El Amrani' };
    });

    // Latence simulée lors de l'écriture DB afin de forcer le chevauchement exact des deux requêtes parallèles
    jest.spyOn(RendezVous, 'create').mockImplementation(async (data) => {
      await new Promise((resolve) => setTimeout(resolve, 40));
      return new RendezVous(data);
    });

    const req1 = request(app)
      .post('/api/rendezvous')
      .set('Authorization', `Bearer ${signToken('patient', PATIENT_1_USER, 'p1@meditrack.ma')}`)
      .send({ doctorId: DOCTOR_A_ID, date: FUTURE_TUESDAY, startTime: '09:30', reason: 'Patient 1' });

    const req2 = request(app)
      .post('/api/rendezvous')
      .set('Authorization', `Bearer ${signToken('patient', PATIENT_2_USER, 'p2@meditrack.ma')}`)
      .send({ doctorId: DOCTOR_A_ID, date: FUTURE_TUESDAY, startTime: '09:30', reason: 'Patient 2' });

    const [res1, res2] = await Promise.all([req1, req2]);
    const statuses = [res1.statusCode, res2.statusCode].sort((a, b) => a - b);

    expect(statuses).toEqual([201, 409]);

    const conflictRes = res1.statusCode === 409 ? res1 : res2;
    expect(conflictRes.body.status).toBe('error');
    expect(conflictRes.body.message).toMatch(/déjà réservé/i);
    expect(conflictRes.body.details).toEqual(
      expect.objectContaining({
        code: 'SLOT_ALREADY_BOOKED',
        doctorId: DOCTOR_A_ID,
        date: FUTURE_TUESDAY,
        startTime: '09:30'
      })
    );
  });

  it('maps MongoDB duplicate key error (E11000 on unique slot index) to HTTP 409 Conflict', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(makeDoctor(DOCTOR_A_ID));
    jest.spyOn(RendezVous, 'find').mockResolvedValue([]);
    jest.spyOn(RendezVous, 'findOne').mockResolvedValue(null);
    jest.spyOn(Patient, 'findOne').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(PATIENT_1_DOC),
      firstName: 'Youssef',
      lastName: 'El Amrani'
    });

    const duplicateErr = new Error(
      `E11000 duplicate key error collection: meditrack.rendezvous index: ${UNIQUE_ACTIVE_SLOT_INDEX_NAME} dup key`
    );
    duplicateErr.code = 11000;
    duplicateErr.keyPattern = { doctorId: 1, date: 1, startTime: 1 };
    jest.spyOn(RendezVous, 'create').mockRejectedValue(duplicateErr);

    const res = await request(app)
      .post('/api/rendezvous')
      .set('Authorization', `Bearer ${signToken('patient', PATIENT_1_USER, 'p1@meditrack.ma')}`)
      .send({ doctorId: DOCTOR_A_ID, date: FUTURE_TUESDAY, startTime: '10:00' });

    expect(res.statusCode).toBe(409);
    expect(res.body.status).toBe('error');
    expect(res.body.message).toMatch(/déjà réservé/i);
    expect(res.body.details.code).toBe('SLOT_ALREADY_BOOKED');
  });

  it('allows parallel bookings on different slots or different doctors without false lock conflicts', async () => {
    jest.spyOn(User, 'findById').mockImplementation(async (id) =>
      String(id) === DOCTOR_B_ID ? makeDoctor(DOCTOR_B_ID, 'Omar') : makeDoctor(DOCTOR_A_ID, 'Salma')
    );
    jest.spyOn(RendezVous, 'find').mockResolvedValue([]);
    jest.spyOn(RendezVous, 'findOne').mockResolvedValue(null);
    jest.spyOn(Patient, 'findOne').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(PATIENT_1_DOC),
      firstName: 'Youssef',
      lastName: 'El Amrani'
    });
    jest.spyOn(RendezVous, 'create').mockImplementation(async (data) => {
      await new Promise((resolve) => setTimeout(resolve, 25));
      return new RendezVous(data);
    });

    const [resDocA, resDocB, resOtherSlot] = await Promise.all([
      request(app)
        .post('/api/rendezvous')
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_1_USER)}`)
        .send({ doctorId: DOCTOR_A_ID, date: FUTURE_TUESDAY, startTime: '11:00' }),
      request(app)
        .post('/api/rendezvous')
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_2_USER)}`)
        .send({ doctorId: DOCTOR_B_ID, date: FUTURE_TUESDAY, startTime: '11:00' }),
      request(app)
        .post('/api/rendezvous')
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_2_USER)}`)
        .send({ doctorId: DOCTOR_A_ID, date: FUTURE_TUESDAY, startTime: '11:30' })
    ]);

    expect(resDocA.statusCode).toBe(201);
    expect(resDocB.statusCode).toBe(201);
    expect(resOtherSlot.statusCode).toBe(201);
  });

  it('allows re-booking a slot whose previous appointment was refused or cancelled', async () => {
    jest.spyOn(User, 'findById').mockResolvedValue(makeDoctor(DOCTOR_A_ID));
    // Seuls les statuts actifs (en_attente, confirme) sont retournés comme occupés
    const findSpy = jest.spyOn(RendezVous, 'find').mockResolvedValue([]);
    const findOneSpy = jest.spyOn(RendezVous, 'findOne').mockResolvedValue(null);
    jest.spyOn(Patient, 'findOne').mockResolvedValue({
      _id: new mongoose.Types.ObjectId(PATIENT_2_DOC),
      firstName: 'Kenza',
      lastName: 'Mansouri'
    });
    jest.spyOn(RendezVous, 'create').mockImplementation(async (data) => new RendezVous(data));

    const res = await request(app)
      .post('/api/rendezvous')
      .set('Authorization', `Bearer ${signToken('patient', PATIENT_2_USER)}`)
      .send({ doctorId: DOCTOR_A_ID, date: FUTURE_TUESDAY, startTime: '14:00' });

    expect(res.statusCode).toBe(201);
    expect(findSpy).toHaveBeenCalledWith(
      expect.objectContaining({ status: { $in: ACTIVE_RDV_STATUSES } })
    );
    expect(findOneSpy).toHaveBeenCalledWith(
      expect.objectContaining({ status: { $in: ACTIVE_RDV_STATUSES } })
    );
  });
});
