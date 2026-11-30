const mongoose = require('mongoose');
const { AppError } = require('../middlewares/errorHandler.middleware');
const {
  Disponibilite,
  DAYS_OF_WEEK,
  TIME_REGEX,
  timeToMinutes
} = require('../models/Disponibilite.model');

function sanitizeDisponibilite(doc) {
  if (!doc) return null;
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  delete obj.__v;
  return obj;
}

function validateDisponibilitePayload(payload = {}, { isUpdate = false } = {}) {
  const errors = [];
  const data = {};

  if (!isUpdate || payload.dayOfWeek !== undefined) {
    const parsedDay = Number(payload.dayOfWeek);
    if (!Number.isInteger(parsedDay) || !DAYS_OF_WEEK.includes(parsedDay)) {
      errors.push('Le jour de la semaine doit être un entier entre 0 (Dimanche) et 6 (Samedi)');
    } else {
      data.dayOfWeek = parsedDay;
    }
  }

  if (!isUpdate || payload.startTime !== undefined) {
    const startTime = typeof payload.startTime === 'string' ? payload.startTime.trim() : '';
    if (!TIME_REGEX.test(startTime)) {
      errors.push('L\'heure de début est invalide (format attendu HH:mm)');
    } else {
      data.startTime = startTime;
    }
  }

  if (!isUpdate || payload.endTime !== undefined) {
    const endTime = typeof payload.endTime === 'string' ? payload.endTime.trim() : '';
    if (!TIME_REGEX.test(endTime)) {
      errors.push('L\'heure de fin est invalide (format attendu HH:mm)');
    } else {
      data.endTime = endTime;
    }
  }

  if (!isUpdate || payload.slotDurationMinutes !== undefined) {
    const rawDuration =
      payload.slotDurationMinutes !== undefined ? payload.slotDurationMinutes : 30;
    const duration = Number(rawDuration);
    if (!Number.isInteger(duration) || duration < 10 || duration > 180) {
      errors.push('La durée du créneau doit être comprise entre 10 et 180 minutes');
    } else {
      data.slotDurationMinutes = duration;
    }
  }

  if (payload.isActive !== undefined) {
    data.isActive = Boolean(payload.isActive);
  }

  if (data.startTime && data.endTime) {
    const startMin = timeToMinutes(data.startTime);
    const endMin = timeToMinutes(data.endTime);
    if (endMin <= startMin) {
      errors.push('L\'heure de fin doit être strictement postérieure à l\'heure de début');
    } else if (data.slotDurationMinutes && endMin - startMin < data.slotDurationMinutes) {
      errors.push('La plage horaire doit pouvoir contenir au moins un créneau complet');
    }
  }

  return { isValid: errors.length === 0, errors, data };
}

function windowsOverlap(startA, endA, startB, endB) {
  return timeToMinutes(startA) < timeToMinutes(endB) && timeToMinutes(startB) < timeToMinutes(endA);
}

async function checkOverlap({ doctorId, dayOfWeek, startTime, endTime, excludeId = null }) {
  const query = { doctorId, dayOfWeek, isActive: { $ne: false } };
  if (excludeId) {
    query._id = { $ne: excludeId };
  }
  const existing = await Disponibilite.find(query);
  for (const item of existing || []) {
    if (windowsOverlap(startTime, endTime, item.startTime, item.endTime)) {
      throw new AppError(
        `Chevauchement détecté avec une disponibilité existante (${item.startTime}–${item.endTime})`,
        409
      );
    }
  }
}

async function listDisponibilites({ doctorId, dayOfWeek, includeInactive = false } = {}, actor = null) {
  const filter = {};
  const targetDoctorId =
    doctorId || (actor && actor.role === 'medecin' ? actor.id : null);

  if (targetDoctorId) {
    if (!mongoose.Types.ObjectId.isValid(String(targetDoctorId))) {
      throw new AppError('Identifiant médecin invalide', 400);
    }
    filter.doctorId = targetDoctorId;
  }

  if (dayOfWeek !== undefined && dayOfWeek !== '') {
    const parsedDay = Number(dayOfWeek);
    if (!Number.isInteger(parsedDay) || !DAYS_OF_WEEK.includes(parsedDay)) {
      throw new AppError('Paramètre dayOfWeek invalide (0 à 6)', 400);
    }
    filter.dayOfWeek = parsedDay;
  }

  const showInactive = includeInactive === true || includeInactive === 'true';
  if (!showInactive) {
    filter.isActive = { $ne: false };
  }

  const query = Disponibilite.find(filter);
  const docs =
    query && typeof query.sort === 'function'
      ? await query.sort({ dayOfWeek: 1, startTime: 1 })
      : await query;

  return (docs || []).map(sanitizeDisponibilite);
}

