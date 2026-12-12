const mongoose = require('mongoose');
const { RendezVous, DATE_REGEX } = require('../models/RendezVous.model');
const { Patient } = require('../models/Patient.model');
const { Consultation } = require('../models/Consultation.model');
const { Ordonnance } = require('../models/Ordonnance.model');
const { Medicament } = require('../models/Medicament.model');
const { User } = require('../models/User.model');
const { AppError } = require('../middlewares/errorHandler.middleware');

function formatDateYYYYMMDD(date = new Date()) {
  const ref = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const yyyy = ref.getUTCFullYear();
  const mm = String(ref.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(ref.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getMonthRange(dateStr) {
  const [yearStr, monthStr] = String(dateStr).split('-');
  const year = Number.parseInt(yearStr, 10);
  const monthIndex = Number.parseInt(monthStr, 10) - 1;
  const startOfMonth = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0, 0));
  const endOfMonth = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0, 0));
  return {
    startOfMonth,
    endOfMonth,
    monthLabel: `${yearStr}-${monthStr}`
  };
}

function canQueryModel(Model, methodName) {
  if (!Model || typeof Model[methodName] !== 'function') {
    return false;
  }
  return mongoose.connection.readyState === 1 || Boolean(Model[methodName]._isMockFunction);
}

function toObjectIdIfValid(id) {
  if (!id) return null;
  if (mongoose.Types.ObjectId.isValid(String(id))) {
    return new mongoose.Types.ObjectId(String(id));
  }
  return id;
}

function sanitizeDoc(doc) {
  if (!doc) return null;
  const plain = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  delete plain.__v;
  return plain;
}

async function safeCount(Model, filter) {
  if (!canQueryModel(Model, 'countDocuments')) {
    return 0;
  }
  const value = await Model.countDocuments(filter);
  return Number(value) || 0;
}

async function safeDistinct(Model, field, filter) {
  if (!canQueryModel(Model, 'distinct')) {
    return [];
  }
  const values = await Model.distinct(field, filter);
  return Array.isArray(values) ? values : [];
}

async function getTodayRdvBreakdown(dateStr, doctorId) {
  if (!canQueryModel(RendezVous, 'aggregate')) {
    return {
      rdvToday: 0,
      rdvConfirmedToday: 0,
      rdvPendingToday: 0,
      rdvCompletedToday: 0
    };
  }

  const matchStage = { date: dateStr };
  if (doctorId) {
    matchStage.doctorId = toObjectIdIfValid(doctorId);
  }

  const rows = await RendezVous.aggregate([
    { $match: matchStage },
    { $group: { _id: '$status', count: { $sum: 1 } } }
  ]);

  const counts = {};
  for (const row of rows || []) {
    if (row && row._id) {
      counts[row._id] = Number(row.count) || 0;
    }
  }

  const rdvConfirmedToday = counts.confirme || 0;
  const rdvPendingToday = counts.en_attente || 0;
  const rdvCompletedToday = counts.termine || 0;
  const rdvToday = rdvConfirmedToday + rdvPendingToday + rdvCompletedToday;

  return {
    rdvToday,
    rdvConfirmedToday,
    rdvPendingToday,
    rdvCompletedToday
  };
}

async function fetchTodayRendezVousList(dateStr, doctorId) {
  if (!canQueryModel(RendezVous, 'find')) {
    return [];
  }

  const filter = {
    date: dateStr,
    status: { $in: ['en_attente', 'confirme', 'termine'] }
  };
  if (doctorId) {
    filter.doctorId = doctorId;
  }

  let query = RendezVous.find(filter);
  if (query && typeof query.populate === 'function') {
    query = query
      .populate('patientId', 'firstName lastName cin phone')
      .populate('doctorId', 'firstName lastName specialite');
  }
  if (query && typeof query.sort === 'function') {
    query = query.sort({ startTime: 1 });
  }
  if (query && typeof query.limit === 'function') {
    query = query.limit(8);
  }

  const docs = await query;
  return (docs || []).map(sanitizeDoc);
}

