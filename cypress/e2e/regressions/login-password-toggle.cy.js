/// <reference types="cypress" />

describe("Login password visibility", () => {
  it("toggles the password field between masked and visible", () => {
    cy.visit("/login");

    cy.get(".password input").should("have.attr", "type", "password");
    cy.get('[aria-label="toggle password visibility"]').click();
    cy.get(".password input").should("have.attr", "type", "text");
    cy.get('[aria-label="toggle password visibility"]').click();
    cy.get(".password input").should("have.attr", "type", "password");
  });
});
