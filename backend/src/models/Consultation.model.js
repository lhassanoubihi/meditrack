const mongoose = require('mongoose');

const BLOOD_PRESSURE_REGEX = /^\d{2,3}\/\d{2,3}$/;
const UNIQUE_CONSULTATION_RDV_INDEX_NAME = 'uniq_consultation_rendezvous';

const vitalSignsSchema = new mongoose.Schema(
  {
    bloodPressure: {
      type: String,
      trim: true,
      maxlength: [20, 'Tension artérielle trop longue'],
      default: ''
    },
    heartRate: {
      type: Number,
      min: [20, 'La fréquence cardiaque doit être comprise entre 20 et 250 bpm'],
      max: [250, 'La fréquence cardiaque doit être comprise entre 20 et 250 bpm'],
      default: null
    },
    temperature: {
      type: Number,
      min: [30, 'La température corporelle doit être comprise entre 30 et 45 °C'],
      max: [45, 'La température corporelle doit être comprise entre 30 et 45 °C'],
      default: null
    },
    weight: {
      type: Number,
      min: [0.5, 'Le poids doit être compris entre 0.5 et 400 kg'],
      max: [400, 'Le poids doit être compris entre 0.5 et 400 kg'],
      default: null
    },
    height: {
      type: Number,
      min: [30, 'La taille doit être comprise entre 30 et 260 cm'],
      max: [260, 'La taille doit être comprise entre 30 et 260 cm'],
      default: null
    }
  },
  { _id: false }
);

const consultationSchema = new mongoose.Schema(
  {
    rendezVousId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RendezVous',
      default: null,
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
      required: [true, 'Le médecin est obligatoire'],
      index: true
    },
    consultationDate: {
      type: Date,
      default: Date.now,
      index: true
    },
    motif: {
      type: String,
      trim: true,
      maxlength: [300, 'Le motif ne peut pas dépasser 300 caractères'],
      default: ''
    },
    symptoms: {
      type: String,
      required: [true, 'Les symptômes sont obligatoires'],
      trim: true,
      minlength: [3, 'Les symptômes doivent contenir au moins 3 caractères'],
      maxlength: [2000, 'Les symptômes ne peuvent pas dépasser 2000 caractères']
    },
    diagnosis: {
      type: String,
      required: [true, 'Le diagnostic est obligatoire'],
      trim: true,
      minlength: [3, 'Le diagnostic doit contenir au moins 3 caractères'],
      maxlength: [1000, 'Le diagnostic ne peut pas dépasser 1000 caractères']
    },
    clinicalReport: {
      type: String,
      required: [true, 'Le compte-rendu clinique est obligatoire'],
      trim: true,
      minlength: [5, 'Le compte-rendu clinique doit contenir au moins 5 caractères'],
      maxlength: [5000, 'Le compte-rendu clinique ne peut pas dépasser 5000 caractères']
    },
    vitalSigns: {
      type: vitalSignsSchema,
      default: () => ({})
    },
    recommendations: {
      type: String,
      trim: true,
      maxlength: [2000, 'Les recommandations ne peuvent pas dépasser 2000 caractères'],
      default: ''
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [2000, 'Les notes ne peuvent pas dépasser 2000 caractères'],
      default: ''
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

// Un rendez-vous ne peut donner lieu qu'à une seule consultation (tout en autorisant
// plusieurs consultations sans RDV avec rendezVousId: null).
consultationSchema.index(
  { rendezVousId: 1 },
  {
    name: UNIQUE_CONSULTATION_RDV_INDEX_NAME,
    unique: true,
    partialFilterExpression: {
      rendezVousId: { $type: 'objectId' }
    }
  }
);
consultationSchema.index({ patientId: 1, consultationDate: -1 });
consultationSchema.index({ doctorId: 1, consultationDate: -1 });

function cleanTransform(_doc, ret) {
  delete ret.__v;
  return ret;
}

consultationSchema.set('toJSON', { transform: cleanTransform });
consultationSchema.set('toObject', { transform: cleanTransform });

const Consultation = mongoose.model('Consultation', consultationSchema);

module.exports = {
  Consultation,
  BLOOD_PRESSURE_REGEX,
  UNIQUE_CONSULTATION_RDV_INDEX_NAME
};
