# JIR3D backend: local access example

This in-process example connects a simulated JIR3D application entry to the platform's local session and application-access model. It has no server, user interface, real authentication, database, or printer connection. It is not a production authorization boundary.

The example checks the platform model on every entry attempt. The tests use fictional accounts and simulated sessions to exercise application grants, restrictions, revocation, session expiry, verification, administrator MFA, and storage failure. Access to JIR3D does not imply access to a printer; printer permissions and real inter-service authorization are not implemented.

From the repository root, run:

```sh
npm install
npm run test --workspace @myapps/jir3d-backend
```

The test command builds the platform model and JIR3D example first. These tests do not establish persistent, distributed, browser, or production security guarantees.
