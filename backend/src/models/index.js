const { User, ROLES } = require('./User.model');
const { Patient, GENDERS, BLOOD_GROUPS, CIN_REGEX } = require('./Patient.model');
const { AuditLog, AUDIT_ACTIONS } = require('./AuditLog.model');
const {
  RendezVous,
  RDV_STATUSES,
  ACTIVE_RDV_STATUSES,
  DATE_REGEX,
  TIME_REGEX,
  UNIQUE_ACTIVE_SLOT_INDEX_NAME
} = require('./RendezVous.model');
const {
  Disponibilite,
  DAYS_OF_WEEK,
  DAY_LABELS
} = require('./Disponibilite.model');
const {
  Medicament,
  MEDICAMENT_FORMS,
  CODE_REGEX
} = require('./Medicament.model');
const {
  Consultation,
  BLOOD_PRESSURE_REGEX,
  UNIQUE_CONSULTATION_RDV_INDEX_NAME
} = require('./Consultation.model');
const {
  Ordonnance,
  ORDONNANCE_STATUSES,
  generateOrdonnanceReference
} = require('./Ordonnance.model');

/**
 * Central registry for MediTrack Mongoose domain models.
 * - Sprint 1: User
 * - Sprint 2: Patient, AuditLog
 * - Sprint 3: Disponibilite, RendezVous
 * - Sprint 4: Consultation, Ordonnance, Medicament
 */
module.exports = {
  User,
  ROLES,
  Patient,
  GENDERS,
  BLOOD_GROUPS,
  CIN_REGEX,
  AuditLog,
  AUDIT_ACTIONS,
  RendezVous,
  RDV_STATUSES,
  ACTIVE_RDV_STATUSES,
  DATE_REGEX,
  TIME_REGEX,
  UNIQUE_ACTIVE_SLOT_INDEX_NAME,
  Disponibilite,
  DAYS_OF_WEEK,
  DAY_LABELS,
  Medicament,
  MEDICAMENT_FORMS,
  CODE_REGEX,
  Consultation,
  BLOOD_PRESSURE_REGEX,
  UNIQUE_CONSULTATION_RDV_INDEX_NAME,
  Ordonnance,
  ORDONNANCE_STATUSES,
  generateOrdonnanceReference
};
