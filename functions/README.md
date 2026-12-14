# Cloud Functions

The Firebase Cloud Functions are written in CommonJS and target Node.js 22.
Their exports and Firestore trigger paths are declared in `index.js`; handler
implementations are grouped under `cloud_functions/`.

## Local development

From this directory, install the locked dependencies and run the linter:

```sh
npm ci
npm run lint
```

Run the Functions emulator from the repository root so it can read the project's
`firebase.json`:

```sh
firebase emulators:start --only functions
```

## Deployment

Deploy Functions from the repository root:

```sh
firebase deploy --only functions
```

Callable endpoints are exported for resending verification email and sending a
password update email. Firestore triggers create organizations, send
verification emails, register user handles, and synchronize organization
membership changes. A scheduled function removes queued tutorial steps.
