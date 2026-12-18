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

Open the **private setup link** printed in the JIR3D API terminal after both servers start. It configures the tab without typing the temporary code. Alternatively, open `http://127.0.0.1:4179/`, expand **Developer setup**, and enter the code shown in the API terminal. This setup protects the local test API; it is not part of the simulated sign-in. The link contains the code: do not share it or include it in screenshots. The page removes it from the visible URL after loading, but browser history or extensions may still retain it. Reopen the link after reloading the page or restarting the API. Use only the fictional credentials displayed on the page. The default administrator opens access management, where application grants for fictional users A and B can be reviewed and confirmed. User A starts with JIR3D and example-app grants; user B starts with none.

Use the header grid icon to sign out and sign in as a fictional participant. A user with one available application opens it; a user with several sees the selector, and a user with none sees an empty state. The selector offers a simulated direct JIR3D entry to test denial. The header grid switches between granted apps and marks the current app.

To try scoped management:

1. As the fictional administrator, assign user A the JIR3D Access Manager role in platform access management. Separately assign delegation authority for an action on fictional printer A or B. User A already has JIR3D access by default; neither the role nor delegation grants that access or personal printer permissions.
2. Sign out, sign in as `user-a@example.test`, open JIR3D and its access-management page, and invite fictional user C. No real email is accepted or sent.
3. Sign out. On the login screen, simulate user C accepting the invitation. This creates a predefined fictional account; it has no JIR3D or printer access yet. Alternatively, invite existing user B and sign in as B to simulate acceptance.
4. Sign in as user A again and open JIR3D access management. Grant user C JIR3D access and separately grant an action within the assigned delegation. Review and confirm each change.
5. Sign in as `user-c@example.test`, check the granted printer action, and try an unassigned action or printer. These are permission checks only; no command is sent.

This limited scenario supports one manager (user A), two predefined invitees, two fictional printers, and five actions. Invitations expire after seven days and are single-use, but verification and delivery are simulated. The API checks the current manager role, JIR3D access, user scope, and per-printer/action delegation; it does not implement the complete PRD. Training/readiness, restrictions, multi-manager grant sources, audit records, loss-of-authority review, and production invitation security remain unimplemented. Removing the manager role removes delegation authority but leaves previously granted participant permissions in place. Administrator MFA is simulated. Application grants do not grant printer access.

The login form accepts only the displayed fixed example values in the browser and sends the selected fixture, not the entered password, to the API. Anyone with the tester code can select a fictional administrator; this is not authentication or a production security boundary. Do not use real credentials. A random, one-hour `HttpOnly`, `SameSite=Strict` cookie identifies the simulated session; it is scoped to the local action route, revoked on sign-out or replacement, and invalidated when the API restarts. Separate browser profiles have separate sessions. Tabs in the same profile share the cookie, while the interface does not automatically synchronize between tabs; use one tab per profile. Grants are shared within this walkthrough, not with the separate platform registration simulation.

The JIR3D dashboard offers local model search, filtering fictional examples and a static Paint Stirrer example with a generic placeholder and a source link. It makes no Thingiverse API request, uses no third-party model images, and does not show real printers or prints. The portal-like screens, app selector, and placeholder are part of this single-origin walkthrough in the JIR3D frontend, not the separate platform frontend or production authorization. If the API was already running before these changes, stop and restart it to load the updated simulation, reload the page, and enter its new temporary code in developer setup.

The API requires explicit local configuration, rejects production mode, binds to `127.0.0.1:4180`, and requires the per-run code and exact frontend origin for actions. The frontend binds to loopback and proxies only the local test route; tester controls are excluded from production builds. The cookie uses HTTP because this is loopback-only; it is not a production session design. Do not share the code, expose or forward either port, or enter real information. These safeguards do not protect against malicious software or other users with access to the same machine or terminal. Restart the API to reset the fixtures and simulated sessions; stopping it discards all state. Stop both processes with Ctrl+C. This is not the JIR3D guest demo or a production authorization interface.

## Manual Thingiverse search experiment

The [OpenAPI document](./api/thingiverse-search.openapi.json) describes a read-only subset of Thingiverse's external API, not an implemented JIR3D endpoint. The separate [Insomnia collection](./api/thingiverse-search.insomnia.yaml) contains production and staging requests with an environment-variable placeholder for Bearer authentication. Both are based on Thingiverse's [search reference](https://www.thingiverse.com/swagger/docs/resources/search.yaml); live behavior and the Insomnia import have not been verified.

For the prepared requests, import the Insomnia collection into a separate local collection. Add `thingiverse_token` to a private local Insomnia environment and select it; do not put a real token in the checked-in collection, this document, a Git-synchronized environment, logs, screenshots, or chat. Private-environment settings and exports must be reviewed before sharing; masking alone is not secret storage. `thingiverse_search_term` defaults to `bracket` and can be changed. Choose the production or staging request explicitly and verify its HTTPS host and Bearer authentication before sending. Staging data and token compatibility are unverified; never automatically fall back between environments.

The standalone OpenAPI document can be imported separately; it declares Bearer authentication but does not set an Insomnia token variable. Generated requests may need their authentication and environment configured manually, and Insomnia may duplicate requests or change security metadata during import. A Thingiverse app access token is used for these API calls; the client secret must not be sent to a browser or stored in the collection. Treat responses and image URLs as external content and review Thingiverse's terms and each model's rights before using or redistributing them. Share only redacted status codes and field names when troubleshooting.

The separate [OAuth Insomnia collection](./api/thingiverse-token.insomnia.yaml) prepares the token exchange described in Thingiverse's [authentication guide](https://www.thingiverse.com/developers/getting-started). First authorize the app and obtain a temporary authorization code using a callback you control. Import the collection locally, then set `thingiverse_client_id`, `thingiverse_client_secret`, `thingiverse_code`, and `thingiverse_redirect_uri` in a private local environment. The redirect URI must match the one used for authorization; Thingiverse documents it as optional, so disable the field if it was not used. Verify the destination and request before sending. Form encoding is a starting point, not verified against Thingiverse; the Insomnia import has not been verified either. The response may contain an access token and Insomnia may retain it: review local response history, exports, and synchronization before sharing or connecting Git. Never share the client secret, code, token, or a callback URL containing the code.
