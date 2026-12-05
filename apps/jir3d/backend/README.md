# JIR3D backend: local access example

This in-process example connects a simulated JIR3D application entry to the platform's local session and application-access model. It has no real authentication, database, or printer connection. It is not a production authorization boundary.

The example checks the platform model on every entry attempt. The tests use fictional accounts and simulated sessions to exercise application grants, restrictions, revocation, session expiry, verification, administrator MFA, and storage failure. Access to JIR3D does not imply access to a printer; printer permissions and real inter-service authorization are not implemented.

From the repository root, run:

```sh
npm install
npm run test --workspace @myapps/jir3d-backend
```

The test command builds the platform model and JIR3D example first. These tests do not establish persistent, distributed, browser, or production security guarantees.

## Local browser simulation

From the repository root, start the local API and JIR3D frontend in separate terminals:

```sh
npm run access:local --workspace @myapps/jir3d-backend
```

```sh
npm run access:local --workspace @myapps/jir3d-frontend
```

Open `http://127.0.0.1:4179/` and enter the temporary code shown in the API terminal in the separate tester controls. Check fictional user A, who starts with a JIR3D grant, and user B, who does not. Remove user A's grant and check again to see the denial; restore it to repeat. The main JIR3D screen shows the simulated outcome. No printer permission or real sign-in is involved.

The API requires explicit local configuration, rejects production mode, binds to `127.0.0.1:4180`, and requires the per-run code and exact frontend origin for actions. The frontend binds to loopback and proxies only the local test route; tester controls are excluded from production builds. Do not share the code, expose or forward either port, or enter real information. These safeguards do not protect against malicious software or other users with access to the same machine or terminal. The tool is intended for one tester in one tab: all tabs share its in-memory state, but their displays do not automatically synchronize. Restart the API to reset the fixtures and expired simulated sessions; stopping it discards all state. Stop both processes with Ctrl+C. This is not the JIR3D guest demo or a production authorization interface.
