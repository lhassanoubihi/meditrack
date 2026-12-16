# MediTrack

[![MediTrack CI](https://github.com/lhassanoubihi/meditrack/actions/workflows/ci.yml/badge.svg)](https://github.com/lhassanoubihi/meditrack/actions/workflows/ci.yml)

Plateforme web full-stack de gestion médicale (**MEAN Stack : MongoDB, Express.js, Angular 17, Node.js**) conçue dans le cadre du module Génie Logiciel & Systèmes d'Information à l'**ENSAM Meknès** (Filière ILSI-4A, 2026/2027, encadrée par **Pr. S. Amri**).

**Équipe :** [Lhassan Oubihi](https://github.com/lhassanoubihi) · [Rida Dandane](https://github.com/DandaneRida)

---

## Sommaire

1. [Vue d'ensemble & Fonctionnalités](#1-vue-densemble--fonctionnalités)
2. [Architecture Technique](#2-architecture-technique)
3. [Démarrage Rapide](#3-démarrage-rapide)
4. [Configuration (`.env`)](#4-configuration-env)
5. [Comptes de Démonstration](#5-comptes-de-démonstration)
6. [Surface API REST](#6-surface-api-rest)
7. [Tests Automatisés & Qualité](#7-tests-automatisés--qualité)
8. [Structure du Projet & Documentation](#8-structure-du-projet--documentation)

---

## 1. Vue d'ensemble & Fonctionnalités

MediTrack centralise le parcours médical autour de cinq profils utilisateurs (**Administrateur, Médecin, Infirmier, Pharmacien et Patient**) avec contrôle d'accès par rôle (RBAC) côté client et serveur :

- **Authentification & Sécurité RGPD**
  - Hachage `bcryptjs`, jetons JWT, double authentification **2FA TOTP** (`speakeasy` + QR Code Google Authenticator) avec rejet des jetons temporaires `2fa_pending`.
  - Chiffrement applicatif **AES-256-GCM** des données médicales sensibles (`cin`, téléphone, allergies, antécédents) et journalisation immuable des accès dans `AuditLog`.
- **Dossiers Patients**
  - CRUD complet, recherche multi-critères avec empreinte `cinHash`, pagination, archivage logique et timeline chronologique des consultations.
- **Rendez-vous & Notifications**
  - Gestion des disponibilités hebdomadaires, vue calendrier interactive **FullCalendar**, rejet temps réel des dates/créneaux passés (`400`), verrou anti double-réservation par index unique partiel MongoDB (`409 Conflict`).
  - Rappels automatiques J-1 par e-mail (`node-cron` + Nodemailer) et SMS (Twilio avec mode `test` intégré).
- **Consultations, Ordonnances PDF & Pharmacie**
  - Saisie clinique (symptômes, diagnostic, constantes vitales), prescription dynamique multi-lignes (`FormArray`), export **PDF (`PDFKit`)** sobre sur 1 page.
  - Workflow pharmacien (`emise -> validee -> delivree`), décrémentation atomique du stock avec rollback (`409`) et alertes de seuil minimum.
- **Tableaux de Bord & Statistiques**
  - KPIs médecin temps réel et graphiques **Chart.js** par spécialité/période alimentés par des pipelines d'agrégation MongoDB.

---

## 2. Architecture Technique

| Couche | Technologies |
| :--- | :--- |
| **Frontend** | Angular 17 (Standalone Components, Lazy Loading, RxJS, Angular Material, FullCalendar 6, Chart.js) |
| **Backend** | Node.js 20, Express 4 (architecture en couches : `routes -> controllers -> services -> models`) |
| **Base de données** | MongoDB 7, Mongoose 8 (8 collections, index uniques partiels, hooks `pre('save')`) |
| **Sécurité** | JWT, `bcryptjs`, `speakeasy` / `qrcode` (2FA), AES-256-GCM, `helmet`, `cors`, `AuditLog` |
| **Services annexes** | `pdfkit` (PDF), `nodemailer` + `node-cron` (e-mails J-1), API Twilio (SMS) |
| **Tests & CI/CD** | Jest + Supertest (seuil >= 60 %), `jest-preset-angular`, Cypress E2E, GitHub Actions |
| **Conteneurisation** | Docker & Docker Compose (`mongo`, `backend`, `frontend` Nginx multi-stage) |

---

## 3. Démarrage Rapide

### Option A — Docker Compose (recommandé)

```bash
git clone https://github.com/lhassanoubihi/meditrack.git
cd meditrack
cp .env.example .env
docker compose up --build -d
docker compose exec backend npm run seed
```

- **Frontend Angular :** http://localhost:4200
- **API Backend (healthcheck) :** http://localhost:5000/api/health
- **MongoDB :** `mongodb://localhost:27017/meditrack`

Arrêt des services :
```bash
docker compose down
```

### Option B — Développement local

Prérequis : **Node.js 20+**, **npm** et **MongoDB 7** actif en local.

```bash
# 1. Variables d'environnement
cp .env.example backend/.env

# 2. Backend (port 5000)
cd backend
npm install
npm run seed
npm run dev

# 3. Frontend Angular (port 4200, dans un second terminal)
cd ../frontend
npm install
npm start
```

---

## 4. Configuration (`.env`)

| Variable | Description | Valeur par défaut |
| :--- | :--- | :--- |
| `NODE_ENV` | Environnement (`development`, `test`, `production`) | `development` |
| `PORT` | Port d'écoute Express | `5000` |
| `FRONTEND_URL` | Origine autorisée par CORS | `http://localhost:4200` |
| `MONGO_URI` | URI MongoDB (`mongodb://mongo:27017/meditrack` sous Docker) | `mongodb://localhost:27017/meditrack` |
| `JWT_SECRET` | Clé de signature JWT (32+ caractères en production) | *(à définir)* |
| `JWT_EXPIRES_IN` | Durée de validité du jeton JWT | `1d` |
| `TWO_FA_ISSUER` | Nom affiché dans Google Authenticator | `MediTrack-ENSAM` |
| `ENCRYPTION_KEY` | Clé hexadécimale 64 caractères (32 octets) AES-256-GCM | *(à définir)* |
| `EMAIL_MODE` | `test` (simulation console) ou `smtp` (envoi réel) | `test` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Paramètres serveur SMTP | `smtp.mailtrap.io:2525` |
| `REMINDER_CRON_EXPRESSION` | Expression `node-cron` des rappels J-1 | `0 8 * * *` |
| `SMS_MODE` | `test` (simulation) ou `twilio` (API Twilio réelle) | `test` |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Identifiants Twilio | *(mode test)* |

---

## 5. Comptes de Démonstration

Après exécution de `npm run seed`, les comptes suivants sont disponibles (**mot de passe commun : `MediTrack@2026`**) :

| Rôle | Nom | Email | Détails |
| :--- | :--- | :--- | :--- |
| `admin` | Admin MediTrack | `admin@meditrack.ma` | Gestion utilisateurs, audit RGPD, statistiques |
| `medecin` | Dr. Karim Alami | `dr.alami@meditrack.ma` | Cardiologie (disponibilités Lun–Ven) |
| `medecin` | Dr. Leila Mansouri | `dr.mansouri@meditrack.ma` | Pédiatrie (disponibilités Lun–Ven) |
| `infirmier` | Omar Chakir | `inf.chakir@meditrack.ma` | Suivi dossiers & consultations |
| `pharmacien` | Salma Bennani | `pharma.bennani@meditrack.ma` | Validation/délivrance ordonnances & stock |
| `patient` | Youssef Tazi | `youssef.tazi@meditrack.ma` | Dossier `CIN: AB123456` (`O+`) |
| `patient` | Nadia Idrissi | `nadia.idrissi@meditrack.ma` | Dossier `CIN: CD789012` (`A+`) |

---

## 6. Surface API REST

| Préfixe | Ressource |
| :--- | :--- |
| `/api/health` | État de santé API & MongoDB |
| `/api/auth` | Inscription, connexion JWT, configuration & vérification 2FA TOTP |
| `/api/users` | Gestion du personnel et activation/désactivation de comptes (`admin`) |
| `/api/patients` | Dossiers patients, `/me`, recherche, archivage, historique consultations |
| `/api/disponibilites` | Plages horaires hebdomadaires des médecins |
| `/api/rendezvous` | Créneaux disponibles, réservation anti-conflit, transitions de statut, rappels |
| `/api/consultations` | Comptes-rendus cliniques, diagnostics, constantes vitales |
| `/api/ordonnances` | Prescriptions, export PDF (`/:id/pdf`), validation & délivrance pharmacie |
| `/api/medicaments` | Stock pharmacie & alertes de seuil minimum |
| `/api/stats` | Tableau de bord médecin (`/dashboard`) & agrégations par spécialité (`/specialites`) |
| `/api/audit-logs` | Journal de traçabilité RGPD (`admin`) |

---

## 7. Tests Automatisés & Qualité

```bash
# Backend : lint + Jest + couverture (seuil >= 60 % dans backend/jest.config.js)
cd backend
npm run lint
npm test

# Frontend : tests unitaires Angular (jest-preset-angular) + build production
cd ../frontend
npm test
npm run build

# E2E Cypress (avec frontend actif sur http://localhost:4200)
cd ../backend && npm run seed:e2e
cd ../frontend && npm run e2e
```

---

## 8. Structure du Projet & Documentation

```text
meditrack/
├── backend/                  # API REST Node.js / Express / Mongoose + tests Jest
│   └── src/
│       ├── config/           # Configuration env & connexion MongoDB
│       ├── controllers/      # Contrôleurs HTTP
│       ├── jobs/             # Tâches planifiées (rappels RDV J-1)
│       ├── middlewares/      # Auth JWT, RBAC, AuditLog, gestion d'erreurs
│       ├── models/           # Schémas Mongoose
│       ├── routes/           # Définition des routes REST
│       ├── seeds/            # Scripts de peuplement (demo & e2e)
│       ├── services/         # Logique métier (RDV, stock atomique, PDFKit, crypto)
│       └── utils/            # Utilitaires AES-256-GCM
├── frontend/                 # Application Angular 17 Standalone + Cypress E2E
│   └── src/app/
│       ├── core/             # Guards, Interceptors, Services, Modèles, Layout
│       └── features/         # Modules métiers en Lazy Loading
├── docs/                     # Diagrammes UML/BPMN, Rapport final & Présentation PDF
├── docker-compose.yml        # Orchestration MongoDB + Backend + Frontend Nginx
└── .github/workflows/ci.yml  # Pipeline GitHub Actions
```

- **Conception UML :** [`docs/uml/DIAGRAMMES_UML_MEDITRACK.md`](docs/uml/DIAGRAMMES_UML_MEDITRACK.md)
- **Processus BPMN :** [`docs/bpmn/PROCESSUS_BPMN_MEDITRACK.md`](docs/bpmn/PROCESSUS_BPMN_MEDITRACK.md)
- **Rapport Final (PDF) :** [`docs/rapport/MediTrack_Rapport_Final.pdf`](docs/rapport/MediTrack_Rapport_Final.pdf)
- **Présentation de Soutenance (PDF) :** [`docs/rapport/MediTrack_Presentation_Soutenance.pdf`](docs/rapport/MediTrack_Presentation_Soutenance.pdf)
