const mongoose = require('mongoose');
const { AppError } = require('../middlewares/errorHandler.middleware');
const { User } = require('../models/User.model');
const { Patient } = require('../models/Patient.model');
const emailService = require('./email.service');
const {
  RendezVous,
  RDV_STATUSES,
  ACTIVE_RDV_STATUSES,
  DATE_REGEX,
  TIME_REGEX,
  UNIQUE_ACTIVE_SLOT_INDEX_NAME
} = require('../models/RendezVous.model');

const DEFAULT_SLOT_DURATION = 30;

// Verrou en mémoire par créneau (doctorId:date:startTime) en complément
// de l'index unique partiel MongoDB pour prévenir les accès concurrents.
const inFlightSlotLocks = new Set();

function buildSlotLockKey(doctorId, date, startTime) {
  return `${String(doctorId)}:${String(date).trim()}:${String(startTime).trim()}`;
}

function createSlotConflictError({ doctorId, date, startTime }) {
  return new AppError(
    `Ce créneau (${startTime} le ${date}) est déjà réservé pour ce médecin. Veuillez choisir un autre horaire.`,
    409,
    {
      code: 'SLOT_ALREADY_BOOKED',
      doctorId: String(doctorId),
      date,
      startTime
    }
  );
}

function isDuplicateSlotMongoError(err) {
  if (!err || err.code !== 11000) {
    return false;
  }
  const msg = String(err.message || '');
  const keyPattern = err.keyPattern || err.keyValue || {};
  const hasSlotFields =
    Object.prototype.hasOwnProperty.call(keyPattern, 'doctorId') &&
    Object.prototype.hasOwnProperty.call(keyPattern, 'date') &&
    Object.prototype.hasOwnProperty.call(keyPattern, 'startTime');
  return hasSlotFields || msg.includes(UNIQUE_ACTIVE_SLOT_INDEX_NAME);
}

// Horaires cliniques par défaut si le médecin n'a pas encore configuré ses disponibilités.
const DEFAULT_WEEKLY_WINDOWS = Object.freeze({
  0: [], // Dimanche fermé par défaut
  1: [
    { startTime: '09:00', endTime: '12:30', slotDurationMinutes: DEFAULT_SLOT_DURATION },
    { startTime: '14:00', endTime: '17:30', slotDurationMinutes: DEFAULT_SLOT_DURATION }
  ],
  2: [
    { startTime: '09:00', endTime: '12:30', slotDurationMinutes: DEFAULT_SLOT_DURATION },
    { startTime: '14:00', endTime: '17:30', slotDurationMinutes: DEFAULT_SLOT_DURATION }
  ],
  3: [
    { startTime: '09:00', endTime: '12:30', slotDurationMinutes: DEFAULT_SLOT_DURATION },
    { startTime: '14:00', endTime: '17:30', slotDurationMinutes: DEFAULT_SLOT_DURATION }
  ],
  4: [
    { startTime: '09:00', endTime: '12:30', slotDurationMinutes: DEFAULT_SLOT_DURATION },
    { startTime: '14:00', endTime: '17:30', slotDurationMinutes: DEFAULT_SLOT_DURATION }
  ],
  5: [
    { startTime: '09:00', endTime: '12:30', slotDurationMinutes: DEFAULT_SLOT_DURATION },
    { startTime: '14:00', endTime: '17:30', slotDurationMinutes: DEFAULT_SLOT_DURATION }
  ],
  6: [{ startTime: '09:00', endTime: '13:00', slotDurationMinutes: DEFAULT_SLOT_DURATION }]
});

const DAY_NAME_TO_NUMBER = Object.freeze({
  dimanche: 0,
  sunday: 0,
  lundi: 1,
  monday: 1,
  mardi: 2,
  tuesday: 2,
  mercredi: 3,
  wednesday: 3,
  jeudi: 4,
  thursday: 4,
  vendredi: 5,
  friday: 5,
  samedi: 6,
  saturday: 6
});

