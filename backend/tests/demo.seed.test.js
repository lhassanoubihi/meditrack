const { User } = require('../src/models/User.model');
const { Patient } = require('../src/models/Patient.model');
const { Disponibilite } = require('../src/models/Disponibilite.model');
const { RendezVous } = require('../src/models/RendezVous.model');
const { Consultation } = require('../src/models/Consultation.model');
const { Ordonnance } = require('../src/models/Ordonnance.model');
const { Medicament } = require('../src/models/Medicament.model');
const { seedDemoData, DEMO_PASSWORD } = require('../src/seeds/demo.seed');

describe('US-33-T2 — Script de seed complet (démo)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates idempotent demo users across all 5 roles, patients, RDVs, consultations, ordonnances and stock', async () => {
    const fakeId = '65f000000000000000000099';
    jest.spyOn(User, 'findOne').mockResolvedValue(null);
    jest.spyOn(User.prototype, 'save').mockImplementation(function saveMock() {
      this._id = fakeId;
      return Promise.resolve(this);
    });
    jest.spyOn(Patient, 'findOne').mockResolvedValue(null);
    jest.spyOn(Patient, 'create').mockResolvedValue({ _id: fakeId });
    jest.spyOn(Disponibilite, 'findOne').mockResolvedValue(null);
    jest.spyOn(Disponibilite, 'create').mockResolvedValue({ _id: fakeId });
    jest.spyOn(Medicament, 'findOne').mockResolvedValue(null);
    jest.spyOn(Medicament, 'create').mockResolvedValue({ _id: fakeId });
    jest.spyOn(RendezVous, 'findOne').mockResolvedValue(null);
    jest.spyOn(RendezVous, 'create').mockResolvedValue({ _id: fakeId });
    jest.spyOn(Consultation, 'findOne').mockResolvedValue(null);
    jest.spyOn(Consultation, 'create').mockResolvedValue({ _id: fakeId });
    jest.spyOn(Ordonnance, 'findOne').mockResolvedValue(null);
    jest.spyOn(Ordonnance, 'create').mockResolvedValue({ _id: fakeId });

    const res = await seedDemoData();

    expect(res.users).toHaveLength(7);
    expect(res.patients).toHaveLength(2);
    expect(res.medicaments).toHaveLength(4);
    expect(res.rendezVous).toHaveLength(4);
    expect(res.consultations).toHaveLength(2);
    expect(res.ordonnances).toHaveLength(2);
    expect(res.password).toBe(DEMO_PASSWORD);
  });
});
