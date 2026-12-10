# MediTrack — Plateforme de Gestion Médicale en Ligne

[![MediTrack CI](https://github.com/lhassanoubihi/meditrack/actions/workflows/ci.yml/badge.svg)](https://github.com/lhassanoubihi/meditrack/actions/workflows/ci.yml)

> **Projet 2 — Systèmes d'Information (Méthode Agile SCRUM sous Jira)**  
> **Établissement :** École Nationale Supérieure d'Arts et Métiers (ENSAM Meknès)  
> **Filière :** Ingénierie des Logiciels et des Systèmes d'Information — ILSI-4A  
> **Année Universitaire :** 2026 / 2027  
> **Encadrant :** Pr. S. Amri  
> **Équipe :** Rida Dandane (Full-Stack) · Lhassan Oubihi (Full-Stack)

---

## 1. Contexte & Objectifs

Les établissements de santé font face à une gestion complexe des dossiers patients, des rendez-vous et des ordonnances. **MediTrack** est une plateforme web de gestion médicale permettant aux **médecins, infirmiers, pharmaciens, administrateurs et patients** d'interagir dans un environnement sécurisé et centralisé.

### Fonctionnalités clés
- **Authentification & Sécurité RGPD** : JWT, `bcryptjs`, Double Authentification **2FA TOTP** (Google Authenticator), RBAC 5 rôles, chiffrement **AES-256-GCM** des données sensibles et journal d'**AuditLog**.
- **Dossier Patient** : CRUD complet, recherche/pagination, archivage logique, consultation par rôle et timeline d'historique médical.
- **Rendez-vous & Notifications** : disponibilités médecins, calendrier **FullCalendar**, anti double-réservation (`409 Conflict` + index unique partiel MongoDB), rappels automatiques Email (`node-cron` + Nodemailer) et SMS (Twilio).
- **Consultations, Ordonnances PDF & Pharmacie** : comptes-rendus cliniques, ordonnances numériques exportables en **PDF (`PDFKit`)**, validation/délivrance pharmacien (`émise → validée → délivrée`), décrémentation atomique du stock avec rollback (`409`) et alertes visuelles de seuil minimum.
- **Statistiques & Tableaux de bord** : KPIs médecin en temps réel et graphiques **Chart.js** par spécialité/période (pipelines d'agrégation MongoDB).

---

## 2. Architecture Technique (MEAN Stack + Docker + CI/CD)

| Couche | Technologies |
| :--- | :--- |
| **Frontend** | Angular 17 (Standalone Components, TypeScript, RxJS, Angular Material, FullCalendar, Chart.js) |
| **Backend** | Node.js 20 + Express.js 4 (REST API en couches : `routes / controllers / services / models`) |
| **Base de données** | MongoDB 7 (Mongoose 8 ODM) |
| **Sécurité** | JWT, `bcryptjs`, 2FA TOTP (`speakeasy` + `qrcode`), AES-256-GCM, `helmet`, `AuditLog` |
| **Notifications** | Nodemailer + `node-cron` (rappels J-1) + Twilio SMS (mode `test` par défaut) |
| **Génération PDF** | `pdfkit` (`GET /api/ordonnances/:id/pdf`) |
| **Tests & Qualité** | Jest + Supertest (couverture backend ≥ 60 %), Jest Angular (`jest-preset-angular`), Cypress E2E, GitHub Actions CI |
| **Conteneurisation** | Docker + Docker Compose (`mongo`, `backend`, `frontend` Nginx multi-stage) |
| **Gestion de projet** | Jira Software — Board Scrum : https://lhassanoubihi.atlassian.net/jira/software/projects/MED/boards/68 (Clé `MED`, 5 Sprints, 34 Stories, 103 Sous-tâches) |

---

## 3. Installation & Démarrage

### Option A — Démarrage Rapide avec Docker (Recommandé)

```bash
git clone https://github.com/lhassanoubihi/meditrack.git
cd meditrack
cp .env.example .env
docker compose up --build -d
```

Initialiser la base de données avec les comptes et données de démonstration :
```bash
docker compose exec backend npm run seed
```

Services exposés :
- **Frontend Angular (Nginx) :** `http://localhost:4200`
- **API Backend Express :** `http://localhost:5000/api/health`
- **MongoDB :** `mongodb://localhost:27017/meditrack`

Pour arrêter les conteneurs :
```bash
docker compose down
```

### Option B — Développement Local (sans Docker)

Prérequis : **Node.js 20+**, **npm**, **MongoDB 7** actif en local (`mongodb://localhost:27017/meditrack`).

```bash
# 1. Configurer les variables d'environnement
cp .env.example backend/.env

# 2. Backend (port 5000)
cd backend
npm install
npm run seed        # Peupler les comptes et données de démo
npm run dev

# 3. Frontend Angular (port 4200, dans un second terminal)
cd ../frontend
npm install
npm start
```

---

## 4. Variables d'Environnement (`.env.example`)

| Variable | Description | Valeur par défaut |
| :--- | :--- | :--- |
| `NODE_ENV` | Environnement (`development`, `test`, `production`) | `development` |
| `PORT` | Port d'écoute de l'API Express | `5000` |
| `FRONTEND_URL` | Origine autorisée CORS | `http://localhost:4200` |
| `MONGO_URI` | URI MongoDB (Docker : `mongodb://mongo:27017/meditrack`) | `mongodb://localhost:27017/meditrack` |
| `JWT_SECRET` | Clé secrète de signature des tokens JWT (≥ 32 car.) | *(à définir)* |
| `JWT_EXPIRES_IN` | Durée de validité du JWT | `1d` |
| `TWO_FA_ISSUER` | Nom de l'émetteur TOTP (Google Authenticator) | `MediTrack-ENSAM` |
| `ENCRYPTION_KEY` | Clé hexadécimale 64 car. (32 octets) pour AES-256-GCM | *(à définir)* |
| `EMAIL_MODE` | Mode email (`test` = simulation console, `smtp` = réel) | `test` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Configuration serveur SMTP (ex. Mailtrap) | `smtp.mailtrap.io:2525` |
| `REMINDER_CRON_EXPRESSION` | Planification `node-cron` des rappels J-1 | `0 8 * * *` |
| `SMS_MODE` | Mode SMS (`test` = mock, `twilio` = API Twilio) | `test` |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Identifiants Twilio | *(mode test)* |

---

## 5. Comptes de Démonstration (`npm run seed`)

Après avoir exécuté `npm run seed` dans `backend/`, les comptes suivants sont disponibles (**mot de passe commun : `MediTrack@2026`**) :

| Rôle | Nom | Email | Mot de passe | Spécialité / Remarque |
| :--- | :--- | :--- | :--- | :--- |
| **Admin** | Admin MediTrack | `admin@meditrack.ma` | `MediTrack@2026` | Gestion utilisateurs, audit, stats |
| **Médecin** | Dr. Karim Alami | `dr.alami@meditrack.ma` | `MediTrack@2026` | Cardiologie (disponibilités Lun–Ven) |
| **Médecin** | Dr. Leila Mansouri | `dr.mansouri@meditrack.ma` | `MediTrack@2026` | Pédiatrie (disponibilités Lun–Ven) |
| **Infirmier** | Omar Chakir | `inf.chakir@meditrack.ma` | `MediTrack@2026` | Suivi dossiers & consultations |
| **Pharmacien** | Salma Bennani | `pharma.bennani@meditrack.ma` | `MediTrack@2026` | Validation ordonnances & gestion stock |
| **Patient** | Youssef Tazi | `youssef.tazi@meditrack.ma` | `MediTrack@2026` | Dossier `CIN: AB123456` (`O+`) |
| **Patient** | Nadia Idrissi | `nadia.idrissi@meditrack.ma` | `MediTrack@2026` | Dossier `CIN: CD789012` (`A+`) |

Le seed crée également **2 dossiers patients**, **4 médicaments** (dont 2 sous le seuil d'alerte), **4 rendez-vous**, **2 consultations** et **2 ordonnances** (`émise` et `validée`).

---

## 6. Tests Automatisés & Couverture

### Backend (Jest + Supertest — Seuil ≥ 60 % imposé dans `backend/jest.config.js`)
```bash
cd backend
npm run lint
npm test
```

### Frontend Angular (Jest + `jest-preset-angular`)
```bash
cd frontend
npm test
npm run build
```

### Tests End-to-End (Cypress)
```bash
# 1. Préparer les données E2E (inclut un médecin avec 2FA activé)
cd backend && npm run seed:e2e

# 2. Lancer les tests Cypress headless (avec le frontend sur http://localhost:4200)
cd ../frontend && npm run e2e
```

---

## 7. Organisation Agile SCRUM (5 Sprints · 22 nov. → 13 déc. 2026)

| Sprint | Période | Epics | Stories |
| :--- | :---: | :---: | :--- |
| **Sprint 1** | 22–25 nov. | `E1` | `US-01` → `US-07` : MEAN Docker, CI GitHub Actions, Auth JWT + 2FA, Rôles, Comptes personnel |
| **Sprint 2** | 26–29 nov. | `E2` | `US-08` → `US-14` : CRUD Dossier Patient, recherche/pagination, archivage, UI rôle, RGPD AES-256-GCM + Audit |
| **Sprint 3** | 30 nov.–03 déc. | `E3` | `US-15` → `US-21` : Disponibilités, RDV, Statuts, FullCalendar, Nodemailer/cron, Twilio, Anti-conflit 409 |
| **Sprint 4** | 04–07 déc. | `E4`, `E5` | `US-22` → `US-28` : Consultations, Ordonnances PDF, Historique, Pharmacie & Stock + alerte seuil |
| **Sprint 5** | 08–13 déc. | `E6`, `E7` | `US-29` → `US-34` : Dashboard médecin, Chart.js par spécialité, Cypress E2E, Jest ≥ 60 %, Seed & Rapport 15–20p |

### Documentation & Plannings
- **Backlog CSV officiel (144 lignes) :** [`docs/jira/meditrack_backlog_officiel.csv`](docs/jira/meditrack_backlog_officiel.csv)
- **Calendrier global (21 jours) :** [`docs/planning/PLANNING_GLOBAL_21_JOURS.md`](docs/planning/PLANNING_GLOBAL_21_JOURS.md)
- **Planning Lhassan Oubihi :** [`docs/planning/PLANNING_LHASSAN.md`](docs/planning/PLANNING_LHASSAN.md)
- **Planning Rida Dandane :** [`docs/planning/PLANNING_RIDA.md`](docs/planning/PLANNING_RIDA.md)
- **Guide SCRUM Jira :** [`docs/jira/GUIDE_SCRUM_JIRA.md`](docs/jira/GUIDE_SCRUM_JIRA.md)

### Convention Git & Smart Commits Jira
- `main` : Releases stables par sprint (`v0.1-sprint1` → `v1.0-final`)
- `develop` : Intégration des Pull Requests
- `feature/MED-<id>-us<num>-<description>` : Une branche par User Story Jira

---

*Projet réalisé dans le cadre du module Génie Logiciel — ENSAM Meknès (ILSI-4A) — 2026/2027.*
