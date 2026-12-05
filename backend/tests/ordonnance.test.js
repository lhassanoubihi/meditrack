const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const env = require('../src/config/env');
const {
  Ordonnance,
  ORDONNANCE_STATUSES,
  generateOrdonnanceReference
} = require('../src/models/Ordonnance.model');
const { Consultation } = require('../src/models/Consultation.model');
const { Patient } = require('../src/models/Patient.model');
const { Medicament } = require('../src/models/Medicament.model');
const { AuditLog } = require('../src/models/AuditLog.model');

const DOCTOR_ID = '507f1f77bcf86cd799439011';
const OTHER_DOCTOR_ID = '507f1f77bcf86cd799439012';
const ADMIN_ID = '507f1f77bcf86cd799439013';
const PHARMACIST_ID = '507f1f77bcf86cd799439014';
const PATIENT_USER_ID = '507f1f77bcf86cd799439015';
const PATIENT_DOC_ID = '507f1f77bcf86cd799439021';
const OTHER_PATIENT_DOC_ID = '507f1f77bcf86cd799439022';
const CONSULTATION_ID = '507f1f77bcf86cd799439031';
const MEDICAMENT_ID = '507f1f77bcf86cd799439041';
const ORDONNANCE_ID = '507f1f77bcf86cd799439051';

const signToken = (role = 'medecin', sub = DOCTOR_ID, email = `${role}@meditrack.ma`) =>
  jwt.sign({ sub, email, role }, env.jwtSecret, { expiresIn: '1h' });

function mockFindChain(docs) {
  return {
    populate: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    limit: jest.fn().mockResolvedValue(docs)
  };
}

function mockFindByIdChain(doc) {
  return {
    populate: jest.fn().mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue({
            populate: jest.fn().mockReturnValue({
              populate: jest.fn().mockResolvedValue(doc)
            })
          })
        })
      })
    })
  };
}

