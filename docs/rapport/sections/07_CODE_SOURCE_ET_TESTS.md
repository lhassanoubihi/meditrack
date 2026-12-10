# Chapitre 7 — Extraits de Code Commentés & Stratégie de Tests

> **Contribution :** Rida Dandane (`US-34-T2` / `MED-142` — Section 7 du rapport final MediTrack · cible : 2,5 à 3 pages).

---

## 7.1 Stratégie d'Assurance Qualité & Couverture Automatisée

MediTrack combine **3 niveaux complémentaires de tests automatisés** exécutés en local et en intégration continue (`GitHub Actions`), dépassant largement le seuil académique de **60 %** imposé par le cahier des charges :

| Niveau de test | Outillage | Suites & Tests | Résultat / Couverture vérifiée |
| :--- | :--- | :---: | :--- |
| **1. Unitaires & Intégration Backend** | **Jest 29** + **Supertest** (`coverageThreshold: 60 %`) | **30 suites · 205 tests** | **100 % PASS** — **88,02 % Statements · 71,13 % Branches · 93,57 % Functions · 88,38 % Lines** |
| **2. Unitaires Frontend Angular** | **Jest 29** + **`jest-preset-angular`** (`jsdom`) | **7 suites · 16 tests** | **100 % PASS** — Guards (`roleGuard`), `jwtInterceptor`, `AuthService`, `Login`, `StockManagement`, `DoctorDashboard`, `SpecialtyStats` |
| **3. End-to-End (E2E) Complet** | **Cypress 16** + seed idempotent (`npm run seed:e2e`) | **1 scénario complet** | Parcours clinique de bout en bout : `Login 2FA → Dashboard → RDV → Consultation → Ordonnance` |

### Détail de la couverture Jest Backend par couche (`npm test`)

| Couche Backend (`backend/src/`) | % Statements | % Branches | % Functions | % Lines |
| :--- | :---: | :---: | :---: | :---: |
| **`routes/`** (13 fichiers de routes REST) | **100,00 %** | **100,00 %** | **100,00 %** | **100,00 %** |
| **`utils/`** (`crypto.util.js` AES-256-GCM) | **94,73 %** | **87,17 %** | **100,00 %** | **94,54 %** |
| **`controllers/`** (10 contrôleurs HTTP) | **91,23 %** | **75,00 %** | **98,03 %** | **91,23 %** |
| **`services/`** (14 services métier, dont `PDFKit`, `stats`, `2FA`) | **85,30 %** | **70,10 %** | **93,60 %** | **85,80 %** |
| **GLOBAL PROJET** *(seuil bloquant CI : `>= 60 %`)* | **88,02 %** | **71,13 %** | **93,57 %** | **88,38 %** |

*(Capture du rapport LCOV HTML synchronisée dans `docs/rapport/screenshots/07_github_ci_tests/jest_lcov_report/index.html`.)*

---

## 7.2 Extraits de Code Source Clés Commentés

Les 8 extraits ci-dessous illustrent les mécanismes critiques de sécurité, d'intégrité concurrentielle, de conformité RGPD, de génération documentaire et d'analytique implémentés dans MediTrack.

### Extrait 1 — Authentification JWT & Matrice RBAC (`US-04`, `US-05`)
**Fichier :** `backend/src/middlewares/auth.middleware.js`

```javascript
function authenticate(req, _res, next) {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    return next(new AppError('Token d\'authentification manquant ou invalide', 401));
  }
  const payload = jwt.verify(authHeader.slice(7).trim(), env.jwtSecret);
  if (payload.type === '2fa_pending') {
    return next(new AppError('Validation 2FA requise pour accéder à cette ressource', 401));
  }
  req.user = { id: payload.sub, email: payload.email, role: payload.role };
  return next();
}

function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) return next(new AppError('Authentification requise', 401));
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('Accès refusé : privilèges insuffisants', 403));
    }
    return next();
  };
}
```
> **Analyse :** Séparation stricte entre `401 Unauthorized` (absence/expiration du JWT ou jeton intermédiaire `2fa_pending` bloqué avant validation du code TOTP) et `403 Forbidden` (rôle insuffisant). La factory `authorize(...)` rend les permissions lisibles directement dans chaque fichier de routes.

---

### Extrait 2 — Double Authentification TOTP (`US-06`)
**Fichier :** `backend/src/services/twoFactor.service.js`

