const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const request = require('supertest');

const app = require('../src/server');
const env = require('../src/config/env');
const {
  Consultation,
  UNIQUE_CONSULTATION_RDV_INDEX_NAME
} = require('../src/models/Consultation.model');
const { Patient } = require('../src/models/Patient.model');
const { RendezVous } = require('../src/models/RendezVous.model');
const { User } = require('../src/models/User.model');
const { AuditLog } = require('../src/models/AuditLog.model');

const DOCTOR_ID = '507f1f77bcf86cd799439011';
const OTHER_DOCTOR_ID = '507f1f77bcf86cd799439012';
const ADMIN_ID = '507f1f77bcf86cd799439013';
const PATIENT_USER_ID = '507f1f77bcf86cd799439014';
const PATIENT_ID = '507f1f77bcf86cd799439021';
const OTHER_PATIENT_ID = '507f1f77bcf86cd799439022';
const RDV_ID = '507f1f77bcf86cd799439031';
const CONSULTATION_ID = '507f1f77bcf86cd799439041';

const signToken = (role, sub = DOCTOR_ID) =>
  jwt.sign({ sub, email: `${role}@meditrack.ma`, role }, env.jwtSecret, { expiresIn: '1h' });

const mockQueryChain = (docs) => {
  const chain = {
    populate: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    limit: jest.fn().mockResolvedValue(docs)
  };
  return chain;
};

