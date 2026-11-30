const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const env = require('../src/config/env');
const { Disponibilite } = require('../src/models/Disponibilite.model');

const DOCTOR_ID = '507f1f77bcf86cd799439011';
const OTHER_DOCTOR_ID = '507f1f77bcf86cd799439099';
const DISPO_ID = '507f1f77bcf86cd799439055';

const signToken = (role = 'medecin', sub = DOCTOR_ID) =>
  jwt.sign({ sub, email: `${role}@meditrack.ma`, role }, env.jwtSecret, { expiresIn: '1h' });

describe('US-15 — CRUD Disponibilités médecin (/api/disponibilites)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns 401 when unauthenticated and 403 for non-doctor/admin on write', async () => {
    const unauth = await request(app).get('/api/disponibilites');
    expect(unauth.statusCode).toBe(401);

    for (const role of ['patient', 'infirmier', 'pharmacien']) {
      const res = await request(app)
        .post('/api/disponibilites')
        .set('Authorization', `Bearer ${signToken(role)}`)
        .send({ dayOfWeek: 1, startTime: '09:00', endTime: '12:00', slotDurationMinutes: 30 });
      expect(res.statusCode).toBe(403);
    }
  });

  it('lists doctor availabilities sorted by dayOfWeek and startTime', async () => {
    const doc = new Disponibilite({
      _id: DISPO_ID,
      doctorId: DOCTOR_ID,
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '12:00',
      slotDurationMinutes: 30,
      isActive: true
    });
    const sortMock = jest.fn().mockResolvedValue([doc]);
    const findSpy = jest.spyOn(Disponibilite, 'find').mockReturnValue({ sort: sortMock });

    const res = await request(app)
      .get('/api/disponibilites')
      .set('Authorization', `Bearer ${signToken('medecin')}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.disponibilites).toHaveLength(1);
    expect(res.body.data.disponibilites[0].startTime).toBe('09:00');
    expect(findSpy).toHaveBeenCalledWith({
      doctorId: DOCTOR_ID,
      isActive: { $ne: false }
    });
  });

  it('creates a new availability (201) and rejects invalid payloads (400) or overlaps (409)', async () => {
    const invalidRes = await request(app)
      .post('/api/disponibilites')
      .set('Authorization', `Bearer ${signToken('medecin')}`)
      .send({ dayOfWeek: 1, startTime: '14:00', endTime: '12:00', slotDurationMinutes: 30 });
    expect(invalidRes.statusCode).toBe(400);

    jest.spyOn(Disponibilite, 'find').mockResolvedValueOnce([
      { startTime: '09:00', endTime: '12:00' }
    ]);
    const overlapRes = await request(app)
      .post('/api/disponibilites')
      .set('Authorization', `Bearer ${signToken('medecin')}`)
      .send({ dayOfWeek: 1, startTime: '11:00', endTime: '13:00', slotDurationMinutes: 30 });
    expect(overlapRes.statusCode).toBe(409);

    jest.spyOn(Disponibilite, 'find').mockResolvedValueOnce([]);
    const createdDoc = new Disponibilite({
      _id: DISPO_ID,
      doctorId: DOCTOR_ID,
      dayOfWeek: 2,
      startTime: '09:00',
      endTime: '12:30',
      slotDurationMinutes: 30,
      isActive: true
    });
    jest.spyOn(Disponibilite, 'create').mockResolvedValueOnce(createdDoc);

    const okRes = await request(app)
      .post('/api/disponibilites')
      .set('Authorization', `Bearer ${signToken('medecin')}`)
      .send({ dayOfWeek: 2, startTime: '09:00', endTime: '12:30', slotDurationMinutes: 30 });

    expect(okRes.statusCode).toBe(201);
    expect(okRes.body.data.disponibilite.dayOfWeek).toBe(2);
  });

  it('updates and deletes own availability, blocking another doctor with 403', async () => {
    const doc = new Disponibilite({
      _id: DISPO_ID,
      doctorId: DOCTOR_ID,
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '12:00',
      slotDurationMinutes: 30,
      isActive: true
    });
    doc.save = jest.fn().mockResolvedValue(doc);

    jest.spyOn(Disponibilite, 'findById').mockResolvedValue(doc);
    const forbiddenUpdate = await request(app)
      .put(`/api/disponibilites/${DISPO_ID}`)
      .set('Authorization', `Bearer ${signToken('medecin', OTHER_DOCTOR_ID)}`)
      .send({ endTime: '13:00' });
    expect(forbiddenUpdate.statusCode).toBe(403);

    jest.spyOn(Disponibilite, 'find').mockResolvedValueOnce([]);
    const okUpdate = await request(app)
      .put(`/api/disponibilites/${DISPO_ID}`)
      .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
      .send({ endTime: '13:00', slotDurationMinutes: 20 });
    expect(okUpdate.statusCode).toBe(200);
    expect(okUpdate.body.data.disponibilite.endTime).toBe('13:00');
    expect(okUpdate.body.data.disponibilite.slotDurationMinutes).toBe(20);

    jest.spyOn(Disponibilite, 'findByIdAndDelete').mockResolvedValueOnce(doc);
    const okDelete = await request(app)
      .delete(`/api/disponibilites/${DISPO_ID}`)
      .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`);
    expect(okDelete.statusCode).toBe(200);
  });
});