function timeToMinutes(hhmm) {
  const [hours, minutes] = String(hhmm).split(':').map(Number);
  return hours * 60 + minutes;
}

function minutesToTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== 'string' || !DATE_REGEX.test(dateStr.trim())) {
    return false;
  }
  const [year, month, day] = dateStr.trim().split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function getDayOfWeek(dateStr) {
  const [year, month, day] = dateStr.trim().split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentTimeMinutes() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function isPastRendezVous(rdv) {
  if (!rdv || !rdv.date) {
    return false;
  }
  const todayStr = getTodayDateString();
  const rdvDate = String(rdv.date).trim();
  if (rdvDate < todayStr) {
    return true;
  }
  if (rdvDate === todayStr && TIME_REGEX.test(String(rdv.startTime || ''))) {
    return timeToMinutes(rdv.startTime) <= getCurrentTimeMinutes();
  }
  return false;
}

function normalizeDayOfWeek(rawDay) {
  if (typeof rawDay === 'number' && Number.isInteger(rawDay) && rawDay >= 0 && rawDay <= 6) {
    return rawDay;
  }
  if (typeof rawDay === 'string') {
    const trimmed = rawDay.trim().toLowerCase();
    if (/^[0-6]$/.test(trimmed)) {
      return Number(trimmed);
    }
    if (Object.prototype.hasOwnProperty.call(DAY_NAME_TO_NUMBER, trimmed)) {
      return DAY_NAME_TO_NUMBER[trimmed];
    }
  }
  return null;
}

function generateSlotsFromWindows(windows) {
  const seen = new Set();
  const slots = [];

  for (const win of windows || []) {
    if (!win || !TIME_REGEX.test(String(win.startTime || '')) || !TIME_REGEX.test(String(win.endTime || ''))) {
      continue;
    }
    const duration = Number(win.slotDurationMinutes || win.slotDuration || win.duration || DEFAULT_SLOT_DURATION);
    if (!Number.isFinite(duration) || duration < 10 || duration > 180) {
      continue;
    }
    const startMin = timeToMinutes(win.startTime);
    const endMin = timeToMinutes(win.endTime);
    if (endMin <= startMin) {
      continue;
    }

    for (let current = startMin; current + duration <= endMin; current += duration) {
      const startTime = minutesToTime(current);
      const endTime = minutesToTime(current + duration);
      if (!seen.has(startTime)) {
        seen.add(startTime);
        slots.push({ startTime, endTime, durationMinutes: duration });
      }
    }
  }

  slots.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  return slots;
}

async function resolveDoctorScheduleWindows(doctorId, dayOfWeek) {
  // Résolution dynamique du modèle Disponibilite s'il est enregistré dans Mongoose
  const DisponibiliteModel = mongoose.models.Disponibilite;
  const canQueryDisponibilite =
    DisponibiliteModel &&
    typeof DisponibiliteModel.find === 'function' &&
    (mongoose.connection.readyState === 1 || Boolean(DisponibiliteModel.find._isMockFunction));

  if (canQueryDisponibilite) {
    const doctorAvailabilities = await DisponibiliteModel.find({
      doctorId,
      isActive: { $ne: false }
    });

    if (Array.isArray(doctorAvailabilities) && doctorAvailabilities.length > 0) {
      const matchingWindows = [];
      for (const doc of doctorAvailabilities) {
        const plain = typeof doc.toObject === 'function' ? doc.toObject() : doc;
        const singleDay = normalizeDayOfWeek(plain.dayOfWeek ?? plain.day);
        const daysList = Array.isArray(plain.days)
          ? plain.days.map(normalizeDayOfWeek).filter((d) => d !== null)
          : [];
        const matches = singleDay === dayOfWeek || daysList.includes(dayOfWeek);
        if (matches) {
          matchingWindows.push({
            startTime: plain.startTime,
            endTime: plain.endTime,
            slotDurationMinutes: plain.slotDurationMinutes || plain.slotDuration || DEFAULT_SLOT_DURATION
          });
        }
      }
      return { source: 'disponibilite', windows: matchingWindows };
    }
  }

  return {
    source: 'default',
    windows: DEFAULT_WEEKLY_WINDOWS[dayOfWeek] || []
  };
}

function sanitizeDoctor(doc) {
  if (!doc) return null;
  const plain = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  return {
    _id: plain._id,
    firstName: plain.firstName,
    lastName: plain.lastName,
    specialite: plain.specialite || 'Médecine générale',
    email: plain.email
  };
}

async function listDoctors() {
  const query = User.find({ role: 'medecin', isActive: { $ne: false } });
  let docs;
  if (query && typeof query.sort === 'function') {
    docs = await query.sort({ lastName: 1, firstName: 1 });
  } else {
    docs = await query;
  }
  return (docs || []).map(sanitizeDoctor);
}

/**
 * Calcule les créneaux disponibles d'un médecin pour une date donnée (YYYY-MM-DD).
 * Exclut les dates passées, les créneaux déjà écoulés du jour même et les créneaux réservés.
 * @param {object} params
 * @param {string} params.doctorId - Identifiant ObjectId du médecin.
 * @param {string} params.date - Date cible au format YYYY-MM-DD.
 * @returns {Promise<object>} Créneaux calculés et métadonnées du médecin.
 */
async function getAvailableSlots({ doctorId, date }) {
  if (!doctorId || !mongoose.Types.ObjectId.isValid(String(doctorId))) {
    throw new AppError('Identifiant médecin invalide', 400);
  }
  if (!isValidCalendarDate(date)) {
    throw new AppError('Date invalide : format attendu YYYY-MM-DD', 400);
  }

  const normalizedDate = date.trim();
  const doctor = await User.findById(doctorId);
  if (!doctor || doctor.role !== 'medecin' || doctor.isActive === false) {
    throw new AppError('Médecin introuvable ou inactif', 404);
  }

  const dayOfWeek = getDayOfWeek(normalizedDate);
  const todayStr = getTodayDateString();
  const isPastDate = normalizedDate < todayStr;
  const isToday = normalizedDate === todayStr;
  const nowMinutes = getCurrentTimeMinutes();
  const { source, windows } = await resolveDoctorScheduleWindows(doctor._id, dayOfWeek);
  const candidateSlots = generateSlotsFromWindows(windows);

  const existingBookings = await RendezVous.find({
    doctorId: doctor._id,
    date: normalizedDate,
    status: { $in: ACTIVE_RDV_STATUSES }
  });

  const bookedStartTimes = new Set(
    (existingBookings || []).map((booking) => booking.startTime)
  );

  const slots = candidateSlots.map((slot) => ({
    startTime: slot.startTime,
    endTime: slot.endTime,
    durationMinutes: slot.durationMinutes,
    available:
      !isPastDate &&
      !(isToday && timeToMinutes(slot.startTime) <= nowMinutes) &&
      !bookedStartTimes.has(slot.startTime)
  }));

  return {
    doctor: sanitizeDoctor(doctor),
    date: normalizedDate,
    dayOfWeek,
    isPastDate,
    scheduleSource: source,
    slots,
    availableSlots: slots.filter((s) => s.available).map((s) => s.startTime)
  };
}

async function resolvePatientForBooking(payload, actor) {
  if (actor.role === 'patient') {
    const query = {
      isArchived: { $ne: true },
      $or: [{ userId: actor.id }]
    };
    if (actor.email) {
      query.$or.push({ 'contact.email': String(actor.email).trim().toLowerCase() });
    }
    const patient = await Patient.findOne(query);
    if (!patient) {
      throw new AppError(
        'Aucun dossier patient actif associé à votre compte. Contactez le secrétariat médical.',
        404
      );
    }
    return patient;
  }

  const patientId = payload?.patientId;
  if (!patientId || !mongoose.Types.ObjectId.isValid(String(patientId))) {
    throw new AppError('Identifiant patient (patientId) obligatoire et valide', 400);
  }

  const patient = await Patient.findById(patientId);
  if (!patient || patient.isArchived) {
    throw new AppError('Dossier patient introuvable ou archivé', 404);
  }
  return patient;
}

/**
 * Crée un rendez-vous après validation temps réel, vérification des disponibilités
 * et verrouillage contre les réservations concurrentes.
 * @param {object} payload - Données de réservation (`doctorId`, `date`, `startTime`, `reason`, `patientId`).
 * @param {object} actor - Utilisateur authentifié effectuant la demande.
 * @returns {Promise<object>} Rendez-vous créé enrichi des informations médecin/patient.
 */
async function createRendezVous(payload, actor) {
  const details = [];
  const doctorId = payload?.doctorId;
  const date = typeof payload?.date === 'string' ? payload.date.trim() : '';
  const startTime = typeof payload?.startTime === 'string' ? payload.startTime.trim() : '';
  const reason = typeof payload?.reason === 'string' ? payload.reason.trim() : '';

  if (!doctorId || !mongoose.Types.ObjectId.isValid(String(doctorId))) {
    details.push('Médecin (doctorId) obligatoire et valide');
  }
  if (!isValidCalendarDate(date)) {
    details.push('Date obligatoire au format YYYY-MM-DD');
  } else if (date < getTodayDateString()) {
    details.push('Impossible de réserver un rendez-vous sur une date passée');
  } else if (
    date === getTodayDateString() &&
    TIME_REGEX.test(startTime) &&
    timeToMinutes(startTime) <= getCurrentTimeMinutes()
  ) {
    details.push('Impossible de réserver un créneau horaire déjà passé pour aujourd\'hui');
  }
  if (!TIME_REGEX.test(startTime)) {
    details.push('Créneau horaire (startTime) obligatoire au format HH:mm');
  }
  if (reason.length > 500) {
    details.push('Le motif ne peut pas dépasser 500 caractères');
  }

  if (details.length > 0) {
    throw new AppError('Données de réservation invalides', 400, details);
  }

  const slotsInfo = await getAvailableSlots({ doctorId, date });
  const matchingSlot = slotsInfo.slots.find((slot) => slot.startTime === startTime);

  if (!matchingSlot) {
    throw new AppError(
      `Le créneau ${startTime} ne correspond pas aux horaires disponibles de ce médecin pour le ${date}`,
      400
    );
  }

  if (!matchingSlot.available) {
    throw createSlotConflictError({ doctorId: slotsInfo.doctor._id, date, startTime });
  }

  const slotLockKey = buildSlotLockKey(slotsInfo.doctor._id, date, startTime);
  if (inFlightSlotLocks.has(slotLockKey)) {
    throw createSlotConflictError({ doctorId: slotsInfo.doctor._id, date, startTime });
  }

  inFlightSlotLocks.add(slotLockKey);
  try {
    const patient = await resolvePatientForBooking(payload, actor);

    // Double vérification avant insertion
    const conflict = await RendezVous.findOne({
      doctorId: slotsInfo.doctor._id,
      date,
      startTime,
      status: { $in: ACTIVE_RDV_STATUSES }
    });
    if (conflict) {
      throw createSlotConflictError({ doctorId: slotsInfo.doctor._id, date, startTime });
    }

    let created;
    try {
      created = await RendezVous.create({
        patientId: patient._id,
        doctorId: slotsInfo.doctor._id,
        date,
        startTime: matchingSlot.startTime,
        endTime: matchingSlot.endTime,
        durationMinutes: matchingSlot.durationMinutes,
        reason,
        status: 'en_attente',
        statusHistory: [
          {
            status: 'en_attente',
            changedAt: new Date(),
            changedBy: actor.id,
            note: 'Demande de rendez-vous créée'
          }
        ],
        createdBy: actor.id
      });
    } catch (err) {
      if (isDuplicateSlotMongoError(err)) {
        throw createSlotConflictError({ doctorId: slotsInfo.doctor._id, date, startTime });
      }
      throw err;
    }

    const plain = typeof created.toJSON === 'function' ? created.toJSON() : created;
    return {
      ...plain,
      doctor: slotsInfo.doctor,
      patient: {
        _id: patient._id,
        firstName: patient.firstName,
        lastName: patient.lastName
      }
    };
  } finally {
    inFlightSlotLocks.delete(slotLockKey);
  }
}

async function listRendezVous(query, actor) {
  const filter = {};
  const page = Math.max(1, Number.parseInt(query?.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query?.limit, 10) || 20));
  const skip = (page - 1) * limit;

  if (actor.role === 'patient') {
    const patientQuery = {
      isArchived: { $ne: true },
      $or: [{ userId: actor.id }]
    };
    if (actor.email) {
      patientQuery.$or.push({ 'contact.email': String(actor.email).trim().toLowerCase() });
    }
    const patient = await Patient.findOne(patientQuery);
    if (!patient) {
      return {
        rendezVous: [],
        pagination: { total: 0, page, limit, totalPages: 1 }
      };
    }
    filter.patientId = patient._id;
  } else if (actor.role === 'medecin') {
    filter.doctorId = actor.id;
  } else {
    if (query?.doctorId) {
      if (!mongoose.Types.ObjectId.isValid(String(query.doctorId))) {
        throw new AppError('Filtre doctorId invalide', 400);
      }
      filter.doctorId = query.doctorId;
    }
    if (query?.patientId) {
      if (!mongoose.Types.ObjectId.isValid(String(query.patientId))) {
        throw new AppError('Filtre patientId invalide', 400);
      }
      filter.patientId = query.patientId;
    }
  }

  if (query?.status) {
    const normalizedStatus = String(query.status).trim().toLowerCase();
    if (!RDV_STATUSES.includes(normalizedStatus)) {
      throw new AppError(`Statut de filtre invalide : ${query.status}`, 400);
    }
    filter.status = normalizedStatus;
  }

  if (query?.date) {
    if (!isValidCalendarDate(query.date)) {
      throw new AppError('Filtre date invalide (attendu : YYYY-MM-DD)', 400);
    }
    filter.date = query.date.trim();
  } else if (query?.from || query?.to) {
    filter.date = {};
    if (query.from) {
      if (!isValidCalendarDate(query.from)) {
        throw new AppError('Filtre from invalide (attendu : YYYY-MM-DD)', 400);
      }
      filter.date.$gte = query.from.trim();
    }
    if (query.to) {
      if (!isValidCalendarDate(query.to)) {
        throw new AppError('Filtre to invalide (attendu : YYYY-MM-DD)', 400);
      }
      filter.date.$lte = query.to.trim();
    }
  }

  let findQuery = RendezVous.find(filter);
  if (findQuery && typeof findQuery.populate === 'function') {
    findQuery = findQuery
      .populate('doctorId', 'firstName lastName specialite email')
      .populate('patientId', 'firstName lastName cin contact');
  }
  if (findQuery && typeof findQuery.sort === 'function') {
    findQuery = findQuery.sort({ date: 1, startTime: 1 }).skip(skip).limit(limit);
  }

  const [items, total] = await Promise.all([
    findQuery,
    RendezVous.countDocuments(filter)
  ]);

  const formatted = (items || []).map((item) => (typeof item.toJSON === 'function' ? item.toJSON() : item));

  return {
    rendezVous: formatted,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
}

async function getRendezVousById(id, actor) {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError('Identifiant de rendez-vous invalide', 400);
  }

  let findQuery = RendezVous.findById(id);
  if (findQuery && typeof findQuery.populate === 'function') {
    findQuery = findQuery
      .populate('doctorId', 'firstName lastName specialite email')
      .populate('patientId', 'firstName lastName cin contact');
  }

  const rdv = await findQuery;
  if (!rdv) {
    throw new AppError('Rendez-vous introuvable', 404);
  }

  if (actor.role === 'medecin') {
    const docId = String(rdv.doctorId?._id || rdv.doctorId);
    if (docId !== String(actor.id)) {
      throw new AppError('Accès refusé à ce rendez-vous', 403);
    }
  } else if (actor.role === 'patient') {
    const patientQuery = {
      isArchived: { $ne: true },
      $or: [{ userId: actor.id }]
    };
    if (actor.email) {
      patientQuery.$or.push({ 'contact.email': String(actor.email).trim().toLowerCase() });
    }
    const patient = await Patient.findOne(patientQuery);
    const rdvPatientId = String(rdv.patientId?._id || rdv.patientId);
    if (!patient || String(patient._id) !== rdvPatientId) {
      throw new AppError('Accès refusé à ce rendez-vous', 403);
    }
  }

  return typeof rdv.toJSON === 'function' ? rdv.toJSON() : rdv;
}

