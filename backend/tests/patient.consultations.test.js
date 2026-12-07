const jwt = require('jsonwebtoken');
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/server');
const env = require('../src/config/env');
const { Consultation } = require('../src/models/Consultation.model');
const { Patient } = require('../src/models/Patient.model');

const DOCTOR_ID = '507f1f77bcf86cd799439011';
const PATIENT_USER_ID = '507f1f77bcf86cd799439022';
const PATIENT_DOC_ID = '507f1f77bcf86cd799439033';
const OTHER_PATIENT_DOC_ID = '507f1f77bcf86cd799439044';
const CONSULTATION_1_ID = '507f1f77bcf86cd799439055';
const CONSULTATION_2_ID = '507f1f77bcf86cd799439066';

const signToken = (role = 'medecin', sub = DOCTOR_ID, email = `${role}@meditrack.ma`) =>
  jwt.sign({ sub, email, role }, env.jwtSecret, { expiresIn: '1h' });

function mockConsultationFindChain(docs) {
  const chain = {
    populate: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    limit: jest.fn().mockResolvedValue(docs)
  };
  return chain;
}

describe('US-25 — Historique des consultations (GET /api/patients/:id/consultations)', () => {
  const originalOrdonnanceModel = mongoose.models.Ordonnance;

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalOrdonnanceModel) {
      mongoose.models.Ordonnance = originalOrdonnanceModel;
    } else {
      delete mongoose.models.Ordonnance;
    }
  });

  it('returns 401 when unauthenticated and 403 for pharmacien or another patient', async () => {
    const unauth = await request(app).get(`/api/patients/${PATIENT_DOC_ID}/consultations`);
    expect(unauth.statusCode).toBe(401);

    const pharmaForbidden = await request(app)
      .get(`/api/patients/${PATIENT_DOC_ID}/consultations`)
      .set('Authorization', `Bearer ${signToken('pharmacien')}`);
    expect(pharmaForbidden.statusCode).toBe(403);

    jest.spyOn(Patient, 'findById').mockResolvedValueOnce({
      _id: OTHER_PATIENT_DOC_ID,
      firstName: 'Autre',
      lastName: 'Patient',
      cin: 'ZZ111111'
    });
    jest.spyOn(Patient, 'findOne').mockResolvedValueOnce({
      _id: PATIENT_DOC_ID
    });

    const patientForbidden = await request(app)
      .get(`/api/patients/${OTHER_PATIENT_DOC_ID}/consultations`)
      .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);
    expect(patientForbidden.statusCode).toBe(403);
  });

  it('returns 400 on invalid patientId and 404 when patient dossier is missing', async () => {
    const invalidRes = await request(app)
      .get('/api/patients/not-valid-id/consultations')
      .set('Authorization', `Bearer ${signToken('medecin')}`);
    expect(invalidRes.statusCode).toBe(400);

    jest.spyOn(Patient, 'findById').mockResolvedValueOnce(null);
    const notFoundRes = await request(app)
      .get(`/api/patients/${PATIENT_DOC_ID}/consultations`)
      .set('Authorization', `Bearer ${signToken('medecin')}`);
    expect(notFoundRes.statusCode).toBe(404);
  });

  it('returns chronological patient consultations with dynamic ordonnance summary if registered', async () => {
    jest.spyOn(Patient, 'findById').mockResolvedValueOnce({
      _id: PATIENT_DOC_ID,
      firstName: 'Salma',
      lastName: 'Idrissi',
      cin: 'AB123456'
    });

    const docs = [
      new Consultation({
        _id: CONSULTATION_1_ID,
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        consultationDate: new Date('2026-12-05T10:00:00Z'),
        motif: 'Suivi tension',
        symptoms: 'Céphalées légères',
        diagnosis: 'Hypertension contrôlée',
        clinicalReport: 'Tension stabilisée sous traitement.',
        createdBy: DOCTOR_ID
      }),
      new Consultation({
        _id: CONSULTATION_2_ID,
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        consultationDate: new Date('2026-11-20T09:00:00Z'),
        motif: 'Première visite',
        symptoms: 'Fatigue persistante',
        diagnosis: 'Hypertension débutante',
        clinicalReport: 'Bilan complet prescrit.',
        createdBy: DOCTOR_ID
      })
    ];

    const chain = mockConsultationFindChain(docs);
    const findSpy = jest.spyOn(Consultation, 'find').mockReturnValueOnce(chain);
    jest.spyOn(Consultation, 'countDocuments').mockResolvedValueOnce(2);

    mongoose.models.Ordonnance = {
      find: jest.fn().mockResolvedValueOnce([
        {
          _id: '507f1f77bcf86cd799439088',
          consultationId: CONSULTATION_1_ID,
          status: 'emise',
          issuedAt: new Date('2026-12-05T10:15:00Z'),
          items: [{ medicamentName: 'Amlodipine' }, { medicamentName: 'Doliprane' }]
        }
      ])
    };

    const res = await request(app)
      .get(`/api/patients/${PATIENT_DOC_ID}/consultations?sortOrder=desc`)
      .set('Authorization', `Bearer ${signToken('medecin')}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.patient.cin).toBe('AB123456');
    expect(res.body.data.consultations).toHaveLength(2);
    expect(res.body.data.consultations[0].ordonnance).toEqual(
      expect.objectContaining({
        _id: '507f1f77bcf86cd799439088',
        status: 'emise',
        itemsCount: 2
      })
    );
    expect(res.body.data.consultations[1].ordonnance).toBeNull();
    expect(findSpy).toHaveBeenCalledWith({ patientId: PATIENT_DOC_ID });
    expect(chain.sort).toHaveBeenCalledWith({ consultationDate: -1, createdAt: -1 });
  });

  it('allows patient to view own chronological history sorted ascending', async () => {
    jest.spyOn(Patient, 'findById').mockResolvedValueOnce({
      _id: PATIENT_DOC_ID,
      firstName: 'Salma',
      lastName: 'Idrissi',
      cin: 'AB123456'
    });
    jest.spyOn(Patient, 'findOne').mockResolvedValueOnce({
      _id: PATIENT_DOC_ID
    });

    const chain = mockConsultationFindChain([]);
    jest.spyOn(Consultation, 'find').mockReturnValueOnce(chain);
    jest.spyOn(Consultation, 'countDocuments').mockResolvedValueOnce(0);

    const res = await request(app)
      .get(`/api/patients/${PATIENT_DOC_ID}/consultations?sortOrder=asc&search=grippe`)
      .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.consultations).toEqual([]);
    expect(chain.sort).toHaveBeenCalledWith({ consultationDate: 1, createdAt: 1 });
  });
});
