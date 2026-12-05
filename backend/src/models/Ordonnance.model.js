const crypto = require('crypto');
const mongoose = require('mongoose');

const ORDONNANCE_STATUSES = Object.freeze(['emise', 'validee', 'delivree']);

function generateOrdonnanceReference(date = new Date()) {
  const refDate = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const yyyy = refDate.getUTCFullYear();
  const mm = String(refDate.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(refDate.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `ORD-${yyyy}${mm}${dd}-${suffix}`;
}

const ordonnanceItemSchema = new mongoose.Schema(
  {
    medicamentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Medicament',
      default: null
    },
    medicationName: {
      type: String,
      required: [true, 'Le nom du médicament est obligatoire'],
      trim: true,
      minlength: [2, 'Le nom du médicament doit contenir au moins 2 caractères'],
      maxlength: [150, 'Le nom du médicament ne peut pas dépasser 150 caractères']
    },
    dosage: {
      type: String,
      required: [true, 'La posologie est obligatoire'],
      trim: true,
      minlength: [1, 'La posologie est obligatoire'],
      maxlength: [150, 'La posologie ne peut pas dépasser 150 caractères']
    },
    frequency: {
      type: String,
      trim: true,
      maxlength: [150, 'La fréquence ne peut pas dépasser 150 caractères'],
      default: ''
    },
    duration: {
      type: String,
      required: [true, 'La durée du traitement est obligatoire'],
      trim: true,
      minlength: [1, 'La durée du traitement est obligatoire'],
      maxlength: [100, 'La durée ne peut pas dépasser 100 caractères']
    },
    quantity: {
      type: Number,
      required: [true, 'La quantité prescrite est obligatoire'],
      min: [1, 'La quantité doit être supérieure ou égale à 1'],
      max: [500, 'La quantité ne peut pas dépasser 500'],
      default: 1
    },
    instructions: {
      type: String,
      trim: true,
      maxlength: [500, 'Les instructions ne peuvent pas dépasser 500 caractères'],
      default: ''
    }
  },
  { _id: false }
);

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ORDONNANCE_STATUSES,
      required: true
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    changedAt: {
      type: Date,
      default: Date.now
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

const ordonnanceSchema = new mongoose.Schema(
  {
    reference: {
      type: String,
      trim: true,
      uppercase: true,
      default: () => generateOrdonnanceReference(),
      index: true
    },
    consultationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Consultation',
      required: [true, 'La consultation associée est obligatoire'],
      index: true
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: [true, 'Le dossier patient est obligatoire'],
      index: true
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Le médecin prescripteur est obligatoire'],
      index: true
    },
    issuedAt: {
      type: Date,
      default: Date.now,
      index: true
    },
    status: {
      type: String,
      enum: {
        values: ORDONNANCE_STATUSES,
        message: 'Statut d\'ordonnance invalide : {VALUE}'
      },
      default: 'emise',
      index: true
    },
    items: {
      type: [ordonnanceItemSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1 && arr.length <= 30,
        message: 'Une ordonnance doit contenir entre 1 et 30 lignes de médicaments'
      },
      required: [true, 'Au moins un médicament doit être prescrit']
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [2000, 'Les notes ne peuvent pas dépasser 2000 caractères'],
      default: ''
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: []
    },
    validatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    validatedAt: {
      type: Date,
      default: null
    },
    deliveredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    deliveredAt: {
      type: Date,
      default: null
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  {
    timestamps: true
  }
);

ordonnanceSchema.index({ patientId: 1, issuedAt: -1 });
ordonnanceSchema.index({ doctorId: 1, issuedAt: -1 });
ordonnanceSchema.index({ status: 1, issuedAt: -1 });

function cleanTransform(_doc, ret) {
  delete ret.__v;
  return ret;
}

ordonnanceSchema.set('toJSON', { transform: cleanTransform });
ordonnanceSchema.set('toObject', { transform: cleanTransform });

const Ordonnance = mongoose.model('Ordonnance', ordonnanceSchema);

module.exports = {
  Ordonnance,
  ORDONNANCE_STATUSES,
  generateOrdonnanceReference
};
