# Platform backend: local identity model

This is a local-only, in-memory model for testing session, application-access, and email-verification rules. It is not a server and has no authentication API, real users, passwords, real email delivery, MFA verification, cookies, or database. Session creation accepts a simulated authentication level; it must never be treated as proof of authentication or used with real users.

The model is not a production storage adapter or an authorization interface. In particular, its fixture methods and account-wide revocation have no actor authorization or audit. Real bootstrap, authentication, session transport, transactions, error handling, and integration are still to be designed and verified.

From the repository root:

```sh
npm install
npm run build --workspace @myapps/platform-backend
npm run test --workspace @myapps/platform-backend
```

In-memory tests cannot verify MySQL concurrency, persistence, browser behavior, or live printer access.

## Simulated verification inbox

The local verification model captures messages in memory and accepts only synthetic `example.test` addresses. Tests create a fresh model to reuse the same address; this is not a database-reset feature. It models link inspection, confirmation, expiry, and resend timing, but is not connected to the session model, real accounts, or the frontend. It requires a 60-second wait after the initial send and between successful resend requests. Further abuse controls remain to be designed.

The inbox intentionally holds simulated link secrets for test inspection; it is not an email-delivery adapter and must never contain real user data. It does not model delivery failures, unknown outcomes, API privacy, email correction, transaction races, or production storage.

## Simulated initial password setup

The local setup model checks the separate simulated verification state before issuing a 15-minute permission. It simulates completing setup without accepting or storing a password, and uses an in-memory inbox for 24-hour restart links. Confirmation and simulated completion are explicit operations; completion invalidates the account's remaining setup permissions and links. These operations do not authenticate anyone or create sessions.

This is not a real registration flow: verification and permission issuance are separate calls, not an atomic handoff. Setup state is isolated to each model instance; recreating it does not preserve completion or check for existing credentials. The model does not implement profile collection, password policy, real credentials, email delivery, neutral API responses, rate limits, email changes, or persistent transactions and concurrency. The methods expose simulated secrets and account-specific outcomes for tests only; they must never be exposed as an API or used with real users.

## Local registration walkthrough

The separate walkthrough lets a developer manually exercise these models in a browser. From the repository root, run:

```sh
npm run walkthrough --workspace @myapps/platform-backend
```

Open the `127.0.0.1` address printed in the terminal and enter that run's temporary access code. Use only synthetic `example.test` addresses. The tester-only inbox, simulated clock controls, and clear-all action are not part of the production user interface. Clearing state discards every simulated address and message in this run; stopping the process with Ctrl+C also discards them. A new run generates a new access code. The walkthrough is intended for one tester in one tab: all tabs share the process state and clock, but their displays do not automatically synchronize. Don't share the code or expose or forward the port to untrusted networks.

The server is explicitly started, binds to `127.0.0.1` on a temporary port, rejects production mode and incorrect host/origin/access-code requests, and uses no database or email provider. These safeguards are for an isolated local exercise, not protection from malicious software or other users with access to the same machine or terminal. The walkthrough has no real password or name entry, authentication, sessions, or application access. The verification-to-setup handoff is not atomic; the production handoff, persistent test-account reset, browser transport, and transaction safeguards remain to be designed and verified.

The backend test command covers the model and local server; `npm run test --workspace @myapps/platform-frontend` also runs the walkthrough's browser-interface tests.

## Draft API contract

The [OpenAPI draft](api/openapi.draft.json) explores email-verification confirmation and unauthenticated resend. Its address is a non-routable placeholder: neither operation is implemented. Registration and unverified-email correction are not yet specified; this is not a complete account API.

The starting design is separate sign-in after independent registration, not an automatic session. Verification does not sign a person in. Before email ownership or account access is safely established, registration and resend use neutral responses that do not reveal account existence or claim an email was sent; the server must enforce the 60-second verification resend limit. Show account-specific delivery status only where safe and record failures for safe retry and operational handling. The pending screen, token handling, abuse prevention, timing defenses, cookies/CSRF, and delivery failure details remain open.

Registration should respond neutrally for new and existing email addresses, with sign-in and recovery options, and must not overwrite an existing account. New independent registrants choose a password only after explicitly confirming their email, then sign in separately. The temporary initial-password-only permission lasts 15 minutes and cannot replace an established password; interrupted setup can be restarted by requesting a new email with a neutral response. Setup links expire after 24 hours; earlier unused links remain valid after another request, and successful password setup invalidates all remaining links and permissions. A [security design draft](../../../_docs/platform/04-pilot-technical-requirements.md#initial-password-setup-security-design-draft) describes the handoff and concurrency safeguards; transport, failure handling, existing unverified accounts, and invitations remain open. The OpenAPI confirmation response does not yet specify the handoff.

`npm run validate:api --workspace @myapps/platform-backend` validates the OpenAPI document; the backend test command runs this check too. This checks the definition only, not endpoint behavior, security, Insomnia import, or synchronization with code. When endpoints are implemented, add automated contract and authorized/unauthorized behavior tests in an isolated environment, and verify Insomnia import. Do not send real credentials, email, or printer commands during tests.