async function createDisponibilite(payload, actor) {
  const { isValid, errors, data } = validateDisponibilitePayload(payload, { isUpdate: false });
  if (!isValid) {
    throw new AppError('Données de disponibilité invalides', 400, errors);
  }

  const targetDoctorId =
    actor.role === 'admin' && payload.doctorId ? payload.doctorId : actor.id;

  if (!mongoose.Types.ObjectId.isValid(String(targetDoctorId))) {
    throw new AppError('Identifiant médecin invalide', 400);
  }

  await checkOverlap({
    doctorId: targetDoctorId,
    dayOfWeek: data.dayOfWeek,
    startTime: data.startTime,
    endTime: data.endTime
  });

  const created = await Disponibilite.create({
    ...data,
    doctorId: targetDoctorId,
    isActive: data.isActive !== undefined ? data.isActive : true
  });

  return sanitizeDisponibilite(created);
}

async function updateDisponibilite(id, payload, actor) {
  if (!mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError('Identifiant de disponibilité invalide', 400);
  }

  const { isValid, errors, data } = validateDisponibilitePayload(payload, { isUpdate: true });
  if (!isValid) {
    throw new AppError('Données de mise à jour invalides', 400, errors);
  }

  const existing = await Disponibilite.findById(id);
  if (!existing) {
    throw new AppError('Disponibilité introuvable', 404);
  }

  if (actor.role !== 'admin' && String(existing.doctorId) !== String(actor.id)) {
    throw new AppError('Accès refusé : vous ne pouvez modifier que vos propres disponibilités', 403);
  }

  const nextDay = data.dayOfWeek !== undefined ? data.dayOfWeek : existing.dayOfWeek;
  const nextStart = data.startTime !== undefined ? data.startTime : existing.startTime;
  const nextEnd = data.endTime !== undefined ? data.endTime : existing.endTime;
  const nextDuration =
    data.slotDurationMinutes !== undefined
      ? data.slotDurationMinutes
      : existing.slotDurationMinutes;
  const nextActive = data.isActive !== undefined ? data.isActive : existing.isActive;

  if (timeToMinutes(nextEnd) <= timeToMinutes(nextStart)) {
    throw new AppError('L\'heure de fin doit être strictement postérieure à l\'heure de début', 400);
  }
  if (timeToMinutes(nextEnd) - timeToMinutes(nextStart) < nextDuration) {
    throw new AppError('La plage horaire doit pouvoir contenir au moins un créneau complet', 400);
  }

  if (nextActive) {
    await checkOverlap({
      doctorId: existing.doctorId,
      dayOfWeek: nextDay,
      startTime: nextStart,
      endTime: nextEnd,
      excludeId: existing._id
    });
  }

  existing.dayOfWeek = nextDay;
  existing.startTime = nextStart;
  existing.endTime = nextEnd;
  existing.slotDurationMinutes = nextDuration;
  existing.isActive = nextActive;

  await existing.save();
  return sanitizeDisponibilite(existing);
}

async function deleteDisponibilite(id, actor) {
  if (!mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError('Identifiant de disponibilité invalide', 400);
  }

  const existing = await Disponibilite.findById(id);
  if (!existing) {
    throw new AppError('Disponibilité introuvable', 404);
  }

  if (actor.role !== 'admin' && String(existing.doctorId) !== String(actor.id)) {
    throw new AppError('Accès refusé : vous ne pouvez supprimer que vos propres disponibilités', 403);
  }

  await Disponibilite.findByIdAndDelete(id);
  return sanitizeDisponibilite(existing);
}

module.exports = {
  sanitizeDisponibilite,
  validateDisponibilitePayload,
  windowsOverlap,
  listDisponibilites,
  createDisponibilite,
  updateDisponibilite,
  deleteDisponibilite
};
