# Shared Platform: User Journeys

**Status:** Draft for review

**Scope:** Account, application credentials, and access management for the JIR3D pilot

**References:** [Platform vision](01-vision-and-current-state.md) · [JIR3D pilot PRD](../jir3d/03-pilot-prd.md)

These are proposed journeys, not claims about existing behavior. The platform is intended to provide shared account and application access; the boundary for printer-specific permissions remains to be designed with JIR3D.

## People and starting access model

- **Participant:** A trained pilot user who by default can view status and start an approved print, pause, resume, and cancel on assigned printers, subject to individual restrictions.
- **Operator:** Prepares and tests jobs, provides support, and controls assigned printers. An operator may separately hold the Access Manager role to manage user access.
- **Platform Administrator:** Manages shared accounts, application registrations, and administrative access across applications within their authority. Application resources require explicit authorization; important administrative actions are recorded.
- **Printer administrator:** May receive limited delegated responsibilities later. The scope and timing of delegation remain open.

The platform owner designates the first Platform Administrator during secure setup. Platform Administrators must use multi-factor authentication before the pilot and have a secure recovery process; resetting a password must not silently bypass or disable MFA. For the pilot, they use a password with a standard TOTP authenticator app, including Google Authenticator or Microsoft Authenticator; passkeys are deferred until after the pilot. SMS, WhatsApp, and email codes are not accepted as administrator MFA factors; their use for other verification remains open. Enrollment and recovery details remain to be designed. An appropriately authorized Platform Administrator may explicitly grant themselves access to a specific application resource when needed; the grant is recorded and does not override an applicable explicit restriction. An appropriately authorized administrator may explicitly remove a restriction, including their own, and the removal is recorded. Later administrators may be appointed by an authorized actor. Setup, self-grant safeguards, and emergency access remain to be designed.

For an administrator using a password and authenticator app, provide protected single-use recovery codes that work with the password if the authenticator is unavailable. Allow unused codes to be replaced securely. The flow for replacing an authenticator, passkey recovery, and recovery when all codes are lost remain open.

For last-resort recovery, the proposed owner-controlled procedure uses a separate recovery email to initiate recovery and a separately stored offline secret as additional proof. Email alone must not restore administrator access. Record recovery and require MFA enrollment again. The secret lifecycle, verification, passkey recovery, and recovery if the secret is also lost remain to be designed before the pilot.

Additional printer access must be explicitly granted. What each role can do, how training readiness is recorded, and how permissions are enforced remain to be defined.

The proposed platform model starts new accounts without protected application or resource access, while allowing sign-in and public information. Roles group common permissions; authorized administrators can also add or restrict individual permissions. An explicit individual restriction takes precedence over a permission for the same person, application, resource, and action, including for a Platform Administrator. Application access and per-printer access are separate grants. Role definitions, emergency access rules, and enforcement remain open.

Use application-scoped roles alongside separate platform-wide administrator authority. The agreed JIR3D names include **Printer User** for using assigned printers with permitted actions and **Access Manager** for managing JIR3D user access. Access Manager does not automatically grant printer-control permissions. An Access Manager can invite or create participants and manage JIR3D access within their authority, but not another application's access, a shared account profile, or deletion of a shared platform account without separate authority. A person may be granted management authority in multiple applications separately, each within its own scope. They can assign participants only to printers they are authorized to manage, and grant only print actions they can personally perform on the same printer. This limit also applies to grants through roles or removal of individual restrictions. They cannot access or assign other printers. For example, a participant may be allowed to pause and cancel without start permission. For the pilot, view-only access uses Printer User with individual restrictions on printer controls, rather than a separate Viewer role. Newly introduced controls must not automatically become available to view-only users. Start with a small set of roles; exact permissions and enforcement remain to be defined.

## 1. Create a participant account and grant JIR3D access

**Goal:** Give a participant an identity and authorized access to JIR3D.

1. An authorized Access Manager starts account creation and enters the required participant details.
2. The Access Manager grants access to JIR3D.
3. The participant receives an email invitation that expires after seven days and can be accepted only once. Acceptance requires verification of the invited email address. An existing user signs in; a new user creates an account and establishes their own password. Before acceptance, the sender must not be told whether the email already belongs to an account. Expired invitations may be resent.
4. The participant may sign in and view public information before email verification. After verifying their email, they can access JIR3D if authorized, in English or Spanish subject to the language behavior ultimately chosen.

**Exceptions to define:** An existing account, incorrect details, unsuccessful sign-in, and account recovery.

An Access Manager can see only JIR3D users within their assigned management scope, not the full platform account directory. They may invite an existing account to JIR3D within their authority without gaining access to its other applications. After an invitee accepts, they enter the inviting manager's JIR3D user-management scope, subject to the manager's authority. For the pilot, an authorized Platform Administrator may directly assign an existing JIR3D user to another manager's scope without a new invitation; record the assignment. Application and printer access require separate grants. Define how invitations protect account privacy.

Record the inviter, intended recipient, invitation time, and outcome, and link an accepted invitation to the resulting or existing account with its acceptance time. This applies whether or not either person belongs to a workspace. Do not attribute independently registered accounts to an unknown inviter; restrict access to invitation records to authorized people. Retention and privacy details remain open.

Account information requires given name(s) and a first last name; a second last name is optional. Support multiple given names and use the provided name for dashboard personalization without assuming the second last name's origin. For the pilot, each account has its own email address and a unique, stable account ID; people may have identical names. Email verification is required for protected application access; a phone number is optional unless needed for a feature such as WhatsApp notifications. Phone entry must support international country codes for Mexico and the United States. Phone verification and the requirements for SMS and WhatsApp remain to be decided. Password reset uses a single-use, time-limited link sent to the verified email without revealing whether an account exists. After a successful reset, all existing user sign-in sessions and live updates end, required MFA remains in effect, and any already-running print continues. Expiration, enforcement, delivery failure, and recovery without access to the verified email remain open.

When a user changes their verified email, require reauthentication with their password and MFA if enabled or required, and send an alert to the current address. The alert is not an approval requirement. The current verified address remains active until the new address is verified. Notification-failure handling and a secure recovery process for an inaccessible old address remain to be defined.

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