describe('US-23 (MED-30) — Ordonnance numérique (Modèle & API /api/ordonnances)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Modèle Ordonnance (US-23-T1)', () => {
    it('exports expected statuses and generates valid ORD-YYYYMMDD-XXXXXX references', () => {
      expect(ORDONNANCE_STATUSES).toEqual(['emise', 'validee', 'delivree']);
      const ref = generateOrdonnanceReference(new Date('2026-12-05T10:00:00Z'));
      expect(ref).toMatch(/^ORD-20261205-[A-F0-9]{6}$/);
    });

    it('validates a complete Ordonnance document and defaults status to emise', () => {
      const doc = new Ordonnance({
        consultationId: CONSULTATION_ID,
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        items: [
          {
            medicamentId: MEDICAMENT_ID,
            medicationName: 'Amoxicilline 500 mg',
            dosage: '1 gélule',
            frequency: '3 fois par jour',
            duration: '7 jours',
            quantity: 2,
            instructions: 'Pendant les repas'
          }
        ],
        notes: 'Boire beaucoup d\'eau',
        createdBy: DOCTOR_ID
      });

      const validationError = doc.validateSync();
      expect(validationError).toBeUndefined();
      expect(doc.status).toBe('emise');
      expect(doc.reference).toMatch(/^ORD-\d{8}-[A-F0-9]{6}$/);
      const serialized = doc.toJSON();
      expect(serialized.__v).toBeUndefined();
      expect(serialized.items).toHaveLength(1);
    });

    it('rejects an Ordonnance with empty items or invalid status', () => {
      const emptyItemsDoc = new Ordonnance({
        consultationId: CONSULTATION_ID,
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        items: [],
        createdBy: DOCTOR_ID
      });
      const err1 = emptyItemsDoc.validateSync();
      expect(err1).toBeDefined();
      expect(err1.errors.items).toBeDefined();

      const badStatusDoc = new Ordonnance({
        consultationId: CONSULTATION_ID,
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        status: 'annulee',
        items: [
          {
            medicationName: 'Paracétamol',
            dosage: '1 g',
            duration: '5 jours',
            quantity: 1
          }
        ],
        createdBy: DOCTOR_ID
      });
      const err2 = badStatusDoc.validateSync();
      expect(err2).toBeDefined();
      expect(err2.errors.status).toBeDefined();
    });
  });

  describe('POST /api/ordonnances (US-23-T2)', () => {
    it('returns 401 without token and 403 for patient, infirmier, or pharmacien', async () => {
      const unauth = await request(app).post('/api/ordonnances').send({});
      expect(unauth.statusCode).toBe(401);

      for (const role of ['patient', 'infirmier', 'pharmacien']) {
        const res = await request(app)
          .post('/api/ordonnances')
          .set('Authorization', `Bearer ${signToken(role)}`)
          .send({});
        expect(res.statusCode).toBe(403);
      }
    });

    it('returns 400 when consultationId or items are missing or malformed', async () => {
      const resEmpty = await request(app)
        .post('/api/ordonnances')
        .set('Authorization', `Bearer ${signToken('medecin')}`)
        .send({});
      expect(resEmpty.statusCode).toBe(400);
      expect(resEmpty.body.message).toMatch(/consultationId/i);

      const resBadItems = await request(app)
        .post('/api/ordonnances')
        .set('Authorization', `Bearer ${signToken('medecin')}`)
        .send({
          consultationId: CONSULTATION_ID,
          items: [
            {
              medicamentId: 'bad-id',
              medicationName: 'A',
              dosage: '',
              duration: '',
              quantity: 0
            }
          ]
        });
      expect(resBadItems.statusCode).toBe(400);
      expect(resBadItems.body.message).toMatch(/medicamentId/i);
      expect(resBadItems.body.message).toMatch(/posologie/i);
      expect(resBadItems.body.message).toMatch(/durée/i);
      expect(resBadItems.body.message).toMatch(/quantité/i);
    });

    it('returns 404 when consultation does not exist', async () => {
      jest.spyOn(Consultation, 'findById').mockResolvedValueOnce(null);

      const res = await request(app)
        .post('/api/ordonnances')
        .set('Authorization', `Bearer ${signToken('medecin')}`)
        .send({
          consultationId: CONSULTATION_ID,
          items: [
            {
              medicationName: 'Doliprane 1000 mg',
              dosage: '1 comprimé',
              duration: '5 jours',
              quantity: 1
            }
          ]
        });
      expect(res.statusCode).toBe(404);
      expect(res.body.message).toMatch(/Consultation/i);
    });

    it('returns 403 when a doctor tries to prescribe for another doctor consultation', async () => {
      jest.spyOn(Consultation, 'findById').mockResolvedValueOnce({
        _id: CONSULTATION_ID,
        patientId: PATIENT_DOC_ID,
        doctorId: OTHER_DOCTOR_ID
      });

      const res = await request(app)
        .post('/api/ordonnances')
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({
          consultationId: CONSULTATION_ID,
          items: [
            {
              medicationName: 'Doliprane 1000 mg',
              dosage: '1 comprimé',
              duration: '5 jours',
              quantity: 1
            }
          ]
        });
      expect(res.statusCode).toBe(403);
    });

    it('returns 400 if provided patientId mismatches the consultation patient', async () => {
      jest.spyOn(Consultation, 'findById').mockResolvedValueOnce({
        _id: CONSULTATION_ID,
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID
      });

      const res = await request(app)
        .post('/api/ordonnances')
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({
          consultationId: CONSULTATION_ID,
          patientId: OTHER_PATIENT_DOC_ID,
          items: [
            {
              medicationName: 'Doliprane 1000 mg',
              dosage: '1 comprimé',
              duration: '5 jours',
              quantity: 1
            }
          ]
        });
      expect(res.statusCode).toBe(400);
      expect(res.body.message).toMatch(/ne correspond pas/i);
    });

    it('returns 404 when a referenced medicamentId does not exist in pharmacy stock', async () => {
      jest.spyOn(Consultation, 'findById').mockResolvedValueOnce({
        _id: CONSULTATION_ID,
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID
      });
      jest.spyOn(Patient, 'findById').mockResolvedValueOnce({
        _id: PATIENT_DOC_ID,
        isArchived: false
      });
      jest.spyOn(Medicament, 'find').mockResolvedValueOnce([]);

      const res = await request(app)
        .post('/api/ordonnances')
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({
          consultationId: CONSULTATION_ID,
          items: [
            {
              medicamentId: MEDICAMENT_ID,
              medicationName: 'Amoxicilline 500 mg',
              dosage: '1 gélule',
              duration: '7 jours',
              quantity: 2
            }
          ]
        });
      expect(res.statusCode).toBe(404);
      expect(res.body.message).toMatch(/Médicament introuvable/i);
    });

    it('returns 201 and creates a multi-line ordonnance with status emise and audit log', async () => {
      jest.spyOn(Consultation, 'findById').mockResolvedValueOnce({
        _id: CONSULTATION_ID,
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID
      });
      jest.spyOn(Patient, 'findById').mockResolvedValueOnce({
        _id: PATIENT_DOC_ID,
        isArchived: false
      });
      jest.spyOn(Medicament, 'find').mockResolvedValueOnce([
        {
          _id: MEDICAMENT_ID,
          name: 'Amoxicilline 500 mg',
          isActive: true
        }
      ]);
      const auditSpy = jest.spyOn(AuditLog, 'create').mockResolvedValueOnce({});
      const createSpy = jest.spyOn(Ordonnance, 'create').mockImplementationOnce(async (doc) => {
        return new Ordonnance({
          _id: ORDONNANCE_ID,
          ...doc
        });
      });

      const res = await request(app)
        .post('/api/ordonnances')
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({
          consultationId: CONSULTATION_ID,
          items: [
            {
              medicamentId: MEDICAMENT_ID,
              medicationName: 'Amoxicilline 500 mg',
              dosage: '1 gélule',
              frequency: '3 fois par jour',
              duration: '7 jours',
              quantity: 2,
              instructions: 'Après les repas'
            },
            {
              medicationName: 'Paracétamol 1000 mg',
              dosage: '1 comprimé si fièvre',
              frequency: 'Toutes les 6h (max 3g/j)',
              duration: '5 jours',
              quantity: 1
            }
          ],
          notes: 'Repos recommandé 48h.'
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.status).toBe('success');
      expect(res.body.data.ordonnance._id).toBe(ORDONNANCE_ID);
      expect(res.body.data.ordonnance.status).toBe('emise');
      expect(res.body.data.ordonnance.reference).toMatch(/^ORD-\d{8}-[A-F0-9]{6}$/);
      expect(res.body.data.ordonnance.items).toHaveLength(2);
      expect(res.body.data.ordonnance.statusHistory).toHaveLength(1);
      expect(res.body.data.ordonnance.statusHistory[0].status).toBe('emise');
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          consultationId: CONSULTATION_ID,
          patientId: PATIENT_DOC_ID,
          doctorId: DOCTOR_ID,
          status: 'emise',
          createdBy: DOCTOR_ID
        })
      );
      expect(auditSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'ORDONNANCE_CREATE',
          resource: 'Ordonnance',
          resourceId: ORDONNANCE_ID
        })
      );
    });

    it('allows admin to create an ordonnance on behalf of the consultation doctor', async () => {
      jest.spyOn(Consultation, 'findById').mockResolvedValueOnce({
        _id: CONSULTATION_ID,
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID
      });
      jest.spyOn(Patient, 'findById').mockResolvedValueOnce({
        _id: PATIENT_DOC_ID,
        isArchived: false
      });
      const createSpy = jest.spyOn(Ordonnance, 'create').mockImplementationOnce(async (doc) => {
        return new Ordonnance({ _id: ORDONNANCE_ID, ...doc });
      });

      const res = await request(app)
        .post('/api/ordonnances')
        .set('Authorization', `Bearer ${signToken('admin', ADMIN_ID)}`)
        .send({
          consultationId: CONSULTATION_ID,
          items: [
            {
              medicationName: 'Vitamine D3',
              dosage: '1 ampoule',
              duration: '1 mois',
              quantity: 1
            }
          ]
        });

      expect(res.statusCode).toBe(201);
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          doctorId: DOCTOR_ID,
          createdBy: ADMIN_ID
        })
      );
    });
  });

  describe('GET /api/ordonnances & GET /api/ordonnances/:id', () => {
    it('lists ordonnances for pharmacien filtered by status', async () => {
      const sample = new Ordonnance({
        _id: ORDONNANCE_ID,
        consultationId: CONSULTATION_ID,
        patientId: PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        status: 'emise',
        items: [
          {
            medicationName: 'Amlodipine 5 mg',
            dosage: '1 comprimé',
            duration: '30 jours',
            quantity: 1
          }
        ],
        createdBy: DOCTOR_ID
      });

      const findSpy = jest
        .spyOn(Ordonnance, 'find')
        .mockReturnValueOnce(mockFindChain([sample]));
      jest.spyOn(Ordonnance, 'countDocuments').mockResolvedValueOnce(1);

      const res = await request(app)
        .get('/api/ordonnances?status=emise&search=Amlodipine')
        .set('Authorization', `Bearer ${signToken('pharmacien', PHARMACIST_ID)}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.ordonnances).toHaveLength(1);
      expect(res.body.data.pagination.total).toBe(1);
      expect(findSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'emise',
          $or: expect.any(Array)
        })
      );
    });

    it('returns 400 on invalid status filter', async () => {
      const res = await request(app)
        .get('/api/ordonnances?status=invalide')
        .set('Authorization', `Bearer ${signToken('pharmacien', PHARMACIST_ID)}`);
      expect(res.statusCode).toBe(400);
    });

    it('scopes GET /api/ordonnances strictly to own dossier for a patient', async () => {
      jest.spyOn(Patient, 'findOne').mockResolvedValueOnce({ _id: PATIENT_DOC_ID });
      const findSpy = jest.spyOn(Ordonnance, 'find').mockReturnValueOnce(mockFindChain([]));
      jest.spyOn(Ordonnance, 'countDocuments').mockResolvedValueOnce(0);

      const res = await request(app)
        .get('/api/ordonnances')
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);

      expect(res.statusCode).toBe(200);
      expect(findSpy).toHaveBeenCalledWith({ patientId: PATIENT_DOC_ID });
    });

    it('returns 400 on invalid id, 404 when missing, 403 for another patient, and 200 for authorized access', async () => {
      const badRes = await request(app)
        .get('/api/ordonnances/not-an-id')
        .set('Authorization', `Bearer ${signToken('medecin')}`);
      expect(badRes.statusCode).toBe(400);

      jest.spyOn(Ordonnance, 'findById').mockReturnValueOnce(mockFindByIdChain(null));
      const notFoundRes = await request(app)
        .get(`/api/ordonnances/${ORDONNANCE_ID}`)
        .set('Authorization', `Bearer ${signToken('medecin')}`);
      expect(notFoundRes.statusCode).toBe(404);

      const sampleDoc = new Ordonnance({
        _id: ORDONNANCE_ID,
        consultationId: CONSULTATION_ID,
        patientId: OTHER_PATIENT_DOC_ID,
        doctorId: DOCTOR_ID,
        status: 'emise',
        items: [
          {
            medicationName: 'Ibuprofène 400 mg',
            dosage: '1 comprimé',
            duration: '4 jours',
            quantity: 1
          }
        ],
        createdBy: DOCTOR_ID
      });

      jest.spyOn(Ordonnance, 'findById').mockReturnValueOnce(mockFindByIdChain(sampleDoc));
      jest.spyOn(Patient, 'findOne').mockResolvedValueOnce({ _id: PATIENT_DOC_ID });
      const forbiddenRes = await request(app)
        .get(`/api/ordonnances/${ORDONNANCE_ID}`)
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);
      expect(forbiddenRes.statusCode).toBe(403);

      jest.spyOn(Ordonnance, 'findById').mockReturnValueOnce(mockFindByIdChain(sampleDoc));
      const okRes = await request(app)
        .get(`/api/ordonnances/${ORDONNANCE_ID}`)
        .set('Authorization', `Bearer ${signToken('pharmacien', PHARMACIST_ID)}`);
      expect(okRes.statusCode).toBe(200);
      expect(okRes.body.data.ordonnance._id).toBe(ORDONNANCE_ID);
    });
  });
});
