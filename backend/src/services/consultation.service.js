const mongoose = require('mongoose');
const { AppError } = require('../middlewares/errorHandler.middleware');
const {
  Consultation,
  BLOOD_PRESSURE_REGEX,
  UNIQUE_CONSULTATION_RDV_INDEX_NAME
} = require('../models/Consultation.model');
const { Patient } = require('../models/Patient.model');
const { RendezVous } = require('../models/RendezVous.model');
const { User } = require('../models/User.model');

const BLOCKED_RDV_STATUSES_FOR_CONSULTATION = Object.freeze(['refuse', 'annule']);

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractId(ref) {
  if (!ref) return '';
  if (typeof ref === 'object' && ref._id) {
    return String(ref._id);
  }
  return String(ref);
}

function sanitizeConsultation(doc) {
  if (!doc) return null;
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  delete obj.__v;
  return obj;
}

function isDuplicateRdvMongoError(err) {
  if (!err || err.code !== 11000) {
    return false;
  }
  const msg = String(err.message || '');
  const keyPattern = err.keyPattern || err.keyValue || {};
  return (
    Object.prototype.hasOwnProperty.call(keyPattern, 'rendezVousId') ||
    msg.includes(UNIQUE_CONSULTATION_RDV_INDEX_NAME)
  );
}

function parseOptionalNumber(raw, { fieldLabel, min, max }, errors) {
  if (raw === undefined || raw === null || raw === '') {
    return null;
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) {
    errors.push(`${fieldLabel} doit être compris(e) entre ${min} et ${max}`);
    return null;
  }
  return num;
}

function validateVitalSigns(vitalSigns, errors) {
  if (vitalSigns === undefined || vitalSigns === null) {
    return undefined;
  }
  if (typeof vitalSigns !== 'object' || Array.isArray(vitalSigns)) {
    errors.push('Les constantes vitales doivent être un objet valide');
    return undefined;
  }

  const cleaned = {};

  if (vitalSigns.bloodPressure !== undefined) {
    const bp = typeof vitalSigns.bloodPressure === 'string' ? vitalSigns.bloodPressure.trim() : '';
    if (bp && !BLOOD_PRESSURE_REGEX.test(bp)) {
      errors.push('La tension artérielle doit respecter le format XXX/YY (ex: 120/80)');
    } else {
      cleaned.bloodPressure = bp;
    }
  }

  if (vitalSigns.heartRate !== undefined) {
    cleaned.heartRate = parseOptionalNumber(
      vitalSigns.heartRate,
      { fieldLabel: 'La fréquence cardiaque (bpm)', min: 20, max: 250 },
      errors
    );
  }

  if (vitalSigns.temperature !== undefined) {
    cleaned.temperature = parseOptionalNumber(
      vitalSigns.temperature,
      { fieldLabel: 'La température (°C)', min: 30, max: 45 },
      errors
    );
  }

  if (vitalSigns.weight !== undefined) {
    cleaned.weight = parseOptionalNumber(
      vitalSigns.weight,
      { fieldLabel: 'Le poids (kg)', min: 0.5, max: 400 },
      errors
    );
  }

  if (vitalSigns.height !== undefined) {
    cleaned.height = parseOptionalNumber(
      vitalSigns.height,
      { fieldLabel: 'La taille (cm)', min: 30, max: 260 },
      errors
    );
  }

  return cleaned;
}

