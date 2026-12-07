const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const env = require('../src/config/env');
const { Ordonnance } = require('../src/models/Ordonnance.model');
const { Patient } = require('../src/models/Patient.model');
const { AuditLog } = require('../src/models/AuditLog.model');
const {
  generateOrdonnancePdfBuffer,
  buildOrdonnancePdfFilename
} = require('../src/services/ordonnancePdf.service');

const DOCTOR_ID = '507f1f77bcf86cd799439011';
const PHARMACIST_ID = '507f1f77bcf86cd799439014';
const PATIENT_USER_ID = '507f1f77bcf86cd799439015';
const PATIENT_DOC_ID = '507f1f77bcf86cd799439021';
const OTHER_PATIENT_DOC_ID = '507f1f77bcf86cd799439022';
const CONSULTATION_ID = '507f1f77bcf86cd799439031';
const ORDONNANCE_ID = '507f1f77bcf86cd799439051';

const signToken = (role = 'medecin', sub = DOCTOR_ID, email = `${role}@meditrack.ma`) =>
  jwt.sign({ sub, email, role }, env.jwtSecret, { expiresIn: '1h' });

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

function buildSamplePopulatedOrdonnance(patientOverrideId = PATIENT_DOC_ID) {
  return {
    _id: ORDONNANCE_ID,
    reference: 'ORD-20261206-A1B2C3',
    issuedAt: new Date('2026-12-06T10:30:00Z'),
    status: 'emise',
    doctorId: {
      _id: DOCTOR_ID,
      firstName: 'Salma',
      lastName: 'Bennani',
      specialty: 'Cardiologie',
      email: 'medecin@meditrack.ma'
    },
    patientId: {
      _id: patientOverrideId,
      firstName: 'Youssef',
      lastName: 'Alami',
      cin: 'AB123456',
      dateOfBirth: new Date('1990-05-14T00:00:00Z'),
      phone: '+212612345678'
    },
    consultationId: {
      _id: CONSULTATION_ID,
      consultationDate: new Date('2026-12-06T10:00:00Z'),
      diagnosis: 'Hypertension artérielle légère'
    },
    items: [
      {
        medicationName: 'Amlodipine 5 mg',
        dosage: '1 comprimé',
        frequency: '1 fois par jour le matin',
        duration: '30 jours',
        quantity: 1,
        instructions: 'À prendre au petit-déjeuner'
      },
      {
        medicationName: 'Paracétamol 1000 mg',
        dosage: '1 comprimé si céphalées',
        frequency: 'Max 3 par jour',
        duration: '5 jours',
        quantity: 1,
        instructions: ''
      }
    ],
    notes: 'Contrôle de la tension dans 15 jours.',
    validatedAt: null,
    deliveredAt: null
  };
}

