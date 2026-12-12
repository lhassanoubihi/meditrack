/// <reference types="cypress" />

describe('US-31 — Scénario E2E complet MediTrack (Login 2FA > RDV > Consultation > Ordonnance)', () => {
  const mockDoctor = {
    id: 'doc-e2e-1',
    firstName: 'Karim',
    lastName: 'Alami',
    email: 'medecin.e2e@meditrack.ma',
    role: 'medecin',
    specialite: 'Cardiologie',
    twoFactorEnabled: true
  };

  const mockPatient = {
    _id: 'pat-e2e-1',
    firstName: 'Youssef',
    lastName: 'Tazi',
    cin: 'E2E12345',
    bloodGroup: 'O+'
  };

  const mockRdv = {
    _id: 'rdv-e2e-1',
    patientId: mockPatient,
    doctorId: { _id: mockDoctor.id, firstName: 'Karim', lastName: 'Alami', specialite: 'Cardiologie' },
    date: '2026-12-15',
    startTime: '10:00',
    endTime: '10:30',
    reason: 'Consultation de suivi E2E',
    status: 'confirme'
  };

  const mockConsultation = {
    _id: 'cons-e2e-1',
    rendezVousId: mockRdv._id,
    patientId: mockPatient,
    doctorId: { _id: mockDoctor.id, firstName: 'Karim', lastName: 'Alami', specialite: 'Cardiologie' },
    consultationDate: '2026-12-15T10:00:00.000Z',
    motif: 'Suivi tensionnel',
    symptoms: 'Céphalées légères',
    diagnosis: 'Hypertension artérielle contrôlée',
    clinicalReport: 'Examen cardiovasculaire rassurant, maintien du traitement.',
    vitalSigns: { bloodPressure: '130/80', heartRate: 74, temperature: 36.8 }
  };

  const mockOrdonnance = {
    _id: 'ord-e2e-1',
    reference: 'ORD-20261215-E2E001',
    consultationId: mockConsultation._id,
    patientId: mockPatient,
    doctorId: { _id: mockDoctor.id, firstName: 'Karim', lastName: 'Alami' },
    status: 'emise',
    issuedAt: '2026-12-15T10:20:00.000Z',
    items: [
      {
        medicamentId: 'med-e2e-1',
        medicationName: 'Doliprane 1000mg E2E',
        dosage: '1 comprimé',
        frequency: '3x/jour',
        duration: '5 jours',
        quantity: 2
      }
    ]
  };

  beforeEach(() => {
    cy.intercept('POST', '**/api/auth/login', {
      statusCode: 200,
      body: {
        status: 'success',
        data: {
          requiresTwoFactor: true,
          tempToken: 'temp-2fa-token-e2e',
          user: mockDoctor
        }
      }
    }).as('loginStep');

    cy.intercept('POST', '**/api/auth/2fa/verify', {
      statusCode: 200,
      body: {
        status: 'success',
        data: {
          token: 'jwt-e2e-doctor-token',
          user: mockDoctor
        }
      }
    }).as('verify2faStep');

    cy.intercept('GET', '**/api/stats/dashboard*', {
      statusCode: 200,
      body: {
        status: 'success',
        data: {
          kpis: {
            todayRendezVous: 3,
            totalPatients: 12,
            monthConsultations: 18,
            pendingOrdonnances: 2
          },
          upcomingRendezVous: [mockRdv],
          recentConsultations: [mockConsultation]
        }
      }
    }).as('dashboardStats');

    cy.intercept('GET', '**/api/rendezvous*', {
      statusCode: 200,
      body: {
        status: 'success',
        data: {
          rendezVous: [mockRdv],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 }
        }
      }
    }).as('listRdv');

    cy.intercept('GET', '**/api/consultations*', {
      statusCode: 200,
      body: {
        status: 'success',
        data: {
          consultations: [mockConsultation],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 }
        }
      }
    }).as('listConsultations');

    cy.intercept('GET', '**/api/patients*', {
      statusCode: 200,
      body: {
        status: 'success',
        data: {
          patients: [mockPatient],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 }
        }
      }
    }).as('listPatients');

    cy.intercept('GET', '**/api/users*', {
      statusCode: 200,
      body: {
        status: 'success',
        data: {
          users: [mockDoctor],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 }
        }
      }
    }).as('listUsers');

    cy.intercept('GET', '**/api/ordonnances*', {
      statusCode: 200,
      body: {
        status: 'success',
        data: {
          ordonnances: [mockOrdonnance],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 }
        }
      }
    }).as('listOrdonnances');
  });

  it('parcourt le flux complet : Login 2FA -> Dashboard -> RDV -> Consultation -> Ordonnance', () => {
    // 1. Login + 2FA TOTP
    cy.loginWithTwoFactor('medecin.e2e@meditrack.ma', 'MediTrack@2026', '123456');
    cy.wait('@loginStep');
    cy.wait('@verify2faStep');

    // 2. Arrivée sur l'espace Médecin (Dashboard KPI)
    cy.url().should('include', '/medecin');
    cy.wait('@dashboardStats');

    // 3. Consultation de la liste des Rendez-vous
    cy.visit('/rendezvous/list');
    cy.wait('@listRdv');
    cy.contains('Consultation de suivi E2E').should('be.visible');

    // 4. Consultation de la liste des Consultations
    cy.visit('/consultations');
    cy.wait('@listConsultations');
    cy.contains('Hypertension artérielle contrôlée').should('be.visible');

    // 5. Consultation de la liste des Ordonnances
    cy.visit('/ordonnances');
    cy.wait('@listOrdonnances');
    cy.contains('ORD-20261215-E2E001').should('be.visible');
  });
});
