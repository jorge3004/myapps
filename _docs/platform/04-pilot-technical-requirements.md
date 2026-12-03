# Shared Platform: Initial Pilot Technical Requirements

**Status:** Early draft for review; discovery is ongoing.

**Scope:** Shared technical needs and operations for the first JIR3D pilot.

**References:** [Platform pilot PRD](03-pilot-prd.md) · [JIR3D technical requirements](../jir3d/05-pilot-technical-requirements.md) · [Pending work](../PENDIENTES.md)

These are intended requirements and planning choices, not evidence that the current system satisfies them. The PRDs define product behavior; security, recovery, and printer-control enforcement must be designed and verified before pilot use. Provider features, prices, and suitability require confirmation. No infrastructure change or deployment has been approved.

## 1. Starting environment and clients

- Retain React, TypeScript, and Vite for the web frontend and Node.js and TypeScript for backend services. Express was part of the archived backend stack; replacement is not planned at this stage.
- Start with the existing HostGator frontend and MySQL hosting and the existing DigitalOcean backend Droplet. The owner reports a $6/month Droplet with 1 vCPU, 1 GB RAM, and 10 GB disk. Measure capacity and reliability before deciding whether to upgrade or migrate.
- Support the main pilot workflows on phone and desktop/laptop browsers. Test Chrome, Safari on iPhone, Edge, and Firefox; exact supported versions and operating systems remain to be defined.
- Support English and Spanish and the language selection described in PL-11. Define signed-out preference handling and translation boundaries.
- The owner reports purchasing `riveraideas.com` as the working umbrella domain. `jir3d.riveraideas.com` is a proposed JIR3D address, not a confirmed configuration. DNS, HTTPS, deployment addresses, any redirects, and trademark research remain open.
- Design and verify the entry and page-return behavior in PL-52 and PL-53. Validate return destinations against configured application routes, recheck current authorization, and prevent external redirect abuse or replay of state-changing actions. Decide remembered-page retention, privacy, sensitive destination handling, and cross-device behavior before implementation.

### Environment strategy

- Start with the existing HostGator and DigitalOcean services. Plan for a development environment using server memory without MySQL, a test environment with its own MySQL database, and a production environment with a separate MySQL database when ready to deploy. Support adding configured environments; creation and provisioning methods remain open.
- In-memory data may be lost when the process restarts and does not verify MySQL-specific behavior. Use non-production data for development and tests. Verify database credentials and access boundaries so development and test cannot read or modify production data.
- Implement the explicitly granted switcher permission and independent destination access checks in PL-50. Server-side enforcement must not trust a browser-selected environment or merely hide a control. Use distinct environment configuration and credentials; prevent cross-environment printer commands and real email from development and test. Define file storage, sessions, API credentials, and other external integrations per environment.
- Consider separate subdomains such as `test.jir3d.riveraideas.com` for test and `jir3d.riveraideas.com` for production. These are examples, not configured addresses. Verify DNS, HTTPS certificate coverage, routing, and hosting support; local development need not have a public address. A distinct address and visible environment indicator help prevent mistakes but do not by themselves enforce isolation.
- The existing catalog runtime selector and central backend require evaluation; they are not evidence of isolated environments. Confirm resource limits and costs on existing hosting, and test that a failed or unavailable environment does not silently redirect operations to production.

## 2. Deployment, access, and email

- Start with manual deployment. Verify HostGator's supported secure transfer methods; do not assume the former FTP workflow is encrypted. Use a secure administrative connection for the backend. Document release verification and a tested rollback process, including how database changes are handled.
- DBeaver and Insomnia may remain in use. Determine a secure database administration path without requiring public MySQL exposure. The existing DBeaver connection method is unknown.
- Maintain the Insomnia-importable API definition and endpoint documentation required by PL-08 through PL-10. OpenAPI is recommended but not yet selected.
- Investigate Resend as the leading candidate for application email, subject to verification, deliverability tests, and cost review. The preferred sending domain is the working umbrella domain; the exact sending address and configuration remain open. Define handling for failed invitations, password recovery, and security notifications; do not represent an unconfirmed delivery as successful.
- Keep secrets out of source code and operational logs. Rotate previously exposed credentials before deployment; see the [pending work](../PENDIENTES.md).

## 3. Monitoring and operational visibility