async function fetchRecentConsultationsList(doctorId) {
  if (!canQueryModel(Consultation, 'find')) {
    return [];
  }

  const filter = {};
  if (doctorId) {
    filter.doctorId = doctorId;
  }

  let query = Consultation.find(filter);
  if (query && typeof query.populate === 'function') {
    query = query
      .populate('patientId', 'firstName lastName cin')
      .populate('doctorId', 'firstName lastName specialite');
  }
  if (query && typeof query.sort === 'function') {
    query = query.sort({ consultationDate: -1, createdAt: -1 });
  }
  if (query && typeof query.limit === 'function') {
    query = query.limit(5);
  }

  const docs = await query;
  return (docs || []).map(sanitizeDoc);
}

async function getDoctorDashboardStats(query = {}, actor) {
  if (!actor || !['medecin', 'admin'].includes(actor.role)) {
    throw new AppError('Accès réservé aux médecins et administrateurs', 403);
  }

  let referenceDate = formatDateYYYYMMDD(new Date());
  if (query.date !== undefined && query.date !== null && query.date !== '') {
    const rawDate = String(query.date).trim();
    if (!DATE_REGEX.test(rawDate)) {
      throw new AppError('Format de date invalide (attendu : YYYY-MM-DD)', 400);
    }
    referenceDate = rawDate;
  }

  let scopedDoctorId = null;
  if (actor.role === 'medecin') {
    scopedDoctorId = String(actor.id);
  } else if (query.doctorId !== undefined && query.doctorId !== null && query.doctorId !== '') {
    const rawDoctorId = String(query.doctorId).trim();
    if (!mongoose.Types.ObjectId.isValid(rawDoctorId)) {
      throw new AppError('Identifiant médecin (doctorId) invalide', 400);
    }
    scopedDoctorId = rawDoctorId;
  }

  const { startOfMonth, endOfMonth, monthLabel } = getMonthRange(referenceDate);
  const doctorFilter = scopedDoctorId ? { doctorId: scopedDoctorId } : {};

  const [
    todayBreakdown,
    rdvPending,
    totalActivePatients,
    consultPatientIds,
    rdvPatientIds,
    consultationsThisMonth,
    consultationsTotal,
    ordonnancesThisMonth,
    ordonnancesEmises,
    lowStockCount,
    todayRendezVous,
    recentConsultations
  ] = await Promise.all([
    getTodayRdvBreakdown(referenceDate, scopedDoctorId),
    safeCount(RendezVous, { ...doctorFilter, status: 'en_attente' }),
    safeCount(Patient, { isArchived: { $ne: true } }),
    scopedDoctorId
      ? safeDistinct(Consultation, 'patientId', { doctorId: scopedDoctorId })
      : Promise.resolve([]),
    scopedDoctorId
      ? safeDistinct(RendezVous, 'patientId', { doctorId: scopedDoctorId })
      : Promise.resolve([]),
    safeCount(Consultation, {
      ...doctorFilter,
      consultationDate: { $gte: startOfMonth, $lt: endOfMonth }
    }),
    safeCount(Consultation, doctorFilter),
    safeCount(Ordonnance, {
      ...doctorFilter,
      issuedAt: { $gte: startOfMonth, $lt: endOfMonth }
    }),
    safeCount(Ordonnance, { ...doctorFilter, status: 'emise' }),
    safeCount(Medicament, {
      isActive: { $ne: false },
      $expr: { $lte: ['$quantity', '$minThreshold'] }
    }),
    fetchTodayRendezVousList(referenceDate, scopedDoctorId),
    fetchRecentConsultationsList(scopedDoctorId)
  ]);

  let totalPatients = totalActivePatients;
  if (scopedDoctorId) {
    const distinctIds = new Set(
      [...consultPatientIds, ...rdvPatientIds].filter(Boolean).map((id) => String(id))
    );
    totalPatients = distinctIds.size;
  }

  return {
    scope: scopedDoctorId ? 'doctor' : 'global',
    doctorId: scopedDoctorId,
    referenceDate,
    month: monthLabel,
    kpis: {
      rdvToday: todayBreakdown.rdvToday,
      rdvConfirmedToday: todayBreakdown.rdvConfirmedToday,
      rdvPendingToday: todayBreakdown.rdvPendingToday,
      rdvCompletedToday: todayBreakdown.rdvCompletedToday,
      rdvPending,
      totalPatients,
      totalActivePatients,
      consultationsThisMonth,
      consultationsTotal,
      ordonnancesThisMonth,
      ordonnancesEmises,
      lowStockCount
    },
    todayRendezVous,
    recentConsultations
  };
}

const DEFAULT_SPECIALTY_LABEL = 'Médecine générale';

