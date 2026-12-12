# Conception UML — MediTrack

Ce document regroupe les diagrammes UML clés de la plateforme **MediTrack** (ENSAM Meknès — ILSI-4A, 2026/2027).

---

## 1. Diagramme de Cas d'Utilisation (5 Acteurs RBAC)

```mermaid
flowchart LR
    Admin["Administrateur"]
    Medecin["Médecin"]
    Infirmier["Infirmier"]
    Pharmacien["Pharmacien"]
    Patient["Patient"]

    subgraph MediTrack ["Plateforme MediTrack"]
        UC1("S'authentifier JWT + 2FA TOTP")
        UC2("Gérer les comptes personnel & rôles")
        UC3("Consulter le journal d'audit RGPD")
        UC4("Gérer les dossiers patients (CRUD, archivage)")
        UC5("Définir disponibilités & gérer RDV (FullCalendar)")
        UC6("Prendre / consulter ses RDV en ligne")
        UC7("Rédiger consultation & diagnostic")
        UC8("Émettre ordonnance numérique & exporter PDF")
        UC9("Valider / délivrer ordonnance & gérer stock pharmacie")
        UC10("Consulter Dashboard KPI & Statistiques Chart.js")
    end

    Admin --> UC1
    Admin --> UC2
    Admin --> UC3
    Admin --> UC4
    Admin --> UC10

    Medecin --> UC1
    Medecin --> UC4
    Medecin --> UC5
    Medecin --> UC7
    Medecin --> UC8
    Medecin --> UC10

    Infirmier --> UC1
    Infirmier --> UC4
    Infirmier --> UC7

    Pharmacien --> UC1
    Pharmacien --> UC9

    Patient --> UC1
    Patient --> UC6
    Patient --> UC8
```

---

## 2. Diagramme de Classes Métier (Modèles Mongoose)

```mermaid
classDiagram
    class User {
        +ObjectId _id
        +String firstName
        +String lastName
        +String email
        +String password
        +Enum role
        +String phone
        +String specialite
        +Boolean isActive
        +Boolean twoFactorEnabled
        +comparePassword()
    }

    class Patient {
        +ObjectId _id
        +ObjectId userId
        +String firstName
        +String lastName
        +String cin_encrypted
        +String cinHash
        +Date dateOfBirth
        +Enum gender
        +Enum bloodGroup
        +String[] allergies_encrypted
        +String[] medicalHistory_encrypted
        +Boolean isArchived
    }

    class Disponibilite {
        +ObjectId _id
        +ObjectId doctorId
        +Number dayOfWeek
        +String startTime
        +String endTime
        +Number slotDurationMinutes
        +Boolean isActive
    }

    class RendezVous {
        +ObjectId _id
        +ObjectId patientId
        +ObjectId doctorId
        +String date
        +String startTime
        +String endTime
        +Enum status
        +Boolean reminderEmailSent
        +Boolean reminderSmsSent
    }

    class Consultation {
        +ObjectId _id
        +ObjectId rendezVousId
        +ObjectId patientId
        +ObjectId doctorId
        +Date consultationDate
        +String symptoms
        +String diagnosis
        +String clinicalReport
        +Object vitalSigns
    }

    class Ordonnance {
        +ObjectId _id
        +String reference
        +ObjectId consultationId
        +ObjectId patientId
        +ObjectId doctorId
        +Enum status
        +OrdonnanceItem[] items
        +ObjectId validatedBy
        +ObjectId deliveredBy
    }

    class Medicament {
        +ObjectId _id
        +String name
        +String code
        +String dci
        +Enum form
        +Number quantity
        +Number minThreshold
        +Number unitPrice
        +Boolean isLowStock
    }

    class AuditLog {
        +ObjectId _id
        +ObjectId userId
        +String action
        +String resourceType
        +ObjectId resourceId
        +Date createdAt
    }

    User "1" --> "0..1" Patient : possède dossier
    User "1" --> "0..*" Disponibilite : définit
    User "1" --> "0..*" RendezVous : médecin
    Patient "1" --> "0..*" RendezVous : réserve
    RendezVous "1" --> "0..1" Consultation : génère
    Consultation "1" --> "0..*" Ordonnance : prescrit
    Ordonnance "0..*" --> "1..*" Medicament : référence
    User "1" --> "0..*" AuditLog : trace
```

---

## 3. Diagramme de Séquence — Consultation, Ordonnance PDF & Délivrance Pharmacie

```mermaid
sequenceDiagram
    actor M as Médecin
    actor P as Pharmacien
    participant FE as Angular 17
    participant API as Express API
    participant DB as MongoDB

    M->>FE: Saisit consultation + ordonnance (FormArray)
    FE->>API: POST /api/consultations (JWT Bearer)
    API->>DB: Consultation.create()
    DB-->>API: 201 Consultation
    FE->>API: POST /api/ordonnances (items + medicamentId)
    API->>DB: Ordonnance.create(status="emise")
    DB-->>API: 201 Ordonnance
    FE->>API: GET /api/ordonnances/:id/pdf
    API-->>FE: application/pdf (stream PDFKit)

    P->>FE: Valide puis délivre l'ordonnance
    FE->>API: PATCH /api/ordonnances/:id/statut {status:"validee"}
    API->>DB: Update status="validee"
    FE->>API: PATCH /api/ordonnances/:id/statut {status:"delivree"}
    API->>DB: Medicament.findOneAndUpdate({_id, quantity:{$gte:qty}}, {$inc:{quantity:-qty}})
    alt Stock suffisant
        DB-->>API: Stock décrémenté + contrôle minThreshold
        API-->>FE: 200 OK {ordonnance, stockAlerts}
    else Stock insuffisant
        API->>DB: Rollback des décrémentations précédentes
        API-->>FE: 409 Conflict (Stock insuffisant)
    end
```
