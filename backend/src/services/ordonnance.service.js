const mongoose = require('mongoose');
const {
  Ordonnance,
  ORDONNANCE_STATUSES,
  generateOrdonnanceReference
} = require('../models/Ordonnance.model');
const { Consultation } = require('../models/Consultation.model');
const { Patient } = require('../models/Patient.model');
const { Medicament } = require('../models/Medicament.model');
const { AppError } = require('../middlewares/errorHandler.middleware');

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function canQueryModel(Model, methodName) {
  if (!Model || typeof Model[methodName] !== 'function') {
    return false;
  }
  return mongoose.connection.readyState === 1 || Boolean(Model[methodName]._isMockFunction);
}

function normalizeId(ref) {
  if (!ref) return '';
  if (typeof ref === 'object' && ref._id) {
    return String(ref._id);
  }
  return String(ref);
}

function sanitizeOrdonnance(doc) {
  if (!doc) return null;
  const plain = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  delete plain.__v;
  return plain;
}

function applyPopulate(query) {
  if (!query || typeof query.populate !== 'function') {
    return query;
  }
  return query
    .populate('patientId', 'firstName lastName cin dateOfBirth gender phone email')
    .populate('doctorId', 'firstName lastName email role specialty')
    .populate('consultationId', 'consultationDate diagnosis motif symptoms')
    .populate('items.medicamentId', 'name code dci form dosage quantity minThreshold')
    .populate('validatedBy', 'firstName lastName email role')
    .populate('deliveredBy', 'firstName lastName email role');
}

async function resolveOwnPatientForActor(actor) {
  if (!actor || !actor.id || !canQueryModel(Patient, 'findOne')) {
    return null;
  }
  return Patient.findOne({ userId: actor.id, isArchived: false });
}

function validateOrdonnanceItem(item, index) {
  const errors = [];
  const line = index + 1;

  if (!item || typeof item !== 'object') {
    return { errors: [`Ligne ${line} : format d'article invalide`], cleaned: null };
  }

  let medicamentId = null;
  if (item.medicamentId !== undefined && item.medicamentId !== null && item.medicamentId !== '') {
    const rawId = String(item.medicamentId).trim();
    if (!mongoose.Types.ObjectId.isValid(rawId)) {
      errors.push(`Ligne ${line} : identifiant médicament (medicamentId) invalide`);
    } else {
      medicamentId = rawId;
    }
  }

  const medicationName =
    typeof item.medicationName === 'string'
      ? item.medicationName.trim()
      : typeof item.medicamentName === 'string'
        ? item.medicamentName.trim()
        : '';

  if (!medicationName) {
    errors.push(`Ligne ${line} : le nom du médicament est obligatoire`);
  } else if (medicationName.length < 2 || medicationName.length > 150) {
    errors.push(`Ligne ${line} : le nom du médicament doit contenir entre 2 et 150 caractères`);
  }

  const dosage = typeof item.dosage === 'string' ? item.dosage.trim() : '';
  if (!dosage) {
    errors.push(`Ligne ${line} : la posologie est obligatoire`);
  } else if (dosage.length > 150) {
    errors.push(`Ligne ${line} : la posologie ne peut pas dépasser 150 caractères`);
  }

  const frequency = typeof item.frequency === 'string' ? item.frequency.trim() : '';
  if (frequency.length > 150) {
    errors.push(`Ligne ${line} : la fréquence ne peut pas dépasser 150 caractères`);
  }

  const duration = typeof item.duration === 'string' ? item.duration.trim() : '';
  if (!duration) {
    errors.push(`Ligne ${line} : la durée du traitement est obligatoire`);
  } else if (duration.length > 100) {
    errors.push(`Ligne ${line} : la durée ne peut pas dépasser 100 caractères`);
  }

  let quantity = 1;
  if (item.quantity !== undefined && item.quantity !== null && item.quantity !== '') {
    const parsedQty = Number(item.quantity);
    if (!Number.isInteger(parsedQty) || parsedQty < 1 || parsedQty > 500) {
      errors.push(`Ligne ${line} : la quantité doit être un entier compris entre 1 et 500`);
    } else {
      quantity = parsedQty;
    }
  }

  const instructions = typeof item.instructions === 'string' ? item.instructions.trim() : '';
  if (instructions.length > 500) {
    errors.push(`Ligne ${line} : les instructions ne peuvent pas dépasser 500 caractères`);
  }

  return {
    errors,
    cleaned: {
      medicamentId,
      medicationName,
      dosage,
      frequency,
      duration,
      quantity,
      instructions
    }
  };
}