const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
  en_attente: ['confirme', 'refuse', 'annule'],
  confirme: ['annule', 'termine'],
  refuse: [],
  annule: [],
  termine: []
});

async function updateRendezVousStatus(id, { status, note = '' } = {}, actor) {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError('Identifiant de rendez-vous invalide', 400);
  }

  const nextStatus = typeof status === 'string' ? status.trim().toLowerCase() : '';
  if (!RDV_STATUSES.includes(nextStatus) || nextStatus === 'en_attente') {
    throw new AppError(
      'Statut cible invalide (valeurs autorisées : confirme, refuse, annule, termine)',
      400
    );
  }

  const rdv = await RendezVous.findById(id);
  if (!rdv) {
    throw new AppError('Rendez-vous introuvable', 404);
  }

  if (actor.role === 'patient') {
    if (nextStatus !== 'annule') {
      throw new AppError('Un patient peut uniquement annuler son propre rendez-vous', 403);
    }
    const patientQuery = {
      isArchived: { $ne: true },
      $or: [{ userId: actor.id }]
    };
    if (actor.email) {
      patientQuery.$or.push({ 'contact.email': String(actor.email).trim().toLowerCase() });
    }
    const patient = await Patient.findOne(patientQuery);
    const rdvPatientId = String(rdv.patientId?._id || rdv.patientId);
    if (!patient || String(patient._id) !== rdvPatientId) {
      throw new AppError('Accès refusé à ce rendez-vous', 403);
    }
  } else if (actor.role === 'medecin') {
    const docId = String(rdv.doctorId?._id || rdv.doctorId);
    if (docId !== String(actor.id)) {
      throw new AppError('Vous ne pouvez modifier que le statut de vos propres rendez-vous', 403);
    }
  }

  const allowedTargets = ALLOWED_STATUS_TRANSITIONS[rdv.status] || [];
  if (!allowedTargets.includes(nextStatus)) {
    throw new AppError(
      `Transition de statut impossible de '${rdv.status}' vers '${nextStatus}'`,
      409
    );
  }

  if (nextStatus === 'confirme' && isPastRendezVous(rdv)) {
    throw new AppError('Impossible de confirmer un rendez-vous déjà passé', 400);
  }

  const cleanNote = typeof note === 'string' ? note.trim().slice(0, 300) : '';
  rdv.status = nextStatus;
  rdv.statusHistory = rdv.statusHistory || [];
  rdv.statusHistory.push({
    status: nextStatus,
    changedAt: new Date(),
    changedBy: actor.id,
    note: cleanNote
  });

  await rdv.save();

  // Envoi non bloquant de l'e-mail de confirmation lors de la validation du rendez-vous
  if (nextStatus === 'confirme') {
    await emailService.sendAppointmentConfirmationEmail(rdv).catch(() => null);
  }

  return typeof rdv.toJSON === 'function' ? rdv.toJSON() : rdv;
}

module.exports = {
  listDoctors,
  getAvailableSlots,
  createRendezVous,
  listRendezVous,
  getRendezVousById,
  updateRendezVousStatus,
  ALLOWED_STATUS_TRANSITIONS,
  generateSlotsFromWindows,
  isValidCalendarDate,
  timeToMinutes,
  minutesToTime,
  DEFAULT_WEEKLY_WINDOWS
};