```javascript
async function setupTwoFactor(userId) {
  const secret = speakeasy.generateSecret({
    length: 20,
    name: `MediTrack (${user.email})`,
    issuer: 'MediTrack'
  });
  user.twoFactorSecret = secret.base32;
  await user.save();
  const qrCodeDataUrl = await QRCode.toDataURL(secret.otpauth_url);
  return { secret: secret.base32, otpauthUrl: secret.otpauth_url, qrCodeDataUrl };
}

function verifyTotpCode(secretBase32, code) {
  return speakeasy.totp.verify({
    secret: secretBase32,
    encoding: 'base32',
    token: String(code || '').replace(/\s+/g, ''),
    window: 1 // Tolérance ±30 s face à une légère dérive d'horloge client
  });
}
```
> **Analyse :** Conforme à la RFC 6238 (compatible Google Authenticator / Authy). Le secret `twoFactorSecret` est stocké avec `select: false` et le 2FA n'est activé qu'après confirmation d'un premier code OTP valide.

---

### Extrait 3 — Chiffrement RGPD AES-256-GCM & Index Aveugle `cinHash` (`US-14`)
**Fichier :** `backend/src/utils/crypto.util.js`

```javascript
function encryptText(plainText) {
  const iv = crypto.randomBytes(12); // IV aléatoire 96 bits unique par chiffrement
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag(); // Tag 128 bits garantissant l'intégrité
  return `enc:v1:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

function hashSearchValue(value) {
  return crypto
    .createHmac('sha256', getEncryptionKey())
    .update(String(value).trim().toUpperCase())
    .digest('hex'); // Permet l'unicité MongoDB et la recherche CIN sans exposer le texte clair
}
```
> **Analyse :** Répond au paradoxe sécurité/requêtage des bases NoSQL : les champs sensibles (`cin`, antécédents, allergies, notes) sont chiffrés de façon probabiliste (deux valeurs identiques donnent deux chiffrés distincts grâce à l'IV aléatoire), tandis que l'index aveugle `cinHash` préserve l'unicité et la recherche exacte O(log n).

---

### Extrait 4 — Protection Anti Double-Booking (`US-21`)
**Fichiers :** `backend/src/models/RendezVous.model.js` & `backend/src/services/rendezvous.service.js`

```javascript
// 1. Index composé unique partiel MongoDB : libère automatiquement tout créneau annulé/refusé
rendezVousSchema.index(
  { doctorId: 1, date: 1, startTime: 1 },
  {
    name: 'uniq_active_doctor_date_slot',
    unique: true,
    partialFilterExpression: { status: { $in: ['en_attente', 'confirme'] } }
  }
);

// 2. Verrou atomique applicatif + mappage E11000 -> HTTP 409 Conflict
if (inFlightSlotLocks.has(slotLockKey)) throw createSlotConflictError({ doctorId, date, startTime });
inFlightSlotLocks.add(slotLockKey);
try {
  created = await RendezVous.create({ ... });
} catch (err) {
  if (isDuplicateSlotMongoError(err)) throw createSlotConflictError({ doctorId, date, startTime });
  throw err;
} finally {
  inFlightSlotLocks.delete(slotLockKey);
}
```
> **Analyse :** Double défense en profondeur validée par des tests de concurrence `Promise.all` : l'index partiel garantit l'unicité même en déploiement multi-instances tout en réouvrant immédiatement le créneau dès qu'un RDV est annulé ou refusé.

---

### Extrait 5 — Rappels Automatisés J-1 (`node-cron` + Nodemailer/Twilio) (`US-19`, `US-20`)
**Fichier :** `backend/src/jobs/reminder.job.js`

```javascript
async function runAppointmentRemindersJob({ referenceDate = new Date() } = {}) {
  const targetDate = getTomorrowDateString(referenceDate); // YYYY-MM-DD (J+1)
  const appointments = await RendezVous.find({
    date: targetDate,
    status: 'confirme',
    reminderEmailSent: { $ne: true } // Idempotence : aucun double rappel possible
  }).populate('doctorId', 'firstName lastName specialite email')
    .populate('patientId', 'firstName lastName contact userId');

  for (const rdv of appointments) {
    await emailService.sendAppointmentReminderEmail(rdv); // Non bloquant
    if (!rdv.reminderSmsSent) await smsService.sendAppointmentReminderSms(rdv);
  }
}
```
> **Analyse :** Planifiée quotidiennement à 8h00 (`0 8 * * *`) et déclenchable à la demande via `POST /api/rendezvous/reminders/run` (Admin). Toute erreur SMTP ou Twilio est capturée proprement sans jamais interrompre le flux métier.

---

### Extrait 6 — Génération d'Ordonnance PDF en Mémoire (`PDFKit`) (`US-24`)
**Fichiers :** `backend/src/services/ordonnancePdf.service.js` & `ordonnance.controller.js`

```javascript
function generateOrdonnancePdfBuffer(ordonnance) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    // En-tête clinique MediTrack, cartes Médecin/Patient, tableau paginé des médicaments,
    // notes, signature numérique et numérotation des pages via bufferedPageRange()
    doc.end();
  });
}

