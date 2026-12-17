const mongoose = require('mongoose');
const env = require('../config/env');
const { User } = require('../models/User.model');
const { Patient } = require('../models/Patient.model');
const { Disponibilite } = require('../models/Disponibilite.model');
const { RendezVous } = require('../models/RendezVous.model');
const { Consultation } = require('../models/Consultation.model');
const { Ordonnance } = require('../models/Ordonnance.model');
const { Medicament } = require('../models/Medicament.model');

const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'MediTrack@2026';

function getFutureDateString(daysAhead) {
  const dt = new Date(Date.now() + daysAhead * 86400000);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

async function upsertUser(spec) {
  let user = await User.findOne({ email: spec.email.toLowerCase() });
  if (!user) {
    user = new User({ ...spec, password: DEMO_PASSWORD });
    await user.save();
  }
  return user;
}

async function seedDemoData() {
  // 1. Utilisateurs par rôle (admin, médecins multi-spécialités, infirmier, pharmacien, patients)
  const admin = await upsertUser({
    firstName: 'Admin',
    lastName: 'MediTrack',
    email: 'admin@meditrack.ma',
    role: 'admin',
    phone: '+212600000001'
  });

  const doctorCardio = await upsertUser({
    firstName: 'Karim',
    lastName: 'Alami',
    email: 'dr.alami@meditrack.ma',
    role: 'medecin',
    specialite: 'Cardiologie',
    phone: '+212600000002'
  });

  const doctorPedia = await upsertUser({
    firstName: 'Leila',
    lastName: 'Mansouri',
    email: 'dr.mansouri@meditrack.ma',
    role: 'medecin',
    specialite: 'Pédiatrie',
    phone: '+212600000004'
  });

  const nurse = await upsertUser({
    firstName: 'Omar',
    lastName: 'Chakir',
    email: 'inf.chakir@meditrack.ma',
    role: 'infirmier',
    phone: '+212600000005'
  });

  const pharmacist = await upsertUser({
    firstName: 'Salma',
    lastName: 'Bennani',
    email: 'pharma.bennani@meditrack.ma',
    role: 'pharmacien',
    phone: '+212600000003'
  });

  const patientUser1 = await upsertUser({
    firstName: 'Youssef',
    lastName: 'Tazi',
    email: 'youssef.tazi@meditrack.ma',
    role: 'patient',
    phone: '+212611223344'
  });

  const patientUser2 = await upsertUser({
    firstName: 'Nadia',
    lastName: 'Idrissi',
    email: 'nadia.idrissi@meditrack.ma',
    role: 'patient',
    phone: '+212655667788'
  });

  // 2. Dossiers patients
  let patient1 = await Patient.findOne({ userId: patientUser1._id });
  if (!patient1) {
    patient1 = await Patient.create({
      userId: patientUser1._id,
      firstName: 'Youssef',
      lastName: 'Tazi',
      cin: 'AB123456',
      dateOfBirth: new Date('1988-04-15'),
      gender: 'M',
      bloodGroup: 'O+',
      contact: {
        phone: '+212611223344',
        email: 'youssef.tazi@meditrack.ma',
        address: '14 Rue Mohammed V, Casablanca'
      },
      allergies: ['Pénicilline'],
      medicalHistory: ['Hypertension artérielle légère'],
      createdBy: admin._id
    });
  }

  let patient2 = await Patient.findOne({ userId: patientUser2._id });
  if (!patient2) {
    patient2 = await Patient.create({
      userId: patientUser2._id,
      firstName: 'Nadia',
      lastName: 'Idrissi',
      cin: 'CD789012',
      dateOfBirth: new Date('1994-09-22'),
      gender: 'F',
      bloodGroup: 'A+',
      contact: {
        phone: '+212655667788',
        email: 'nadia.idrissi@meditrack.ma',
        address: '28 Avenue Hassan II, Rabat'
      },
      allergies: ['Pollen'],
      medicalHistory: ['Asthme saisonnier modéré'],
      createdBy: admin._id
    });
  }

  // 3. Disponibilités des médecins (Lundi–Vendredi, 09:00–17:00)
  for (const doc of [doctorCardio, doctorPedia]) {
    for (let dayOfWeek = 1; dayOfWeek <= 5; dayOfWeek += 1) {
      const exists = await Disponibilite.findOne({ doctorId: doc._id, dayOfWeek });
      if (!exists) {
        await Disponibilite.create({
          doctorId: doc._id,
          dayOfWeek,
          startTime: '09:00',
          endTime: '17:00',
          slotDurationMinutes: 30,
          isActive: true
        });
      }
    }
  }

  // 4. Médicaments (Stock Pharmacie)
  const medsSpec = [
    {
      name: 'Doliprane 1000mg',
      code: 'DOL1000',
      dci: 'Paracétamol',
      form: 'Comprimé',
      dosage: '1000mg',
      quantity: 45,
      minThreshold: 10,
      unitPrice: 25,
      expirationDate: new Date('2028-06-30')
    },
    {
      name: 'Amoxicilline 500mg',
      code: 'AMOX500',
      dci: 'Amoxicilline',
      form: 'Gélule',
      dosage: '500mg',
      quantity: 8,
      minThreshold: 10,
      unitPrice: 42,
      expirationDate: new Date('2027-11-30')
    },
    {
      name: 'Amlodipine 5mg',
      code: 'AMLO005',
      dci: 'Amlodipine',
      form: 'Comprimé',
      dosage: '5mg',
      quantity: 30,
      minThreshold: 10,
      unitPrice: 65,
      expirationDate: new Date('2028-03-31')
    },
    {
      name: 'Ventoline 100µg',
      code: 'VENT100',
      dci: 'Salbutamol',
      form: 'Autre',
      dosage: '100µg/dose',
      quantity: 5,
      minThreshold: 8,
      unitPrice: 85,
      expirationDate: new Date('2027-09-30')
    }
  ];

  const meds = {};
  for (const m of medsSpec) {
    let doc = await Medicament.findOne({ code: m.code });
    if (!doc) {
      doc = await Medicament.create({ ...m, createdBy: pharmacist._id });
    }
    meds[m.code] = doc;
  }

  // 5. Rendez-vous (multi-spécialités pour les stats Chart.js)
  const rdvSpecs = [
    {
      patientId: patient1._id,
      doctorId: doctorCardio._id,
      date: '2026-12-07',
      startTime: '10:00',
      endTime: '10:30',
      reason: 'Contrôle tension artérielle',
      status: 'termine',
      createdBy: patientUser1._id
    },
    {
      patientId: patient2._id,
      doctorId: doctorPedia._id,
      date: '2026-12-08',
      startTime: '14:00',
      endTime: '14:30',
      reason: 'Suivi asthme saisonnier',
      status: 'confirme',
      createdBy: patientUser2._id
    },
    {
      patientId: patient1._id,
      doctorId: doctorCardio._id,
      date: '2026-12-11',
      startTime: '11:00',
      endTime: '11:30',
      reason: 'Renouvellement ordonnance',
      status: 'en_attente',
      createdBy: patientUser1._id
    },
    {
      patientId: patient2._id,
      doctorId: doctorPedia._id,
      date: '2026-12-12',
      startTime: '09:30',
      endTime: '10:00',
      reason: 'Bilan respiratoire annuel',
      status: 'en_attente',
      createdBy: patientUser2._id
    },
    {
      patientId: patient1._id,
      doctorId: doctorCardio._id,
      date: '2026-12-14',
      startTime: '09:00',
      endTime: '09:30',
      reason: 'RDV passé non honoré (test badge Déjà passé)',
      status: 'en_attente',
      createdBy: patientUser1._id
    },
    {
      patientId: patient1._id,
      doctorId: doctorCardio._id,
      date: getFutureDateString(3),
      startTime: '10:30',
      endTime: '11:00',
      reason: 'Suivi cardiologique à venir (à confirmer)',
      status: 'en_attente',
      createdBy: patientUser1._id
    },
    {
      patientId: patient2._id,
      doctorId: doctorPedia._id,
      date: getFutureDateString(4),
      startTime: '15:00',
      endTime: '15:30',
      reason: 'Contrôle pédiatrique à venir (à confirmer)',
      status: 'en_attente',
      createdBy: patientUser2._id
    }
  ];

  const rdvs = [];
  for (const r of rdvSpecs) {
    let doc = await RendezVous.findOne({
      doctorId: r.doctorId,
      date: r.date,
      startTime: r.startTime
    });
    if (!doc) {
      doc = await RendezVous.create({
        ...r,
        statusHistory: [{ status: r.status, changedBy: r.createdBy, note: 'Seed démo' }]
      });
    }
    rdvs.push(doc);
  }

  // 6. Consultations
  let consult1 = await Consultation.findOne({ rendezVousId: rdvs[0]._id });
  if (!consult1) {
    consult1 = await Consultation.create({
      rendezVousId: rdvs[0]._id,
      patientId: patient1._id,
      doctorId: doctorCardio._id,
      consultationDate: new Date('2026-12-07T10:00:00Z'),
      motif: 'Contrôle tension artérielle',
      symptoms: 'Légers maux de tête occasionnels en fin de journée',
      diagnosis: 'Hypertension artérielle stade 1 bien contrôlée',
      clinicalReport: 'Examen cardiovasculaire normal. Poursuite du traitement antihypertenseur.',
      vitalSigns: { bloodPressure: '135/85', heartRate: 76, temperature: 36.8, weight: 78, height: 176 },
      recommendations: 'Régime hyposodé, activité physique régulière.',
      createdBy: doctorCardio._id
    });
  }

  let consult2 = await Consultation.findOne({ rendezVousId: rdvs[1]._id });
  if (!consult2) {
    consult2 = await Consultation.create({
      rendezVousId: rdvs[1]._id,
      patientId: patient2._id,
      doctorId: doctorPedia._id,
      consultationDate: new Date('2026-12-08T14:00:00Z'),
      motif: 'Suivi asthme saisonnier',
      symptoms: 'Toux sèche nocturne et légère gêne respiratoire',
      diagnosis: 'Asthme saisonnier léger en poussée modérée',
      clinicalReport: 'Sibilants discrets. Saturation normale. Prescription de bronchodilatateur.',
      vitalSigns: { bloodPressure: '118/75', heartRate: 72, temperature: 37.0, weight: 61, height: 165 },
      recommendations: 'Éviter les allergènes connus, contrôle dans 1 mois.',
      createdBy: doctorPedia._id
    });
  }

  // 7. Ordonnances
  let ord1 = await Ordonnance.findOne({ consultationId: consult1._id });
  if (!ord1) {
    ord1 = await Ordonnance.create({
      consultationId: consult1._id,
      patientId: patient1._id,
      doctorId: doctorCardio._id,
      status: 'emise',
      items: [
        {
          medicamentId: meds.AMLO005._id,
          medicationName: 'Amlodipine 5mg',
          dosage: '1 comprimé le matin',
          frequency: '1x/jour',
          duration: '30 jours',
          quantity: 2,
          instructions: 'À prendre au petit-déjeuner'
        },
        {
          medicamentId: meds.DOL1000._id,
          medicationName: 'Doliprane 1000mg',
          dosage: '1 comprimé si céphalées',
          frequency: 'Max 3x/jour',
          duration: '7 jours',
          quantity: 1,
          instructions: 'Espacer les prises de 6h minimum'
        }
      ],
      notes: 'Contrôle tensionnel dans 1 mois.',
      statusHistory: [{ status: 'emise', changedBy: doctorCardio._id, note: 'Ordonnance émise' }],
      createdBy: doctorCardio._id
    });
  }

  let ord2 = await Ordonnance.findOne({ consultationId: consult2._id });
  if (!ord2) {
    ord2 = await Ordonnance.create({
      consultationId: consult2._id,
      patientId: patient2._id,
      doctorId: doctorPedia._id,
      status: 'validee',
      validatedBy: pharmacist._id,
      validatedAt: new Date(),
      items: [
        {
          medicamentId: meds.VENT100._id,
          medicationName: 'Ventoline 100µg',
          dosage: '1 à 2 bouffées en cas de crise',
          frequency: 'Au besoin',
          duration: '30 jours',
          quantity: 1,
          instructions: 'Bien agiter avant utilisation'
        }
      ],
      notes: 'Garder l inhalateur sur soi.',
      statusHistory: [
        { status: 'emise', changedBy: doctorPedia._id, note: 'Ordonnance émise' },
        { status: 'validee', changedBy: pharmacist._id, note: 'Validée par la pharmacie' }
      ],
      createdBy: doctorPedia._id
    });
  }

  return {
    users: [admin, doctorCardio, doctorPedia, nurse, pharmacist, patientUser1, patientUser2],
    patients: [patient1, patient2],
    medicaments: Object.values(meds),
    rendezVous: rdvs,
    consultations: [consult1, consult2],
    ordonnances: [ord1, ord2],
    password: DEMO_PASSWORD
  };
}

async function runCli() {
  await mongoose.connect(env.mongoUri);
  const res = await seedDemoData();
  console.log('MediTrack demo seed completed:', {
    users: res.users.map((u) => `${u.role}:${u.email}`),
    patients: res.patients.length,
    medicaments: res.medicaments.length,
    rendezVous: res.rendezVous.length,
    consultations: res.consultations.length,
    ordonnances: res.ordonnances.length
  });
  await mongoose.disconnect();
}

if (require.main === module) {
  runCli().catch((err) => {
    console.error('Demo seed error:', err);
    process.exit(1);
  });
}

module.exports = {
  seedDemoData,
  DEMO_PASSWORD
};
