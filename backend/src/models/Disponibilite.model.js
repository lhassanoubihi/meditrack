const mongoose = require('mongoose');

const DAYS_OF_WEEK = Object.freeze([0, 1, 2, 3, 4, 5, 6]);
const DAY_LABELS = Object.freeze({
  0: 'Dimanche',
  1: 'Lundi',
  2: 'Mardi',
  3: 'Mercredi',
  4: 'Jeudi',
  5: 'Vendredi',
  6: 'Samedi'
});
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

function timeToMinutes(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
}

const disponibiliteSchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Le médecin est obligatoire'],
      index: true
    },
    dayOfWeek: {
      type: Number,
      required: [true, 'Le jour de la semaine est obligatoire'],
      enum: {
        values: DAYS_OF_WEEK,
        message: 'Jour de la semaine invalide (0 = Dimanche à 6 = Samedi)'
      },
      index: true
    },
    startTime: {
      type: String,
      required: [true, 'L\'heure de début est obligatoire'],
      trim: true,
      match: [TIME_REGEX, 'Format heure de début invalide (HH:mm)']
    },
    endTime: {
      type: String,
      required: [true, 'L\'heure de fin est obligatoire'],
      trim: true,
      match: [TIME_REGEX, 'Format heure de fin invalide (HH:mm)']
    },
    slotDurationMinutes: {
      type: Number,
      default: 30,
      min: [10, 'La durée d\'un créneau doit être d\'au moins 10 minutes'],
      max: [180, 'La durée d\'un créneau ne peut pas dépasser 180 minutes']
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true
  }
);

disponibiliteSchema.index({ doctorId: 1, dayOfWeek: 1, startTime: 1 });

disponibiliteSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.__v;
    return ret;
  }
});

const Disponibilite = mongoose.model('Disponibilite', disponibiliteSchema);

module.exports = {
  Disponibilite,
  DAYS_OF_WEEK,
  DAY_LABELS,
  TIME_REGEX,
  timeToMinutes
};