function validateOrdonnancePayload(payload = {}) {
  const errors = [];
  const data = {};

  if (!payload.consultationId || !mongoose.Types.ObjectId.isValid(String(payload.consultationId))) {
    errors.push('Identifiant consultation (consultationId) obligatoire et valide');
  } else {
    data.consultationId = String(payload.consultationId);
  }

  if (payload.patientId !== undefined && payload.patientId !== null && payload.patientId !== '') {
    if (!mongoose.Types.ObjectId.isValid(String(payload.patientId))) {
      errors.push('Identifiant patient (patientId) invalide');
    } else {
      data.patientId = String(payload.patientId);
    }
  }

  if (payload.issuedAt !== undefined && payload.issuedAt !== null && payload.issuedAt !== '') {
    const parsedDate = new Date(payload.issuedAt);
    if (Number.isNaN(parsedDate.getTime())) {
      errors.push('Date d\'émission (issuedAt) invalide');
    } else {
      data.issuedAt = parsedDate;
    }
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    errors.push('L\'ordonnance doit contenir au moins une ligne de médicament');
  } else if (payload.items.length > 30) {
    errors.push('L\'ordonnance ne peut pas dépasser 30 lignes de médicaments');
  } else {
    const cleanedItems = [];
    payload.items.forEach((item, idx) => {
      const { errors: itemErrors, cleaned } = validateOrdonnanceItem(item, idx);
      if (itemErrors.length > 0) {
        errors.push(...itemErrors);
      } else if (cleaned) {
        cleanedItems.push(cleaned);
      }
    });
    data.items = cleanedItems;
  }

  if (payload.notes !== undefined && payload.notes !== null) {
    const notes = String(payload.notes).trim();
    if (notes.length > 2000) {
      errors.push('Les notes ne peuvent pas dépasser 2000 caractères');
    } else {
      data.notes = notes;
    }
  } else {
    data.notes = '';
  }

  if (errors.length > 0) {
    throw new AppError(errors.join(' ; '), 400);
  }

  return data;
}

async function createOrdonnance(payload, actor) {
  if (!actor || !['medecin', 'admin'].includes(actor.role)) {
    throw new AppError('Seuls un médecin ou un administrateur peuvent émettre une ordonnance', 403);
  }

  const data = validateOrdonnancePayload(payload);

  const consultation = await Consultation.findById(data.consultationId);
  if (!consultation) {
    throw new AppError('Consultation associée introuvable', 404);
  }

  const consultationDoctorId = normalizeId(consultation.doctorId);
  if (actor.role === 'medecin' && consultationDoctorId && consultationDoctorId !== String(actor.id)) {
    throw new AppError(
      'Vous ne pouvez émettre une ordonnance que pour vos propres consultations',
      403
    );
  }

  const resolvedPatientId = normalizeId(consultation.patientId);
  if (!resolvedPatientId) {
    throw new AppError('La consultation ne référence aucun dossier patient valide', 400);
  }

  if (data.patientId && data.patientId !== resolvedPatientId) {
    throw new AppError(
      'Le patient fourni ne correspond pas au patient de la consultation associée',
      400
    );
  }

  if (canQueryModel(Patient, 'findById')) {
    const patient = await Patient.findById(resolvedPatientId);
    if (!patient) {
      throw new AppError('Dossier patient introuvable', 404);
    }
    if (patient.isArchived) {
      throw new AppError(
        'Impossible d\'émettre une ordonnance pour un dossier patient archivé',
        409
      );
    }
  }

  const referencedMedIds = [
    ...new Set(data.items.map((item) => item.medicamentId).filter(Boolean))
  ];
  if (referencedMedIds.length > 0 && canQueryModel(Medicament, 'find')) {
    const meds = await Medicament.find({
      _id: { $in: referencedMedIds },
      isActive: { $ne: false }
    });
    const medMap = new Map((meds || []).map((m) => [String(m._id), m]));
    for (const medId of referencedMedIds) {
      if (!medMap.has(medId)) {
        throw new AppError(`Médicament introuvable ou inactif (${medId})`, 404);
      }
    }
    for (const item of data.items) {
      if (item.medicamentId && medMap.has(item.medicamentId) && !item.medicationName) {
        item.medicationName = medMap.get(item.medicamentId).name;
      }
    }
  }

  const issuedAt = data.issuedAt || new Date();
  const resolvedDoctorId =
    actor.role === 'medecin' ? actor.id : consultationDoctorId || actor.id;

  const created = await Ordonnance.create({
    reference: generateOrdonnanceReference(issuedAt),
    consultationId: data.consultationId,
    patientId: resolvedPatientId,
    doctorId: resolvedDoctorId,
    issuedAt,
    status: 'emise',
    items: data.items,
    notes: data.notes,
    statusHistory: [
      {
        status: 'emise',
        changedBy: actor.id,
        changedAt: issuedAt,
        note: 'Ordonnance numérique émise'
      }
    ],
    createdBy: actor.id
  });

  if (created && typeof created.populate === 'function' && mongoose.connection.readyState === 1) {
    await created.populate([
      { path: 'patientId', select: 'firstName lastName cin dateOfBirth gender phone email' },
      { path: 'doctorId', select: 'firstName lastName email role specialty' },
      { path: 'consultationId', select: 'consultationDate diagnosis motif symptoms' },
      { path: 'items.medicamentId', select: 'name code dci form dosage quantity minThreshold' }
    ]);
  }

  return sanitizeOrdonnance(created);
}

