const { User } = require('../src/models/User.model');
const { Patient } = require('../src/models/Patient.model');
const { Disponibilite } = require('../src/models/Disponibilite.model');
const { Medicament } = require('../src/models/Medicament.model');
const { RendezVous } = require('../src/models/RendezVous.model');
const { seedE2eData, E2E_2FA_SECRET } = require('../src/seeds/e2e.seed');

describe('US-31-T3 — Seed de données de test E2E', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates idempotent E2E users (including 2FA doctor), patient, availabilities, medicament and RDV', async () => {
    const fakeId = '65f000000000000000000001';
    jest.spyOn(User, 'findOne').mockResolvedValue(null);
    jest.spyOn(User.prototype, 'save').mockImplementation(function saveMock() {
      this._id = fakeId;
      return Promise.resolve(this);
    });
    jest.spyOn(Patient, 'findOne').mockResolvedValue(null);
    jest.spyOn(Patient, 'create').mockResolvedValue({ _id: fakeId, cin: 'E2E12345' });
    jest.spyOn(Disponibilite, 'findOne').mockResolvedValue(null);
    jest.spyOn(Disponibilite, 'create').mockResolvedValue({ _id: fakeId });
    jest.spyOn(Medicament, 'findOne').mockResolvedValue(null);
    jest.spyOn(Medicament, 'create').mockResolvedValue({ _id: fakeId, code: 'E2EDOL1000' });
    jest.spyOn(RendezVous, 'findOne').mockResolvedValue(null);
    jest.spyOn(RendezVous, 'create').mockResolvedValue({ _id: fakeId, date: '2026-12-15' });

    const res = await seedE2eData();

    expect(res.credentials.doctorEmail).toBe('medecin.e2e@meditrack.ma');
    expect(res.credentials.doctorTwoFactorSecret).toBe(E2E_2FA_SECRET);
    expect(Disponibilite.create).toHaveBeenCalledTimes(5);
    expect(Medicament.create).toHaveBeenCalledTimes(1);
    expect(RendezVous.create).toHaveBeenCalledTimes(1);
  });
});