describe('US-22 (MED-29) — Consultations : Modèle, Compte-rendu & Diagnostic (/api/consultations)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('US-22-T1 — Modèle Mongoose Consultation & Index unique partiel RDV', () => {
    it('defines partial unique index on rendezVousId and strips __v on toJSON', () => {
      const indexes = Consultation.schema.indexes();
      const rdvIdx = indexes.find(
        ([fields, opts]) => fields.rendezVousId === 1 && opts.name === UNIQUE_CONSULTATION_RDV_INDEX_NAME
      );

      expect(rdvIdx).toBeDefined();
      expect(rdvIdx[1].unique).toBe(true);
      expect(rdvIdx[1].partialFilterExpression).toEqual({
        rendezVousId: { $type: 'objectId' }
      });

      const doc = new Consultation({
        _id: CONSULTATION_ID,
        rendezVousId: RDV_ID,
        patientId: PATIENT_ID,
        doctorId: DOCTOR_ID,
        symptoms: 'Fièvre 38.5°C et toux sèche',
        diagnosis: 'Bronchite aiguë',
        clinicalReport: 'Auscultation pulmonaire avec râles bronchiques bilatéraux.',
        vitalSigns: {
          bloodPressure: '120/80',
          heartRate: 78,
          temperature: 38.5,
          weight: 72,
          height: 176
        },
        createdBy: DOCTOR_ID
      });

      const validationErr = doc.validateSync();
      expect(validationErr).toBeUndefined();

      const json = doc.toJSON();
      expect(json.__v).toBeUndefined();
      expect(json.diagnosis).toBe('Bronchite aiguë');
      expect(json.vitalSigns.bloodPressure).toBe('120/80');
    });
  });

  describe('US-22-T2 — RBAC & POST /api/consultations', () => {
    it('enforces RBAC (401 unauthenticated, 403 for patient/infirmier/pharmacien on create and pharmacien on read)', async () => {
      const unauth = await request(app).post('/api/consultations').send({});
      expect(unauth.statusCode).toBe(401);

      for (const role of ['patient', 'infirmier', 'pharmacien']) {
        const res = await request(app)
          .post('/api/consultations')
          .set('Authorization', `Bearer ${signToken(role)}`)
          .send({
            patientId: PATIENT_ID,
            symptoms: 'Céphalées',
            diagnosis: 'Migraine',
            clinicalReport: 'Examen neurologique normal.'
          });
        expect(res.statusCode).toBe(403);
      }

      const pharList = await request(app)
        .get('/api/consultations')
        .set('Authorization', `Bearer ${signToken('pharmacien')}`);
      expect(pharList.statusCode).toBe(403);
    });

    it('rejects missing/invalid mandatory fields and invalid vitalSigns with 400', async () => {
      const res = await request(app)
        .post('/api/consultations')
        .set('Authorization', `Bearer ${signToken('medecin')}`)
        .send({
          symptoms: 'A',
          diagnosis: '',
          clinicalReport: 'abc',
          consultationDate: 'not-a-date',
          vitalSigns: {
            bloodPressure: 'invalid',
            heartRate: 500,
            temperature: 50,
            weight: -2,
            height: 10
          }
        });

      expect(res.statusCode).toBe(400);
      expect(res.body.status).toBe('error');
      expect(Array.isArray(res.body.details)).toBe(true);
      expect(res.body.details.length).toBeGreaterThanOrEqual(5);
    });

    it('creates a consultation linked to a RendezVous (201), marks RDV termine, and writes AuditLog', async () => {
      const rdvDoc = new RendezVous({
        _id: RDV_ID,
        patientId: PATIENT_ID,
        doctorId: DOCTOR_ID,
        date: '2026-12-04',
        startTime: '10:00',
        endTime: '10:30',
        reason: 'Douleurs thoraciques légères',
        status: 'confirme',
        statusHistory: [],
        createdBy: DOCTOR_ID
      });
      rdvDoc.save = jest.fn().mockResolvedValue(rdvDoc);

      const patientDoc = new Patient({
        _id: PATIENT_ID,
        firstName: 'Youssef',
        lastName: 'Benali',
        cin: 'CD123456',
        dateOfBirth: new Date('1992-05-14'),
        gender: 'M',
        contact: { phone: '+212661234567' },
        isArchived: false,
        createdBy: DOCTOR_ID
      });

      jest.spyOn(RendezVous, 'findById').mockResolvedValueOnce(rdvDoc);
      jest.spyOn(Consultation, 'findOne').mockResolvedValueOnce(null);
      jest.spyOn(Patient, 'findById').mockResolvedValueOnce(patientDoc);
      jest.spyOn(Consultation, 'create').mockImplementationOnce(async (data) =>
        new Consultation({ _id: CONSULTATION_ID, ...data })
      );
      const auditSpy = jest.spyOn(AuditLog, 'create').mockResolvedValue({});

      const res = await request(app)
        .post('/api/consultations')
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({
          rendezVousId: RDV_ID,
          symptoms: 'Gêne thoracique à l effort depuis 3 jours',
          diagnosis: 'Reflux gastro-œsophagien probable',
          clinicalReport: 'ECG normal, auscultation cardiaque régulière sans souffle.',
          vitalSigns: {
            bloodPressure: '125/80',
            heartRate: 74,
            temperature: 36.8,
            weight: 75,
            height: 178
          },
          recommendations: 'Éviter les repas copieux le soir, contrôle dans 15 jours.'
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.status).toBe('success');
      expect(res.body.data.consultation.patientId).toBe(PATIENT_ID);
      expect(res.body.data.consultation.rendezVousId).toBe(RDV_ID);
      expect(res.body.data.consultation.motif).toBe('Douleurs thoraciques légères');
      expect(res.body.data.consultation.diagnosis).toBe('Reflux gastro-œsophagien probable');

      // Vérifie transition automatique du RDV lié vers "termine"
      expect(rdvDoc.status).toBe('termine');
      expect(rdvDoc.statusHistory).toHaveLength(1);
      expect(rdvDoc.statusHistory[0].status).toBe('termine');
      expect(rdvDoc.save).toHaveBeenCalledTimes(1);

      expect(auditSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CONSULTATION_CREATE',
          resource: 'Consultation',
          resourceId: CONSULTATION_ID,
          statusCode: 201
        })
      );
    });

    it('creates a walk-in consultation without rendezVousId and allows admin to specify active doctorId', async () => {
      jest.spyOn(User, 'findById').mockResolvedValueOnce({
        _id: DOCTOR_ID,
        role: 'medecin',
        isActive: true
      });
      jest.spyOn(Patient, 'findById').mockResolvedValueOnce({
        _id: PATIENT_ID,
        isArchived: false
      });
      jest.spyOn(Consultation, 'create').mockImplementationOnce(async (data) =>
        new Consultation({ _id: CONSULTATION_ID, ...data })
      );

      const res = await request(app)
        .post('/api/consultations')
        .set('Authorization', `Bearer ${signToken('admin', ADMIN_ID)}`)
        .send({
          patientId: PATIENT_ID,
          doctorId: DOCTOR_ID,
          motif: 'Consultation sans rendez-vous',
          symptoms: 'Fièvre élevée et frissons',
          diagnosis: 'Syndrome grippal',
          clinicalReport: 'Examen ORL légèrement inflammatoire, hydratation recommandée.'
        });

      expect(res.statusCode).toBe(201);
      expect(res.body.data.consultation.rendezVousId).toBeNull();
      expect(res.body.data.consultation.doctorId).toBe(DOCTOR_ID);
    });

    it('rejects cancelled/refused RDV (409), wrong doctor RDV (403), patient mismatch (400), duplicate RDV (409), and archived patient (409)', async () => {
      // 1. RDV annulé -> 409
      jest.spyOn(RendezVous, 'findById').mockResolvedValueOnce({
        _id: RDV_ID,
        doctorId: DOCTOR_ID,
        patientId: PATIENT_ID,
        status: 'annule'
      });
      const cancelledRes = await request(app)
        .post('/api/consultations')
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({
          rendezVousId: RDV_ID,
          symptoms: 'Toux persistante',
          diagnosis: 'Rhinite',
          clinicalReport: 'Examen clinique de contrôle.'
        });
      expect(cancelledRes.statusCode).toBe(409);

      // 2. RDV appartenant à un autre médecin -> 403
      jest.spyOn(RendezVous, 'findById').mockResolvedValueOnce({
        _id: RDV_ID,
        doctorId: OTHER_DOCTOR_ID,
        patientId: PATIENT_ID,
        status: 'confirme'
      });
      const otherDocRes = await request(app)
        .post('/api/consultations')
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({
          rendezVousId: RDV_ID,
          symptoms: 'Toux persistante',
          diagnosis: 'Rhinite',
          clinicalReport: 'Examen clinique de contrôle.'
        });
      expect(otherDocRes.statusCode).toBe(403);

      // 3. Patient incohérent avec le RDV -> 400
      jest.spyOn(RendezVous, 'findById').mockResolvedValueOnce({
        _id: RDV_ID,
        doctorId: DOCTOR_ID,
        patientId: PATIENT_ID,
        status: 'confirme'
      });
      const mismatchRes = await request(app)
        .post('/api/consultations')
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({
          rendezVousId: RDV_ID,
          patientId: OTHER_PATIENT_ID,
          symptoms: 'Toux persistante',
          diagnosis: 'Rhinite',
          clinicalReport: 'Examen clinique de contrôle.'
        });
      expect(mismatchRes.statusCode).toBe(400);

      // 4. Consultation déjà existante pour ce RDV -> 409
      jest.spyOn(RendezVous, 'findById').mockResolvedValueOnce({
        _id: RDV_ID,
        doctorId: DOCTOR_ID,
        patientId: PATIENT_ID,
        status: 'confirme'
      });
      jest.spyOn(Consultation, 'findOne').mockResolvedValueOnce({ _id: CONSULTATION_ID });
      const dupRes = await request(app)
        .post('/api/consultations')
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({
          rendezVousId: RDV_ID,
          symptoms: 'Toux persistante',
          diagnosis: 'Rhinite',
          clinicalReport: 'Examen clinique de contrôle.'
        });
      expect(dupRes.statusCode).toBe(409);

      // 5. Dossier patient archivé -> 409
      jest.spyOn(Patient, 'findById').mockResolvedValueOnce({
        _id: PATIENT_ID,
        isArchived: true
      });
      const archivedRes = await request(app)
        .post('/api/consultations')
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({
          patientId: PATIENT_ID,
          symptoms: 'Toux persistante',
          diagnosis: 'Rhinite',
          clinicalReport: 'Examen clinique de contrôle.'
        });
      expect(archivedRes.statusCode).toBe(409);

      // 6. Doublon concurrent Mongo E11000 -> 409
      jest.spyOn(RendezVous, 'findById').mockResolvedValueOnce({
        _id: RDV_ID,
        doctorId: DOCTOR_ID,
        patientId: PATIENT_ID,
        status: 'confirme'
      });
      jest.spyOn(Consultation, 'findOne').mockResolvedValueOnce(null);
      jest.spyOn(Patient, 'findById').mockResolvedValueOnce({
        _id: PATIENT_ID,
        isArchived: false
      });
      const mongoDupErr = new Error('E11000 duplicate key error uniq_consultation_rendezvous');
      mongoDupErr.code = 11000;
      mongoDupErr.keyPattern = { rendezVousId: 1 };
      jest.spyOn(Consultation, 'create').mockRejectedValueOnce(mongoDupErr);

      const raceRes = await request(app)
        .post('/api/consultations')
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({
          rendezVousId: RDV_ID,
          symptoms: 'Toux persistante',
          diagnosis: 'Rhinite',
          clinicalReport: 'Examen clinique de contrôle.'
        });
      expect(raceRes.statusCode).toBe(409);
    });
  });

  describe('GET & PUT /api/consultations', () => {
    it('lists consultations with role scoping, search and pagination', async () => {
      const sample = new Consultation({
        _id: CONSULTATION_ID,
        patientId: PATIENT_ID,
        doctorId: DOCTOR_ID,
        symptoms: 'Douleur lombaire',
        diagnosis: 'Lombalgie mécanique',
        clinicalReport: 'Mobilité réduite sans signe radiculaire.',
        createdBy: DOCTOR_ID
      });

      const chain = mockQueryChain([sample]);
      const findSpy = jest.spyOn(Consultation, 'find').mockReturnValue(chain);
      jest.spyOn(Consultation, 'countDocuments').mockResolvedValue(1);

      const res = await request(app)
        .get('/api/consultations?search=lombalgie&page=1&limit=10')
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`);

      expect(res.statusCode).toBe(200);
      expect(res.body.data.consultations).toHaveLength(1);
      expect(res.body.data.pagination.total).toBe(1);
      expect(findSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          doctorId: DOCTOR_ID,
          $or: expect.any(Array)
        })
      );
    });

    it('restricts patient to own consultations on list and detail (403 on another patient)', async () => {
      jest.spyOn(Patient, 'findOne').mockResolvedValueOnce({ _id: PATIENT_ID });
      const otherDoc = new Consultation({
        _id: CONSULTATION_ID,
        patientId: OTHER_PATIENT_ID,
        doctorId: DOCTOR_ID,
        symptoms: 'Symptômes',
        diagnosis: 'Diagnostic',
        clinicalReport: 'Compte-rendu confidentiel.',
        createdBy: DOCTOR_ID
      });
      jest.spyOn(Consultation, 'findById').mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockReturnValue({
            populate: jest.fn().mockResolvedValue(otherDoc)
          })
        })
      });

      const forbiddenRes = await request(app)
        .get(`/api/consultations/${CONSULTATION_ID}`)
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);
      expect(forbiddenRes.statusCode).toBe(403);

      // Patient sans dossier -> liste vide 200
      jest.spyOn(Patient, 'findOne').mockResolvedValueOnce(null);
      const emptyRes = await request(app)
        .get('/api/consultations')
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);
      expect(emptyRes.statusCode).toBe(200);
      expect(emptyRes.body.data.consultations).toEqual([]);
    });

    it('updates a consultation for its author (200) and blocks another doctor (403)', async () => {
      const doc = new Consultation({
        _id: CONSULTATION_ID,
        patientId: PATIENT_ID,
        doctorId: DOCTOR_ID,
        symptoms: 'Toux sèche',
        diagnosis: 'Bronchite',
        clinicalReport: 'Compte-rendu initial complet.',
        vitalSigns: { temperature: 38.2 },
        createdBy: DOCTOR_ID
      });
      doc.save = jest.fn().mockResolvedValue(doc);

      jest.spyOn(Consultation, 'findById').mockResolvedValueOnce(doc);
      const forbidden = await request(app)
        .put(`/api/consultations/${CONSULTATION_ID}`)
        .set('Authorization', `Bearer ${signToken('medecin', OTHER_DOCTOR_ID)}`)
        .send({ diagnosis: 'Bronchite persistante' });
      expect(forbidden.statusCode).toBe(403);

      jest.spyOn(Consultation, 'findById').mockResolvedValueOnce(doc);
      const updated = await request(app)
        .put(`/api/consultations/${CONSULTATION_ID}`)
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .send({
          diagnosis: 'Bronchite aiguë en voie de guérison',
          vitalSigns: { temperature: 37.1, bloodPressure: '120/75' }
        });

      expect(updated.statusCode).toBe(200);
      expect(updated.body.data.consultation.diagnosis).toBe('Bronchite aiguë en voie de guérison');
      expect(updated.body.data.consultation.vitalSigns.temperature).toBe(37.1);
      expect(updated.body.data.consultation.vitalSigns.bloodPressure).toBe('120/75');
      expect(doc.save).toHaveBeenCalledTimes(1);

      // Missing consultation returns 404, invalid ID returns 400
      const badId = await request(app)
        .get('/api/consultations/not-an-id')
        .set('Authorization', `Bearer ${signToken('admin', ADMIN_ID)}`);
      expect(badId.statusCode).toBe(400);

      jest.spyOn(Consultation, 'findById').mockResolvedValueOnce(null);
      const missing = await request(app)
        .get(`/api/consultations/${new mongoose.Types.ObjectId().toString()}`)
        .set('Authorization', `Bearer ${signToken('admin', ADMIN_ID)}`);
      expect(missing.statusCode).toBe(404);
    });
  });
});