- Provide an administration page for useful operational information, restricted to authorized Platform Administrators. Investigate available metrics for website and API availability and response times, database health, Droplet CPU/memory/disk usage, and JIR3D gateway connectivity. Investigate cellular usage and service costs where accessible. Do not assume every provider exposes every metric or that collection is free.
- Start by planning external availability checks approximately every five minutes. Alert independently of the application so a website outage does not prevent notification. Compare email plus SMS and WhatsApp, including costs and availability. Confirm alert thresholds, failure confirmation, recovery notifications, and integration capabilities before choosing tools.
- Retain detailed monitoring measurements for 30 days and outage summaries for six months as initial targets. Record observed start and recovery times and confirmed cause when known; distinguish detection time from exact outage duration and unknown cause. Define how retention is met across external monitoring services and the administration page, and account for monitoring gaps.
- Prevent sensitive credentials and unnecessary personal data from appearing in monitoring and alerts. The dashboard and monitoring do not replace printer-specific authorization or physical safety procedures.

## 4. Recovery and operations

- The owner reports no current Droplet backups and no tested restore. HostGator's database backup coverage is unknown. Verify existing coverage before relying on it.
- Before pilot use, define encrypted backups stored separately from protected systems for database data, application files and configuration, and uploaded files. Protect backup access and encryption keys separately. Test restoration into an isolated environment without overwriting existing data; define backup retention and deletion handling.
- Compare recovery targets of one versus four hours for service restoration and 15 minutes versus one hour of potential data loss. Neither target has been selected or promised. Design must account for monitoring, backup frequency and coverage, restore testing, and an available responder, including evenings and weekends.
- Recovery from an older backup must address changes made after that backup, including revoked access, before users regain access. Define a safe reconciliation and verification procedure; do not silently restore stale access.
- Compare separate cloud backup providers, DigitalOcean storage, and a cloud-plus-local copy after estimating data volume, transfer, restore testing, support, and operational costs. Include Amazon S3 and the owner's existing OneDrive subscription as options; neither has been selected. Verify the AWS account's actual free-tier or credit eligibility, expiration, and storage, request, and restore costs, as well as OneDrive's available capacity and suitability for automated backup and restoration. File synchronization alone is not a tested backup. Backup location, funding, recovery ownership, and support arrangements remain open.

## 5. Open technical decisions and verification

- Budget and full cost model, including existing hosting, backups, email, support, domains, monitoring, any test environment, and cellular service.
- Environment provisioning and access design, secure deployment mechanism, resource sizing, backend configuration, and specific backup and restore implementation.
- Database access method, monitoring providers and metrics, incident alert channels and thresholds, and how six-month incident history is retained.
- Recovery objectives and who will respond and restore service; validate targets by exercising the complete process, not merely by enabling backups.
- Email provider and sending domain, supported browser versions, signed-out language behavior, and application-specific translation boundaries.
- Verify printer isolation, revocation, safety, and the other blockers listed in the [pending work](../PENDIENTES.md). Separate simulated tests from supervised physical-printer validation.

No cost estimate, monitoring configuration, restore capability, or recovery time in this draft is a service guarantee.

## 6. Identity and access foundation: design draft

This is a proposal for review, not an implemented service or a replacement for the [platform PRD](03-pilot-prd.md). The first slice should prove the boundaries below with local, non-production data; it must not expose real-user registration or sign-in until the necessary security, persistence, delivery, and operational safeguards are implemented and verified.

### Responsibilities and boundaries

- **Accounts:** Use a stable account ID, unique account email, required names, password credential, email-verification state, and account enabled/disabled state. Start with email and password for sign-in; user-chosen or generated usernames can be considered later. Treat capitalization as equivalent for sign-in and uniqueness while retaining the entered address for display; do not strip dots or plus tags. Define supported address formats and a consistent normalization and database-collation strategy. Secure duplicate and unverified-address handling remain open. Keep authentication state separate from platform roles, application grants, and JIR3D printer grants.
- **Authentication and sessions:** Verify credentials on the server and give a session only the authentication level actually completed. An unverified user may sign in but cannot enter protected applications. An administrator must complete the required MFA before administrator actions; a password-only session must not gain administrator privileges.
- **Application access:** Check account status, verification, any required MFA, and current application grants on the server for protected operations. A Platform Administrator or workspace member is not automatically granted application or printer access. JIR3D remains responsible for printer-specific checks; the integration and revocation boundary must be designed and tested.
- **Secure initial setup:** Start with a one-time setup command run by the owner from a trusted terminal to create the first Platform Administrator's account, not first public registration. The owner establishes their own password and completes email verification and MFA enrollment. Bootstrap authority must be limited, single-use, protected from unauthorized use, and unavailable after setup. Design provisioning, expiry, concurrent attempts, recovery, audit, and MFA enrollment before implementing it; administrator actions require completed checks and setup must not create implicit application or printer grants. Appointing later administrators is a separate authorized, audited process.

