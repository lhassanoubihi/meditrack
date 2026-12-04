const mongoose = require('mongoose');
const { AppError } = require('../middlewares/errorHandler.middleware');
const { Medicament, MEDICAMENT_FORMS, CODE_REGEX } = require('../models/Medicament.model');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sanitizeMedicament(doc) {
  if (!doc) return null;
  const obj = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  delete obj.__v;
  obj.isLowStock = Number(obj.quantity) <= Number(obj.minThreshold);
  return obj;
}

function validateMedicamentPayload(payload = {}, { isUpdate = false } = {}) {
  const errors = [];
  const data = {};

  if (!isUpdate || payload.name !== undefined) {
    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    if (name.length < 2) {
      errors.push('Le nom du médicament doit contenir au moins 2 caractères');
    } else {
      data.name = name;
    }
  }

  if (!isUpdate || payload.code !== undefined) {
    const code = typeof payload.code === 'string' ? payload.code.trim().toUpperCase() : '';
    if (!CODE_REGEX.test(code)) {
      errors.push('Le code médicament est invalide (3 à 30 caractères alphanumériques)');
    } else {
      data.code = code;
    }
  }

  if (payload.dci !== undefined) {
    data.dci = typeof payload.dci === 'string' ? payload.dci.trim() : '';
  }

  if (!isUpdate || payload.form !== undefined) {
    const form =
      typeof payload.form === 'string' && payload.form.trim()
        ? payload.form.trim()
        : 'Comprimé';
    if (!MEDICAMENT_FORMS.includes(form)) {
      errors.push(`Forme pharmaceutique invalide (${MEDICAMENT_FORMS.join(', ')})`);
    } else {
      data.form = form;
    }
  }

  if (payload.dosage !== undefined) {
    data.dosage = typeof payload.dosage === 'string' ? payload.dosage.trim() : '';
  }

  if (!isUpdate || payload.quantity !== undefined) {
    const quantity = Number(payload.quantity);
    if (!Number.isFinite(quantity) || quantity < 0 || !Number.isInteger(quantity)) {
      errors.push('La quantité en stock doit être un entier positif ou nul');
    } else {
      data.quantity = quantity;
    }
  }

  if (!isUpdate || payload.minThreshold !== undefined) {
    const rawThreshold = payload.minThreshold !== undefined ? payload.minThreshold : 10;
    const minThreshold = Number(rawThreshold);
    if (!Number.isFinite(minThreshold) || minThreshold < 0 || !Number.isInteger(minThreshold)) {
      errors.push('Le seuil minimum doit être un entier positif ou nul');
    } else {
      data.minThreshold = minThreshold;
    }
  }

  if (payload.unitPrice !== undefined) {
    const unitPrice = Number(payload.unitPrice);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      errors.push('Le prix unitaire doit être un nombre positif ou nul');
    } else {
      data.unitPrice = unitPrice;
    }
  }

  if (payload.expirationDate !== undefined) {
    if (payload.expirationDate === null || payload.expirationDate === '') {
      data.expirationDate = null;
    } else {
      const parsed = new Date(payload.expirationDate);
      if (Number.isNaN(parsed.getTime())) {
        errors.push('Date d\'expiration invalide');
      } else {
        data.expirationDate = parsed;
      }
    }
  }

  if (payload.isActive !== undefined) {
    data.isActive = Boolean(payload.isActive);
  }

  return { isValid: errors.length === 0, errors, data };
}

async function listMedicaments({
  search = '',
  lowStockOnly = false,
  page = 1,
  limit = 10,
  includeInactive = false
} = {}) {
  const parsedPage = Math.max(1, Number.parseInt(page, 10) || 1);
  const parsedLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 10));
  const skip = (parsedPage - 1) * parsedLimit;

  const filter = {};
  const showInactive = includeInactive === true || includeInactive === 'true';
  if (!showInactive) {
    filter.isActive = { $ne: false };
  }

  const trimmed = typeof search === 'string' ? search.trim() : '';
  if (trimmed) {
    const regex = new RegExp(escapeRegex(trimmed), 'i');
    filter.$or = [{ name: regex }, { code: regex }, { dci: regex }];
  }

  const onlyLow = lowStockOnly === true || lowStockOnly === 'true';
  if (onlyLow) {
    filter.$expr = { $lte: ['$quantity', '$minThreshold'] };
  }

  const [docs, total] = await Promise.all([
    Medicament.find(filter).sort({ name: 1 }).skip(skip).limit(parsedLimit),
    Medicament.countDocuments(filter)
  ]);

  const medicaments = (docs || []).map(sanitizeMedicament);
  const lowStockCount = medicaments.filter((m) => m.isLowStock).length;

  return {
    medicaments,
    summary: { lowStockCount },
    pagination: {
      total,
      page: parsedPage,
      limit: parsedLimit,
      totalPages: Math.max(1, Math.ceil(total / parsedLimit))
    }
  };
}

async function getMedicamentById(id) {
  if (!mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError('Identifiant médicament invalide', 400);
  }
  const med = await Medicament.findById(id);
  if (!med) {
    throw new AppError('Médicament introuvable', 404);
  }
  return sanitizeMedicament(med);
}

async function createMedicament(payload, actorId) {
  const { isValid, errors, data } = validateMedicamentPayload(payload, { isUpdate: false });
  if (!isValid) {
    throw new AppError('Données du médicament invalides', 400, errors);
  }

  const existing = await Medicament.findOne({ code: data.code });
  if (existing) {
    throw new AppError(`Un médicament avec le code '${data.code}' existe déjà`, 409);
  }

  const created = await Medicament.create({
    ...data,
    createdBy: actorId,
    updatedBy: actorId
  });

  return sanitizeMedicament(created);
}

async function updateMedicament(id, payload, actorId) {
  if (!mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError('Identifiant médicament invalide', 400);
  }

  const { isValid, errors, data } = validateMedicamentPayload(payload, { isUpdate: true });
  if (!isValid) {
    throw new AppError('Données de mise à jour invalides', 400, errors);
  }

  const med = await Medicament.findById(id);
  if (!med) {
    throw new AppError('Médicament introuvable', 404);
  }

  if (data.code && data.code !== med.code) {
    const duplicate = await Medicament.findOne({ code: data.code, _id: { $ne: med._id } });
    if (duplicate) {
      throw new AppError(`Un autre médicament utilise déjà le code '${data.code}'`, 409);
    }
  }

  Object.assign(med, data, { updatedBy: actorId });
  await med.save();
  return sanitizeMedicament(med);
}

async function deleteMedicament(id) {
  if (!mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError('Identifiant médicament invalide', 400);
  }
  const deleted = await Medicament.findByIdAndDelete(id);
  if (!deleted) {
    throw new AppError('Médicament introuvable', 404);
  }
  return sanitizeMedicament(deleted);
}

module.exports = {
  sanitizeMedicament,
  validateMedicamentPayload,
  listMedicaments,
  getMedicamentById,
  createMedicament,
  updateMedicament,
  deleteMedicament
};
