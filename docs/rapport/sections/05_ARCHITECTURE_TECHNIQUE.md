# Chapitre 5 — Architecture Technique, Sécurité & API REST

> **Contribution :** Rida Dandane (`US-34-T2` / `MED-142` — Section 5 du rapport final MediTrack · cible : 1,5 à 2 pages).

---

## 5.1 Architecture Applicative MEAN Conteneurisée

MediTrack repose sur une architecture **3 tiers découplée** basée sur la stack **MEAN** (**M**ongoDB 7, **E**xpress.js, **A**ngular 17, **N**ode.js 20), intégralement orchestrée via **Docker Compose** (`docker-compose.yml`) sur un réseau isolé `meditrack-net` (driver `bridge`).

| Service Docker | Image / Build | Port exposé | Responsabilité principale | Healthcheck |
| :--- | :--- | :---: | :--- | :--- |
| **`meditrack-frontend`** | Multi-stage `node:20-alpine` → `nginx:alpine` | `4200 → 80` | SPA Angular 17 + Angular Material servie par Nginx, reverse-proxy `/api/*` vers le backend | `wget -qO- http://localhost:80/` (15 s) |
| **`meditrack-backend`** | `node:20-alpine` (exécution non-root `USER node`) | `5000 → 5000` | API REST Express, sécurité JWT/2FA/RBAC, chiffrement AES-256-GCM, PDFKit, tâches `node-cron` | `wget -qO- http://localhost:5000/api/health` (15 s) |
| **`meditrack-mongo`** | `mongo:7` | `27017 → 27017` | Persistance NoSQL (8 collections Mongoose), volume persistant `mongo_data:/data/db` | `mongosh --eval "db.adminCommand('ping').ok"` (10 s) |

Le démarrage est **ordonnancé par dépendances saines** (`depends_on: condition: service_healthy`) : MongoDB valide son `ping` avant le lancement de l'API Express, puis le backend expose `/api/health` (`200 OK`) avant l'activation de Nginx. Côté frontend, `nginx.conf` assure simultanément le routage SPA (`try_files $uri $uri/ /index.html`) et le proxy inverse transparent de toutes les requêtes `/api/` vers `http://backend:5000/api/`, éliminant tout problème CORS en production.

```mermaid
flowchart LR
    User["Navigateur Client\n(Admin, Médecin, Infirmier,\nPatient, Pharmacien)"] -->|HTTP :4200| Front["meditrack-frontend\nAngular 17 + Material\nNginx Alpine (Multi-Stage)"]
    Front -->|Reverse-Proxy /api/* :5000| Back["meditrack-backend\nNode.js 20 Alpine (USER node)\nExpress REST API"]
    Back -->|Mongoose ODM :27017| DB[("meditrack-mongo\nMongoDB 7\nVolume: mongo_data")]
    Back -.->|SMTP / node-cron J-1| Mail["Nodemailer\n(Confirmation & Rappels)"]
    Back -.->|HTTPS REST (non bloquant)| SMS["Twilio SMS\n(Mode Test / Live)"]
```

*(Figure à intégrer dans le PDF final : `docs/rapport/conception-si/png/architecture_mean_docker.png`.)*

---

## 5.2 Architecture Interne en Couches (Backend & Frontend)

### Backend Modulaire (Express + Mongoose)
Le serveur backend (`backend/src/`) suit une séparation stricte en **6 couches** garantissant la testabilité unitaire hors base de données et la maintenabilité :

1. **`config/`** : chargement validé des variables d'environnement (`env.js`) et connexion résiliente MongoDB (`database.js`).
2. **`routes/`** : montage modulaire sur `/api` (`routes/index.js` : `/health`, `/auth`, `/users`, `/patients`, `/audit-logs`, `/disponibilites`, `/rendezvous`, `/sms`, `/consultations`, `/ordonnances`, `/medicaments`, `/stats`).
3. **`middlewares/`** : durcissement HTTP (`helmet`, `cors`), authentification JWT (`authenticate`), autorisation par rôle (`authorize(...roles)`), journalisation RGPD asynchrone (`auditLogger`), gestion centralisée des routes inconnues (`notFound`) et des erreurs typées (`AppError` / `errorHandler`).
4. **`controllers/`** : validation du contrat HTTP, extraction des paramètres et formatage uniforme des réponses `{ status, message?, data }`.
5. **`services/`** : cœur métier découplé de HTTP (authentification & 2FA, dossiers patients chiffrés, anti double-booking, e-mails Nodemailer, SMS Twilio, génération PDFKit, décrémentation atomique du stock, agrégations statistiques MongoDB) et tâches planifiées (`jobs/reminder.job.js` via `node-cron`).
6. **`models/`** : **8 schémas Mongoose** (`User`, `Patient`, `AuditLog`, `Disponibilite`, `RendezVous`, `Consultation`, `Ordonnance`, `Medicament`) enrichis d'index métiers (dont les index uniques partiels `uniq_active_doctor_date_slot` et `uniq_consultation_rendezvous`).

*(Figure à intégrer dans le PDF final : `docs/rapport/conception-si/png/architecture_backend_layers.png`.)*

