# Shared Platform: User Journeys

**Status:** Draft for review

**Scope:** Account, application credentials, and access management for the JIR3D pilot

**References:** [Platform vision](01-vision-and-current-state.md) · [JIR3D pilot PRD](../jir3d/03-pilot-prd.md)

These are proposed journeys, not claims about existing behavior. The platform is intended to provide shared account and application access; the boundary for printer-specific permissions remains to be designed with JIR3D.

## People and starting access model

- **Platform Administrator:** Manages shared accounts, application registrations, and administrative access across applications within their authority. Application resources require explicit authorization; important administrative actions are recorded.
- **Workspace Manager:** Manages an authorized shared workspace within their assigned authority.
- **JIR3D participants, operators, and Access Managers:** Application-specific roles used in the example journeys below; their definitions and printer rules are maintained in the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).

The platform owner designates the first Platform Administrator during secure setup. Platform Administrators must use multi-factor authentication before the pilot and have a secure recovery process; resetting a password must not silently bypass or disable MFA. For the pilot, they use a password with a standard TOTP authenticator app, including Google Authenticator or Microsoft Authenticator; passkeys are deferred until after the pilot. SMS, WhatsApp, and email codes are not accepted as administrator MFA factors; their use for other verification remains open. Enrollment and recovery details remain to be designed. An appropriately authorized Platform Administrator may explicitly grant themselves access to a specific application resource when needed; the grant is recorded and does not override an applicable explicit restriction. An appropriately authorized administrator may explicitly remove a restriction, including their own, and the removal is recorded. Later administrators may be appointed by an authorized actor. Setup, self-grant safeguards, and emergency access remain to be designed.

For a Platform Administrator using a password and authenticator app, provide one protected single-use recovery code that works with the password if the authenticator is unavailable. It has no routine expiry and becomes invalid when successfully verified, replaced, or revoked. Successful recovery-code verification permits only limited recovery: a new code and acknowledgment that it was saved safely are mandatory before normal administrator access resumes, subject to current checks. There is no skip; interruption or failure does not reactivate the consumed code. Recommend a trusted password manager or secure offline location; acknowledgment is not proof of storage. For first-administrator registration, saving this one code on one screen with one acknowledgment is the only required backup-enrollment step. Do not add a separate recovery email or offline-secret enrollment to registration. Allow an unused code to be replaced securely, invalidating the previous code. Secure issuance and interrupted replacement, authenticator replacement, passkey recovery, and recovery when the code is lost remain open.

For last-resort recovery, the proposed owner-controlled procedure uses a separate recovery email to initiate recovery and a separately stored offline secret as additional proof. This is separate from first-administrator registration, which does not configure those methods. Their separate authorized provisioning and the recovery procedure remain pre-pilot design work, not extra registration steps. Email alone must not restore administrator access. Record recovery and require MFA enrollment again. The secret lifecycle, verification, passkey recovery, and recovery if the secret is also lost remain to be designed before the pilot.

For initial administrator setup, an interruption can resume only while the limited authorization remains valid and after the server checks the designated account and completed steps. Expired or lost authorization requires the owner to authorize continuation again from a trusted terminal, not through email alone. Completed account steps are preserved only after current checks, without overwriting an established password. Require acknowledgment that the recovery code was saved before completing setup; do not ask the person to paste it back as proof. After all required checks succeed, end setup authority and require fresh password-and-authenticator sign-in. Completed setup cannot reopen as a recovery shortcut. See PL-25/PL-27 in the [platform PRD](03-pilot-prd.md) and the [interruption and recovery design](04-pilot-technical-requirements.md#interrupted-setup-and-administrator-recovery); expiry, secure handoff, recovery provisioning and transactional enforcement remain open.

Additional printer access must be explicitly granted. The JIR3D PRD defines the draft role and readiness rules; their enforcement and remaining details are still to be designed.

JIR3D sign-up provides eligible users application access after the required account and authentication checks; a generic shared-account registration does not enroll users in every application. No JIR3D role or printer permission is assigned by default. Roles group common permissions; authorized administrators can also add or restrict individual permissions. An explicit individual restriction takes precedence over a permission for the same person, application, resource, and action, including for a Platform Administrator. Application access and per-printer access remain separate. Role definitions, emergency access rules, and enforcement remain open.

Use application-scoped roles alongside separate platform-wide and workspace-scoped authority. A person may hold independently scoped roles in multiple applications; similarly named roles in different applications do not automatically share permissions. Workspaces are shared across applications but do not automatically grant application or resource access. The journeys below use JIR3D examples; its roles, delegation limits, and printer-specific rules are defined in the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md). The representation and enforcement of combined scopes remain to be designed.

### Enter an application