async function downloadPdf(req, res, next) {
  const ordonnance = await ordonnanceService.getOrdonnanceById(req.params.id, req.user); // RBAC strict
  const pdfBuffer = await ordonnancePdfService.generateOrdonnancePdfBuffer(ordonnance);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${buildOrdonnancePdfFilename(ordonnance)}"`);
  res.setHeader('Cache-Control', 'no-store'); // Aucune mise en cache navigateur
  return res.status(200).send(pdfBuffer);
}
```
> **Analyse :** Génération 100 % en mémoire (`Buffer`, aucun fichier temporaire disque), polices natives portables en conteneur Alpine, réutilisation du RBAC `getOrdonnanceById` (`403` si un patient cible un dossier tiers) et audit RGPD `ORDONNANCE_PDF_DOWNLOAD`.

---

### Extrait 7 — Validation Pharmacien & Décrémentation Atomique du Stock (`US-26`, `US-28`)
**Fichier :** `backend/src/services/ordonnance.service.js`

```javascript
const ALLOWED_ORDONNANCE_TRANSITIONS = Object.freeze({
  emise: ['validee', 'delivree'],
  validee: ['delivree'],
  delivree: [] // Refus HTTP 409 en cas de tentative de double délivrance
});

async function decrementStockForOrdonnance(ordonnance, actorId) {
  const decremented = [], stockAlerts = [];
  try {
    for (const item of ordonnance.items || []) {
      if (!item?.medicamentId) continue;
      const qty = Math.max(1, Number(item.quantity) || 1);
      const updated = await Medicament.findOneAndUpdate(
        { _id: item.medicamentId, quantity: { $gte: qty } }, // Garde atomique anti stock négatif
        { $inc: { quantity: -qty }, $set: { updatedBy: actorId } },
        { new: true }
      );
      if (!updated) throw new AppError('Stock insuffisant', 409);
      decremented.push({ medicamentId: item.medicamentId, qty });
      if (Number(updated.quantity) <= Number(updated.minThreshold)) {
        stockAlerts.push({ medicamentId: String(updated._id), name: updated.name, quantity: updated.quantity });
      }
    }
  } catch (err) {
    // Rollback compensatoire des lignes déjà décrémentées dans le lot
    for (const entry of decremented) {
      await Medicament.findOneAndUpdate({ _id: entry.medicamentId }, { $inc: { quantity: entry.qty } });
    }
    throw err;
  }
  return stockAlerts;
}
```
> **Analyse :** Combine une machine à états stricte (`emise → validee → delivree`) et une décrémentation conditionnelle atomique avec rollback compensatoire, empêchant à la fois les stocks négatifs et les états partiels incohérents sur une ordonnance multi-lignes.

---

### Extrait 8 — Pipelines d'Agrégation MongoDB & Graphiques `Chart.js` (`US-30`)
**Fichiers :** `backend/src/services/stats.service.js` & `specialty-stats.component.ts`

```javascript
const rdvBySpecialtyPipeline = [
  ...(Object.keys(rdvMatch).length > 0 ? [{ $match: rdvMatch }] : []),
  { $lookup: { from: 'users', localField: 'doctorId', foreignField: '_id', as: 'doctor' } },
  { $unwind: { path: '$doctor', preserveNullAndEmptyArrays: true } },
  {
    $addFields: {
      specialty: {
        $cond: [
          { $and: [{ $ne: ['$doctor.specialite', null] }, { $ne: ['$doctor.specialite', ''] }] },
          '$doctor.specialite',
          'Médecine générale'
        ]
      }
    }
  },
  {
    $group: {
      _id: '$specialty',
      rendezVousCount: { $sum: 1 },
      confirmedCount: { $sum: { $cond: [{ $eq: ['$status', 'confirme'] }, 1, 0] } },
      completedCount: { $sum: { $cond: [{ $eq: ['$status', 'termine'] }, 1, 0] } },
      cancelledCount: { $sum: { $cond: [{ $in: ['$status', ['annule', 'refuse']] }, 1, 0] } }
    }
  },
  { $sort: { rendezVousCount: -1, _id: 1 } }
];
```
> **Analyse :** Les 6 pipelines analytiques (`RendezVous`, `Consultation`, `User`, tendance mensuelle et distribution des statuts) sont exécutés en parallèle côté MongoDB via `Promise.all` et restitués côté Angular dans 3 graphiques **Chart.js** lazy-loadés (`bar`, `doughnut`, `line`) avec libération mémoire dans `ngOnDestroy`.
