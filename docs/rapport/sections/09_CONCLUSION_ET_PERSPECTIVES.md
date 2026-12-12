# Chapitre 9 — Conclusion Générale & Perspectives

> **Contribution :** Binôme MediTrack (Rida Dandane & Lhassan Oubihi · `US-34-T4` / `MED-144` — Conclusion finale · cible : 1 page).

---

## 9.1 Bilan Global du Projet

Au terme des **21 jours** de réalisation structurés en **5 Sprints Agile SCRUM**, la plateforme **MediTrack** répond à l'intégralité des exigences fonctionnelles, techniques et méthodologiques fixées par le cahier des charges du module conjoint *Systèmes d'Information & Gestion des Projets Informatiques* (ENSAM Meknès — ILSI-4A) :

- **Couverture fonctionnelle complète (34 / 34 User Stories · 140 / 140 Story Points · 100 %) :** authentification JWT + 2FA TOTP, RBAC 5 rôles, gestion chiffrée AES-256-GCM des dossiers patients avec piste d'audit RGPD, disponibilités et agenda FullCalendar protégé contre le double-booking (`409`), rappels automatisés Email (`node-cron`) & SMS Twilio, consultations, ordonnances numériques (`FormArray`) exportables en PDF (`PDFKit`), workflow pharmacien avec décrémentation atomique du stock, tableau de bord KPI médecin et statistiques **Chart.js** alimentées par des pipelines d'agrégation MongoDB.
- **Excellence qualité & industrialisation :** **31 suites Jest backend** (**88,38 % de couverture lignes**, largement au-dessus du seuil bloquant de `60 %`), **7 suites Jest Angular**, **scénario E2E Cypress complet**, **100 % de Pull Requests relues en revue croisée et validées en CI GitHub Actions**, et déploiement reproductible en une commande via **Docker Compose** + `npm run seed`.
- **Maîtrise du pilotage Agile SCRUM sous Jira :** vélocité moyenne stable de **28,0 pts/sprint**, **0 point de dérive** sur les Sprints 1 à 4, et application concrète des décisions de rétrospectives d'un sprint à l'autre (contrats d'interface API publiés en amont, gardes CI hors-ligne, seuil couverture automatique).

---

## 9.2 Difficultés Rencontrées & Solutions Apportées

| Défi rencontré | Solution technique & organisationnelle retenue |
| :--- | :--- |
| **Recherche sur données médicales chiffrées (RGPD)** | Combinaison d'un chiffrement probabiliste **AES-256-GCM** (IV aléatoire 12 octets) et d'un **index aveugle HMAC-SHA-256 (`cinHash`)** préservant unicité et recherche exacte. |
| **Accès concurrents sur les créneaux RDV & stocks pharmacie** | Double protection : **index unique partiel MongoDB** + verrou applicatif pour les RDV (`409`), et mise à jour conditionnelle atomique (`quantity: { $gte: qty }`) avec **rollback compensatoire** pour la pharmacie. |
| **Fiabilité de la CI GitHub Actions sans MongoDB démarré** | Isolation déterministe des tests Jest/Supertest avec gardes `readyState === 1 \|\| _isMockFunction` et seuils de couverture bloquants. |
| **Coordination d'un binôme sur 34 US en 21 jours** | Publication systématique des **contrats API JSON** sur Jira avant chaque Sprint, branches `feature/MED-XX-*` et revues croisées obligatoires (0 push direct sur `main`). |

---

## 9.3 Perspectives d'Évolution

Plusieurs axes d'enrichissement sont naturellement envisageables pour une mise en production hospitalière :
1. **Téléconsultation vidéo sécurisée (WebRTC)** intégrée directement depuis la fiche de rendez-vous confirmé.
2. **Interopérabilité santé standardisée (HL7 FHIR)** pour l'échange sécurisé de dossiers patients et d'ordonnances avec des laboratoires d'analyses et pharmacies partenaires externes.
3. **Facturation, tiers-payant & feuilles de soins** (CNSS / CNOPS / mutuelles) avec génération PDF et suivi des règlements.
4. **Application mobile patient (Ionic / Flutter)** avec notifications push natives de rappel de rendez-vous et de prise de traitement.
5. **Déploiement Cloud haute disponibilité** (Kubernetes + MongoDB Atlas avec réplication et chiffrement KMS managé + supervision Prometheus/Grafana).
