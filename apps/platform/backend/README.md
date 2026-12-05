# Platform backend: local identity model

This package contains local-only, in-memory models for testing session, application-access, and email-verification rules, plus a separate local registration API. It has no production authentication API, real users, stored passwords, real email delivery, MFA verification, or database. The separate registration API uses a local-only setup cookie. Session creation accepts a simulated authentication level; it must never be treated as proof of authentication or used with real users.

The model is not a production storage adapter or an authorization interface. In particular, its fixture methods and account-wide revocation have no actor authorization or audit. Real bootstrap, authentication, session transport, transactions, error handling, and integration are still to be designed and verified.

The [JIR3D local access example](../../jir3d/backend/README.md) exercises the platform's application checks in process with synthetic sessions. It does not expose a server or implement a production authorization handoff.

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

## Local registration slice

This registration interface and API are intended to evolve with the application, but they are **only for local synthetic-data testing**. They are separate from the walkthrough and do not connect to its verification or password-setup models. They do not create usable accounts, send email, store passwords, or sign anyone in.

From the repository root, start the API and frontend in separate terminals:

```sh
npm run registration:local --workspace @myapps/platform-backend
```

```sh
npm run registration:local --workspace @myapps/platform-frontend
```

Open `http://127.0.0.1:4177/` and choose **Try local registration**. Submit only synthetic `example.test` addresses. This local test accepts an ASCII dot-atom local part of at most 64 characters, not every possible email format; the production address policy remains open. The pending screen is neutral for a new address or a duplicate. To inspect the separate simulated inbox, enter the temporary code shown in the API terminal. Its links work only with this running local service; no email is sent. The entry is available only in the explicitly enabled development frontend and is excluded from production builds.

Open a simulated verification link, explicitly confirm it, and check the displayed synthetic address before continuing. Opening alone does not verify it. The local service creates a 15-minute initial-setup-only permission in a separate cookie. The setup screen accepts only given name `Alex`, first last name `Sample`, optional second last name `Example`, and the fictional password `local test password`. Do not enter real names or passwords. The frontend and backend reject other values, but rejection cannot prevent an accidental submission from reaching the local service. Successful completion stores only the fictional profile in memory, invalidates the account's setup links and permissions, and clears the browser cookie. It does not store or hash a password, check a real compromised-password list, or create a session. The fixture check is not a production password policy.

To try recovery before completion, choose **Request initial setup email**, submit the synthetic address, and open the new simulated setup link. That request is neutral and the link also requires explicit confirmation. If the browser permission changes, the earlier tab stops and offers recovery. A reload loses the page's temporary flow marker; reopen the original message or request another setup email as appropriate. These are synthetic local links, not production links.

For Insomnia, use `POST http://127.0.0.1:4176/registrations`, `Content-Type: application/json`, and a body such as `{"email":"user@example.test"}`. A valid local request returns `202` with a neutral message. Invalid or non-synthetic input returns `400`; local operation failures return `503`. The OpenAPI draft includes other operations that are not implemented.

The pending screen can request another verification message using `POST /email-verification/resend` with the same JSON email body. The response is neutral for known, unknown, and throttled addresses; it does not confirm that a message was created. The local service waits at least 60 seconds after the initial attempt and between resend attempts, including attempts made too early. The frontend applies a uniform 60-second wait; another request or device can still affect the server's limit. Neither the initial request nor resend sends real email.

The [OpenAPI draft](api/openapi.draft.json) describes the local confirmation, setup-restart, and readiness requests. For manual confirmation and readiness requests, explicitly provide `Origin: http://127.0.0.1:4177`, use the synthetic link token and a fresh 32-character lowercase hexadecimal flow marker, and retain the returned limited cookie. The readiness check requires both the cookie and matching marker. Do not copy real secrets into Insomnia collections. The local restart request has no production abuse-control guarantee.

The API binds to loopback, requires explicit local memory configuration, rejects production mode and unexpected host/origin requests, and protects its tester inbox with a fresh per-run code. Do not share the code, forward the ports, or use real data. These safeguards do not protect against malicious software or other users with access to the same machine or terminal. Stop both processes with Ctrl+C; stopping the API clears its registrations and inbox. This is not the separately pending persistent test-account reset.

No production privacy, timing, persistent transaction, distributed concurrency, real delivery, or abuse-control guarantee follows from this local exercise. The in-memory confirmation handoff is not proof of database atomicity. Real verification, persistent initial-password handoff, existing-account handling, authentication, and environment isolation remain to be designed and verified before real users.

The local service orders registration changes, simulated delivery, setup confirmation, and completion in one process-wide queue. A slow simulated delivery delays other queued operations. Completion still invalidates every other setup permission, including one created by an earlier confirmation whose response is delayed; readiness checks handle that case. Real delivery may arrive after completion and requires a separate durable, transactional design.

## Draft API contract

The [OpenAPI draft](api/openapi.draft.json) explores independent registration, verification, and initial setup. These operations have local synthetic-data implementations only. The production address is a non-routable placeholder, and real password setup, sign-in, and unverified-email correction are not implemented; this is not a complete account API.

The starting design is separate sign-in after independent registration, not an automatic session. Verification does not sign a person in. Before email ownership or account access is safely established, registration and resend use neutral responses that do not reveal account existence or claim an email was sent; the server must enforce the 60-second verification resend limit. Show account-specific delivery status only where safe and record failures for safe retry and operational handling. The pending screen, token handling, abuse prevention, timing defenses, cookies/CSRF, and delivery failure details remain open.

Registration should respond neutrally for new and existing email addresses, with sign-in and recovery options, and must not overwrite an existing account. New independent registrants choose a password only after explicitly confirming their email, then sign in separately. The temporary initial-password-only permission lasts 15 minutes and cannot replace an established password; interrupted setup can be restarted by requesting a new email with a neutral response. Setup links expire after 24 hours; earlier unused links remain valid after another request, and successful password setup must invalidate all remaining links and permissions. Final invalidation is simulated in memory only; real password setup is not implemented. A [security design draft](../../../_docs/platform/04-pilot-technical-requirements.md#initial-password-setup-security-design-draft) describes production safeguards; transport, failure handling, existing unverified accounts, and invitations remain open.

`npm run validate:api --workspace @myapps/platform-backend` validates the OpenAPI document; the backend test command runs this check too. This checks the definition only, not endpoint behavior, security, Insomnia import, or synchronization with code. Add production contract and authorized/unauthorized behavior tests in an isolated environment, and verify Insomnia import. Do not send real credentials, email, or printer commands during tests.
