# Modélisation des Processus Métier (BPMN 2.0) — MediTrack

Ce document modélise le processus métier bout-en-bout de prise en charge d'un patient sur **MediTrack**, depuis la réservation d'un rendez-vous jusqu'à la délivrance des médicaments en pharmacie et le suivi statistique.

---

## Processus Global — Parcours Patient, Consultation & Pharmacie

```mermaid
flowchart LR
    subgraph LanePatient ["Couloir 1 : Patient"]
        P1(["Début : Connexion / Inscription"])
        P2["Consulter disponibilités médecin"]
        P3["Réserver un créneau RDV"]
        P4["Recevoir rappel Email/SMS J-1"]
        P5["Télécharger ordonnance PDF"]
    end

    subgraph LaneSystem ["Couloir 2 : Système MediTrack (API & Cron)"]
        S1{"Créneau libre ? (Index unique MongoDB)"}
        S2["Rejet 409 Conflict"]
        S3["Enregistrer RDV (en_attente)"]
        S4["Cron J-1 : Envoi Nodemailer + Twilio"]
        S5["Générer PDFKit & chiffrer AES-256"]
        S6{"Stock suffisant ? (findOneAndUpdate)"}
        S7["Rollback + Alerte 409"]
        S8["Décrémenter stock & vérifier seuil min"]
        S9["Afficher alerte stock bas & MAJ KPIs"]
    end

    subgraph LaneMedecin ["Couloir 3 : Médecin"]
        M1["Confirmer le RDV"]
        M2["Réaliser la consultation & diagnostic"]
        M3["Émettre ordonnance numérique"]
    end

    subgraph LanePharma ["Couloir 4 : Pharmacien"]
        PH1["Valider l'ordonnance (validee)"]
        PH2["Délivrer les médicaments (delivree)"]
        PH3(["Fin : Prise en charge clôturée"])
    end

    P1 --> P2 --> P3 --> S1
    S1 -- Non --> S2 --> P2
    S1 -- Oui --> S3 --> M1 --> S4 --> P4
    M1 --> M2 --> M3 --> S5 --> P5
    M3 --> PH1 --> PH2 --> S6
    S6 -- Non --> S7 --> PH1
    S6 -- Oui --> S8 --> S9 --> PH3
```

---

## Règles Métier & Points de Contrôle Clés

1. **Anti Double-Booking (`S1`)** : vérifié en service et garanti au niveau base de données par l'index unique partiel MongoDB `uniq_active_doctor_date_slot` sur `{ doctorId, date, startTime }` pour les statuts actifs (`en_attente`, `confirme`).
2. **Confidentialité RGPD (`S5`)** : chiffrement applicatif **AES-256-GCM** des champs médicaux sensibles (CIN, téléphone, allergies, antécédents) et journalisation systématique dans `AuditLog`.
3. **Intégrité du Stock Pharmacie (`S6`–`S8`)** : décrémentation atomique par ligne prescrite avec rollback complet en cas de rupture de stock (`409 Conflict`) et génération automatique d'alertes visuelles dès que `quantity <= minThreshold`.
