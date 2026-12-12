/// <reference types="cypress" />

declare global {
  namespace Cypress {
    interface Chainable {
      loginWithTwoFactor(email: string, password: string, totpCode?: string): Chainable<void>;
    }
  }
}

Cypress.Commands.add('loginWithTwoFactor', (email: string, password: string, totpCode = '123456') => {
  cy.visit('/login');
  cy.get('input[formControlName="email"]').clear({ force: true }).type(email, { force: true });
  cy.get('input[formControlName="password"]').clear({ force: true }).type(password, { force: true });
  cy.get('button[type="submit"]').click();

  cy.url().should('include', '/2fa/verify');
  cy.get('input[formControlName="code"]').clear({ force: true }).type(totpCode, { force: true });
  cy.get('button[type="submit"]').click();
});

export {};