A person can sign in through the shared portal or directly to JIR3D with the same Rivera Ideas account. A direct JIR3D entry identifies the destination as "JIR3D by Rivera Ideas"; required authentication, verification, MFA, and access checks still apply. Without a specific destination, portal sign-in opens the sole available application, offers a choice among multiple available applications, or shows an empty state. A deliberate portal visit remains in the portal, including for authorized administration.

After sign-in, return to a specifically requested page when permitted; an unauthorized request shows an appropriate access-unavailable state. When entering an application without a specific page, restore an available and authorized last-visited page or use a safe application starting page. Returning must not repeat a state-changing action. See PL-52 through PL-54 in the [platform PRD](03-pilot-prd.md); remembered-page retention, privacy, and cross-device behavior remain open.

## 1. Create a participant account and grant JIR3D access

**Goal:** Give a participant an identity and authorized access to JIR3D.

A person may independently create a shared account without an invitation. After registration, the platform attempts to send a verification link automatically and shows a verification-pending state with a resend option; resend requests must be at least 60 seconds apart. Before email ownership or account access is safely established, responses remain neutral and do not claim the email was sent. Each link is single-use and expires after 24 hours. Opening the link shows a confirmation page without verifying the email or consuming the link; the person must confirm. The link does not sign them in or grant app access. After verification, a success message offers Continue: a new independent registrant establishes a password and then signs in separately; an existing person signed in to the verified account continues under the existing navigation and access rules, while an existing signed-out person signs in separately. An earlier unexpired, unused link remains usable after a resend; successful verification invalidates all remaining links for that address. A signed-in user may correct an unverified email address; links for the old address are invalidated, and the replacement remains unverified while a new link is sent. Where account-specific status can be shown safely, distinguish provider acceptance, failure, and unknown outcomes; do not claim delivery. When the person chooses JIR3D sign-up, grant JIR3D application access after verification, account setup, separate sign-in and current eligibility checks, without roles or printer permissions. An eligible existing signed-in account may also sign up; do not silently restore revoked or restricted access. A person may instead register with a mobile phone number verified through WhatsApp, following the same protections; see PL-61 and PL-64 in the [platform PRD](03-pilot-prd.md). Additional abuse safeguards, duplicate-address handling, and delivery and inaccessible-address handling remain open. The separate guest demo is described in PR-36 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).

Alternatively, an authorized Access Manager can invite a participant:

1. An authorized Access Manager sends an invitation to the participant's email or, through WhatsApp, to their phone number; WhatsApp appears first and is selected by default for the pilot, with Email available as an alternative. Before acceptance, the sender must not be told whether that email or phone number already belongs to an account.
   The invitation includes JIR3D application access. Roles, printers, printer-action permissions, and delegation authority start unselected. The sender may configure only proposed assignments they are authorized to make and reviews them before sending; sending grants nothing. Platform Administrator-only role and delegation assignments remain restricted to that authority.
2. The participant verifies the invited email address or phone number. A new user creates an account and establishes their own password; an existing user authenticates to the matching account, including MFA if required.
3. The participant accepts the single-use invitation within seven days. They enter the inviting manager's JIR3D user-management scope, except when reassignment requires administrator approval under PR-22, and continue signed in after meeting the account's authentication requirements. The invitation alone must not bypass authentication or MFA. Expired invitations may be resent.
4. On acceptance, activate the separately proposed assignments only after rechecking current sender authority, scopes, account/application status, restrictions, and applicable readiness requirements under PL-63. Required scope-reassignment approval is not bypassed. Do not apply invalid assignments or silently remove restrictions; report unsuccessful or blocked outcomes for authorized review and record each outcome without duplicate grants. A participant who has the required JIR3D grant can access it in English or Spanish, subject to the language behavior ultimately chosen; existing access is preserved unless explicitly and validly changed.

For an existing JIR3D user already within an actor's authorized management scope, the actor may configure, review, and confirm access changes directly without another invitation. Preserve unchanged grants, roles, and restrictions. Independent JIR3D sign-up does not grant printer access.

**Exceptions to define:** An existing account with an unverified email, incorrect details, unsuccessful sign-in, and account recovery. A new unsigned registrant who mistypes or cannot access the email can start registration again with a different address; this does not change or delete the earlier pending record. Explain the difference from signed-in correction and design pending-record cleanup. New independent registrants supply their required name information after email confirmation, alongside password setup; existing pending profiles and invitations require separate handling.

For new independent registration, the permission to set the initial password lasts 15 minutes after confirmation, is consumed on successful setup, and does not sign the person in. If setup is interrupted or expires, the person may request a new setup email; the response is neutral and does not claim delivery. Each setup link expires after 24 hours and is not consumed by opening it. Earlier unused links remain valid after another request until they expire or initial password setup succeeds; success invalidates all remaining links and permissions. The setup process cannot replace an established password. The secure handoff and restart flow remain to be designed.

