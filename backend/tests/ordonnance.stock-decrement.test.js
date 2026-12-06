const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const env = require('../src/config/env');
const { Ordonnance } = require('../src/models/Ordonnance.model');
const { Medicament } = require('../src/models/Medicament.model');

const PHARMA_ID = '507f1f77bcf86cd799439011';
const ORD_ID = '507f1f77bcf86cd799439055';
const CONSULTATION_ID = '507f1f77bcf86cd799439066';
const PATIENT_ID = '507f1f77bcf86cd799439077';
const DOCTOR_ID = '507f1f77bcf86cd799439088';
const MED_1_ID = '507f1f77bcf86cd799439091';
const MED_2_ID = '507f1f77bcf86cd799439092';

const signToken = (role = 'pharmacien', sub = PHARMA_ID) =>
  jwt.sign({ sub, email: `${role}@meditrack.ma`, role }, env.jwtSecret, { expiresIn: '1h' });

describe('US-28 — Décrémentation automatique du stock & alerte seuil à la délivrance', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('decrements stock atomically on delivree and returns low-stock alerts', async () => {
    const ord = new Ordonnance({
      _id: ORD_ID,
      consultationId: CONSULTATION_ID,
      patientId: PATIENT_ID,
      doctorId: DOCTOR_ID,
      status: 'validee',
      items: [
        {
          medicamentId: MED_1_ID,
          medicationName: 'Amoxicilline 500mg',
          dosage: '1 gélule',
          duration: '7 jours',
          quantity: 5
        }
      ]
    });
    ord.save = jest.fn().mockResolvedValue(ord);
    jest.spyOn(Ordonnance, 'findById').mockResolvedValueOnce(ord);

    const updateSpy = jest.spyOn(Medicament, 'findOneAndUpdate').mockResolvedValueOnce({
      _id: MED_1_ID,
      name: 'Amoxicilline',
      code: 'AMOX500',
      quantity: 8,
      minThreshold: 10
    });

    const res = await request(app)
      .patch(`/api/ordonnances/${ORD_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('pharmacien')}`)
      .send({ status: 'delivree' });

    expect(res.statusCode).toBe(200);
    expect(res.body.data.ordonnance.status).toBe('delivree');
    expect(res.body.data.ordonnance.stockAlerts).toHaveLength(1);
    expect(res.body.data.ordonnance.stockAlerts[0]).toEqual(
      expect.objectContaining({
        code: 'AMOX500',
        quantity: 8,
        minThreshold: 10
      })
    );
    expect(updateSpy).toHaveBeenCalledWith(
      { _id: expect.anything(), quantity: { $gte: 5 } },
      { $inc: { quantity: -5 }, $set: { updatedBy: PHARMA_ID } },
      { new: true }
    );
  });

  it('returns 409 Conflict and rolls back earlier items when stock is insufficient', async () => {
    const ord = new Ordonnance({
      _id: ORD_ID,
      consultationId: CONSULTATION_ID,
      patientId: PATIENT_ID,
      doctorId: DOCTOR_ID,
      status: 'emise',
      items: [
        {
          medicamentId: MED_1_ID,
          medicationName: 'Doliprane 500mg',
          dosage: '1 cp',
          duration: '5 jours',
          quantity: 2
        },
        {
          medicamentId: MED_2_ID,
          medicationName: 'Insuline',
          dosage: '1 inj',
          duration: '30 jours',
          quantity: 10
        }
      ]
    });
    ord.save = jest.fn().mockResolvedValue(ord);
    jest.spyOn(Ordonnance, 'findById').mockResolvedValueOnce(ord);

    const updateSpy = jest
      .spyOn(Medicament, 'findOneAndUpdate')
      .mockResolvedValueOnce({
        _id: MED_1_ID,
        name: 'Doliprane',
        code: 'DOL500',
        quantity: 20,
        minThreshold: 5
      })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ _id: MED_1_ID, quantity: 22 });

    jest.spyOn(Medicament, 'findById').mockResolvedValueOnce({
      _id: MED_2_ID,
      name: 'Insuline',
      quantity: 3
    });

    const res = await request(app)
      .patch(`/api/ordonnances/${ORD_ID}/statut`)
      .set('Authorization', `Bearer ${signToken('pharmacien')}`)
      .send({ status: 'delivree' });

    expect(res.statusCode).toBe(409);
    expect(res.body.message).toMatch(/Stock insuffisant/i);
    expect(ord.save).not.toHaveBeenCalled();
    expect(updateSpy).toHaveBeenNthCalledWith(
      3,
      { _id: expect.anything() },
      { $inc: { quantity: 2 } }
    );
  });
});