### Frontend Standalone Angular 17
Le frontend (`frontend/src/app/`) exploite l'architecture **Standalone Components** d'Angular 17.3 et **Angular Material** :
- **Couche `core/` :** `AuthService` (session JWT réactive via `BehaviorSubject`), intercepteur HTTP fonctionnel `jwtInterceptor` (injection automatique du header `Bearer` et déconnexion sur `401`), gardes fonctionnels `authGuard`, `guestGuard` (empêchant l'accès à `/login` une fois connecté) et `roleGuard` (contrôle RBAC côté route), plus services REST dédiés (`PatientService`, `RendezVousService`, `ConsultationService`, `OrdonnanceService`, `MedicamentService`, `StatsService`).
- **Couche `features/` (lazy loading intégral) :** chaque module métier (`auth`, `admin`, `patients`, `rendezvous`, `consultations`, `ordonnances`, `pharmacy`, `dashboard`) est chargé à la demande via `loadChildren` / `loadComponent`. Ainsi, les bibliothèques volumineuses (**FullCalendar** `75 kB` gzippé et **Chart.js** `67 kB` gzippé) n'impactent jamais le bundle initial qui reste maîtrisé à **164 kB transférés**.

---

## 5.3 Sécurité Applicative & Conformité RGPD

Les données médicales relevant de la catégorie des données sensibles (RGPD / Loi marocaine 09-08), MediTrack met en œuvre une **défense en profondeur à 5 niveaux** :

| Niveau de sécurité | Mécanisme implémenté | Fichiers clés |
| :--- | :--- | :--- |
| **1. Identité & Mots de passe** | Hachage irréversible `bcryptjs` (10 rounds, hook `pre('save')`), politique de complexité stricte, exclusion systématique `select: false` des secrets et `toJSON` sanitizer. | `User.model.js`, `auth.service.js` |
| **2. Authentification forte (2FA)** | Double facteur **TOTP** conforme RFC 6238 (`speakeasy` + QR code `qrcode`) avec jeton temporaire à portée réduite (`tempToken`, 5 min) avant émission du JWT final. | `twoFactor.service.js`, `auth.routes.js` |
| **3. Contrôle d'accès (RBAC)** | Matrice stricte sur **5 rôles** (`admin`, `medecin`, `infirmier`, `pharmacien`, `patient`), appliquée côté API (`authorize` + scoping propriétaire dans les services) et côté UI (`roleGuard`). | `auth.middleware.js`, `role.guard.ts` |
| **4. Chiffrement RGPD au repos** | Chiffrement applicatif authentifié **AES-256-GCM** (IV aléatoire 12 octets + AuthTag 16 octets) des données sensibles patient (`cin`, antécédents, allergies, notes) + **index aveugle HMAC-SHA-256** (`cinHash`) permettant l'unicité et la recherche exacte sans exposer le CIN en clair. | `crypto.util.js`, `Patient.model.js` |
| **5. Traçabilité & Durcissement** | Piste d'audit immuable `AuditLog` (`PATIENT_*`, `CONSULTATION_*`, `ORDONNANCE_*`, `ORDONNANCE_PDF_DOWNLOAD`), en-têtes `helmet`, `Cache-Control: no-store` sur les flux PDF médicaux, conteneur backend non-root (`USER node`). | `audit.middleware.js`, `AuditLog.model.js` |

*(Figure à intégrer dans le PDF final : `docs/rapport/conception-si/png/rgpd_chiffrement_audit.png`.)*

---

## 5.4 Synthèse des Endpoints API REST

| Domaine | Préfixe | Endpoints principaux | Rôles autorisés |
| :--- | :--- | :--- | :--- |
| **Santé & Auth** | `/api/health`, `/api/auth` | `GET /health`, `POST /register`, `/login`, `GET /me`, `POST /2fa/setup`, `/enable`, `/verify`, `/disable` | Public / Authentifié |
| **Personnel** | `/api/users` | `GET /`, `POST /`, `PATCH /:id/status` | `admin` |
| **Patients & Audit** | `/api/patients`, `/api/audit-logs` | `POST /`, `GET /`, `GET /me`, `GET /:id`, `GET /:id/consultations`, `PUT /:id`, `PATCH /:id/archive`, `GET /audit-logs` | `admin`, `medecin`, `infirmier` *(et `patient` sur son propre dossier)* |
| **Agenda & RDV** | `/api/disponibilites`, `/api/rendezvous`, `/api/sms` | CRUD `/disponibilites`, `GET /doctors`, `GET /slots`, `POST/GET /rendezvous`, `PATCH /:id/statut`, `POST /reminders/run`, `POST /sms/test` | Selon rôle (patient : propres RDV ; médecin : ses RDV & créneaux) |
| **Clinique & PDF** | `/api/consultations`, `/api/ordonnances` | `POST/GET/PUT /consultations`, `POST/GET /ordonnances`, `GET /ordonnances/:id/pdf` (**PDFKit**), `PATCH /ordonnances/:id/statut` | `medecin`, `admin` (création) · `pharmacien` (validation/délivrance) · `patient` (lecture/PDF propre) |
| **Pharmacie** | `/api/medicaments` | `GET/POST/PUT/DELETE /medicaments` (filtre `lowStockOnly`, décrémentation atomique à la délivrance) | `pharmacien`, `admin` (écriture) · lecture staff médical |
| **Analytics & BI** | `/api/stats` | `GET /stats/dashboard` (KPI médecin/admin), `GET /stats/specialites` (pipelines MongoDB `$lookup`/`$group` pour Chart.js) | `medecin`, `admin` |