### Suggested implementation boundaries

Start with one Node/TypeScript backend as a modular application, not separate services by default. Separate account, authentication/session, verification, and authorization responsibilities in code; keep HTTP handling separate from domain rules and storage. Use interfaces only where a real boundary is needed, with an in-memory adapter for local development and a separately tested MySQL adapter for test/production. Do not silently fall back from MySQL to memory or permit browser headers to select a trusted environment.

For browser sessions, start with a server-managed, revocable session and an opaque identifier in an `HttpOnly`, `Secure` cookie. The exact cookie scope, `SameSite` policy, CSRF defenses, cross-subdomain entry, expiry, rotation, and logout must be designed together with deployment; do not assume one shared cookie provides safe access across applications. Store no passwords or session secrets in browser storage, logs, or source code. Require passwords of at least 12 characters for all accounts, allowing spaces and password managers without mandatory character mixtures or periodic changes. The planned policy must reject common or compromised passwords, including `123456789012`, even when they meet the length requirement. Use a maintained password-hashing implementation with an appropriate, configurable work factor; design privacy-preserving compromised-password checks, abuse protections, and non-enumerating credential errors. If the compromised-password check is unavailable, do not accept new passwords; explain the failure and allow retry. Existing passwords can still be used to sign in, subject to the normal checks. Administrator MFA remains required.

Protect sign-in against repeated failures with temporary, increasing delays using account and network signals, rather than permanently locking accounts. Do not reveal whether an account exists through the response or delay behavior. Define and test thresholds, shared-network impact, distributed attempts, denial-of-service safeguards, and recovery.

Send security alerts for successful password resets, verified-email changes, and changes to an administrator's MFA or recovery methods. Alerts must not contain passwords, recovery codes, or sign-in links. Follow PL-43 for the alert to the old email address and PL-28 for last-resort recovery alerts. If an alert cannot be sent, do not undo or block the security action: record the failure, retry safely, and clearly inform the user without claiming delivery. Design durable recording, retry limits, unknown outcomes, privacy, and operational handling before implementation.

Start with a 60-minute inactivity limit and a 12-hour absolute session limit. Deliberate user actions such as navigation, clicking, typing, or choosing to keep the session open can refresh inactivity; automatic background requests and printer updates do not. Show an accessible, clearly worded warning five minutes before either limit: for inactivity, offer to keep the session open; near the absolute limit, explain that signing in again will be required rather than offering an extension beyond that limit. The warning itself does not extend the session. The server decides whether an extension succeeds and enforces both limits; failure or prior expiry must be communicated accurately. Define activity reporting, multiple-tab behavior, interrupted requests, and safe reconnection. On expiry, end authenticated live updates and require sign-in again without automatically canceling a running print.

For the pilot, use separate browser profiles or private browsing to test different accounts at the same time. Different accounts in ordinary tabs of the same browser profile are a future option, not an assumed capability. Multiple browser/device sessions can coexist; session limits remain to be designed. Synchronize tabs sharing a session so activity updates their expiry display and sign-out or expiration is reflected across those tabs; the server remains authoritative if an update is missed. Separate sessions remain independent except when revocation of all affected sessions is required, such as after account disablement or password reset. Define synchronization failure and recovery behavior.

Provide a prominent default **Sign out** action for the current browser session and a separate, clearly labeled **Sign out everywhere** action that ends all of the user's sessions, including the current one. Explain the effects and ask for confirmation before signing out everywhere. Neither action automatically cancels a running print; affected live updates stop when their sessions end.

Before a signed-in user changes their password, require the current password and MFA when enabled or required. If the password is forgotten, use the separate recovery flow. After a password change, end all their sessions, including the current one, and require sign-in again. Stop authenticated live updates without automatically canceling a running print. Password reset follows the separate requirements in PL-44.