describe('US-24 (MED-31) — Génération PDF d\'ordonnance (PDFKit & GET /api/ordonnances/:id/pdf)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Service ordonnancePdf.service (US-24-T1)', () => {
    it('builds sanitized PDF filenames from ordonnance reference or id', () => {
      expect(buildOrdonnancePdfFilename({ reference: 'ORD-20261206-A1B2C3' })).toBe(
        'ordonnance-ORD-20261206-A1B2C3.pdf'
      );
      expect(buildOrdonnancePdfFilename({ _id: ORDONNANCE_ID })).toBe(
        `ordonnance-${ORDONNANCE_ID}.pdf`
      );
      expect(buildOrdonnancePdfFilename({ reference: '../bad/name!' })).toBe(
        'ordonnance-badname.pdf'
      );
    });

    it('generates a valid multi-line A4 PDF buffer with %PDF header and %%EOF trailer', async () => {
      const sample = buildSamplePopulatedOrdonnance();
      sample.status = 'delivree';
      sample.validatedAt = new Date('2026-12-06T11:00:00Z');
      sample.deliveredAt = new Date('2026-12-06T11:15:00Z');

      const buffer = await generateOrdonnancePdfBuffer(sample);

      expect(Buffer.isBuffer(buffer)).toBe(true);
      expect(buffer.length).toBeGreaterThan(1000);
      expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(buffer.subarray(buffer.length - 16).toString('ascii')).toContain('%%EOF');
    });

    it('supports pagination when an ordonnance contains many medication lines', async () => {
      const sample = buildSamplePopulatedOrdonnance();
      sample.items = Array.from({ length: 22 }, (_, i) => ({
        medicationName: `Médicament Test ${i + 1}`,
        dosage: '1 comprimé',
        frequency: '2 fois par jour',
        duration: '10 jours',
        quantity: 2,
        instructions: 'Après repas'
      }));

      const buffer = await generateOrdonnancePdfBuffer(sample);
      expect(Buffer.isBuffer(buffer)).toBe(true);
      expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    });
  });

  describe('Endpoint GET /api/ordonnances/:id/pdf (US-24-T2)', () => {
    it('returns 401 when unauthenticated, 400 on invalid id, and 404 when missing', async () => {
      const unauth = await request(app).get(`/api/ordonnances/${ORDONNANCE_ID}/pdf`);
      expect(unauth.statusCode).toBe(401);

      const badId = await request(app)
        .get('/api/ordonnances/not-valid-id/pdf')
        .set('Authorization', `Bearer ${signToken('medecin')}`);
      expect(badId.statusCode).toBe(400);

      jest.spyOn(Ordonnance, 'findById').mockReturnValueOnce(mockFindByIdChain(null));
      const notFound = await request(app)
        .get(`/api/ordonnances/${ORDONNANCE_ID}/pdf`)
        .set('Authorization', `Bearer ${signToken('medecin')}`);
      expect(notFound.statusCode).toBe(404);
    });

    it('returns 403 when a patient attempts to download another patient ordonnance PDF', async () => {
      const otherOrd = buildSamplePopulatedOrdonnance(OTHER_PATIENT_DOC_ID);
      jest.spyOn(Ordonnance, 'findById').mockReturnValueOnce(mockFindByIdChain(otherOrd));
      jest.spyOn(Patient, 'findOne').mockResolvedValueOnce({ _id: PATIENT_DOC_ID });

      const res = await request(app)
        .get(`/api/ordonnances/${ORDONNANCE_ID}/pdf`)
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);

      expect(res.statusCode).toBe(403);
    });

    it('streams a valid PDF attachment for doctor and logs ORDONNANCE_PDF_DOWNLOAD audit event', async () => {
      const sample = buildSamplePopulatedOrdonnance(PATIENT_DOC_ID);
      jest.spyOn(Ordonnance, 'findById').mockReturnValueOnce(mockFindByIdChain(sample));
      const auditSpy = jest.spyOn(AuditLog, 'create').mockResolvedValueOnce({});

      const res = await request(app)
        .get(`/api/ordonnances/${ORDONNANCE_ID}/pdf`)
        .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`)
        .buffer(true)
        .parse((response, callback) => {
          const data = [];
          response.on('data', (chunk) => data.push(chunk));
          response.on('end', () => callback(null, Buffer.concat(data)));
        });

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toMatch(/application\/pdf/);
      expect(res.headers['content-disposition']).toBe(
        'attachment; filename="ordonnance-ORD-20261206-A1B2C3.pdf"'
      );
      expect(res.headers['cache-control']).toBe('no-store');
      expect(Buffer.isBuffer(res.body)).toBe(true);
      expect(res.body.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(auditSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'ORDONNANCE_PDF_DOWNLOAD',
          resource: 'Ordonnance',
          resourceId: ORDONNANCE_ID
        })
      );
    });

    it('allows owner patient and pharmacist to download PDF and supports ?inline=true', async () => {
      const sample = buildSamplePopulatedOrdonnance(PATIENT_DOC_ID);

      jest.spyOn(Ordonnance, 'findById').mockReturnValueOnce(mockFindByIdChain(sample));
      jest.spyOn(Patient, 'findOne').mockResolvedValueOnce({ _id: PATIENT_DOC_ID });

      const patientRes = await request(app)
        .get(`/api/ordonnances/${ORDONNANCE_ID}/pdf?inline=true`)
        .set('Authorization', `Bearer ${signToken('patient', PATIENT_USER_ID)}`);

      expect(patientRes.statusCode).toBe(200);
      expect(patientRes.headers['content-type']).toMatch(/application\/pdf/);
      expect(patientRes.headers['content-disposition']).toBe(
        'inline; filename="ordonnance-ORD-20261206-A1B2C3.pdf"'
      );

      jest.spyOn(Ordonnance, 'findById').mockReturnValueOnce(mockFindByIdChain(sample));
      const pharmaRes = await request(app)
        .get(`/api/ordonnances/${ORDONNANCE_ID}/pdf`)
        .set('Authorization', `Bearer ${signToken('pharmacien', PHARMACIST_ID)}`);

      expect(pharmaRes.statusCode).toBe(200);
      expect(pharmaRes.headers['content-type']).toMatch(/application\/pdf/);
    });
  });
});