function buildSpecialtyLookupStages() {
  return [
    {
      $lookup: {
        from: 'users',
        localField: 'doctorId',
        foreignField: '_id',
        as: 'doctor'
      }
    },
    {
      $unwind: {
        path: '$doctor',
        preserveNullAndEmptyArrays: true
      }
    },
    {
      $addFields: {
        specialty: {
          $cond: [
            {
              $and: [
                { $ne: ['$doctor.specialite', null] },
                { $ne: ['$doctor.specialite', ''] }
              ]
            },
            '$doctor.specialite',
            DEFAULT_SPECIALTY_LABEL
          ]
        }
      }
    }
  ];
}

async function safeAggregate(Model, pipeline) {
  if (!canQueryModel(Model, 'aggregate')) {
    return [];
  }
  const rows = await Model.aggregate(pipeline);
  return Array.isArray(rows) ? rows : [];
}

async function getSpecialtyStats(query = {}, actor) {
  if (!actor || !['admin', 'medecin'].includes(actor.role)) {
    throw new AppError('Accès réservé aux administrateurs et médecins', 403);
  }

  let from = null;
  let to = null;

  if (query.from !== undefined && query.from !== null && String(query.from).trim() !== '') {
    const rawFrom = String(query.from).trim();
    if (!DATE_REGEX.test(rawFrom)) {
      throw new AppError('Paramètre "from" invalide (attendu : YYYY-MM-DD)', 400);
    }
    from = rawFrom;
  }

  if (query.to !== undefined && query.to !== null && String(query.to).trim() !== '') {
    const rawTo = String(query.to).trim();
    if (!DATE_REGEX.test(rawTo)) {
      throw new AppError('Paramètre "to" invalide (attendu : YYYY-MM-DD)', 400);
    }
    to = rawTo;
  }

  if (from && to && from > to) {
    throw new AppError('La date de début ("from") doit être antérieure ou égale à la date de fin ("to")', 400);
  }

  const rdvMatch = {};
  if (from || to) {
    rdvMatch.date = {};
    if (from) rdvMatch.date.$gte = from;
    if (to) rdvMatch.date.$lte = to;
  }

  const consultMatch = {};
  if (from || to) {
    consultMatch.consultationDate = {};
    if (from) consultMatch.consultationDate.$gte = new Date(`${from}T00:00:00.000Z`);
    if (to) consultMatch.consultationDate.$lte = new Date(`${to}T23:59:59.999Z`);
  }

  const rdvBySpecialtyPipeline = [
    ...(Object.keys(rdvMatch).length > 0 ? [{ $match: rdvMatch }] : []),
    ...buildSpecialtyLookupStages(),
    {
      $group: {
        _id: '$specialty',
        rendezVousCount: { $sum: 1 },
        confirmedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'confirme'] }, 1, 0] }
        },
        completedCount: {
          $sum: { $cond: [{ $eq: ['$status', 'termine'] }, 1, 0] }
        },
        cancelledCount: {
          $sum: { $cond: [{ $in: ['$status', ['annule', 'refuse']] }, 1, 0] }
        }
      }
    },
    { $sort: { rendezVousCount: -1, _id: 1 } }
  ];

  const consultBySpecialtyPipeline = [
    ...(Object.keys(consultMatch).length > 0 ? [{ $match: consultMatch }] : []),
    ...buildSpecialtyLookupStages(),
    {
      $group: {
        _id: '$specialty',
        consultationsCount: { $sum: 1 }
      }
    },
    { $sort: { consultationsCount: -1, _id: 1 } }
  ];

  const doctorsBySpecialtyPipeline = [
    { $match: { role: 'medecin', isActive: { $ne: false } } },
    {
      $addFields: {
        specialty: {
          $cond: [
            {
              $and: [
                { $ne: ['$specialite', null] },
                { $ne: ['$specialite', ''] }
              ]
            },
            '$specialite',
            DEFAULT_SPECIALTY_LABEL
          ]
        }
      }
    },
    {
      $group: {
        _id: '$specialty',
        doctorsCount: { $sum: 1 }
      }
    },
    { $sort: { doctorsCount: -1, _id: 1 } }
  ];

  const rdvMonthlyPipeline = [
    ...(Object.keys(rdvMatch).length > 0 ? [{ $match: rdvMatch }] : []),
    {
      $group: {
        _id: { $substrBytes: ['$date', 0, 7] },
        rendezVousCount: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ];

  const consultMonthlyPipeline = [
    ...(Object.keys(consultMatch).length > 0 ? [{ $match: consultMatch }] : []),
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m',
            date: '$consultationDate'
          }
        },
        consultationsCount: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ];

  const rdvStatusPipeline = [
    ...(Object.keys(rdvMatch).length > 0 ? [{ $match: rdvMatch }] : []),
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 }
      }
    },
    { $sort: { count: -1, _id: 1 } }
  ];

  const [
    rdvBySpecialtyRows,
    consultBySpecialtyRows,
    doctorsBySpecialtyRows,
    rdvMonthlyRows,
    consultMonthlyRows,
    rdvStatusRows
  ] = await Promise.all([
    safeAggregate(RendezVous, rdvBySpecialtyPipeline),
    safeAggregate(Consultation, consultBySpecialtyPipeline),
    safeAggregate(User, doctorsBySpecialtyPipeline),
    safeAggregate(RendezVous, rdvMonthlyPipeline),
    safeAggregate(Consultation, consultMonthlyPipeline),
    safeAggregate(RendezVous, rdvStatusPipeline)
  ]);

  const specialtyMap = new Map();
  const ensureSpecialty = (rawName) => {
    const name = rawName && String(rawName).trim() ? String(rawName).trim() : DEFAULT_SPECIALTY_LABEL;
    if (!specialtyMap.has(name)) {
      specialtyMap.set(name, {
        specialty: name,
        rendezVousCount: 0,
        consultationsCount: 0,
        confirmedCount: 0,
        completedCount: 0,
        cancelledCount: 0,
        doctorsCount: 0
      });
    }
    return specialtyMap.get(name);
  };

  for (const row of rdvBySpecialtyRows) {
    const entry = ensureSpecialty(row._id);
    entry.rendezVousCount += Number(row.rendezVousCount) || 0;
    entry.confirmedCount += Number(row.confirmedCount) || 0;
    entry.completedCount += Number(row.completedCount) || 0;
    entry.cancelledCount += Number(row.cancelledCount) || 0;
  }

  for (const row of consultBySpecialtyRows) {
    const entry = ensureSpecialty(row._id);
    entry.consultationsCount += Number(row.consultationsCount) || 0;
  }

  for (const row of doctorsBySpecialtyRows) {
    const entry = ensureSpecialty(row._id);
    entry.doctorsCount += Number(row.doctorsCount) || 0;
  }

  const bySpecialty = Array.from(specialtyMap.values()).sort((a, b) => {
    const totalA = a.rendezVousCount + a.consultationsCount;
    const totalB = b.rendezVousCount + b.consultationsCount;
    if (totalB !== totalA) return totalB - totalA;
    return a.specialty.localeCompare(b.specialty, 'fr');
  });

  const monthMap = new Map();
  const ensureMonth = (month) => {
    if (!monthMap.has(month)) {
      monthMap.set(month, {
        month,
        rendezVousCount: 0,
        consultationsCount: 0
      });
    }
    return monthMap.get(month);
  };

  for (const row of rdvMonthlyRows) {
    if (row && row._id) {
      ensureMonth(String(row._id)).rendezVousCount += Number(row.rendezVousCount) || 0;
    }
  }
  for (const row of consultMonthlyRows) {
    if (row && row._id) {
      ensureMonth(String(row._id)).consultationsCount += Number(row.consultationsCount) || 0;
    }
  }

  const monthlyTrend = Array.from(monthMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  const rdvStatusDistribution = (rdvStatusRows || [])
    .filter((row) => row && row._id)
    .map((row) => ({
      status: String(row._id),
      count: Number(row.count) || 0
    }));

  const totals = {
    totalRendezVous: bySpecialty.reduce((sum, s) => sum + s.rendezVousCount, 0),
    totalConsultations: bySpecialty.reduce((sum, s) => sum + s.consultationsCount, 0),
    totalDoctors: bySpecialty.reduce((sum, s) => sum + s.doctorsCount, 0),
    specialtiesCount: bySpecialty.length
  };

  return {
    period: { from, to },
    totals,
    bySpecialty,
    monthlyTrend,
    rdvStatusDistribution
  };
}

module.exports = {
  formatDateYYYYMMDD,
  getMonthRange,
  getDoctorDashboardStats,
  getSpecialtyStats
};