function validateConsultationPayload(payload = {}, { isUpdate = false } = {}) {
  const errors = [];
  const data = {};

  if (!isUpdate) {
    const hasPatientId =
      payload.patientId !== undefined && payload.patientId !== null && String(payload.patientId).trim() !== '';
    const hasRdvId =
      payload.rendezVousId !== undefined &&
      payload.rendezVousId !== null &&
      String(payload.rendezVousId).trim() !== '';

    if (!hasPatientId && !hasRdvId) {
      errors.push('Le dossier patient (patientId) ou le rendez-vous (rendezVousId) est obligatoire');
    }

    if (hasPatientId) {
      const pid = String(payload.patientId).trim();
      if (!mongoose.Types.ObjectId.isValid(pid)) {
        errors.push('Identifiant patient (patientId) invalide');
      } else {
        data.patientId = pid;
      }
    }

    if (hasRdvId) {
      const rid = String(payload.rendezVousId).trim();
      if (!mongoose.Types.ObjectId.isValid(rid)) {
        errors.push('Identifiant rendez-vous (rendezVousId) invalide');
      } else {
        data.rendezVousId = rid;
      }
    }

    if (payload.doctorId !== undefined && payload.doctorId !== null && String(payload.doctorId).trim() !== '') {
      const did = String(payload.doctorId).trim();
      if (!mongoose.Types.ObjectId.isValid(did)) {
        errors.push('Identifiant médecin (doctorId) invalide');
      } else {
        data.doctorId = did;
      }
    }
  }

  if (!isUpdate || payload.symptoms !== undefined) {
    const symptoms = typeof payload.symptoms === 'string' ? payload.symptoms.trim() : '';
    if (symptoms.length < 3) {
      errors.push('Les symptômes sont obligatoires (minimum 3 caractères)');
    } else if (symptoms.length > 2000) {
      errors.push('Les symptômes ne peuvent pas dépasser 2000 caractères');
    } else {
      data.symptoms = symptoms;
    }
  }

  if (!isUpdate || payload.diagnosis !== undefined) {
    const diagnosis = typeof payload.diagnosis === 'string' ? payload.diagnosis.trim() : '';
    if (diagnosis.length < 3) {
      errors.push('Le diagnostic est obligatoire (minimum 3 caractères)');
    } else if (diagnosis.length > 1000) {
      errors.push('Le diagnostic ne peut pas dépasser 1000 caractères');
    } else {
      data.diagnosis = diagnosis;
    }
  }

  if (!isUpdate || payload.clinicalReport !== undefined) {
    const clinicalReport =
      typeof payload.clinicalReport === 'string' ? payload.clinicalReport.trim() : '';
    if (clinicalReport.length < 5) {
      errors.push('Le compte-rendu clinique est obligatoire (minimum 5 caractères)');
    } else if (clinicalReport.length > 5000) {
      errors.push('Le compte-rendu clinique ne peut pas dépasser 5000 caractères');
    } else {
      data.clinicalReport = clinicalReport;
    }
  }

  if (payload.motif !== undefined) {
    const motif = typeof payload.motif === 'string' ? payload.motif.trim() : '';
    if (motif.length > 300) {
      errors.push('Le motif ne peut pas dépasser 300 caractères');
    } else {
      data.motif = motif;
    }
  }

  if (payload.recommendations !== undefined) {
    const recommendations =
      typeof payload.recommendations === 'string' ? payload.recommendations.trim() : '';
    if (recommendations.length > 2000) {
      errors.push('Les recommandations ne peuvent pas dépasser 2000 caractères');
    } else {
      data.recommendations = recommendations;
    }
  }

  if (payload.notes !== undefined) {
    const notes = typeof payload.notes === 'string' ? payload.notes.trim() : '';
    if (notes.length > 2000) {
      errors.push('Les notes ne peuvent pas dépasser 2000 caractères');
    } else {
      data.notes = notes;
    }
  }

  if (payload.consultationDate !== undefined && payload.consultationDate !== null && payload.consultationDate !== '') {
    const parsedDate = new Date(payload.consultationDate);
    if (Number.isNaN(parsedDate.getTime())) {
      errors.push('Date de consultation invalide');
    } else {
      data.consultationDate = parsedDate;
    }
  }

  if (payload.vitalSigns !== undefined) {
    const cleanedVitals = validateVitalSigns(payload.vitalSigns, errors);
    if (cleanedVitals !== undefined) {
      data.vitalSigns = cleanedVitals;
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    data
  };
}

function applyPopulate(query) {
  let cursor = query;
  if (cursor && typeof cursor.populate === 'function') {
    cursor = cursor.populate('patientId', 'firstName lastName cin dateOfBirth gender');
  }
  if (cursor && typeof cursor.populate === 'function') {
    cursor = cursor.populate('doctorId', 'firstName lastName specialite email');
  }
  if (cursor && typeof cursor.populate === 'function') {
    cursor = cursor.populate('rendezVousId', 'date startTime endTime status reason');
  }
  return cursor;
}

async function resolveOwnPatientForActor(actor) {
  const orConditions = [];
  if (actor.id && mongoose.Types.ObjectId.isValid(String(actor.id))) {
    orConditions.push({ userId: actor.id });
  }
  if (actor.email) {
    orConditions.push({ 'contact.email': String(actor.email).trim().toLowerCase() });
  }
  if (orConditions.length === 0) {
    return null;
  }
  return Patient.findOne({
    $or: orConditions,
    isArchived: { $ne: true }
  });
}

async function createConsultation(payload, actor) {
  if (!actor || !['medecin', 'admin'].includes(actor.role)) {
    throw new AppError('Seuls un médecin ou un administrateur peuvent enregistrer une consultation', 403);
  }

  const { isValid, errors, data } = validateConsultationPayload(payload, { isUpdate: false });
  if (!isValid) {
    throw new AppError('Données de consultation invalides', 400, errors);
  }

  let linkedRdv = null;
  let resolvedPatientId = data.patientId || null;
  let resolvedDoctorId = actor.role === 'medecin' ? actor.id : data.doctorId || null;

  if (data.rendezVousId) {
    linkedRdv = await RendezVous.findById(data.rendezVousId);
    if (!linkedRdv) {
      throw new AppError('Rendez-vous introuvable', 404);
    }

    if (BLOCKED_RDV_STATUSES_FOR_CONSULTATION.includes(linkedRdv.status)) {
      throw new AppError(
        'Impossible de créer une consultation pour un rendez-vous annulé ou refusé',
        409
      );
    }

    const rdvDoctorId = extractId(linkedRdv.doctorId);
    const rdvPatientId = extractId(linkedRdv.patientId);

    if (actor.role === 'medecin' && rdvDoctorId && rdvDoctorId !== String(actor.id)) {
      throw new AppError('Vous ne pouvez enregistrer une consultation que pour vos propres rendez-vous', 403);
    }

    if (resolvedPatientId && rdvPatientId && resolvedPatientId !== rdvPatientId) {
      throw new AppError('Le dossier patient ne correspond pas au rendez-vous sélectionné', 400);
    }

    resolvedPatientId = resolvedPatientId || rdvPatientId;
    resolvedDoctorId = resolvedDoctorId || rdvDoctorId || actor.id;

    const existingForRdv = await Consultation.findOne({ rendezVousId: data.rendezVousId });
    if (existingForRdv) {
      throw new AppError('Une consultation existe déjà pour ce rendez-vous', 409);
    }
  } else {
    resolvedDoctorId = resolvedDoctorId || actor.id;
  }

  if (!resolvedPatientId || !mongoose.Types.ObjectId.isValid(String(resolvedPatientId))) {
    throw new AppError('Le dossier patient est obligatoire', 400);
  }

  if (actor.role === 'admin' && data.doctorId) {
    const doctor = await User.findById(data.doctorId);
    if (!doctor || doctor.role !== 'medecin' || doctor.isActive === false) {
      throw new AppError('Médecin introuvable ou inactif', 404);
    }
  }

  const patient = await Patient.findById(resolvedPatientId);
  if (!patient) {
    throw new AppError('Dossier patient introuvable', 404);
  }
  if (patient.isArchived) {
    throw new AppError('Impossible de créer une consultation pour un dossier patient archivé', 409);
  }

  let created;
  try {
    created = await Consultation.create({
      rendezVousId: data.rendezVousId || null,
      patientId: resolvedPatientId,
      doctorId: resolvedDoctorId,
      consultationDate: data.consultationDate || new Date(),
      motif: data.motif !== undefined && data.motif !== '' ? data.motif : linkedRdv?.reason || '',
      symptoms: data.symptoms,
      diagnosis: data.diagnosis,
      clinicalReport: data.clinicalReport,
      vitalSigns: data.vitalSigns || {},
      recommendations: data.recommendations || '',
      notes: data.notes || '',
      createdBy: actor.id
    });
  } catch (err) {
    if (isDuplicateRdvMongoError(err)) {
      throw new AppError('Une consultation existe déjà pour ce rendez-vous', 409);
    }
    throw err;
  }

  // Transition automatique du rendez-vous lié vers "termine" (diagramme de séquence Sprint 4)
  if (linkedRdv && ['en_attente', 'confirme'].includes(linkedRdv.status)) {
    linkedRdv.status = 'termine';
    if (!Array.isArray(linkedRdv.statusHistory)) {
      linkedRdv.statusHistory = [];
    }
    linkedRdv.statusHistory.push({
      status: 'termine',
      changedAt: new Date(),
      changedBy: actor.id,
      note: 'Consultation médicale enregistrée'
    });
    if (typeof linkedRdv.save === 'function') {
      await linkedRdv.save();
    }
  }

  return sanitizeConsultation(created);
}

async function listConsultations(query = {}, actor) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  const skip = (page - 1) * limit;

  const filter = {};

  if (actor.role === 'patient') {
    const ownPatient = await resolveOwnPatientForActor(actor);
    if (!ownPatient) {
      return {
        consultations: [],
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
    } else if (actor.role === 'medecin' && !filter.patientId && !query.rendezVousId) {
      filter.doctorId = actor.id;
    }
  }

  if (query.rendezVousId) {
    if (!mongoose.Types.ObjectId.isValid(String(query.rendezVousId))) {
      throw new AppError('Identifiant rendez-vous (rendezVousId) invalide', 400);
    }
    filter.rendezVousId = String(query.rendezVousId);
  }

  if (query.from || query.to) {
    filter.consultationDate = {};
    if (query.from) {
      const fromDate = new Date(query.from);
      if (Number.isNaN(fromDate.getTime())) {
        throw new AppError('Paramètre de date "from" invalide', 400);
      }
      filter.consultationDate.$gte = fromDate;
    }
    if (query.to) {
      const toDate = new Date(query.to);
      if (Number.isNaN(toDate.getTime())) {
        throw new AppError('Paramètre de date "to" invalide', 400);
      }
      filter.consultationDate.$lte = toDate;
    }
  }

  const trimmedSearch = typeof query.search === 'string' ? query.search.trim() : '';
  if (trimmedSearch) {
    const regex = new RegExp(escapeRegex(trimmedSearch), 'i');
    filter.$or = [
      { diagnosis: regex },
      { symptoms: regex },
      { motif: regex },
      { clinicalReport: regex }
    ];
  }

  let findQuery = applyPopulate(Consultation.find(filter));
  if (findQuery && typeof findQuery.sort === 'function') {
    findQuery = findQuery.sort({ consultationDate: -1, createdAt: -1 });
  }
  if (findQuery && typeof findQuery.skip === 'function') {
    findQuery = findQuery.skip(skip);
  }
  if (findQuery && typeof findQuery.limit === 'function') {
    findQuery = findQuery.limit(limit);
  }

  const [docs, total] = await Promise.all([findQuery, Consultation.countDocuments(filter)]);

  return {
    consultations: (docs || []).map(sanitizeConsultation),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
}

async function getConsultationById(id, actor) {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError('Identifiant consultation invalide', 400);
  }

  const doc = await applyPopulate(Consultation.findById(id));
  if (!doc) {
    throw new AppError('Consultation introuvable', 404);
  }

  if (actor.role === 'patient') {
    const ownPatient = await resolveOwnPatientForActor(actor);
    if (!ownPatient || extractId(doc.patientId) !== String(ownPatient._id)) {
      throw new AppError('Accès interdit à cette consultation', 403);
    }
  }

  return sanitizeConsultation(doc);
}

async function updateConsultation(id, payload, actor) {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError('Identifiant consultation invalide', 400);
  }

  if (!payload || typeof payload !== 'object' || Object.keys(payload).length === 0) {
    throw new AppError('Aucune donnée de mise à jour fournie', 400);
  }

  const { isValid, errors, data } = validateConsultationPayload(payload, { isUpdate: true });
  if (!isValid) {
    throw new AppError('Données de consultation invalides', 400, errors);
  }

  if (Object.keys(data).length === 0) {
    throw new AppError('Aucun champ modifiable valide fourni', 400);
  }

  const doc = await Consultation.findById(id);
  if (!doc) {
    throw new AppError('Consultation introuvable', 404);
  }

  if (actor.role === 'medecin' && extractId(doc.doctorId) !== String(actor.id)) {
    throw new AppError('Vous ne pouvez modifier que vos propres consultations', 403);
  }

  const updatableFields = [
    'motif',
    'symptoms',
    'diagnosis',
    'clinicalReport',
    'recommendations',
    'notes',
    'consultationDate'
  ];

  for (const field of updatableFields) {
    if (data[field] !== undefined) {
      doc[field] = data[field];
    }
  }

  if (data.vitalSigns !== undefined) {
    const currentVitals =
      doc.vitalSigns && typeof doc.vitalSigns.toObject === 'function'
        ? doc.vitalSigns.toObject()
        : { ...(doc.vitalSigns || {}) };
    doc.vitalSigns = { ...currentVitals, ...data.vitalSigns };
  }

  doc.updatedBy = actor.id;
  await doc.save();

  return sanitizeConsultation(doc);
}

