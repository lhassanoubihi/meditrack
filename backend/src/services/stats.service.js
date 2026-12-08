const mongoose = require('mongoose');
const { RendezVous, DATE_REGEX } = require('../models/RendezVous.model');
const { Patient } = require('../models/Patient.model');
const { Consultation } = require('../models/Consultation.model');
const { Ordonnance } = require('../models/Ordonnance.model');
const { Medicament } = require('../models/Medicament.model');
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

module.exports = {
  formatDateYYYYMMDD,
  getMonthRange,
  getDoctorDashboardStats
};
