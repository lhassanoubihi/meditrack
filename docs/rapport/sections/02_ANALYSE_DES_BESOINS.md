# Chapitre 2 — Analyse des Besoins

## 2.1 Identification des Acteurs et Matrice RBAC

La plateforme MediTrack gère **5 rôles distincts**, protégés en double couche (Guards Angular côté client + Middlewares `authenticate` / `authorize` côté API Express) :

| Rôle | Responsabilités principales | Accès clés |
| :--- | :--- | :--- |
| **Administrateur (`admin`)** | Gestion des comptes personnel, supervision globale, audit RGPD, statistiques | `/admin/users`, `/api/audit-logs`, `/api/stats/*` |
| **Médecin (`medecin`)** | Disponibilités, validation RDV, dossiers patients, consultations, ordonnances PDF, KPIs | `/medecin`, `/patients`, `/consultations`, `/ordonnances` |
| **Infirmier (`infirmier`)** | Consultation et mise à jour des dossiers patients, suivi des consultations | `/infirmier`, `/patients`, `/rendezvous` |
| **Pharmacien (`pharmacien`)** | Validation et délivrance des ordonnances, gestion du stock médicaments & alertes seuil | `/pharmacien`, `/ordonnances`, `/pharmacy/stock` |
| **Patient (`patient`)** | Inscription/login, consultation de son dossier personnel, prise de RDV, téléchargement PDF | `/patient/dossier`, `/rendezvous`, `/ordonnances` |

---

## 2.2 Besoins Fonctionnels (7 Epics · 34 User Stories · 140 Story Points)

| Epic | Intitulé | User Stories couvertes | Story Points |
| :---: | :--- | :--- | :---: |
| **E1 (`MED-1`)** | Infrastructure, Auth & Sécurité | `US-01` à `US-07` (Docker MEAN, CI, Register/Login JWT, 2FA TOTP, RBAC, Gestion personnel) | 30 pts |
| **E2 (`MED-2`)** | Dossier Patient & RGPD | `US-08` à `US-14` (CRUD Patient, recherche/pagination, archivage, UI rôle, AES-256-GCM + AuditLog) | 28 pts |
| **E3 (`MED-3`)** | Rendez-vous & Notifications | `US-15` à `US-21` (Disponibilités, réservation, statuts, FullCalendar, Cron Email, Twilio SMS, Anti-conflit 409) | 25 pts |
| **E4 (`MED-4`)** | Consultations & Ordonnances | `US-22` à `US-25` (Compte-rendu/diagnostic, ordonnance numérique, PDF PDFKit, timeline historique) | 18 pts |
| **E5 (`MED-5`)** | Pharmacie & Gestion de Stock | `US-26` à `US-28` (Validation/délivrance pharmacien, CRUD stock, décrémentation atomique + alerte seuil) | 11 pts |
| **E6 (`MED-6`)** | Statistiques & Tableaux de Bord | `US-29` à `US-30` (Dashboard KPI médecin, agrégations MongoDB + graphiques Chart.js par spécialité) | 10 pts |
| **E7 (`MED-7`)** | Qualité, Déploiement & Rapport | `US-31` à `US-34` (Cypress E2E, couverture Jest ≥ 60 % + Angular, README/Seed/Docker, Rapport final) | 18 pts |

---

## 2.3 Besoins Non Fonctionnels

- **Sécurité & Conformité RGPD** :
  - Hashage des mots de passe via `bcryptjs` (10 rounds) et masquage systématique dans les réponses API (`select: false` + `toJSON`).
  - Double authentification **2FA TOTP** (`speakeasy` + QR Code) avec rejet des tokens temporaires `2fa_pending` sur les routes protégées.
  - Chiffrement **AES-256-GCM** des données médicales sensibles (CIN, téléphone, allergies, antécédents) et traçabilité complète via `AuditLog`.
  - Protection des en-têtes HTTP (`helmet`) et politique CORS stricte.
- **Fiabilité & Intégrité Transactionnelle** :
  - Index unique partiel MongoDB (`uniq_active_doctor_date_slot`) empêchant toute double réservation concurrente.
  - Mise à jour atomique conditionnelle (`findOneAndUpdate` + rollback) lors de la décrémentation du stock pharmacie.
- **Performance & Expérience Utilisateur** :
  - Frontend Angular 17 en **Standalone Components** avec **Lazy Loading** de tous les modules métiers (~164 kB de bundle initial compressé).
- **Qualité & Industrialisation** :
  - Pipeline **GitHub Actions CI** (lint + Jest avec seuil `coverageThreshold >= 60 %` imposé dans `jest.config.js`).
  - Déploiement reproductible en une commande via `docker compose up --build` et peuplement automatique via `npm run seed`.
