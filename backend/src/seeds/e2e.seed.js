const mongoose = require('mongoose');
const env = require('../config/env');
const { User } = require('../models/User.model');
const { Patient } = require('../models/Patient.model');
const { Disponibilite } = require('../models/Disponibilite.model');
const { Medicament } = require('../models/Medicament.model');
const { RendezVous } = require('../models/RendezVous.model');

const E2E_PASSWORD = process.env.E2E_PASSWORD || 'MediTrack@2026';
const E2E_2FA_SECRET = process.env.E2E_2FA_SECRET || 'JBSWY3DPEHPK3PXP';

async function upsertUser(spec) {
  let user = await User.findOne({ email: spec.email.toLowerCase() });
  if (!user) {
    user = new User({ ...spec, password: E2E_PASSWORD });
    await user.save();
  }
  return user;
}

async function seedE2eData() {
  const admin = await upsertUser({
    firstName: 'Admin',
    lastName: 'E2E',
    email: 'admin.e2e@meditrack.ma',
    role: 'admin',
    phone: '+212600000100'
  });

  const doctor = await upsertUser({
    firstName: 'Karim',
    lastName: 'Alami',
    email: 'medecin.e2e@meditrack.ma',
    role: 'medecin',
    specialite: 'Cardiologie',
    phone: '+212600000101',
    twoFactorEnabled: true,
    twoFactorSecret: E2E_2FA_SECRET
  });

  const pharmacist = await upsertUser({
    firstName: 'Salma',
    lastName: 'Bennani',
    email: 'pharmacien.e2e@meditrack.ma',
    role: 'pharmacien',
    phone: '+212600000102'
  });

  const patientUser = await upsertUser({
    firstName: 'Youssef',
    lastName: 'Tazi',
    email: 'patient.e2e@meditrack.ma',
    role: 'patient',
    phone: '+212600000103'
  });

  let patient = await Patient.findOne({ userId: patientUser._id });
  if (!patient) {
    patient = await Patient.create({
      userId: patientUser._id,
      firstName: 'Youssef',
      lastName: 'Tazi',
      cin: 'E2E12345',
      dateOfBirth: new Date('1990-05-12'),
      gender: 'M',
      bloodGroup: 'O+',
      contact: {
        phone: '+212600000103',
        email: 'patient.e2e@meditrack.ma',
        address: '10 Boulevard Zerktouni, Casablanca'
      },
      allergies: ['Pénicilline'],
      medicalHistory: ['Hypertension artérielle'],
      createdBy: admin._id
    });
  }

  for (let dayOfWeek = 1; dayOfWeek <= 5; dayOfWeek += 1) {
    const exists = await Disponibilite.findOne({ doctorId: doctor._id, dayOfWeek });
    if (!exists) {
      await Disponibilite.create({
        doctorId: doctor._id,
        dayOfWeek,
        startTime: '09:00',
        endTime: '17:00',
        slotDurationMinutes: 30,
        isActive: true
      });
    }
  }

  let medicament = await Medicament.findOne({ code: 'E2EDOL1000' });
  if (!medicament) {
    medicament = await Medicament.create({
      name: 'Doliprane 1000mg E2E',
      code: 'E2EDOL1000',
      dci: 'Paracétamol',
      form: 'Comprimé',
      dosage: '1000mg',
      quantity: 25,
      minThreshold: 10,
      unitPrice: 25,
      createdBy: pharmacist._id
    });
  }

  const rdvDate = '2026-12-15';
  let rdv = await RendezVous.findOne({
    doctorId: doctor._id,
    date: rdvDate,
    startTime: '10:00'
  });
  if (!rdv) {
    rdv = await RendezVous.create({
      patientId: patient._id,
      doctorId: doctor._id,
      date: rdvDate,
      startTime: '10:00',
      endTime: '10:30',
      reason: 'Consultation de suivi E2E',
      status: 'confirme',
      statusHistory: [{ status: 'confirme', changedBy: doctor._id, note: 'Seed E2E' }],
      createdBy: patientUser._id
    });
  }

  return {
    users: { admin, doctor, pharmacist, patientUser },
    patient,
    medicament,
    rdv,
    credentials: {
      password: E2E_PASSWORD,
      doctorEmail: doctor.email,
      doctorTwoFactorSecret: E2E_2FA_SECRET,
      patientEmail: patientUser.email,
      pharmacistEmail: pharmacist.email
    }
  };
}

async function runCli() {
  await mongoose.connect(env.mongoUri);
  const result = await seedE2eData();
  console.log('E2E seed completed:', {
    doctor: result.credentials.doctorEmail,
    patient: result.credentials.patientEmail,
    pharmacist: result.credentials.pharmacistEmail,
    medicament: result.medicament.code,
    rdvDate: result.rdv.date
  });
  await mongoose.disconnect();
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error('E2E seed error:', err);
    process.exit(1);
  });
}

module.exports = {
  seedE2eData,
  E2E_PASSWORD,
  E2E_2FA_SECRET
};
