const mongoose = require('mongoose');

const RDV_STATUSES = Object.freeze([
  'en_attente',
  'confirme',
  'refuse',
  'annule',
  'termine'
]);

const ACTIVE_RDV_STATUSES = Object.freeze(['en_attente', 'confirme']);

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: RDV_STATUSES,
      required: true
    },
    changedAt: {
      type: Date,
      default: Date.now
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    note: {
      type: String,
      trim: true,
      maxlength: 300,
      default: ''
    }
  },
  { _id: false }
);

const rendezVousSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: [true, 'Le dossier patient est obligatoire'],
      index: true
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Le médecin est obligatoire'],
      index: true
    },
    date: {
      type: String,
      required: [true, 'La date du rendez-vous est obligatoire'],
      trim: true,
      match: [DATE_REGEX, 'Format de date invalide (attendu : YYYY-MM-DD)'],
      index: true
    },
    startTime: {
      type: String,
      required: [true, "L'heure de début du créneau est obligatoire"],
      trim: true,
      match: [TIME_REGEX, 'Format horaire invalide (attendu : HH:mm)']
    },
    endTime: {
      type: String,
      required: [true, "L'heure de fin du créneau est obligatoire"],
      trim: true,
      match: [TIME_REGEX, 'Format horaire invalide (attendu : HH:mm)']
    },
    durationMinutes: {
      type: Number,
      default: 30,
      min: [10, 'Durée minimale : 10 minutes'],
      max: [180, 'Durée maximale : 180 minutes']
    },
    reason: {
      type: String,
      trim: true,
      maxlength: [500, 'Le motif ne peut pas dépasser 500 caractères'],
      default: ''
    },
    status: {
      type: String,
      enum: {
        values: RDV_STATUSES,
        message: 'Statut de rendez-vous invalide : {VALUE}'
      },
      default: 'en_attente',
      index: true
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: []
    },
    reminderEmailSent: {
      type: Boolean,
      default: false
    },
    reminderSmsSent: {
      type: Boolean,
      default: false
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  {
    timestamps: true
  }
);

const UNIQUE_ACTIVE_SLOT_INDEX_NAME = 'uniq_active_doctor_date_slot';

// Contrainte d'unicité partielle (US-21 / MED-28) : empêche toute double réservation active
// sur le triplet (doctorId, date, startTime) tout en autorisant la re-réservation après refus/annulation.
rendezVousSchema.index(
  { doctorId: 1, date: 1, startTime: 1 },
  {
    name: UNIQUE_ACTIVE_SLOT_INDEX_NAME,
    unique: true,
    partialFilterExpression: {
      status: { $in: [...ACTIVE_RDV_STATUSES] }
    }
  }
);
rendezVousSchema.index({ patientId: 1, date: 1, startTime: 1 });

function cleanTransform(_doc, ret) {
  delete ret.__v;
  return ret;
}

rendezVousSchema.set('toJSON', { transform: cleanTransform });
rendezVousSchema.set('toObject', { transform: cleanTransform });

const RendezVous = mongoose.model('RendezVous', rendezVousSchema);

module.exports = {
  RendezVous,
  RDV_STATUSES,
  ACTIVE_RDV_STATUSES,
  DATE_REGEX,
  TIME_REGEX,
  UNIQUE_ACTIVE_SLOT_INDEX_NAME
};