An Access Manager can see only JIR3D users within their assigned management scope, not the full platform account directory. They may invite an existing account to JIR3D within their authority without gaining access to its other applications. After an invitee accepts, they enter the inviting manager's JIR3D user-management scope, subject to the manager's authority and PR-22's reassignment exception. For the pilot, an authorized Platform Administrator may directly assign an existing JIR3D user to another manager's scope without a new invitation; record the assignment. Application and printer access require separate grants. Invitation privacy outcomes are specified in PL-14; implementation details remain to be designed.

Record the inviter, intended recipient, invitation time, and outcome, and link an accepted invitation to the resulting or existing account with its acceptance time. This applies whether or not either person belongs to a workspace. Do not attribute independently registered accounts to an unknown inviter; restrict access to invitation records to authorized people. Retention and privacy details remain open.

Account information requires given name(s) and a first last name; a second last name is optional. Support multiple given names and use the provided name for dashboard personalization without assuming the second last name's origin. For the pilot, an email address or phone number can belong to only one account, and each account has a unique, stable account ID; people may have identical names. A verified email or a WhatsApp-verified phone number is required for protected application access. A phone-only account is allowed, but the person is told that losing the phone or number may make recovery difficult and is encouraged to add an email later; with both, they can recover access through either. Platform Administrators still require a verified email. Phone entry must support international country codes for Mexico and the United States. SMS fallback and number reassignment handling remain to be decided. Password reset uses a single-use, time-limited link or code sent to a verified email or phone number without revealing whether an account exists. After a successful reset, all existing user sign-in sessions and live updates end, required MFA remains in effect, and any already-running print continues. Expiration, enforcement, delivery failure, and recovery without access to the verified email remain open.

When a user changes their verified email, require reauthentication with their password and MFA if enabled or required, and send an alert to the current address. The alert is not an approval requirement. The current verified address remains active until the new address is verified. Notification-failure handling and a secure recovery process for an inaccessible old address remain to be defined.

**Open decisions:** Required account information, contact verification and any identity verification, credential setup and recovery, language defaults and persistence, and which actions require an audit record.

## 2. Assign a printer and permissions

**Goal:** Allow a trained participant to use an authorized printer without granting access to other printers.

1. The Access Manager identifies the participant and the printer.
2. The Access Manager checks the participant's training and readiness for the printer and relevant actions; controls remain unavailable until their readiness requirements are met.
3. The Access Manager grants access to the assigned printer, with viewing status and starting approved prints, pausing, resuming, and cancelling as the draft default, subject to individual restrictions. Printer configuration requires separate authority.
4. The participant can see and use the printer as authorized. Operators may be explicitly assigned all pilot printers without automatically receiving access to future printers.
5. The permission change is recorded for review.

**Exceptions to define:** Printer not registered, participant not ready, duplicate access, unavailable printer, and a request for access to an additional printer.

**Open decisions:** Remaining action confirmations, readiness assessment criteria, and the enforcement of permission changes in active sessions. Viewing before training and the draft readiness-record rules are specified in PR-01 and PR-02.

## 3. Change or revoke access

**Goal:** Adjust access when a participant's responsibilities change or access is no longer appropriate.

1. An authorized Access Manager selects the participant and the relevant printer or application access.
2. The Access Manager reviews the current access and makes an explicitly authorized change or revokes access.
3. For printer-access revocation, the participant's new viewing and control requests and live updates are blocked immediately, even in an active session, and the change is recorded.
4. The Access Manager and participant receive any appropriate confirmation; notification requirements remain open.

**Exceptions to define:** Access revoked while a print is running, inability to apply a change, operator error, and restoration of access.

An already-running print continues after access is revoked; an authorized operator can decide whether to pause or cancel it. How immediate revocation is enforced, how other permission changes affect active sessions and devices, who can restore access, and what audit details and retention are required remain open.

If an Access Manager loses authority over a printer or action, participant grants they previously made remain in effect until an authorized person changes or revokes them. The manager cannot make new grants outside their remaining authority. PR-21 defines the pending grant review; workflow and enforcement details remain to be designed.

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

## Archived implementation and next steps

The archived central backend has [user and application-access routes](../../archive/legacy/backend/src/routes/userRoutes.ts), [API-key routes](../../archive/legacy/backend/src/routes/appRoutes.ts), and [role/scope logic](../../archive/legacy/backend/src/services/authorizationService.ts). Its [API-key token exchange](../../archive/legacy/backend/src/controllers/authTokenController.ts) issues an application token; the archived printing API expects a bearer token. Existing [endpoint documentation](../ENDPOINTS_GUIDE.md) is a starting point, not yet a verified importable or automatically synchronized definition. The [JIR3D current-state inventory](../jir3d/04-current-state-inventory.md) records that printer-specific authorization and durable audit need further work. These code paths have not been verified against all journeys above.

Review these journeys and open decisions with the owner, then use the agreed outcomes to draft the platform PRD and coordinate its boundaries with JIR3D.