async function listOrdonnances(query = {}, actor) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const filter = {};

  if (actor.role === 'patient') {
    const ownPatient = await resolveOwnPatientForActor(actor);
    if (!ownPatient) {
      return {
        ordonnances: [],
        pagination: { total: 0, page, limit, totalPages: 1 }
      };
    }
    filter.patientId = ownPatient._id;
  } else {
    if (query.patientId) {
      if (!mongoose.Types.ObjectId.isValid(String(query.patientId))) {
        throw new AppError('Identifiant patient (patientId) invalide', 400);
      }
      filter.patientId = String(query.patientId);
    }

    if (query.doctorId) {
      if (!mongoose.Types.ObjectId.isValid(String(query.doctorId))) {
        throw new AppError('Identifiant médecin (doctorId) invalide', 400);
      }
      filter.doctorId = String(query.doctorId);
    } else if (actor.role === 'medecin' && !filter.patientId && !query.consultationId) {
      filter.doctorId = actor.id;
    }
  }

  if (query.consultationId) {
    if (!mongoose.Types.ObjectId.isValid(String(query.consultationId))) {
      throw new AppError('Identifiant consultation (consultationId) invalide', 400);
    }
    filter.consultationId = String(query.consultationId);
  }

  if (query.status) {
    const normalizedStatus = String(query.status).trim().toLowerCase();
    if (!ORDONNANCE_STATUSES.includes(normalizedStatus)) {
      throw new AppError(
        `Statut d'ordonnance invalide. Valeurs acceptées : ${ORDONNANCE_STATUSES.join(', ')}`,
        400
      );
    }
    filter.status = normalizedStatus;
  }

  const trimmedSearch = typeof query.search === 'string' ? query.search.trim() : '';
  if (trimmedSearch) {
    const regex = new RegExp(escapeRegex(trimmedSearch), 'i');
    filter.$or = [
      { reference: regex },
      { 'items.medicationName': regex },
      { notes: regex }
    ];
  }

  let findQuery = applyPopulate(Ordonnance.find(filter));
  if (findQuery && typeof findQuery.sort === 'function') {
    findQuery = findQuery.sort({ issuedAt: -1, createdAt: -1 });
  }
  if (findQuery && typeof findQuery.skip === 'function') {
    findQuery = findQuery.skip(skip);
  }
  if (findQuery && typeof findQuery.limit === 'function') {
    findQuery = findQuery.limit(limit);
  }

  const [docs, total] = await Promise.all([findQuery, Ordonnance.countDocuments(filter)]);

  return {
    ordonnances: (docs || []).map(sanitizeOrdonnance),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
}

async function getOrdonnanceById(id, actor) {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError('Identifiant ordonnance invalide', 400);
  }

  const doc = await applyPopulate(Ordonnance.findById(id));
  if (!doc) {
    throw new AppError('Ordonnance introuvable', 404);
  }

  if (actor.role === 'patient') {
    const ownPatient = await resolveOwnPatientForActor(actor);
    const ordPatientId = normalizeId(doc.patientId);
    if (!ownPatient || String(ownPatient._id) !== ordPatientId) {
      throw new AppError('Accès interdit à cette ordonnance', 403);
    }
  }

  return sanitizeOrdonnance(doc);
}

const ALLOWED_ORDONNANCE_TRANSITIONS = Object.freeze({
  emise: ['validee', 'delivree'],
  validee: ['delivree'],
  delivree: []
});