Password-recovery links expire one hour after issuance and are single-use. Opening a link displays the password form without consuming the link or changing the account; consume it only when the password reset succeeds. The link does not sign the user in or bypass MFA. Resending does not invalidate earlier unused, unexpired links; a successful reset invalidates all remaining recovery links. Requesting a reset does not end existing sessions; a successful reset ends them as required by PL-44. Enforce at least 60 seconds between recovery requests for an email address, with additional abuse protections. Show the same neutral response regardless of account existence, such as “If this address is eligible, we’ll send recovery instructions,” without claiming delivery. Define concurrent-use and delivery-failure behavior before implementation.

For an expired, used, or invalid recovery link, show a clear generic message and offer a way to request a new recovery email without exposing account details.

When a session expires during a form, warn the user and, where practical, retain suitable non-sensitive unsaved input in the current page's memory while they sign in again. Do not retain passwords or automatically submit an action, and do not promise recovery after a reload or browser closure. Define which data may be retained, ensure it is not exposed to a different account, and recheck authorization before allowing the user to continue.

### First local implementation slice

The [local identity model](../../apps/platform/backend/README.md) now exercises simulated sessions, current account and grant checks, restrictions, and revocation. It does not authenticate users or expose an API; the production security and integration work below remains open.

The first slice is a local test foundation, not a deployable identity service:

- Model accounts, sessions, and application grants separately. Identify an account by a stable ID; associate each session with its account, completed authentication state, creation and activity times, and revocation state. A session must not contain a password or act as proof of application or printer access.
- Use explicitly configured in-memory storage and simulated accounts in a development-only context. No public registration, real email, real credentials, production database, real printer commands, or automatic fallback to memory. Storage interfaces and test fixtures must not be mistaken for production persistence.
- Implement server-side session creation and checks for enabled accounts, authentication state, expiry, explicit revocation, and current application grants. Calculate inactivity and absolute expiry separately; an activity refresh never extends the absolute limit. Do not allow an unverified account to enter protected applications or a password-only administrator session to perform administrator actions.
- Exercise revocation of one session and all sessions for an account. Recheck current account state and grants on protected operations rather than trusting stale session claims. No administrator role, workspace membership, or session alone grants application or printer access.
- Keep the existing sign-in controls disabled. Do not expose a real authentication endpoint or connect the frontend until password verification, abuse protection, bootstrap, MFA, cookies/CSRF, persistent storage, and the required end-to-end flows have been designed and verified.

Use focused tests with a controlled clock to cover expiry boundaries, activity refresh, revocation across multiple sessions, disabled and unverified accounts, missing and revoked application grants, and incomplete administrator MFA. Validate failures explicitly, including unavailable storage, and ensure the local implementation cannot silently become a production configuration. The in-memory tests cannot establish concurrency or transactional guarantees for MySQL.

### Persistence and integration requirements

Before real use, define a MySQL schema and transactions with consistent email uniqueness and race-safe operations. Successful password reset must atomically consume the recovery link, change the credential, invalidate other recovery links, and revoke sessions; concurrent requests must not produce multiple successful resets. Design equivalent atomicity for verification and bootstrap. Store only protected password hashes and recovery-token verifiers; do not log passwords, tokens, cookies, or recovery secrets. Durable audit and notification records must be coordinated with committed security actions; email delivery and retries must accurately distinguish failure, acceptance, and unknown outcomes.

Define the API contract, cookie origin and scope, CSRF and CORS policy, authorization handoff to JIR3D, secure initial setup and MFA enrollment, and local-versus-production configuration before exposing endpoints. Test MySQL transactions and races independently; verify expiry, revocation, live-update termination, and real deployment boundaries end to end before the pilot.

### Sequence and verification

1. Complete the session and bootstrap designs, email uniqueness/normalization, password policy and abuse controls. Define a minimal API contract and error behavior before enabling the frontend.
2. Build a local-only slice for accounts, sign-in, session termination, and explicit application grants. Use simulated delivery for verification; no real users or printer commands. Keep verification and authorization checks enforced on the server.
3. Implement and independently test persistent transactions, verification and correction flows, invitations, MFA and recovery, audited administration, revocation and active updates, and environment isolation. Integrate JIR3D against explicit contracts, not assumed shared trust.
4. Before pilot use, verify registration without grants, unverified and disabled accounts, invalid credentials, partial MFA, revoked sessions and grants, cross-environment isolation, concurrent token use, delivery failures, recovery, and application/printer isolation. Include MySQL integration and end-to-end tests, accessibility checks, and review against the PRD; local in-memory tests alone do not establish readiness.

The precise scope and ordering of later capabilities may change, but a working sign-in alone is not pilot readiness. Retain the disabled frontend controls until a complete, verified sign-in path is available.
