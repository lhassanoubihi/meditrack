const jwt = require('jsonwebtoken');
const request = require('supertest');
const app = require('../src/server');
const env = require('../src/config/env');
const { Medicament } = require('../src/models/Medicament.model');

const ACTOR_ID = '507f1f77bcf86cd799439011';
const MED_ID = '507f1f77bcf86cd799439077';

const signToken = (role = 'pharmacien', sub = ACTOR_ID) =>
  jwt.sign({ sub, email: `${role}@meditrack.ma`, role }, env.jwtSecret, { expiresIn: '1h' });

const mockFindChain = (docs) => ({
  sort: jest.fn().mockReturnThis(),
  skip: jest.fn().mockReturnThis(),
  limit: jest.fn().mockResolvedValue(docs)
});

describe('US-27 — Gestion du stock de médicaments (/api/medicaments)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('enforces RBAC (401 unauth, 403 for patient on read and medecin on write)', async () => {
    const unauth = await request(app).get('/api/medicaments');
    expect(unauth.statusCode).toBe(401);

    const patientRead = await request(app)
      .get('/api/medicaments')
      .set('Authorization', `Bearer ${signToken('patient')}`);
    expect(patientRead.statusCode).toBe(403);

    const medecinWrite = await request(app)
      .post('/api/medicaments')
      .set('Authorization', `Bearer ${signToken('medecin')}`)
      .send({ name: 'Doliprane', code: 'DOL500', quantity: 50, minThreshold: 10 });
    expect(medecinWrite.statusCode).toBe(403);
  });

  it('lists medicaments with search, pagination and isLowStock flag', async () => {
    const med = new Medicament({
      _id: MED_ID,
      name: 'Amoxicilline',
      code: 'AMOX500',
      dci: 'Amoxicilline trihydratée',
      form: 'Gélule',
      dosage: '500mg',
      quantity: 5,
      minThreshold: 15,
      unitPrice: 35
    });

    const chain = mockFindChain([med]);
    const findSpy = jest.spyOn(Medicament, 'find').mockReturnValue(chain);
    jest.spyOn(Medicament, 'countDocuments').mockResolvedValue(1);

    const res = await request(app)
      .get('/api/medicaments?search=amox&lowStockOnly=true&page=1&limit=10')
      .set('Authorization', `Bearer ${signToken('pharmacien')}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.medicaments).toHaveLength(1);
    expect(res.body.data.medicaments[0].isLowStock).toBe(true);
    expect(res.body.data.summary.lowStockCount).toBe(1);
    expect(findSpy.mock.calls[0][0].$expr).toEqual({ $lte: ['$quantity', '$minThreshold'] });
  });

  it('creates medicament (201), rejects invalid payload (400) and duplicate code (409)', async () => {
    const invalid = await request(app)
      .post('/api/medicaments')
      .set('Authorization', `Bearer ${signToken('pharmacien')}`)
      .send({ name: 'A', code: '!', quantity: -5 });
    expect(invalid.statusCode).toBe(400);

    jest.spyOn(Medicament, 'findOne').mockResolvedValueOnce({ _id: MED_ID, code: 'DOL500' });
    const dup = await request(app)
      .post('/api/medicaments')
      .set('Authorization', `Bearer ${signToken('admin')}`)
      .send({ name: 'Doliprane', code: 'DOL500', quantity: 40, minThreshold: 10 });
    expect(dup.statusCode).toBe(409);

    jest.spyOn(Medicament, 'findOne').mockResolvedValueOnce(null);
    const createdDoc = new Medicament({
      _id: MED_ID,
      name: 'Doliprane',
      code: 'DOL500',
      form: 'Comprimé',
      dosage: '500mg',
      quantity: 40,
      minThreshold: 10,
      unitPrice: 15
    });
    jest.spyOn(Medicament, 'create').mockResolvedValueOnce(createdDoc);

    const ok = await request(app)
      .post('/api/medicaments')
      .set('Authorization', `Bearer ${signToken('pharmacien')}`)
      .send({ name: 'Doliprane', code: 'dol500', quantity: 40, minThreshold: 10, unitPrice: 15 });

    expect(ok.statusCode).toBe(201);
    expect(ok.body.data.medicament.code).toBe('DOL500');
    expect(ok.body.data.medicament.isLowStock).toBe(false);
  });

  it('updates and deletes medicament cleanly (200) and returns 404 when missing', async () => {
    const doc = new Medicament({
      _id: MED_ID,
      name: 'Doliprane',
      code: 'DOL500',
      quantity: 40,
      minThreshold: 10
    });
    doc.save = jest.fn().mockResolvedValue(doc);
    jest.spyOn(Medicament, 'findById').mockResolvedValueOnce(doc);

    const updated = await request(app)
      .put(`/api/medicaments/${MED_ID}`)
      .set('Authorization', `Bearer ${signToken('pharmacien')}`)
      .send({ quantity: 8, minThreshold: 10 });

    expect(updated.statusCode).toBe(200);
    expect(updated.body.data.medicament.quantity).toBe(8);
    expect(updated.body.data.medicament.isLowStock).toBe(true);

    jest.spyOn(Medicament, 'findByIdAndDelete').mockResolvedValueOnce(doc);
    const deleted = await request(app)
      .delete(`/api/medicaments/${MED_ID}`)
      .set('Authorization', `Bearer ${signToken('admin')}`);
    expect(deleted.statusCode).toBe(200);

    jest.spyOn(Medicament, 'findByIdAndDelete').mockResolvedValueOnce(null);
    const missing = await request(app)
      .delete(`/api/medicaments/${MED_ID}`)
      .set('Authorization', `Bearer ${signToken('admin')}`);
    expect(missing.statusCode).toBe(404);
  });
});
