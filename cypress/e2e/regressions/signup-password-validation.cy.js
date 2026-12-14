/// <reference types="cypress" />

describe("Sign-up password validation", () => {
  it("rejects a password that does not meet the strength requirements", () => {
    cy.visit("/signup");
    cy.get("[data-testId=signUpEmail]").type("person@example.com");
    cy.get("[data-testId=signUpPassword]").type("weak");
    cy.get("[data-testId=signUpConfirmPassword]").type("weak");
    cy.get("[data-testId=TnC]").click();
    cy.get("[data-testId=signUpButton]").click();

    cy.contains(
      "Your password must be at least 8 characters including a lowercase letter, an uppercase letter, a number & a symbol."
    ).should("be.visible");
  });
});
