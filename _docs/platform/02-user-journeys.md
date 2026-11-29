# Shared Platform: User Journeys

**Status:** Draft for review

**Scope:** Account, application credentials, and access management for the JIR3D pilot

**References:** [Platform vision](01-vision-and-current-state.md) · [JIR3D pilot PRD](../jir3d/03-pilot-prd.md)

These are proposed journeys, not claims about existing behavior. The platform is intended to provide shared account and application access; the boundary for printer-specific permissions remains to be designed with JIR3D.

## People and starting access model

- **Participant:** A trained pilot user who by default can view status and start an approved print, pause, resume, and cancel on assigned printers, subject to individual restrictions.
- **Operator:** Prepares and tests jobs, provides support, and controls assigned printers. An operator may separately hold the Access Manager role to manage user access.
- **Printer administrator:** May receive limited delegated responsibilities later. The scope and timing of delegation remain open.

Additional printer access must be explicitly granted. What each role can do, how training readiness is recorded, and how permissions are enforced remain to be defined.

The proposed platform model starts new accounts without protected application or resource access, while allowing sign-in and public information. Roles group common permissions; authorized administrators can also add or restrict individual permissions. An explicit individual restriction takes precedence over a role permission for the same person, application, resource, and action. Application access and per-printer access are separate grants. Role definitions, administrator and emergency access rules, and enforcement remain open.

Use application-scoped roles alongside separate platform-wide administrator authority. The agreed JIR3D names include **Printer User** for using assigned printers with permitted actions and **Access Manager** for managing JIR3D user access. Access Manager does not automatically grant printer-control permissions. An Access Manager can invite or create participants and manage JIR3D access within their authority, but not another application's access or deletion of a shared platform account without separate authority. They can assign participants only to printers they are authorized to manage, and grant only print actions they can personally perform on the same printer. This limit also applies to grants through roles or removal of individual restrictions. They cannot access or assign other printers. For example, a participant may be allowed to pause and cancel without start permission. For the pilot, view-only access uses Printer User with individual restrictions on printer controls, rather than a separate Viewer role. Newly introduced controls must not automatically become available to view-only users. Start with a small set of roles; exact permissions and enforcement remain to be defined.

## 1. Create a participant account and grant JIR3D access

**Goal:** Give a participant an identity and authorized access to JIR3D.

1. An authorized Access Manager starts account creation and enters the required participant details.
2. The Access Manager grants access to JIR3D.
3. The participant receives a secure way to establish credentials and sign in. An invitation in which the participant sets their own password is preferred, but its delivery and security details are undecided.
4. The participant signs in and can access JIR3D in English or Spanish, subject to the language behavior ultimately chosen.

**Exceptions to define:** An existing account, incorrect details, unsuccessful sign-in, and account recovery.

First and last names are proposed for dashboard personalization. Email verification is intended for the pilot; a phone number is optional unless needed for a feature such as WhatsApp notifications. Phone entry must support international country codes for Mexico and the United States. Phone verification and the requirements for SMS and WhatsApp remain to be decided. A forgot-password flow is also proposed; required fields, verification, delivery, and recovery procedures remain open.

**Open decisions:** Required account information, contact verification and any identity verification, credential setup and recovery, language defaults and persistence, and which actions require an audit record.

## 2. Assign a printer and permissions

**Goal:** Allow a trained participant to use an authorized printer without granting access to other printers.

1. The Access Manager identifies the participant and the printer.
2. The Access Manager confirms the participant has completed the required training and readiness assessment.
3. The Access Manager grants access to the assigned printer, with viewing status and starting approved prints, pausing, resuming, and cancelling as the draft default, subject to individual restrictions. Printer configuration requires separate authority.
4. The participant can see and use the printer as authorized. Operators may be explicitly assigned all pilot printers without automatically receiving access to future printers.
5. The permission change is recorded for review.

**Exceptions to define:** Printer not registered, participant not ready, duplicate access, unavailable printer, and a request for access to an additional printer.

**Open decisions:** Whether viewing can be granted before control; who records and verifies readiness; action confirmations; and how permission changes are reflected in active sessions.

## 3. Change or revoke access

**Goal:** Adjust access when a participant's responsibilities change or access is no longer appropriate.

1. An authorized Access Manager selects the participant and the relevant printer or application access.
2. The Access Manager reviews the current access and makes an explicitly authorized change or revokes access.
3. For printer-access revocation, the participant's new viewing and control requests and live updates are blocked immediately, even in an active session, and the change is recorded.
4. The Access Manager and participant receive any appropriate confirmation; notification requirements remain open.

**Exceptions to define:** Access revoked while a print is running, inability to apply a change, operator error, and restoration of access.

An already-running print continues after access is revoked; an authorized operator can decide whether to pause or cancel it. How immediate revocation is enforced, how other permission changes affect active sessions and devices, who can restore access, and what audit details and retention are required remain open.

If an Access Manager loses authority over a printer or action, participant grants they previously made remain in effect until an authorized person changes or revokes them. The manager cannot make new grants outside their remaining authority. How existing grants are reviewed and revoked remains to be defined.

## 4. Create and manage an application API key

**Goal:** Give an authorized integration or test client appropriately scoped application access.

1. An authorized administrator selects an application, creates an API key, and assigns only the permissions needed for its intended use.
2. The credential is delivered and stored securely; it must not be committed to source control or included in shared API examples.
3. The integration or authorized tester exchanges the key for an application token and uses that token for permitted API requests.
4. The administrator reviews, rotates, or revokes the key when needed, and relevant lifecycle actions are recorded. After revocation takes effect, tokens issued from that key cannot make further API requests.

**Exceptions to define:** Invalid or revoked keys, insufficient permissions, expired tokens, lost credentials, and accidental exposure.

**Open decisions:** Who can create keys and assign scopes; credential storage and display; audit and rotation policy; and how revocation of already-issued tokens is enforced, including failure behavior. Application credentials are distinct from a participant's user login and must not automatically grant user-specific printer access.

## 5. Discover and test an API

**Goal:** Let an authorized developer or operator find current endpoint documentation and test endpoints in Insomnia.

1. The developer finds the relevant platform or application API documentation in an agreed location.
2. The documentation describes each endpoint's method, path, inputs, outputs, errors, authentication, and required permissions, with non-sensitive examples.
3. The developer imports or pulls a maintained machine-readable API definition or collection into Insomnia, configures environment-specific values securely, and obtains an appropriate user or application token.
4. The developer tests authorized and unauthorized requests without exposing credentials or unintentionally operating a real printer.
5. When an endpoint changes or is added, its documentation and testable definition are updated as part of the same change.

**Open decisions:** The documentation location and format, how the Insomnia definition is generated or maintained and distributed, authentication and authorization for documentation, test environments, and checks that keep documentation synchronized with implementation.

## Existing implementation and next steps

The central backend has [user and application-access routes](../../backend/src/routes/userRoutes.ts), [API-key routes](../../backend/src/routes/appRoutes.ts), and [role/scope logic](../../backend/src/services/authorizationService.ts). Its [API-key token exchange](../../backend/src/controllers/authTokenController.ts) issues an application token; the current printing API expects a bearer token. Existing [endpoint documentation](../ENDPOINTS_GUIDE.md) is a starting point, not yet a verified importable or automatically synchronized definition. The [JIR3D current-state inventory](../jir3d/04-current-state-inventory.md) records that printer-specific authorization and durable audit need further work. These code paths have not been verified against all journeys above.

Review these journeys and open decisions with the owner, then use the agreed outcomes to draft the platform PRD and coordinate its boundaries with JIR3D.
