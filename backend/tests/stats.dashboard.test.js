const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const env = require('../src/config/env');
const { RendezVous } = require('../src/models/RendezVous.model');
const { Patient } = require('../src/models/Patient.model');
const { Consultation } = require('../src/models/Consultation.model');
const { Ordonnance } = require('../src/models/Ordonnance.model');
const { Medicament } = require('../src/models/Medicament.model');
const { formatDateYYYYMMDD, getMonthRange } = require('../src/services/stats.service');

const DOCTOR_ID = '507f1f77bcf86cd799439011';
const OTHER_DOCTOR_ID = '507f1f77bcf86cd799439012';
const ADMIN_ID = '507f1f77bcf86cd799439013';
const PATIENT_1_ID = '507f1f77bcf86cd799439021';
const PATIENT_2_ID = '507f1f77bcf86cd799439022';
const PATIENT_3_ID = '507f1f77bcf86cd799439023';

const signToken = (role = 'medecin', sub = DOCTOR_ID, email = `${role}@meditrack.ma`) =>
  jwt.sign({ sub, email, role }, env.jwtSecret, { expiresIn: '1h' });

function mockListChain(docs) {
  return {
    populate: jest.fn().mockReturnThis(),
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockResolvedValue(docs)
  };
}

describe('US-29 (MED-36) — Tableau de bord médecin (GET /api/stats/dashboard)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('formats dates and computes UTC month boundaries accurately', () => {
    expect(formatDateYYYYMMDD(new Date('2026-12-08T16:00:00Z'))).toBe('2026-12-08');
    const range = getMonthRange('2026-12-08');
    expect(range.monthLabel).toBe('2026-12');
    expect(range.startOfMonth.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(range.endOfMonth.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('returns 401 when unauthenticated and 403 for patient, infirmier, or pharmacien', async () => {
    const unauth = await request(app).get('/api/stats/dashboard');
    expect(unauth.statusCode).toBe(401);

    for (const role of ['patient', 'infirmier', 'pharmacien']) {
      const res = await request(app)
        .get('/api/stats/dashboard')
        .set('Authorization', `Bearer ${signToken(role)}`);
      expect(res.statusCode).toBe(403);
    }
  });

  it('returns 400 on invalid date format or invalid admin doctorId', async () => {
    const badDate = await request(app)
      .get('/api/stats/dashboard?date=08-12-2026')
      .set('Authorization', `Bearer ${signToken('medecin')}`);
    expect(badDate.statusCode).toBe(400);

    const badDoctorId = await request(app)
      .get('/api/stats/dashboard?doctorId=not-a-valid-id')
      .set('Authorization', `Bearer ${signToken('admin', ADMIN_ID)}`);
    expect(badDoctorId.statusCode).toBe(400);
  });

  it('returns doctor-scoped KPIs and live lists for a medecin (ignoring foreign doctorId query)', async () => {
    const aggSpy = jest.spyOn(RendezVous, 'aggregate').mockResolvedValueOnce([
      { _id: 'confirme', count: 3 },
      { _id: 'en_attente', count: 1 },
      { _id: 'termine', count: 2 },
      { _id: 'annule', count: 1 }
    ]);
    jest.spyOn(RendezVous, 'countDocuments').mockResolvedValueOnce(4);
    jest.spyOn(Patient, 'countDocuments').mockResolvedValueOnce(25);
    jest.spyOn(Consultation, 'distinct').mockResolvedValueOnce([PATIENT_1_ID, PATIENT_2_ID]);
    jest.spyOn(RendezVous, 'distinct').mockResolvedValueOnce([PATIENT_2_ID, PATIENT_3_ID]);
    jest
      .spyOn(Consultation, 'countDocuments')
      .mockResolvedValueOnce(11)
      .mockResolvedValueOnce(42);
    jest
      .spyOn(Ordonnance, 'countDocuments')
      .mockResolvedValueOnce(9)
      .mockResolvedValueOnce(3);
    jest.spyOn(Medicament, 'countDocuments').mockResolvedValueOnce(2);

    const sampleRdv = [
      {
        _id: '507f1f77bcf86cd799439081',
        date: '2026-12-08',
        startTime: '09:30',
        endTime: '10:00',
        status: 'confirme',
        reason: 'Suivi tension',
        patientId: { _id: PATIENT_1_ID, firstName: 'Salma', lastName: 'Idrissi', cin: 'AB123456' }
      }
    ];
    const sampleConsult = [
      {
        _id: '507f1f77bcf86cd799439091',
        consultationDate: '2026-12-08T09:00:00.000Z',
        diagnosis: 'Hypertension stabilisée',
        patientId: { _id: PATIENT_1_ID, firstName: 'Salma', lastName: 'Idrissi', cin: 'AB123456' }
      }
    ];

    jest.spyOn(RendezVous, 'find').mockReturnValueOnce(mockListChain(sampleRdv));
    jest.spyOn(Consultation, 'find').mockReturnValueOnce(mockListChain(sampleConsult));

    const res = await request(app)
      .get(`/api/stats/dashboard?date=2026-12-08&doctorId=${OTHER_DOCTOR_ID}`)
      .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.scope).toBe('doctor');
    expect(res.body.data.doctorId).toBe(DOCTOR_ID);
    expect(res.body.data.referenceDate).toBe('2026-12-08');
    expect(res.body.data.month).toBe('2026-12');
    expect(res.body.data.kpis).toEqual({
      rdvToday: 6,
      rdvConfirmedToday: 3,
      rdvPendingToday: 1,
      rdvCompletedToday: 2,
      rdvPending: 4,
      totalPatients: 3,
      totalActivePatients: 25,
      consultationsThisMonth: 11,
      consultationsTotal: 42,
      ordonnancesThisMonth: 9,
      ordonnancesEmises: 3,
      lowStockCount: 2
    });
    expect(res.body.data.todayRendezVous).toHaveLength(1);
    expect(res.body.data.recentConsultations).toHaveLength(1);
    expect(aggSpy).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          $match: expect.objectContaining({ date: '2026-12-08' })
        })
      ])
    );
  });

  it('returns global clinic KPIs for admin when no doctorId is supplied', async () => {
    jest.spyOn(RendezVous, 'aggregate').mockResolvedValueOnce([{ _id: 'confirme', count: 5 }]);
    jest.spyOn(RendezVous, 'countDocuments').mockResolvedValueOnce(2);
    jest.spyOn(Patient, 'countDocuments').mockResolvedValueOnce(40);
    jest
      .spyOn(Consultation, 'countDocuments')
      .mockResolvedValueOnce(18)
      .mockResolvedValueOnce(95);
    jest
      .spyOn(Ordonnance, 'countDocuments')
      .mockResolvedValueOnce(14)
      .mockResolvedValueOnce(4);
    jest.spyOn(Medicament, 'countDocuments').mockResolvedValueOnce(1);
    jest.spyOn(RendezVous, 'find').mockReturnValueOnce(mockListChain([]));
    jest.spyOn(Consultation, 'find').mockReturnValueOnce(mockListChain([]));

    const res = await request(app)
      .get('/api/stats/dashboard?date=2026-12-08')
      .set('Authorization', `Bearer ${signToken('admin', ADMIN_ID)}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.scope).toBe('global');
    expect(res.body.data.doctorId).toBeNull();
    expect(res.body.data.kpis.totalPatients).toBe(40);
    expect(res.body.data.kpis.rdvToday).toBe(5);
    expect(res.body.data.kpis.consultationsThisMonth).toBe(18);
  });

  it('allows admin to filter dashboard KPIs by a specific doctorId', async () => {
    jest.spyOn(RendezVous, 'aggregate').mockResolvedValueOnce([]);
    jest.spyOn(RendezVous, 'countDocuments').mockResolvedValueOnce(0);
    jest.spyOn(Patient, 'countDocuments').mockResolvedValueOnce(40);
    jest.spyOn(Consultation, 'distinct').mockResolvedValueOnce([PATIENT_1_ID]);
    jest.spyOn(RendezVous, 'distinct').mockResolvedValueOnce([]);
    jest.spyOn(Consultation, 'countDocuments').mockResolvedValueOnce(2).mockResolvedValueOnce(6);
    jest.spyOn(Ordonnance, 'countDocuments').mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    jest.spyOn(Medicament, 'countDocuments').mockResolvedValueOnce(0);
    jest.spyOn(RendezVous, 'find').mockReturnValueOnce(mockListChain([]));
    jest.spyOn(Consultation, 'find').mockReturnValueOnce(mockListChain([]));

    const res = await request(app)
      .get(`/api/stats/dashboard?doctorId=${DOCTOR_ID}`)
      .set('Authorization', `Bearer ${signToken('admin', ADMIN_ID)}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.scope).toBe('doctor');
    expect(res.body.data.doctorId).toBe(DOCTOR_ID);
    expect(res.body.data.kpis.totalPatients).toBe(1);
  });
});
