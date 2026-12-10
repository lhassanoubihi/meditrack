# Chapitre 6 — Gestion de Projet Agile SCRUM sous Jira

> **Contribution :** Rida Dandane (Scrum Master & DevA · `US-34-T2` / `MED-142` — Section 6 du rapport final MediTrack · cible : 2 pages).

---

## 6.1 Organisation de l'Équipe & Cadre Méthodologique

Pour piloter le développement complet de MediTrack sur une durée contrainte de **21 jours calendaires** (du 22 novembre au 13 décembre 2026), l'équipe a adopté le cadre **SCRUM** outillé par **Jira Cloud** (projet `MED`, Board 68) et couplé au workflow collaboratif **GitFlow** sur GitHub.

| Rôle SCRUM | Membre | Périmètre & responsabilités principales |
| :--- | :--- | :--- |
| **Scrum Master & Full-Stack (`DevA`)** | **Rida Dandane** | Animation des cérémonies (Sprint Planning, Daily, Review, Rétrospective), garantie de la DoR/DoD, tenue du journal SCRUM et du Burndown, revues croisées PRs, développement Backend/Frontend (Auth JWT/2FA, RGPD AES-256-GCM & AuditLog, RDV & Anti double-booking, Nodemailer/Cron, Consultations, Ordonnances & PDFKit, Dashboards KPI & Chart.js). |
| **Product Owner Proxy & Full-Stack (`DevB`)** | **Lhassan Oubihi** | Structuration et priorisation du Product Backlog (34 US / 140 pts alignées sur le cahier des charges), CI/CD GitHub Actions, QA (Cypress E2E, couverture Jest ≥ 60 %), revues croisées PRs, développement Full-Stack (Docker/CI, Shell Angular Material, Fiches & Recherche Patients, Disponibilités, FullCalendar, Twilio SMS, Pharmacie & Stock). |
| **Client / Encadrant (Stakeholder)** | **Pr. S. Amri** | Validation de la conformité fonctionnelle, architecturale et agile lors de la livraison finale et de la soutenance. |

---

## 6.2 Product Backlog, Découpage en 5 Sprints & Vélocité

Le Product Backlog a été intégralement modélisé dans Jira en **7 Epics (`MED-1` à `MED-7`)**, **34 User Stories (`US-01` à `US-34`)** estimées en suite de Fibonacci (**140 Story Points**) et **103 sous-tâches techniques** assignées.

| Sprint | Période | Epics couverts | Périmètre fonctionnel livré | Pts engagés | Pts livrés | Vélocité | Release Git (`main`) | Statut |
| :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **Sprint 1** | 22–25 nov. | `MED-1` (`E1`) | Docker, CI/CD, Auth JWT, 2FA TOTP, RBAC 5 rôles, gestion personnel | 30 | **30** | **30** | `v0.1-sprint1` | ✅ Clôturé (100 %) |
| **Sprint 2** | 26–29 nov. | `MED-2` (`E2`) | Dossiers patients CRUD, recherche multi-critères, archivage, AES-256-GCM & AuditLog RGPD | 28 | **28** | **28** | `v0.2-sprint2` | ✅ Clôturé (100 %) |
| **Sprint 3** | 30 nov.–03 déc. | `MED-3` (`E3`) | Disponibilités, réservation RDV, anti double-booking, FullCalendar, SMS Twilio, e-mails & `node-cron` J-1 | 25 | **25** | **25** | `v0.3-sprint3` | ✅ Clôturé (100 %) |
| **Sprint 4** | 04–07 déc. | `MED-4`, `MED-5` | Consultations, historique chronologique, ordonnances `FormArray`, PDFKit, pharmacie & décrémentation stock | 29 | **29** | **29** | `v0.4-sprint4` | ✅ Clôturé (100 %) |
| **Sprint 5** | 08–13 déc. | `MED-6`, `MED-7` | Dashboard KPI (`US-29`), stats Chart.js (`US-30`), Jest ≥ 60 % (`US-32`), Cypress E2E (`US-31`), README/Docker (`US-33`), Rapport (`US-34`) | 28 | **20** *(J19 · 8 pts doc/finalisation en cours)* | — | `v1.0-final` *(J21)* | 🔄 En cours (71 % S5 · 94,3 % total) |
| **TOTAL** | **21 jours** | **7 Epics** | **34 User Stories · 103 Sous-tâches** | **140** | **132** *(à J19)* | **28,0 / sprint** *(S1–S4)* | **4 tags livrés** | **94,3 % livré** |

**Analyse du Burndown & de la Vélocité :**
- Sur les 4 premiers sprints clôturés (**112 / 112 Story Points**), l'écart final entre la courbe réelle et la courbe idéale est de **0 point** (`30/30`, `28/28`, `25/25`, `29/29`), avec une vélocité remarquablement stable autour de **28,0 pts/sprint** (± 10 %).
- La mise à jour quotidienne en temps réel des transitions Jira (`To Do` → `In Progress` → `in-review` → `Done`) à chaque merge de PR a garanti des **Burndown Charts authentiques** sans effet « falaise » de fin de sprint.

