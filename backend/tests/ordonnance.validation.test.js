const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const env = require('../src/config/env');
const { Ordonnance } = require('../src/models/Ordonnance.model');

const PHARMA_ID = '507f1f77bcf86cd799439011';
const ORD_ID = '507f1f77bcf86cd799439055';
const CONSULTATION_ID = '507f1f77bcf86cd799439066';
const PATIENT_ID = '507f1f77bcf86cd799439077';
const DOCTOR_ID = '507f1f77bcf86cd799439088';

const signToken = (role = 'pharmacien', sub = PHARMA_ID) =>
  jwt.sign({ sub, email: `${role}@meditrack.ma`, role }, env.jwtSecret, { expiresIn: '1h' });

function buildOrdonnance(status = 'emise') {
  const doc = new Ordonnance({
    _id: ORD_ID,
    consultationId: CONSULTATION_ID,
    patientId: PATIENT_ID,
    doctorId: DOCTOR_ID,
    status,
    items: [
      {
        medicationName: 'Amoxicilline 500mg',
        dosage: '1 gélule',
        duration: '7 jours',
        quantity: 2
      }
    ],
    statusHistory: [{ status: 'emise', changedBy: DOCTOR_ID }]
  });
  doc.save = jest.fn().mockResolvedValue(doc);
  return doc;
}

describe('US-26 — Validation et délivrance des ordonnances (PATCH /api/ordonnances/:id/statut)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('enforces RBAC (401 unauth, 403 for medecin, infirmier, patient)', async () => {
    const unauth = await request(app)
      .patch(`/api/ordonnances/${ORD_ID}/statut`)
      .send({ status: 'validee' });
    expect(unauth.statusCode).toBe(401);

    for (const role of ['medecin', 'infirmier', 'patient']) {
      const res = await request(app)
        .patch(`/api/ordonnances/${ORD_ID}/statut`)
        .set('Authorization', `Bearer ${signToken(role)}`)
        .send({ status: 'validee' });
      expect(res.statusCode).toBe(403);
    }
  });

  it('transitions emise -> validee -> delivree and refuses if already delivree (409)', async () => {
    const doc = buildOrdonnance('emise');
    jest.spyOn(Ordonnance, 'findById').mockResolvedValue(doc);

    const validateRes = await request(app)
      .patch(`/api/ordonnances/${ORD_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('pharmacien')}`)
      .send({ status: 'validee', note: 'Vérifiée conforme' });

    expect(validateRes.statusCode).toBe(200);
    expect(validateRes.body.data.ordonnance.status).toBe('validee');

    const deliverRes = await request(app)
      .patch(`/api/ordonnances/${ORD_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('pharmacien')}`)
      .send({ status: 'delivree', note: 'Remise au patient' });

    expect(deliverRes.statusCode).toBe(200);
    expect(deliverRes.body.data.ordonnance.status).toBe('delivree');
    expect(doc.statusHistory).toHaveLength(3);

    const conflictRes = await request(app)
      .patch(`/api/ordonnances/${ORD_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('admin')}`)
      .send({ status: 'delivree' });

    expect(conflictRes.statusCode).toBe(409);
    expect(conflictRes.body.message).toMatch(/déjà été délivrée/i);
  });

  it('returns 400 on invalid id/status and 404 when ordonnance is missing', async () => {
    const badId = await request(app)
      .patch('/api/ordonnances/bad-id/statut')
      .set('Authorization', `Bearer ${signToken('pharmacien')}`)
      .send({ status: 'validee' });
    expect(badId.statusCode).toBe(400);

    const badStatus = await request(app)
      .patch(`/api/ordonnances/${ORD_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('pharmacien')}`)
      .send({ status: 'emise' });
    expect(badStatus.statusCode).toBe(400);

    jest.spyOn(Ordonnance, 'findById').mockResolvedValueOnce(null);
    const missing = await request(app)
      .patch(`/api/ordonnances/${ORD_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('pharmacien')}`)
      .send({ status: 'validee' });
    expect(missing.statusCode).toBe(404);
  });
});
