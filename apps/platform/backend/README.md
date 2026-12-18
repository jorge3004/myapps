# Platform backend: local identity model

This package contains local-only, in-memory models for testing session, application-access, and email-verification rules, plus a separate local registration API. It also contains initial-administrator policy/MySQL persistence and separately guarded owner-code entry, email verification, setup restart, fictional-data password/TOTP enrollment and one show-once recovery code with acknowledgment. SQL migrations are applied and checked on an isolated test database. It has no production authentication API, real users, real email delivery or sign-in. The separate registration API uses a local-only setup cookie. Session creation accepts a simulated authentication level; it must never be treated as proof of authentication or used with real users.

**Testing it yourself:** use the [manual test card](#manual-test-card-fictional-values-only) for the allowed fictional names/password and startup steps. Private owner/inbox codes are generated locally, never documented or committed.

The local model is not a production storage adapter or an authorization interface. In particular, its fixture methods and account-wide revocation have no actor authorization or audit. Its tests do not establish production authentication, session transport or transactional guarantees; the separate administrator foundation below remains an isolated SQL-backed test checkpoint, not complete authentication.

The [JIR3D local access example](../../jir3d/backend/README.md) exercises the platform's application checks in process with synthetic sessions. It does not expose a server or implement a production authorization handoff.

From the repository root:

```sh
npm install
npm run build --workspace @myapps/platform-backend
npm run test --workspace @myapps/platform-backend
```

In-memory tests cannot verify MySQL concurrency, persistence, browser behavior, or live printer access.

## Initial administrator foundation

The [setup policy](src/identity/administratorSetup.ts) is production-intended domain logic, not another browser walkthrough or an exposed authentication service. It plans changes from trusted server snapshots and generates test recovery codes; it does not persist them, authorize the terminal operator, verify a password/TOTP code or create a session.

- The approved entry uses a privately provisioned, one-time owner code in the web app. Its SHA-256 verifier is bound to the designated account with a 30-minute deadline calculated after acquiring locks. Exchange atomically consumes it and rotates to a distinct random 256-bit cookie capability without extending that deadline. Reauthorization is private backend provisioning, not a public/email-only reset; it preserves validated progress and supersedes previous proof only when committed. A low-level trusted-terminal adapter method remains for internal tests, not as the required user flow.
- Inspection verifies proof, account binding, account eligibility and exact expiry before returning the next missing step. It does not extend authority, overwrite credentials or repeat completed steps.
- Recovery-code acknowledgment requires verified account/password/authenticator prerequisites and the active code's current generation. A stale generation cannot acknowledge a replacement.
- Completion requires all current prerequisites and acknowledgment, grants the initial platform-administrator role in the proposed account state, clears authority and permanently closes bootstrap. It creates no session or application/printer grant; fresh password-and-authenticator sign-in remains required.
- Every change includes an expected revision. The [MySQL adapter](src/identity/mysqlAdministratorSetup.ts) locks/re-reads current bootstrap, account, TOTP and recovery rows in that order, evaluates policy using time read after acquiring locks, compares the revision and commits changes plus a setup event together. It does not publish new authority proof before confirmed commit. Unknown commit outcomes discard the connection and throw `commit-unknown`, not success or automatic retry. Failed rollback throws `rollback-unknown`. Fault-injection tests cover these boundaries; they are not proof of actual MySQL behavior.

The [OpenAPI draft](api/openapi.draft.json) includes isolated-test owner entry, status, verification, restart, fictional-password/TOTP enrollment, recovery acknowledgment, permanent final completion and the separately protected inbox. Completion does not sign in; sign-in still has **no HTTP implementation**. Production deployment and its Origin/CSRF design remain unimplemented. Existing local registration routes are unchanged and must not accept administrator setup authority.

### Owner-code web entry: isolated SQL checkpoint

This is the real persistent owner-code gate, using synthetic accounts in a disposable database, not completed authentication or a production service. Public HTTP cannot provision or renew owner codes. No administrator role, password, verified email, TOTP or recovery code is created by entering the owner code.

1. Keep the existing private SQL configuration; do not overwrite it. Add `SETUP_ADMIN_OWNER_EMAIL` with an `example.test` address. The secret-free template documents this field. Real-user address formats and final production provisioning remain to be designed.
2. Explicitly apply/check the registered migrations before starting. Migration 003 adds a verifier-only owner-code ledger and audit event kinds; applied migrations 001/002 are unchanged. Startup checks compatibility before listening and never runs DDL.
3. Start the backend and frontend in separate terminals, as normal application startup, not as a separate owner-authorization command:

   ```sh
   npm run administrator-setup:local --workspace @myapps/platform-backend
   npm run administrator-setup:local --workspace @myapps/platform-frontend
   ```

   The backend retains all isolated-test database/grant/transport checks. Verified TLS is the default; the already-approved disposable-test-only transport exception may be selected temporarily as described below. The private database configuration is not edited by startup.
4. On first startup, the backend generates a cryptographically random code in its Git-ignored `.env.setup-owner-code` file, mode `0600`. Open it privately in the editor and copy only the 64-character value after `=` into `http://127.0.0.1:4181/administrator-setup`. Never paste it into chat, frontend configuration, URLs, logs or screenshots. Only the verifier is stored in SQL; the plaintext remains in that protected backend file. Existing shared-permission files, symlinks and malformed files are refused.

The service binds to loopback `127.0.0.1:4182`, requires exact Host/Origin and JSON for exchange, rejects cross-site browser requests and bounds attempts to ten per minute per process. This development limit is not a production distributed abuse-control design. Successful exchange sends the distinct authority only in a `Secure`, `HttpOnly`, `SameSite=Strict`, host-only cookie. The React page performs a separate authenticated status check before claiming authorization; blocked Secure cookies fail explicitly without downgrade. The frontend is DEV-gated and absent from production bundles.

Restarting with the same code does **not** reset its deadline or permit reuse after consumption. Keep ledger rows: deleting them would defeat replay protection. If the response/cookie is lost or authority expires, stop this test service, privately remove only the generated `.env.setup-owner-code` file in the editor, then restart to provision a new code and 30-minute window. Do not remove the database credentials file or SQL records. New provisioning revokes prior codes/cookies while preserving validated account steps. Completed bootstrap cannot be reopened by either provisioning or exchange. Established-administrator recovery remains separate.

The service holds the named database operation lock until shutdown so migrations and integration fixtures cannot run against it concurrently. Stop it before running SQL tests; test cleanup is not an application reset. Production still requires secure transport, protected provisioning/rotation, complete enrollment/authentication, hardened deployment and end-to-end verification.

### SQL foundation: applied on the isolated test database

[001-identity-foundation.sql](schema/001-identity-foundation.sql) targets MySQL-compatible InnoDB, including the reported Percona Server 5.7.44-48. It defines separate shared accounts, encrypted-TOTP storage metadata, one current ordinary recovery-code row per account, and the initial-bootstrap row. [002-setup-events.sql](schema/002-setup-events.sql) adds non-secret, revision-bound records for authority issuance, saved-code acknowledgment and setup completion. The [migration command](#schema-migrations-and-version-tracking) applies them in order and records their versions; do not paste them into phpMyAdmin or execute them separately. Neither migration creates an administrator, establishes credentials or configures recovery.

[003-owner-setup-codes.sql](schema/003-owner-setup-codes.sql) adds the durable verifier-only owner-code ledger and extends the audit event kinds. It does not rename tables or edit the applied foundation. Consumed/revoked codes remain tracked to prevent a restart or reused configuration from restoring authority.

The current isolated database has seven migrations applied and twelve expected InnoDB tables. Migration 006 extends the existing TOTP row; migration 007 adds a recovery-issuance audit kind. Earlier applied migrations are unchanged.

**Naming/topology note (2026-12-17):** Keep the existing `platform_` table prefixes and applied migrations unchanged for now. Separate databases per application, potentially on the same MySQL server, remain a proposal for later review, not an approved architecture. The current platform-only schema does not decide where future JIR3D business tables belong. This open decision is distinct from the required test/production isolation. Any later renaming needs a coordinated forward migration and code updates, not edits to applied SQL or manual table renames.

Before any database execution:

1. Verify the selected database is an isolated, empty development/test database with no real data, using separate restricted credentials that cannot access production. Do not paste credentials or connection strings into chat or source code.
2. Verify InnoDB, strict SQL mode, `utf8mb4`, `ROW_FORMAT=DYNAMIC` and support for the 1,280-byte unique email-lookup index. Check the actual server's page/index limits and configuration; version compatibility alone does not establish them. The file deliberately avoids MySQL 8-only features and unenforced MySQL 5.7 `CHECK` constraints.
3. Review the schemas and intended target before using the guarded migration command below. MySQL DDL implicitly commits; a partial failure is not rolled back. The runner records unfinished work and refuses automatic replay; it does not hide table conflicts with `IF NOT EXISTS`, adopt manually created tables, drop tables, or repair history. Do not run it on an existing/production database or erase tables to retry.
4. Confirm a supported, maintained database-server path with the hosting provider before production. Supporting 5.7-compatible syntax is not an assessment of the hosting service's security or maintenance.

All time columns are UTC Unix milliseconds. The adapter must reject values outside JavaScript safe-integer range, validate SQL boolean values, and convert the domain authority's hexadecimal verifier to/from the 32-byte binary column. Generate email lookup bytes on the server from the consistently validated, case-normalized address without stripping dots or plus tags; accepted production address formats and normalization remain to be finalized.

Build snapshots only from trusted persisted facts: validated required names for `profileComplete`, current verified email and established password hash, and cryptographically verified current TOTP enrollment. Read authority binding from `authority_account_id`, independently of the designated `account_id`. An active recovery code requires its current verifier and unconsumed state; acknowledgment belongs to the current generation. Rotation must clear the old acknowledgment and invalidate the old verifier atomically. Enforce `replacement_required` across sessions before normal administrator access; do not clear it merely by displaying a new code. Completion clears all authority columns but preserves `completed_at` even if that administrator later loses access.

The SQL adapter expects a trusted, explicitly configured pool with InnoDB tables, foreign keys, safe BIGINT handling and secure transport; it does not select a database or silently fall back to memory. The CLI, integration-test owner connection and each acquired adapter connection use the shared [session initializer](src/database/mysqlSession.ts) to add `STRICT_ALL_TABLES` while preserving existing SQL modes. This changes only that connection's session, never the hosting server's global configuration. Initialization failures prevent use of the connection; the adapter discards it. Its owner-terminal method requires independently established owner authority and is not a public API. The setup event's actor kind describes context, not proof of operator identity. Never log raw driver errors or expose internal snapshots/secrets through a controller.

Still required: additional live deadlock/connection-loss and end-to-end testing, secure-transport resolution, production deployment/backup/provisioning safeguards, real delivery/retries, production password policy/compromised-password checks, production TOTP key management/rotation, ordinary recovery issuance/consumption/replacement, complete audit/notifications, sessions, and the remaining API/frontend integration. The emergency recovery design remains a separate pre-pilot requirement. Do not enable real-user setup or sign-in based on policy, schema creation or isolated SQL tests.

### Persistent owner email verification: isolated SQL checkpoint

[Migration 004](schema/004-email-verification.sql) adds durable request timing, verifier-only verification links and separate initial-password permissions. Migrations 001-003 remain unchanged. This increment applies only to the privately designated synthetic owner account; independent registration remains the separate in-memory service. Email confirmation itself establishes no password, MFA, administrator role or sign-in session.

After normal owner-code startup/exchange, choose **Request verification email**. The protected request accepts an empty JSON object, not an address: the server uses the locked designated account. Its response is neutral, including after verification or throttling. Initial issuance and subsequent requests persist a 60-second wait; suppressed requests also restart that interval. Old unused links remain valid until their exact 24-hour deadline or successful verification.

Expand **Developer test inbox** and copy only `SETUP_ADMIN_INBOX_CODE` from the generated private backend `.env.setup-owner-inbox` file. This is a separate `0600`, Git-ignored file, not the owner code or a real email credential. The key travels only in `X-Setup-Inbox-Code`; do not share it or put it in a URL, frontend configuration or screenshots. Only the test inbox contains plaintext synthetic link tokens; SQL stores SHA-256 verifiers. It is process-local: restarting clears messages, not persisted links, cooldowns or permissions. Request another message after the wait if needed. Delivery `accepted` means this simulated inbox only; `pending` after interruption is not a delivery promise. Delivery failure is recorded and logged without secrets.

Open a simulated link, then explicitly choose **Confirm email**. The page captures the fragment in memory and removes it from the visible URL. Opening/GET alone never verifies or consumes a link. Confirmation locks the same bootstrap/account before the link, rechecks its account and current normalized address, and atomically verifies the email, consumes all verification links, creates a marker-bound 15-minute permission and records a revision-bound audit event. Competing confirmations can yield only one success; audit/write failure rolls back the entire change. Unknown commit outcomes never release proof or claim success.

The permission is sent only in `__Host-ri-admin-initial-password`, a distinct `Secure; HttpOnly; SameSite=Strict; Path=/` cookie. It is not owner authority, the registration simulator's cookie or a sign-in session. A separate exact-Origin POST checks the returned cookie and page-memory marker before showing the verified address and Continue; Continue rechecks them. Missing/replaced cookies, a wrong marker, expiry or lost page state stop safely. Reload loses the marker; use the neutral setup-email restart described below, not the consumed link. No secret is stored in browser storage.

The 24-hour email proof, 15-minute password permission and 30-minute owner authority have separate purposes and deadlines. Confirmation can prove the email after owner authority expires, but never renews it, grants administration or reopens completed bootstrap. Administrator password mutations require both current owner authority and the correct limited password permission. Only the predefined fictional profile/password is accepted in this test service. The process-wide test limit covers ten POST attempts per minute across owner-service mutations and readiness, not production abuse protection.

The expanded real-SQL suite passed exact expiry, persisted resend timing, restart, verifier storage, audit rollback and competing confirmations across different unexpired links. Browser testing against a scoped SQL fixture confirmed explicit confirmation, actual cookie-based readiness and continuation, permission unavailable to JavaScript, replay rejection and Spanish/dark mobile layout at 390 pixels without horizontal overflow. It also exposed same-document fragment navigation; the owner page now captures new fragments without submitting them automatically. Temporary browser services were stopped and fixture cleanup verified empty identity tables with four valid migration records. These checks do not resolve production transport, long-idle reliability or setup-email recovery.

### Persistent fictional-password setup and restart

[Migration 005](schema/005-initial-password-setup.sql) adds verifier-only setup-restart links, durable request timing and audit event kinds. Applied migrations 001-004 are unchanged. This extends only the designated-owner test service, not independent registration or an existing-password reset.

**Restart unfinished setup** accepts a synthetic address without a cookie and responds neutrally for unknown, unverified, disabled, already-completed or throttled accounts. Eligible verified accounts without a password receive a simulated 24-hour link. Requests persist a 60-second cooldown, including suppressed requests; requesting a link does not revoke earlier links or permissions. Explicit confirmation consumes only that link and atomically creates a new marker-bound 15-minute permission plus revision-bound audit. It never renews owner authority. Setup links use `#setup=...`, while verification links use `#verification=...`; both are captured/cleared without automatic confirmation.

Continue rechecks permission before opening the fictional profile form. Saving requires **both** current owner authority and the correct password cookie/marker. If needed, authorize the owner in another tab without discarding the form's marker. The server checks proof before password preparation and again, after hashing and lock acquisition, inside the write transaction. It atomically saves names/hash, consumes every remaining verification/setup link and password permission, advances the revision and writes audit. It cannot replace an existing password, grant administration, complete bootstrap or create a session.

The test-only [password preparer](src/identity/local/setupPasswords.ts) accepts only the fixtures below. It uses `argon2` with Argon2id, random per-hash salts, 19,456 KiB memory, two iterations, parallelism one and 32-byte output, storing the encoded hash/parameters in SQL. One preparation may run per process; there is no waiting queue or weaker fallback. Checking/hashing occurs outside SQL transactions. A blocked fixture or unavailable check leaves this request's permission unconsumed; failures are explicit and sanitized. Unknown transaction outcomes do not trigger automatic resubmission; use neutral recovery and inspect authorized status.

The tiny blocked-password fixture exercises allow/deny/unavailable behavior only. It is **not** a production common/compromised-password list. Production still requires approved input/Unicode limits and a maintained private local dataset/check, integrity/freshness procedures, deployment capacity benchmarks/concurrency limits, secure MySQL connectivity and HTTPS before real credentials, real delivery/retries, MFA, ordinary recovery codes and fresh sign-in.

Validation passed 42 focused backend tests, 19 frontend tests, both builds, changed-file frontend lint and OpenAPI validation. The expanded live suite passed nine SQL scenarios (ten runner entries including the parent): restart persistence/expiry/replay, blocked/unavailable checks, audit rollback and two differently marked password submissions reaching competing SQL transactions with exactly one success. Existing owner-code, email, recovery acknowledgment and permanent bootstrap-closure tests still pass. Unit fault injection covers every password write and unknown commit outcomes; real network uncertainty/deadlocks remain unproven.

Browser verification against a scoped SQL fixture confirmed explicit email/setup confirmation, blocked-password rejection, cleared password inputs, stale-tab `403` after another tab replaced the cookie, successful saving from the matching flow, persisted authenticator progress after reload and Spanish/dark mobile layout at 390px without horizontal overflow. A separate connection verified the stored Argon2id hash against the fictional password, all remaining proof consumed, and no administrator grant or bootstrap completion. These tests do not establish production deployment or long-idle reliability.

Temporary browser services were stopped and their helper removed. A fresh, independently guarded connection verified empty identity fixtures, untouched test bootstrap and five valid migrations/twelve expected InnoDB tables after the final SQL run. No private configuration or operator code file was edited.

### Protected test authenticator enrollment

[Migration 006](schema/006-authenticator-enrollment.sql) adds owner/email/generation-bound pending enrollment, a fixed deadline and persistent attempt counters to the existing TOTP table. It extends revision-bound audit kinds without editing applied migrations. The [encryption helper](src/identity/setupAuthenticator.ts) creates a random 160-bit seed and AES-256-GCM envelope authenticated against key ID, account, enrollment ID and normalized email. Standard SHA1 TOTP uses six digits, 30-second periods and at most one time-step of skew in either direction.

Startup creates a separate Git-ignored `0600` [.env.setup-authenticator-key](.env.setup-authenticator-key), containing `SETUP_ADMIN_TOTP_KEY`. Never share it, remove it to renew owner authorization, or include it in frontend configuration. Keep a protected private backup: if encrypted factor rows exist, a missing key is **not** regenerated and a mismatched key blocks startup. Restore the original key privately; no automatic factor/database reset exists. Production managed keys, rotation and tested restoration remain open.

After saving the fictional password, explicitly choose **Start or resume authenticator setup**. The QR is generated locally, never by an external QR service; an expandable manual Base32 key is available. Use an entry labeled `Rivera Ideas TEST` with a standard authenticator app. Never share the QR/key, put them in browser storage or use this test entry for a real account. SQL stores only the encrypted seed. Opening/reloading the page does not generate or rotate enrollment automatically.

The user-approved policy permits the **same** pending QR to resume for at most ten minutes, capped by the original owner deadline and bound to that same authority/email. Resume never extends time. After expiry or private reauthorization, the page offers explicit matching-ID replacement; rescan the new QR because the old one stops working. A stale tab cannot replace a newer generation. Replacement preserves the account's persistent attempt counter/window.

Confirmation locks and rechecks current authority, prerequisites, generation, address and exact deadline before decrypting/checking the code. Five failed codes per 60-second account window cause a temporary limit, surviving service/QR restart; the existing ten total POST requests/minute/process limit also applies. Valid verification atomically saves the timestamp and accepted step, invalidates the pending owner binding, advances revision and audits. Failed audit rolls back verification; unknown commits never claim success. The page clears submitted codes, removes confirmed setup material and reads server status after success or uncertainty, without repeating confirmation automatically. Confirmed enrollment never releases the QR/key again.

This advances only to the next missing setup step, normally **Recovery-code issuance**. It creates no ordinary recovery code, administrator role, completed bootstrap or sign-in. Secure DB connectivity and HTTPS are required before real credentials; this remains disposable fictional-data testing.

Validation passed 41 focused backend regressions, 25 related frontend tests, both builds, changed-file frontend lint and OpenAPI. The live suite passed ten SQL scenarios (eleven entries including the parent), including resumed ciphertext, exact expiry, generation replacement, persistent attempts, verification/audit rollback and two competing confirmations with one success. Browser checks confirmed explicit start, identical pending QR/key after reload/resume, explicit replacement, verification using an independently calculated HMAC code, persisted next-step status and no setup material after verification. Spanish/dark mobile layout had no horizontal overflow. A separate SQL connection confirmed verified factor/accepted step and no administrator grant or bootstrap completion. Temporary services/helpers were removed; a fresh guarded connection confirmed all identity fixtures empty, untouched bootstrap and six valid migrations/twelve expected InnoDB tables.

### One show-once test recovery code and acknowledgment

[Migration 007](schema/007-recovery-code-issuance.sql) adds the generation-bound `recovery-code-issued` audit kind; it does not alter earlier applied migrations or create tables. The existing recovery row stores one current verifier, generation, issuance and saved-acknowledgment state. This is initial setup only, not established-administrator recovery.

After verified test TOTP, explicitly choose **Generate one recovery code**. The server locks/rechecks the designated account, current owner authority and exact deadline, verified profile/email/password/TOTP and current recovery generation. It generates 160 random bits formatted as `RI-TEST-` plus five eight-character hexadecimal groups; the prefix distinguishes this test-only entry, not a public fixed credential. SQL stores only its SHA-256 verifier, never plaintext or encrypted recovery code. Issuance, revision and non-secret generation-bound audit commit before the one-time response. Codes have no routine expiry; only one current verifier exists.

Save the code privately in a trusted password manager or secure offline location. Never share it, screenshot it, put it in browser storage or reuse it for a real account. The UI has **one** saved-code checkbox and **one** explicit confirmation. It posts the generation, never the code. Acknowledgment is not proof of storage and does not consume the code. Current authority and prerequisites are rechecked; the generation must still match. Saved acknowledgment, revision and audit commit atomically. A same-generation repeat is idempotent but still requires valid authority.

The approved delivery policy is **show once, explicitly replace if lost**. Opening/reloading only reads authorized generation/saved metadata; it never generates, replaces or redisplays a secret. If the display or issuance response is lost, check current status, then explicitly choose **Replace missing code and invalidate the old one**. Replacement requires the exact current generation and unfinished, unacknowledged setup; it atomically invalidates the old verifier, increments generation and clears old acknowledgment. Stale tabs cannot replace or acknowledge a newer code. Completed/saved setup cannot use this endpoint to replace an established recovery code. New private owner authorization preserves progress but never reveals the old plaintext. Audit/write failures roll back; uncertain commits return no code or success and require status reads, not automatic replay.

The existing ten POST attempts per minute/process limit applies. A successful acknowledgment removes the displayed code and refreshes authenticated server status, normally **Final setup checks**. Acknowledgment itself creates no administrator role, completed bootstrap, application grant or sign-in. Final completion is a separate explicit action described below. Code consumption/recovery sign-in and production protections remain future work; real credentials stay disabled.

Validation passed 44 focused backend tests, 29 related frontend tests, both builds, API validation and changed-file lint. The live suite passed eleven SQL scenarios (twelve entries including the parent), adding verifier-only issuance, explicit replacement, competing generation changes, stale acknowledgments, audit rollback and idempotent acknowledgment with one revision/audit. Browser checks confirmed no automatic issuance, lost display after reload, explicit replacement, rejection of a previous generation, one required checkbox, removal after acknowledgment and persisted final-check status. Spanish/dark mobile layout had no horizontal overflow. An independent SQL connection confirmed one current verifier, saved acknowledgment, unconsumed code and no administrator grant or bootstrap completion.

The eight migration regressions also passed. Temporary browser services and their scoped helper were removed. A fresh guarded SQL connection verified empty identity fixtures, untouched bootstrap, released operation lock and seven valid migrations/twelve expected InnoDB tables. Private operator configuration and code/key files were not edited; recovery setup remains excluded from the production frontend bundle.

### Permanent final completion: isolated test only

At **Final setup checks**, explicitly choose **Complete initial administrator setup**. Opening or checking status never completes setup. The empty protected POST uses the existing owner cookie and exact test frontend Origin. Under locks, the existing transaction rechecks the original owner deadline, enabled designated account, completed profile, verified email, password, verified TOTP and saved current unconsumed recovery generation without replacement pending.

Only a confirmed commit returns `204`: the initial platform-administrator grant, permanent bootstrap closure, cleared authority fields, revision and non-secret audit event persist together. Both owner and initial-password setup cookies are cleared. No session, application/printer access or recovery-code consumption is created. The page displays completion and directs you to a fresh password-and-authenticator sign-in, which remains disabled. Restarting, old codes and even administrator loss cannot reopen bootstrap. No migration is needed.

Incomplete prerequisites return `409`; read status and follow its missing step. The existing ten-POST limit returns `429`; wait at least one minute and retry manually. Write/audit failures roll back together. An unknown commit or lost response must never show success, clear cookies or automatically repeat completion: the page reads authenticated status. A valid current step permits continuation and, at final checks, a manual retry. If authority is unavailable, the current page blocks completion and owner-code entry; privately verify the result before arranging any reauthorization.

There is no public completion receipt. The success display exists only in the current page after confirmed `204`. Reload loses it, and consumed authority returns generic unavailable status: `403` cannot distinguish completed setup from expired/invalid authority and is not proof of success. Do not replay old codes or reset SQL to resolve uncertainty.

Validation passed 48 focused backend tests, 35 related frontend tests, both builds, changed-file frontend lint and OpenAPI validation. The eleven real SQL scenarios include competing completion, audit rollback, service restart and simulated administrator loss. A fictional browser fixture reached final checks without automatic completion; an explicit click displayed confirmed success without sign-in, and old-code exchange/status were rejected afterward. Spanish/dark mobile layout did not overflow. An independent SQL connection confirmed the grant, closure, one completion audit, cleared authority and saved unconsumed recovery; exact cookie-clearing headers are covered by HTTP tests, not browser cookie enumeration. The production frontend bundle excludes owner completion.

The first browser fixture's database-lock connection dropped after inactivity and its cleanup failed; a fresh locked connection identified and removed only that fictional fixture. A retry used a lock-connection heartbeat and completed the browser check. Afterward, independent guarded verification confirmed empty identity fixtures, untouched test bootstrap, current migrations and an available operation lock. The pre-existing frontend process was left running and unchanged. These results do not establish production network reliability; verified database TLS and real authentication remain required.

### Manual test card: fictional values only

These are public test fixtures, **not real credentials**. Keep this card for later manual testing; never reuse these values as real passwords.

| Field | Allowed test value |
| --- | --- |
| App page | `http://127.0.0.1:4181/administrator-setup` |
| Account email | The designated `SETUP_ADMIN_OWNER_EMAIL` in the private backend configuration; must end in `@example.test` |
| Given name(s) | `Alex` |
| First last name | `Sample` |
| Second last name | `Example`, or leave empty |
| Allowed fictional password | `local test password` |
| Deliberately blocked fixture | `blocked test password` (expect rejection, not storage) |
| One-time owner code | Copy privately from generated backend [.env.setup-owner-code](.env.setup-owner-code); use the value after `=` |
| Test inbox code | Copy privately from generated backend [.env.setup-owner-inbox](.env.setup-owner-inbox); this is a different code |

1. Keep the existing private SQL configuration unchanged. Follow the guarded migration instructions before startup; all seven migrations are required. Never copy database credentials into this card.
2. From the repository root, start the backend in one terminal. While the already-approved **disposable-database-only** transport exception is necessary, use these temporary environment overrides (no private-file edits):

   ```sh
   SETUP_MYSQL_HOST=mx116.hostgator.mx SETUP_MYSQL_PORT=3306 SETUP_MYSQL_TRANSPORT=plaintext-test-only npm run administrator-setup:local --workspace @myapps/platform-backend
   ```

   This connection is unencrypted and is not suitable for real data or deployment. Without the exception, verified TLS remains the default. Private owner/inbox files are generated on startup with `0600` permissions; do not share them or their values.
3. In another terminal run `npm run administrator-setup:local --workspace @myapps/platform-frontend`, then open the app page. Authorize with the private owner code, request verification, expand **Developer test inbox**, and use its separate private code to read the simulated message.
4. Open the verification link and explicitly confirm. Check the displayed verified address, choose **Continue**, and enter only the names/password above. For the rejection path, submit `blocked test password` first, then manually enter `local test password`. No real email is sent.
5. To test interruption **before saving a password**, reload (losing the marker), expand **Restart unfinished setup**, enter the designated synthetic email, and request a setup email. Read the inbox again, open its setup link and explicitly confirm. A new request may need a 60-second wait. The new page must still have current owner authorization in the same browser profile to save.
6. Successful saving advances to **Authenticator enrollment**. Choose **Start or resume authenticator setup**, scan the private `Rivera Ideas TEST` QR or enter its manual setup key in a standard authenticator app, then enter its current six-digit code (including any leading zero). Do not share the QR/key or screenshot it. Reopening the page requires an explicit resume and cannot overwrite the password. To replace a pending QR, choose the explicit replacement and rescan; after ten minutes or private reauthorization replacement is required.
7. Successful verification removes TOTP setup material and reads server status, normally **Recovery-code issuance**. Explicitly generate one code and save it privately; never screenshot/share it. It is not a reusable fixed fixture in this card. To test lost display, reload before acknowledgment, then explicitly replace the missing code; the old code becomes invalid and cannot be displayed again.
8. Check **I saved this recovery code in a safe place**, then choose **Confirm code saved**. The code disappears and server status advances to **Final setup checks**. Reopening cannot redisplay the code; acknowledgment alone grants no role or sign-in.
9. Read the permanent-close warning, then explicitly choose **Complete initial administrator setup**. Confirmed success closes bootstrap and grants only initial platform administration; both setup cookies are cleared, the recovery code remains unconsumed and you are **not signed in**. These fixtures still cannot sign in to the application. After reload, unavailable status is not a completion receipt. If the response was uncertain, follow the private-verification guidance above rather than replaying old codes or resetting the database.

Ten total POST requests per minute share the test limit, including readiness; wait at least a minute after `429`. Owner authority lasts 30 minutes from private provisioning, not browsing. An expired/consumed private code requires the [private reauthorization procedure](#owner-code-web-entry-isolated-sql-checkpoint), not repeated submissions. Stop test services with Ctrl+C. Automated fixture cleanup is not an application reset and must never be used to reopen a real completed bootstrap.

### Schema migrations and version tracking

The [numbered SQL files](schema/) are the canonical database-change history, alongside the separate [OpenAPI contract](api/openapi.draft.json). Keep both in Git with the application; there is no second manually maintained schema snapshot. Git history only becomes a remote backup after an authorized commit/push. It does not back up database contents: production still needs secure database backups and tested restoration.

The [migration catalog and runner](src/database/migrations.ts) use `platform_schema_migrations` to record version, filename, SHA-256 checksum, start/completion times and `applying`/`applied` state. Checksums normalize CRLF to LF for cross-platform checkouts. **Never change an applied migration**, including its comments. Add the next numbered SQL file and register it in the catalog instead; unknown SQL files, changed checksums, gaps or newer database versions are rejected.

The runner starts only on an empty database or a recognized tracked schema. It holds the same per-database advisory lock as the setup integration test, skips applied versions, records `applying` before each script and marks `applied` only after SQL completes and the expected InnoDB table inventory matches. MySQL DDL cannot be rolled back: a failed/interrupted script or uncertain completion requires inspection, not deleting a history row, marking it successful or blindly rerunning SQL. A schema created manually without this ledger is refused; automatic baselining, rollback and repair commands are deliberately absent.

For now these commands are **test-database only**. They share the private configuration and connection/grant/TLS checks below. Schema writes additionally require `SETUP_MYSQL_MIGRATIONS=enabled` in that private file; disable this flag again after applying. Ordinary tests and React startup do not run migrations.

From the repository root, after reviewing the SQL and configuring the isolated target:

```sh
npm run schema:migrate --workspace @myapps/platform-backend
npm run schema:check --workspace @myapps/platform-backend
```

`schema:migrate` applies pending versions; running it again on a current schema does not replay SQL. `schema:check` is read-only and exits unsuccessfully for pending, mismatched, unfinished or untracked schemas. The reusable `assertCurrentSchema` check is required by the SQL integration test and the isolated owner-code service before it accepts requests. Future production startup must retain this gate without applying DDL automatically.

These checks verify history/checksums and table names/engines, not a complete fingerprint of every column, index or out-of-band edit. Do not modify schema manually. Migration scripts are reviewed repository-owned SQL, not user input or mysql-client scripts using `DELIMITER`; they must preserve the connection's strict mode, foreign keys and autocommit. The current catalog declares added tables; destructive table changes need an explicit design rather than a workaround. When packaging the backend, include the `schema/` directory alongside `dist/`.

Focused tests cover initial apply, pending-version upgrades, repeat/no-op execution, read-only checks, checksum/history/table mismatches, failed tracking, partial DDL, unconfirmed completion, lock contention and command/preflight guards. Live DDL and a separate schema check have passed for all three migrations. The isolated integration suite also passed its six setup scenarios, including owner-code exchange, known audit-write failure rollback and competing completion; this does not verify every migration failure or connection-loss outcome.

### Temporary disposable-test transport exception

Verified TLS is the default (`SETUP_MYSQL_TRANSPORT=verified-tls`), including certificate and hostname checks. Connection errors never trigger automatic fallback. Following explicit acceptance of interception risk, the test CLI and integration runner also support the exact opt-in `SETUP_MYSQL_TRANSPORT=plaintext-test-only`. It omits MySQL TLS entirely, emits a warning, and does not read/use a CA file. Traffic and server identity are not protected by TLS. This is not a production application setting: never use it with real data or production credentials.

All existing test-mode, `_test` database-name, matching confirmation, restricted literal-database grants, foreign-key, autocommit, strict-session, inventory/history and advisory-lock checks remain in force. Unknown transport values fail before connecting. Prefer a temporary command override rather than persisting the exception in the private file:

```sh
SETUP_MYSQL_TRANSPORT=plaintext-test-only npm run schema:migrate --workspace @myapps/platform-backend
SETUP_MYSQL_TRANSPORT=plaintext-test-only npm run schema:check --workspace @myapps/platform-backend
```

These are Linux-shell examples; verify the private hostname/port select the intended provider-confirmed test target first. The same opt-in is supported for `test:mysql:setup`, which separately writes/cleans synthetic fixtures. A fresh command without the override defaults to verified TLS unless the operator explicitly persisted the exception. Secure TLS or an authenticated SSH tunnel remains follow-up work; SSH has not been configured or verified by this increment.

### Isolated MySQL integration checkpoint

The explicit test command uses real SQL and **writes synthetic fixtures**, then removes only that run's fixture rows and restores its otherwise empty test bootstrap. It is not a user-account reset, migration runner or production command. Do not run an application against this disposable database while testing.

**Initial live checkpoint:** Migrations 001 and 002 were applied to the selected isolated test database and a separate `schema:check` passed: two verified migrations and six expected InnoDB tables. This used the explicitly approved temporary plaintext-test exception, not verified TLS. A pre-existing empty table `t` was separately rechecked under a write lock and removed only after explicit user approval; no other existing objects were dropped. The migration runner itself still refuses automatic adoption/deletion. No application accounts or sessions were created. The private file was not edited; hostname, port and transport were temporary command overrides. The later owner-code checkpoint adds migration 003 as described above.

The real SQL integration suite subsequently passed all five scenarios (six passing test-runner entries including the parent): rollback of failed authority issuance, required acknowledgment, stale generation rejection after rotation, rollback of completion plus role grant, and competing completion with exactly one success. Its fixtures use fictional credential metadata, not real authentication. A separate connection independently confirmed zero accounts/TOTP/recovery/setup-event rows, restored untouched bootstrap and intact migration history after cleanup. This test-only cleanup does not reopen a real completed bootstrap.

Earlier verified-TLS attempts failed with `HANDSHAKE_SSL_ERROR` because the certificate chain could not be verified, including attempts with provider-confirmed hostnames. That secure-transport issue remains unresolved; obtain a trusted CA/full chain from the provider through an authenticated channel, or arrange a verified SSH tunnel later. Never trust a certificate merely because the failing endpoint presented it. Passing these tests is not proof of secure transport, every possible race/deadlock, unknown network/commit recovery or full authentication.

Before running:

1. Select a separate disposable database with a name ending in `_test`. Its dedicated user must have privileges only for that literal database, without global privileges, other database access, roles or `GRANT OPTION`. On MySQL 5.7, underscores in database-level grant patterns must be escaped; an unescaped `_` is a wildcard. Have the database administrator configure this correctly, rather than weakening the guard.
2. Verify the schema prerequisites above and review the numbered SQL files. After configuring the private file in the next step, use `schema:migrate`, then `schema:check`, to apply/verify them on that empty test database. There will be nine identity tables plus the migration-history table. The integration test requires current migration history and refuses extra tables, non-InnoDB tables, existing identity/verification/permission data or initialized bootstrap. It does not import schemas, alter migration history or delete tables/databases.
3. If the private `.env.setup-mysql-test` does not already exist in this backend folder, copy the [secret-free example](.env.setup-mysql-test.example) to that name. **Do not overwrite an existing filled file.** Restrict its permissions (for example `chmod 600` on Linux) and enter connection details in the editor, never in chat or source code. Quote values as needed for Node's environment-file syntax. Only the placeholder example is allowed in Git; the filled private file stays ignored. Do not put real values in the example or force-add the private file.

   The template starts disabled, with blank password and confirmation. Fill the connection fields, review the complete database name (including the hosting-account prefix), enter the same name in `SETUP_MYSQL_CONFIRM`, and deliberately set `SETUP_MYSQL_TEST=enabled`. Enable `SETUP_MYSQL_MIGRATIONS` only when ready to apply reviewed SQL, then disable it after applying.

   `SETUP_MYSQL_DATABASE` selects the connection target. `SETUP_MYSQL_CONFIRM` is an additional exact-match intent check: changing just the target without updating confirmation fails before connecting. It is not another password or independent authorization. Because both are stored together, copying or changing both incorrectly defeats this particular check; retain the test-mode/name restrictions, separate database-only credentials and selected-database/grant checks. Verified TLS is the normal transport; the explicitly approved disposable-test exception above is not a replacement for these safeguards.

   Use the provider's MySQL hostname, not the phpMyAdmin URL. `localhost` refers to the machine running the command, so the hosting server's local connection settings may not work from a development computer. Confirm the remote endpoint and approved access path with the provider. In the default verified-TLS mode, the optional CA file supplies the server's trusted CA when the default trust store is insufficient; certificate and hostname verification cannot be disabled separately. The temporary plaintext exception must be selected explicitly and does not pretend to verify or encrypt anything.

   This file is only for the current test CLI/integration checkpoint, not a production application configuration. Future deployment must supply environment-specific credentials privately through the hosting platform's secret configuration or a secret manager, never through Git. Keep the example and these instructions updated when required configuration changes.

From the repository root:

```sh
npm run test:mysql:setup --workspace @myapps/platform-backend
```

Missing/disabled configuration fails explicitly; database tests are not silently skipped or included in the default unit-test command. The runner verifies the selected database, effective grants, strict SQL mode and foreign keys, takes a per-database advisory lock against another cooperating test run, and checks the schema/baseline state before writing fixtures. These checks complement, not replace, independently verified credentials/network isolation.

The suite exercises persisted authority issuance, rollback after an audit insertion failure, generation-bound acknowledgment after rotation, rollback of completion plus role grant, and competing completions with only one success. All password/TOTP/recovery facts are fictional fixtures, not authentication. Cleanup is limited to the created fixture account and associated records. An interruption or unknown outcome can leave fixtures behind; the next run refuses nonempty state rather than silently deleting it. Inspect the isolated database before any retry.

**React readiness:** The existing React app supports its disabled sign-in screen, separately gated synthetic registration flow and DEV-gated SQL-backed owner setup through fictional password, protected TOTP, recovery acknowledgment and explicit permanent completion. This does not enable real credentials or administrator sessions.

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