*(Emplacements des captures Jira fournies par `US-34-T3` : Vue Backlog & Epics `MED-1..MED-7`, Burndown Charts Sprints 1 à 5, Board actif.)*

---

## 6.3 Cérémonies SCRUM & Amélioration Continue (Rétrospectives)

Chaque sprint de 4 à 6 jours a suivi un rythme strict de **4 cérémonies** documentées dans les commentaires des Epics Jira (`MED-1` à `MED-7`) :

1. **Sprint Planning (matin du Jour 1 du sprint) :** vérification de la **Definition of Ready (DoR)** et publication systématique dans Jira d'un **contrat d'interface API JSON partagé** entre DevA et DevB (ex. contrat `Disponibilite ↔ RendezVous` en S3, contrat `Consultation ↔ Ordonnance ↔ Medicament` en S4, contrat `/api/stats/*` en S5).
2. **Daily Scrum (quotidien) :** synchronisation courte sur l'avancement, les PRs en attente de revue croisée et les points de blocage éventuels.
3. **Sprint Review (dernier jour du sprint) :** vérification de l'incrément complet (`lint` + Jest + build Angular), fusion `develop → main`, publication du tag Git (`v0.1-sprint1` à `v0.4-sprint4`) et clôture de l'Epic correspondant.
4. **Sprint Retrospective (bilan *Keep / Improve / Actions*) :** chaque rétrospective a débouché sur des **actions concrètes mesurables** appliquées dès le sprint suivant :

| Sprint | Constat (*Improve*) | Action appliquée dès le sprint suivant | Impact mesuré |
| :--- | :--- | :--- | :--- |
| **Fin S1** | Ajustements d'alignement Back/Front sur les payloads Auth/2FA | Publication systématique du **contrat API JSON** sur l'Epic Jira avant tout code | **0 conflit de merge** en S2, S3, S4 et S5 |
| **Fin S2** | Bug de rendu `/login` dans le shell authentifié repéré en démo live | Ajout d'un contrôle manuel sur build Docker + création de `guestGuard` (PR #54) | Parcours UX sans régression en S3–S5 |
| **Fin S3** | Timeout Mongoose 5 000 ms lorsqu'un nouveau modèle est appelé en CI hors-ligne | Généralisation de la garde `readyState === 1 \|\| _isMockFunction` sur les requêtes inter-modèles | **100 % CI verte** sur les 38 PRs (`#35`–`#72`) |
| **Fin S4** | Contention CPU locale lorsque Jest et `ng build` tournent simultanément sous Windows | Exécution séquentielle (`jest --maxWorkers=2` puis `ng build`) + seuil auto `>= 60 %` | Couverture portée à **88,38 % Lines** (30 suites) |

---

## 6.4 Gouvernance GitFlow, Definition of Done & CI/CD

L'assurance qualité s'appuie sur une discipline d'ingénierie logicielle stricte :
- **GitFlow strict :** branche `main` réservée aux releases taguées (`0 push direct`), branche `develop` d'intégration continue, et une branche éphémère par User Story (`feature/MED-<id>-us<num>-<desc>`).
- **Smart Commits Jira & Template PR :** tous les commits référencent la clé Jira (`MED-XX feat(...): ...`) et chaque Pull Request renseigne la checklist DoD (ticket lié, tests, absence de `.env`).
- **Revue croisée obligatoire (100 %) :** sur l'ensemble des **38 Pull Requests mergées (`#35` à `#72`)**, aucun développeur n'a fusionné son propre code — chaque PR de Rida a été relue/mergée par Lhassan et inversement.
- **Intégration Continue (`MediTrack CI`) :** chaque push et PR vers `develop` ou `main` déclenche automatiquement `.github/workflows/ci.yml` (Node.js 20, `npm run lint`, `npm test` avec `coverageThreshold >= 60 %`) ainsi que **GitGuardian Security Checks** (détection de secrets).

---

## 6.5 Synthèse du Registre des Risques

| Risque projet | Sévérité | Mesure d'atténuation appliquée | État final |
| :--- | :---: | :--- | :---: |
| Divergence Back/Front sur les US développées en parallèle | Élevée | Contrats API publiés sur Jira avant chaque Sprint + revue croisée systématique | Maîtrisé ✅ |
| Concurrence sur les réservations de créneaux (double-booking) | Critique | Verrou atomique applicatif + index unique partiel MongoDB (`HTTP 409`) + tests `Promise.all` | Maîtrisé ✅ |
| Stock négatif lors de délivrances pharmaceutiques simultanées | Critique | Décrémentation conditionnelle atomique (`quantity: { $gte: qty }`) + rollback compensatoire | Maîtrisé ✅ |
| Exposition de données de santé ou secrets dans le dépôt | Critique | Chiffrement AES-256-GCM, `AuditLog`, `.gitignore` strict, scan GitGuardian sur chaque PR | Maîtrisé ✅ |
| Couverture de tests insuffisante (< 60 %) à la livraison | Moyenne | Tests écrits au fil de chaque US + `coverageThreshold: 60` bloquant en CI (`88,38 %` atteint) | Maîtrisé ✅ |