/**
 * Met à jour le statut d'une ordonnance selon le workflow (`emise` -> `validee` -> `delivree`).
 * Déclenche la décrémentation atomique du stock lors du passage à `delivree`.
 * @param {string} id - Identifiant ObjectId de l'ordonnance.
 * @param {object} params - Statut cible et note optionnelle.
 * @param {object} actor - Pharmacien/administrateur authentifié.
 * @returns {Promise<object>} Ordonnance mise à jour (avec `stockAlerts` lors de la délivrance).
 */
async function updateOrdonnanceStatus(id, { status, note = '' } = {}, actor) {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError('Identifiant ordonnance invalide', 400);
  }

  const nextStatus = typeof status === 'string' ? status.trim().toLowerCase() : '';
  if (!['validee', 'delivree'].includes(nextStatus)) {
    throw new AppError(
      'Statut cible invalide (valeurs autorisées : validee, delivree)',
      400
    );
  }

  const ordonnance = await Ordonnance.findById(id);
  if (!ordonnance) {
    throw new AppError('Ordonnance introuvable', 404);
  }

  if (ordonnance.status === 'delivree') {
    throw new AppError('Cette ordonnance a déjà été délivrée', 409);
  }

  const allowed = ALLOWED_ORDONNANCE_TRANSITIONS[ordonnance.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw new AppError(
      `Transition impossible de '${ordonnance.status}' vers '${nextStatus}'`,
      409
    );
  }

  const now = new Date();
  const cleanNote = typeof note === 'string' ? note.trim().slice(0, 300) : '';
  ordonnance.status = nextStatus;
  ordonnance.statusHistory = ordonnance.statusHistory || [];
  ordonnance.statusHistory.push({
    status: nextStatus,
    changedBy: actor.id,
    changedAt: now,
    note: cleanNote
  });

  if (nextStatus === 'validee') {
    ordonnance.validatedBy = actor.id;
    ordonnance.validatedAt = now;
  } else if (nextStatus === 'delivree') {
    ordonnance.deliveredBy = actor.id;
    ordonnance.deliveredAt = now;
  }

  let stockAlerts = [];
  if (nextStatus === 'delivree') {
    stockAlerts = await decrementStockForOrdonnance(ordonnance, actor.id);
  }

  await ordonnance.save();
  const result = sanitizeOrdonnance(ordonnance);
  if (nextStatus === 'delivree') {
    result.stockAlerts = stockAlerts;
  }
  return result;
}

/**
 * Décrémente atomiquement le stock de chaque médicament prescrit.
 * Effectue un rollback complet si un des articles présente un stock insuffisant (409 Conflict).
 * @param {object} ordonnance - Document Mongoose de l'ordonnance.
 * @param {string} actorId - Identifiant de l'utilisateur effectuant la délivrance.
 * @returns {Promise<Array>} Liste des médicaments ayant atteint ou franchi leur seuil minimum.
 */
async function decrementStockForOrdonnance(ordonnance, actorId) {
  const decremented = [];
  const stockAlerts = [];

  try {
    for (const item of ordonnance.items || []) {
      if (!item || !item.medicamentId) {
        continue;
      }
      const qty = Math.max(1, Number(item.quantity) || 1);
      const updated = await Medicament.findOneAndUpdate(
        { _id: item.medicamentId, quantity: { $gte: qty } },
        { $inc: { quantity: -qty }, $set: { updatedBy: actorId } },
        { new: true }
      );

      if (!updated) {
        const existingMed = await Medicament.findById(item.medicamentId);
        if (existingMed) {
          throw new AppError(
            `Stock insuffisant pour '${existingMed.name}' (disponible : ${existingMed.quantity}, requis : ${qty})`,
            409
          );
        }
        continue;
      }

      decremented.push({ medicamentId: item.medicamentId, qty });
      if (Number(updated.quantity) <= Number(updated.minThreshold)) {
        stockAlerts.push({
          medicamentId: String(updated._id),
          name: updated.name,
          code: updated.code,
          quantity: updated.quantity,
          minThreshold: updated.minThreshold
        });
      }
    }
  } catch (err) {
    // Rollback atomique des décrémentations déjà effectuées dans ce lot
    for (const entry of decremented) {
      await Medicament.findOneAndUpdate(
        { _id: entry.medicamentId },
        { $inc: { quantity: entry.qty } }
      );
    }
    throw err;
  }

  return stockAlerts;
}

module.exports = {
  validateOrdonnancePayload,
  createOrdonnance,
  listOrdonnances,
  getOrdonnanceById,
  updateOrdonnanceStatus,
  ALLOWED_ORDONNANCE_TRANSITIONS,
  sanitizeOrdonnance
};
