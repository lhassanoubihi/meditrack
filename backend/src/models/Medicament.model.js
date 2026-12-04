const mongoose = require('mongoose');

const MEDICAMENT_FORMS = Object.freeze([
  'Comprimé',
  'Gélule',
  'Sirop',
  'Injectable',
  'Pommade',
  'Gouttes',
  'Autre'
]);

const CODE_REGEX = /^[A-Z0-9_-]{3,30}$/;

const medicamentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Le nom du médicament est obligatoire'],
      trim: true,
      minlength: [2, 'Le nom doit contenir au moins 2 caractères'],
      maxlength: [120, 'Le nom ne peut pas dépasser 120 caractères']
    },
    code: {
      type: String,
      required: [true, 'Le code médicament est obligatoire'],
      unique: true,
      uppercase: true,
      trim: true,
      match: [CODE_REGEX, 'Format code invalide (3 à 30 caractères alphanumériques)']
    },
    dci: {
      type: String,
      trim: true,
      default: ''
    },
    form: {
      type: String,
      enum: {
        values: MEDICAMENT_FORMS,
        message: 'Forme pharmaceutique invalide : {VALUE}'
      },
      default: 'Comprimé'
    },
    dosage: {
      type: String,
      trim: true,
      default: ''
    },
    quantity: {
      type: Number,
      required: [true, 'La quantité en stock est obligatoire'],
      min: [0, 'La quantité ne peut pas être négative'],
      default: 0
    },
    minThreshold: {
      type: Number,
      required: [true, 'Le seuil minimum est obligatoire'],
      min: [0, 'Le seuil minimum ne peut pas être négatif'],
      default: 10
    },
    unitPrice: {
      type: Number,
      min: [0, 'Le prix unitaire ne peut pas être négatif'],
      default: 0
    },
    expirationDate: {
      type: Date,
      default: null
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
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

medicamentSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.__v;
    ret.isLowStock = Number(ret.quantity) <= Number(ret.minThreshold);
    return ret;
  }
});

medicamentSchema.set('toObject', {
  transform(_doc, ret) {
    delete ret.__v;
    ret.isLowStock = Number(ret.quantity) <= Number(ret.minThreshold);
    return ret;
  }
});

const Medicament = mongoose.model('Medicament', medicamentSchema);

module.exports = {
  Medicament,
  MEDICAMENT_FORMS,
  CODE_REGEX
};
