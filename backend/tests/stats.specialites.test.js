const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const env = require('../src/config/env');
const { RendezVous } = require('../src/models/RendezVous.model');
const { Consultation } = require('../src/models/Consultation.model');
const { User } = require('../src/models/User.model');

const ADMIN_ID = '507f1f77bcf86cd799439013';
const DOCTOR_ID = '507f1f77bcf86cd799439011';

const signToken = (role = 'admin', sub = ADMIN_ID, email = `${role}@meditrack.ma`) =>
  jwt.sign({ sub, email, role }, env.jwtSecret, { expiresIn: '1h' });

describe('US-30 (MED-37) — Statistiques par spécialité & période (GET /api/stats/specialites)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns 401 when unauthenticated and 403 for patient, infirmier, or pharmacien', async () => {
    const unauth = await request(app).get('/api/stats/specialites');
    expect(unauth.statusCode).toBe(401);

    for (const role of ['patient', 'infirmier', 'pharmacien']) {
      const res = await request(app)
        .get('/api/stats/specialites')
        .set('Authorization', `Bearer ${signToken(role)}`);
      expect(res.statusCode).toBe(403);
    }
  });

  it('returns 400 for invalid from/to dates or when from is after to', async () => {
    const badFrom = await request(app)
      .get('/api/stats/specialites?from=09-12-2026')
      .set('Authorization', `Bearer ${signToken('admin')}`);
    expect(badFrom.statusCode).toBe(400);

    const badTo = await request(app)
      .get('/api/stats/specialites?to=2026/12/31')
      .set('Authorization', `Bearer ${signToken('admin')}`);
    expect(badTo.statusCode).toBe(400);

    const inverted = await request(app)
      .get('/api/stats/specialites?from=2026-12-15&to=2026-12-01')
      .set('Authorization', `Bearer ${signToken('admin')}`);
    expect(inverted.statusCode).toBe(400);
  });

  it('aggregates rendez-vous, consultations, doctors, monthly trend and statuses by specialty for a period', async () => {
    const rdvAggSpy = jest
      .spyOn(RendezVous, 'aggregate')
      .mockResolvedValueOnce([
        {
          _id: 'Cardiologie',
          rendezVousCount: 14,
          confirmedCount: 5,
          completedCount: 7,
          cancelledCount: 2
        },
        {
          _id: 'Pédiatrie',
          rendezVousCount: 9,
          confirmedCount: 4,
          completedCount: 5,
          cancelledCount: 0
        }
      ])
      .mockResolvedValueOnce([
        { _id: '2026-11', rendezVousCount: 10 },
        { _id: '2026-12', rendezVousCount: 13 }
      ])
      .mockResolvedValueOnce([
        { _id: 'termine', count: 12 },
        { _id: 'confirme', count: 9 },
        { _id: 'annule', count: 2 }
      ]);

    const consultAggSpy = jest
      .spyOn(Consultation, 'aggregate')
      .mockResolvedValueOnce([
        { _id: 'Cardiologie', consultationsCount: 11 },
        { _id: 'Dermatologie', consultationsCount: 4 }
      ])
      .mockResolvedValueOnce([
        { _id: '2026-10', consultationsCount: 3 },
        { _id: '2026-11', consultationsCount: 6 },
        { _id: '2026-12', consultationsCount: 6 }
      ]);

    jest.spyOn(User, 'aggregate').mockResolvedValueOnce([
      { _id: 'Cardiologie', doctorsCount: 2 },
      { _id: 'Pédiatrie', doctorsCount: 1 },
      { _id: 'Dermatologie', doctorsCount: 1 }
    ]);

    const res = await request(app)
      .get('/api/stats/specialites?from=2026-10-01&to=2026-12-31')
      .set('Authorization', `Bearer ${signToken('admin')}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.period).toEqual({ from: '2026-10-01', to: '2026-12-31' });
    expect(res.body.data.totals).toEqual({
      totalRendezVous: 23,
      totalConsultations: 15,
      totalDoctors: 4,
      specialtiesCount: 3
    });

    expect(res.body.data.bySpecialty).toEqual([
      {
        specialty: 'Cardiologie',
        rendezVousCount: 14,
        consultationsCount: 11,
        confirmedCount: 5,
        completedCount: 7,
        cancelledCount: 2,
        doctorsCount: 2
      },
      {
        specialty: 'Pédiatrie',
        rendezVousCount: 9,
        consultationsCount: 0,
        confirmedCount: 4,
        completedCount: 5,
        cancelledCount: 0,
        doctorsCount: 1
      },
      {
        specialty: 'Dermatologie',
        rendezVousCount: 0,
        consultationsCount: 4,
        confirmedCount: 0,
        completedCount: 0,
        cancelledCount: 0,
        doctorsCount: 1
      }
    ]);

    expect(res.body.data.monthlyTrend).toEqual([
      { month: '2026-10', rendezVousCount: 0, consultationsCount: 3 },
      { month: '2026-11', rendezVousCount: 10, consultationsCount: 6 },
      { month: '2026-12', rendezVousCount: 13, consultationsCount: 6 }
    ]);

    expect(res.body.data.rdvStatusDistribution).toEqual([
      { status: 'termine', count: 12 },
      { status: 'confirme', count: 9 },
      { status: 'annule', count: 2 }
    ]);

    expect(rdvAggSpy).toHaveBeenCalledTimes(3);
    expect(rdvAggSpy.mock.calls[0][0]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          $match: { date: { $gte: '2026-10-01', $lte: '2026-12-31' } }
        }),
        expect.objectContaining({
          $lookup: expect.objectContaining({ from: 'users', localField: 'doctorId' })
        })
      ])
    );
    expect(consultAggSpy).toHaveBeenCalledTimes(2);
  });

  it('allows medecin to query /api/stats/specialties alias and handles empty datasets cleanly', async () => {
    jest
      .spyOn(RendezVous, 'aggregate')
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    jest
      .spyOn(Consultation, 'aggregate')
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    jest.spyOn(User, 'aggregate').mockResolvedValueOnce([]);

    const res = await request(app)
      .get('/api/stats/specialties')
      .set('Authorization', `Bearer ${signToken('medecin', DOCTOR_ID)}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.period).toEqual({ from: null, to: null });
    expect(res.body.data.totals).toEqual({
      totalRendezVous: 0,
      totalConsultations: 0,
      totalDoctors: 0,
      specialtiesCount: 0
    });
    expect(res.body.data.bySpecialty).toEqual([]);
    expect(res.body.data.monthlyTrend).toEqual([]);
    expect(res.body.data.rdvStatusDistribution).toEqual([]);
  });
});