async function listPatientConsultations(patientId, query = {}, actor) {
  if (!patientId || !mongoose.Types.ObjectId.isValid(String(patientId))) {
    throw new AppError('Identifiant dossier patient invalide', 400);
  }

  const patient = await Patient.findById(patientId);
  if (!patient) {
    throw new AppError('Dossier patient introuvable', 404);
  }

  if (actor.role === 'patient') {
    const ownPatient = await resolveOwnPatientForActor(actor);
    if (!ownPatient || String(ownPatient._id) !== String(patient._id)) {
      throw new AppError('Accès interdit à l\'historique des consultations de ce patient', 403);
    }
  }

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;
  const sortDirection = String(query.sortOrder || 'desc').toLowerCase() === 'asc' ? 1 : -1;

  const filter = { patientId: String(patient._id) };

  if (query.from || query.to) {
    filter.consultationDate = {};
    if (query.from) {
      const fromDate = new Date(query.from);
      if (Number.isNaN(fromDate.getTime())) {
        throw new AppError('Paramètre de date "from" invalide', 400);
      }
      filter.consultationDate.$gte = fromDate;
    }
    if (query.to) {
      const toDate = new Date(query.to);
      if (Number.isNaN(toDate.getTime())) {
        throw new AppError('Paramètre de date "to" invalide', 400);
      }
      filter.consultationDate.$lte = toDate;
    }
  }

  const trimmedSearch = typeof query.search === 'string' ? query.search.trim() : '';
  if (trimmedSearch) {
    const regex = new RegExp(escapeRegex(trimmedSearch), 'i');
    filter.$or = [
      { diagnosis: regex },
      { symptoms: regex },
      { motif: regex },
      { clinicalReport: regex }
    ];
  }

  let findQuery = applyPopulate(Consultation.find(filter));
  if (findQuery && typeof findQuery.sort === 'function') {
    findQuery = findQuery.sort({ consultationDate: sortDirection, createdAt: sortDirection });
  }
  if (findQuery && typeof findQuery.skip === 'function') {
    findQuery = findQuery.skip(skip);
  }
  if (findQuery && typeof findQuery.limit === 'function') {
    findQuery = findQuery.limit(limit);
  }

  const [docs, total] = await Promise.all([findQuery, Consultation.countDocuments(filter)]);
  const consultations = (docs || []).map(sanitizeConsultation);

  // Jointure optionnelle avec les ordonnances associées si le modèle est enregistré
  const OrdonnanceModel = mongoose.models.Ordonnance;
  const canQueryOrdonnance =
    OrdonnanceModel &&
    typeof OrdonnanceModel.find === 'function' &&
    (mongoose.connection.readyState === 1 || Boolean(OrdonnanceModel.find._isMockFunction));

  if (canQueryOrdonnance && consultations.length > 0) {
    const consultationIds = consultations.map((c) => c._id).filter(Boolean);
    const ordDocs = await OrdonnanceModel.find({
      consultationId: { $in: consultationIds }
    });
    const ordMap = new Map();
    for (const ord of ordDocs || []) {
      const plainOrd = typeof ord.toJSON === 'function' ? ord.toJSON() : ord;
      ordMap.set(String(plainOrd.consultationId), {
        _id: plainOrd._id,
        status: plainOrd.status,
        issuedAt: plainOrd.issuedAt || plainOrd.createdAt,
        itemsCount: Array.isArray(plainOrd.items) ? plainOrd.items.length : 0
      });
    }
    for (const item of consultations) {
      item.ordonnance = ordMap.get(String(item._id)) || null;
    }
  }

  return {
    patient: {
      _id: patient._id,
      firstName: patient.firstName,
      lastName: patient.lastName,
      cin: patient.cin
    },
    consultations,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
}

module.exports = {
  validateConsultationPayload,
  createConsultation,
  listConsultations,
  listPatientConsultations,
  getConsultationById,
  updateConsultation,
  sanitizeConsultation
};
