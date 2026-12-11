# Chapitre 3 — Conception Logicielle (UML & BPMN 2.0)

La conception de **MediTrack** s'appuie sur les diagrammes UML complets maintenus dans [`docs/uml/DIAGRAMMES_UML_MEDITRACK.md`](../../uml/DIAGRAMMES_UML_MEDITRACK.md) et la modélisation métier BPMN 2.0 dans [`docs/bpmn/PROCESSUS_BPMN_MEDITRACK.md`](../../bpmn/PROCESSUS_BPMN_MEDITRACK.md).

## 3.1 Vue Fonctionnelle — Diagramme de Cas d'Utilisation
L'application s'articule autour de 5 acteurs (`Admin`, `Médecin`, `Infirmier`, `Pharmacien`, `Patient`) partageant le socle commun d'authentification sécurisée (`JWT + 2FA TOTP`) puis accédant à des fonctionnalités strictement cloisonnées par rôle :
- **Administrateur** : gestion du personnel, audit RGPD, supervision statistique globale.
- **Médecin** : gestion de ses disponibilités hebdomadaires, validation des rendez-vous, dossiers patients, consultations, émission d'ordonnances PDF et tableau de bord KPI.
- **Infirmier** : consultation et mise à jour des dossiers médicaux et suivi clinique.
- **Pharmacien** : réception des ordonnances émises, workflow de validation (`émise → validée → délivrée`) et gestion du stock de médicaments.
- **Patient** : accès en lecture à son dossier médical, réservation de créneaux disponibles et téléchargement de ses ordonnances PDF.

*(Voir diagramme complet dans [`docs/uml/DIAGRAMMES_UML_MEDITRACK.md`](../../uml/DIAGRAMMES_UML_MEDITRACK.md#1-diagramme-de-cas-dutilisation-5-acteurs-rbac).)*

## 3.2 Vue Statique — Modèle de Données (8 Collections MongoDB)
Le schéma de données Mongoose se compose de **8 modèles principaux** reliés par références `ObjectId` :
1. **`User`** : identité, rôle RBAC, spécialité (médecins), `isActive`, configuration 2FA TOTP.
2. **`Patient`** : dossier médical complet, lié optionnellement à un compte `User`, avec chiffrement AES-256-GCM des champs sensibles (`cin`, `contact.phone`, `allergies`, `medicalHistory`) + `cinHash` indexé pour la recherche.
3. **`Disponibilite`** : plages horaires récurrentes par jour de la semaine (`dayOfWeek: 0..6`) et durée de créneau (`slotDurationMinutes`).
4. **`RendezVous`** : réservation patient/médecin, statut (`en_attente`, `confirme`, `refuse`, `annule`, `termine`), historique des transitions, flags de rappel Email/SMS, et **index unique partiel anti double-booking**.
5. **`Consultation`** : compte-rendu clinique, symptômes, diagnostic, constantes vitales imbriquées (`bloodPressure`, `heartRate`, `temperature`, `weight`, `height`).
6. **`Ordonnance`** : référence unique (`ORD-YYYYMMDD-XXXXXX`), statut (`emise`, `validee`, `delivree`), tableau de médicaments prescrits (`items[]`) liés aux `Medicament` du stock, et audit de validation/délivrance.
7. **`Medicament`** : catalogue pharmacie (`code` unique, DCI, forme, dosage, `quantity`, `minThreshold`, `unitPrice`, propriété calculée `isLowStock`).
8. **`AuditLog`** : journal horodaté des consultations et mutations sur les ressources sensibles (conformité RGPD).

## 3.3 Vue Dynamique & Processus Métier BPMN 2.0
Deux workflows critiques structurent le comportement dynamique de la plateforme :
- **Workflow Rendez-vous** : vérification des disponibilités → contrôle d'absence de chevauchement + index unique MongoDB (`409` en cas de conflit) → confirmation médecin → rappels automatiques J-1 (`node-cron` + Nodemailer/Twilio).
- **Workflow Consultation → Ordonnance → Pharmacie** : création consultation → émission ordonnance + génération PDF (`PDFKit`) → validation pharmacien → délivrance avec décrémentation atomique conditionnelle du stock (`$inc: { quantity: -qty }` avec condition `{ quantity: { $gte: qty } }`) et rollback automatique si un médicament est en rupture (`409 Conflict`).

*(Voir diagrammes de séquence et BPMN 2.0 dans [`docs/uml/DIAGRAMMES_UML_MEDITRACK.md`](../../uml/DIAGRAMMES_UML_MEDITRACK.md) et [`docs/bpmn/PROCESSUS_BPMN_MEDITRACK.md`](../../bpmn/PROCESSUS_BPMN_MEDITRACK.md).)*
