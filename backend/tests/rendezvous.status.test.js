const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const env = require('../src/config/env');
const { RendezVous } = require('../src/models/RendezVous.model');
const { Patient } = require('../src/models/Patient.model');

const DOCTOR_ID = '507f1f77bcf86cd799439011';
const OTHER_DOCTOR_ID = '507f1f77bcf86cd799439012';
const PATIENT_USER_ID = '507f1f77bcf86cd799439022';
const PATIENT_DOC_ID = '507f1f77bcf86cd799439033';
const RDV_ID = '507f1f77bcf86cd799439044';

const signToken = (role = 'medecin', sub = DOCTOR_ID, email = `${role}@meditrack.ma`) =>
  jwt.sign({ sub, email, role }, env.jwtSecret, { expiresIn: '1h' });

const getFutureDate = (daysAhead = 7) => {
  const dt = new Date(Date.now() + daysAhead * 86400000);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
};

const buildRdv = (status = 'en_attente', date = getFutureDate(7)) => {
  const rdv = new RendezVous({
    _id: RDV_ID,
    patientId: PATIENT_DOC_ID,
    doctorId: DOCTOR_ID,
    date,
    startTime: '10:00',
    endTime: '10:30',
    durationMinutes: 30,
    reason: 'Contrôle',
    status,
    statusHistory: [{ status: 'en_attente', changedBy: PATIENT_USER_ID }],
    createdBy: PATIENT_USER_ID
  });
  rdv.save = jest.fn().mockResolvedValue(rdv);
  return rdv;
};

describe('US-17 — Gestion du statut des RDV (PATCH /api/rendezvous/:id/statut)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns 401 when unauthenticated and 400 on invalid id or status', async () => {
    const unauth = await request(app)
      .patch(`/api/rendezvous/${RDV_ID}/statut`)
      .send({ status: 'confirme' });
    expect(unauth.statusCode).toBe(401);

    const badId = await request(app)
      .patch('/api/rendezvous/invalid-id/statut')
      .set('Authorization', `Bearer ${signToken('medecin')}`)
      .send({ status: 'confirme' });
    expect(badId.statusCode).toBe(400);

    const badStatus = await request(app)
      .patch(`/api/rendezvous/${RDV_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('medecin')}`)
      .send({ status: 'inconnu' });
    expect(badStatus.statusCode).toBe(400);
  });

  it('allows doctor to confirm and then cancel an appointment while tracing statusHistory', async () => {
    const rdv = buildRdv('en_attente');
    jest.spyOn(RendezVous, 'findById').mockResolvedValue(rdv);

    const confirmRes = await request(app)
      .patch(`/api/rendezvous/${RDV_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
      .send({ status: 'confirme', note: 'Créneau validé' });

    expect(confirmRes.statusCode).toBe(200);
    expect(confirmRes.body.data.rendezVous.status).toBe('confirme');
    expect(rdv.statusHistory).toHaveLength(2);
    expect(rdv.statusHistory[1].note).toBe('Créneau validé');

    const cancelRes = await request(app)
      .patch(`/api/rendezvous/${RDV_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
      .send({ status: 'annule', note: 'Urgence bloc' });

    expect(cancelRes.statusCode).toBe(200);
    expect(cancelRes.body.data.rendezVous.status).toBe('annule');
    expect(rdv.statusHistory).toHaveLength(3);
  });

  it('rejects confirming a past appointment for doctor and admin (400)', async () => {
    const pastRdv = buildRdv('en_attente', '2026-12-10');
    jest.spyOn(RendezVous, 'findById').mockResolvedValue(pastRdv);

    const docRes = await request(app)
      .patch(`/api/rendezvous/${RDV_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
      .send({ status: 'confirme' });
    expect(docRes.statusCode).toBe(400);

    const adminRes = await request(app)
      .patch(`/api/rendezvous/${RDV_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('admin', PATIENT_USER_ID)}`)
      .send({ status: 'confirme' });
    expect(adminRes.statusCode).toBe(400);
  });

  it('rejects invalid transitions (409) and blocks another doctor (403)', async () => {
    const refusedRdv = buildRdv('refuse');
    jest.spyOn(RendezVous, 'findById').mockResolvedValueOnce(refusedRdv);

    const conflictRes = await request(app)
      .patch(`/api/rendezvous/${RDV_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
      .send({ status: 'confirme' });
    expect(conflictRes.statusCode).toBe(409);

    const otherDocRdv = buildRdv('en_attente');
    jest.spyOn(RendezVous, 'findById').mockResolvedValueOnce(otherDocRdv);
    const forbiddenRes = await request(app)
      .patch(`/api/rendezvous/${RDV_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('medecin', OTHER_DOCTOR_ID)}`)
      .send({ status: 'confirme' });
    expect(forbiddenRes.statusCode).toBe(403);
  });

  it('allows patient to cancel own appointment but forbids patient from confirming', async () => {
    const rdv = buildRdv('en_attente');
    jest.spyOn(RendezVous, 'findById').mockResolvedValue(rdv);

    const forbidConfirm = await request(app)
      .patch(`/api/rendezvous/${RDV_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`)
      .send({ status: 'confirme' });
    expect(forbidConfirm.statusCode).toBe(403);

    jest.spyOn(Patient, 'findOne').mockResolvedValueOnce({ _id: PATIENT_DOC_ID });
    const allowCancel = await request(app)
      .patch(`/api/rendezvous/${RDV_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`)
      .send({ status: 'annule', note: 'Empêchement' });
    expect(allowCancel.statusCode).toBe(200);
    expect(allowCancel.body.data.rendezVous.status).toBe('annule');
  });
});
