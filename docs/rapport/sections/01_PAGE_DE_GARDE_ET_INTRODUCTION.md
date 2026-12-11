# Page de Garde & Chapitre 1 — Introduction Générale

---

<div align="center">

**UNIVERSITÉ MOULAY ISMAÏL — MEKNÈS**  
**ÉCOLE NATIONALE SUPÉRIEURE D'ARTS ET MÉTIERS (ENSAM MEKNÈS)**  
*Filière : Ingénierie des Logiciels et des Systèmes d'Information (ILSI-4A)*

<br>

# PROJET DE GÉNIE LOGICIEL & SYSTÈMES D'INFORMATION
## **MediTrack — Plateforme Web de Gestion Médicale en Ligne**
### *Conception, Développement Full-Stack MEAN, Sécurité RGPD & Pilotage Agile SCRUM sous Jira*

<br>

**Réalisé par :**  
- **Lhassan Oubihi** (Full-Stack — Sécurité, Dossiers Patients, Calendrier, Pharmacie, Tests & DevOps)  
- **Rida Dandane** (Full-Stack — Infrastructure, Auth, RDV, Consultations, PDFKit, Dashboard & Stats)

**Encadré par :**  
- **Pr. S. Amri**

**Année Universitaire : 2026 / 2027**

</div>

---

## Résumé

**MediTrack** est une plateforme web full-stack (**MEAN Stack : MongoDB, Express.js, Angular 17, Node.js**) conçue pour digitaliser et sécuriser le cycle complet de gestion médicale d'un établissement de santé. Elle fédère cinq profils utilisateurs (**Administrateur, Médecin, Infirmier, Pharmacien et Patient**) autour d'une interface unique sécurisée par **JWT**, **2FA TOTP** et **chiffrement AES-256-GCM** conforme aux exigences RGPD. Le projet a été conduit sur **21 jours** selon la méthodologie **Agile SCRUM** sous **Jira Software** (5 Sprints, 7 Epics, 34 User Stories, 140 Story Points), avec intégration continue **GitHub Actions**, conteneurisation **Docker Compose** et couverture de tests automatisés **Jest (88,38 % lignes · 31 suites BE + 7 suites FE)** et **Cypress E2E**.

---

## Chapitre 1 — Introduction Générale

### 1.1 Contexte et Problématique
Dans de nombreux cabinets et cliniques, le suivi médical repose encore sur des dossiers papier, des agendas cloisonnés et une communication manuelle entre les services médicaux et la pharmacie. Cette fragmentation engendre :
- Des risques de **double réservation** et d'oublis de rendez-vous ;
- Une **perte d'historique clinique** lors du suivi multi-praticiens ;
- Des erreurs de **délivrance d'ordonnances** et de ruptures imprévues de stock en pharmacie ;
- Une exposition accrue des **données de santé sensibles** en l'absence de chiffrement et de traçabilité des accès.

### 1.2 Objectifs du Projet MediTrack
Afin de répondre à ces enjeux, **MediTrack** vise quatre objectifs majeurs :
1. **Centraliser et sécuriser les dossiers patients** avec chiffrement des données sensibles (AES-256-GCM), contrôle d'accès par rôle (RBAC) et journal d'audit RGPD.
2. **Fluidifier la planification des rendez-vous** grâce à un calendrier interactif (FullCalendar), une protection atomique contre les conflits de créneaux (`409`) et des rappels automatiques J-1 (Email & SMS).
3. **Digitaliser le circuit clinique et pharmaceutique** : comptes-rendus de consultation, ordonnances numériques exportables en PDF (`PDFKit`), validation/délivrance pharmacien et décrémentation transactionnelle du stock avec alertes de seuil minimum.
4. **Fournir une aide à la décision** via des tableaux de bord KPI médecin et des statistiques graphiques par spécialité (`Chart.js` + agrégations MongoDB), tout en garantissant un haut niveau de qualité logicielle (CI/CD, Jest ≥ 60 %, Cypress E2E, Docker).

### 1.3 Organisation du Rapport
Ce rapport présente successivement :
- **Chapitre 2** : L'analyse des besoins fonctionnels, non fonctionnels et la matrice RBAC ;
- **Chapitre 3** : La conception logicielle UML 2.5 et la modélisation des processus métier BPMN 2.0 ;
- **Chapitre 4** : L'architecture technique MEAN, la sécurité RGPD et l'API REST ;
- **Chapitre 5** : La gestion de projet Agile SCRUM et le suivi Jira sur les 5 Sprints ;
- **Chapitre 6** : Le code source commenté et la stratégie de tests (Jest, Angular, Cypress) ;
- **Chapitre 7** : Le guide de déploiement Docker Compose et les annexes Jira ;
- **Chapitre 8** : La conclusion générale et les perspectives d'évolution.
