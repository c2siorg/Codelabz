/// <reference types="cypress" />

describe("Application shell", () => {
  it("serves and mounts the single-page app entry point", () => {
    cy.request("/").then(response => {
      expect(response.status).to.equal(200);
      expect(response.headers["content-type"]).to.include("text/html");
      expect(response.body).to.include('<div id="root"></div>');
    });

    cy.visit("/");
    cy.get("#root").should("exist");
  });
});
