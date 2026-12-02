# Shared Platform: Pilot Product Requirements

**Status:** Draft for review

**Scope:** Shared capabilities initially needed for the JIR3D pilot

**References:** [Platform vision](01-vision-and-current-state.md) · [Platform user journeys](02-user-journeys.md) · [JIR3D pilot PRD](../jir3d/03-pilot-prd.md)

This draft describes intended outcomes, not a claim that the current system satisfies them. Open decisions and acceptance criteria require review before implementation.

## 1. Problem and goal

JIR3D and future applications need a consistent way to identify users, manage application access, and authorize integrations. The platform should provide these shared capabilities without requiring each application to implement identity management independently.

The initial goal is to support a small, supervised JIR3D pilot. Broader ecosystem capabilities should be informed by actual needs rather than assumed in advance.

The agreed approach is platform-first with early JIR3D integration: review and design shared identity and access against JIR3D's needs, build the minimum platform capabilities, then verify a small end-to-end authorization example before completing the assisted printing workflow. Real-printer validation and pilot safety checks remain required. This sequencing does not establish that the current implementation meets the requirements.

## 2. Users and boundaries

- **Users:** Sign in and access the applications and resources authorized for them.
- **Platform administrators:** Manage applications, credentials, and permissions within their authority.
- **Workspace Managers:** Manage an authorized workspace within their assigned authority.
- **Developers and integration operators:** Discover and test APIs using appropriately scoped credentials.

The platform provides shared identity, application access, and authorization capabilities. The platform scope covers platform-wide administration; workspace scope covers a particular shared workspace; application scope covers a particular application; and application-resource permissions can further restrict access to individual resources. These scopes can interact without implying a fixed hierarchy or automatic grants. A workspace can be used by multiple applications, and a user can belong to none, one, or multiple workspaces. Workspace membership does not automatically grant application or resource access.

Each application defines its own roles, actions, and resource rules. Roles with the same display name in different applications are separately scoped and do not automatically share permissions. A person may hold multiple independently scoped roles. Platform Administrator is the agreed platform-wide role; Workspace Manager is workspace-scoped. A separate platform-wide Access Manager role has not been defined. JIR3D's roles and printer rules are defined in the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md). The storage and enforcement boundary between the platform and applications remains to be designed and verified.

### Applications, workspaces, and authority

| Term | Meaning | Example |
| --- | --- | --- |
| Domain or address | Where someone navigates in a browser; it is not an authorization boundary. | `jir3d.riveraideas.com` (proposed) |
| Application | A product that provides features and defines its own roles and actions. | JIR3D |
| Workspace | An optional shared area for a group or organization; it can be used by multiple applications and does not itself grant application or resource access. | A school's workspace |
| Role | A named grouping of permissions within a scope. | Workspace Manager |
| Permission | Authorization to perform an action, subject to applicable grants and restrictions. | View printer A |
| Scope | The boundary within which authority or access applies. | A particular workspace or printer |

These are related dimensions, not interchangeable names or a fixed hierarchy. Application-specific roles and rules belong in each application's PRD; see the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).

| Example role | Role defined by | Where its authority applies | Example |
| --- | --- | --- | --- |
| Platform Administrator | Shared platform | Platform-wide, within assigned authority | Manages shared accounts and application administration; application resources still require explicit access. |
| Workspace Manager | Shared platform | An authorized workspace | Manages members and the dashboard for that workspace, without automatically managing its applications or printers. |
| Printer User | JIR3D | Authorized JIR3D printers and actions | Uses assigned printers as permitted. |
| Access Manager | JIR3D | Authorized JIR3D users, printers, and actions | Manages JIR3D access within the delegation limits defined in the JIR3D PRD. |
| Access Manager | Future architecture application, if defined | That application's separately authorized scope | Illustrative only: its permissions would be defined by that application, not inherited from JIR3D. |

For example, a school workspace could be used with JIR3D and a future architecture app. A person may be its Workspace Manager and also have a JIR3D Access Manager role, but each authority must be granted separately. Neither role automatically grants access to the architecture app, and workspace membership alone does not grant printer access. An individual may use JIR3D without belonging to a workspace if they have the necessary grants. How workspace and application scopes combine in specific role assignments remains to be designed.

## 3. Draft requirements

### Accounts and application access

- **PL-01:** Authorized application managers can invite users to establish accounts and grant or revoke application access within their authority. Shared account information, credential setup, and recovery are governed by platform requirements; JIR3D-specific manager responsibilities are defined in PR-01, PR-20, and PR-22 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-02:** Participants can authenticate as users and access only applications they are authorized to use. A user with an unverified email may sign in and view public information but cannot access protected applications until their email is verified. Authentication and authorization failures must be distinguishable without exposing sensitive information.
- **PL-52:** Support entry through the shared portal or directly to an application using the same shared account. After sign-in and any required verification and MFA, a direct application request continues to that application if access is allowed; otherwise show a clear access-unavailable message with options to switch accounts or view available applications. For an ordinary portal sign-in without a specific destination, open the sole available application automatically, show an application selector when multiple applications are available, or show an empty state when none are available. An application is available only when current account and application-access requirements are satisfied. If a user deliberately opens the portal, including through an available-applications link, keep them there rather than automatically redirecting; authorized administrators can reach their permitted administration area. Navigation does not grant application or resource access. Proposed addresses are examples, not evidence of deployment.
- **PL-53:** After required sign-in, a specifically requested application page takes precedence over a remembered last-visited page. An explicit unauthorized request shows an appropriate access-unavailable state; do not silently grant access or redirect to an unrelated application. When entering an application without a specific page, return to its last-visited page if available and authorized; otherwise use a safe application starting page. This does not bypass the application selector for a portal user with multiple available applications or a deliberate portal visit. Recheck current application and resource permissions and never replay a state-changing action, such as starting a print. Define retention, privacy, cross-device behavior, and handling of sensitive or expired destinations before implementation.
- **PL-54:** Use clear application-specific sign-in context while identifying the shared account. For the JIR3D direct-entry design, use the working relationship "JIR3D by Rivera Ideas" and explain that sign-in uses a Rivera Ideas account. Keep the portal's Rivera Ideas identity and visible English/Spanish language controls. Final branding and trademark clearance remain open.
- **PL-03:** Permission changes are restricted to authorized actors and recorded for review. Active-session behavior for application and resource revocations is addressed in PL-15, PL-46, and PL-48; the effect of other permission changes remains an open security decision.
- **PL-16:** Support roles that group common permissions and allow authorized administrators to add or restrict individual permissions when needed. A newly created account has no protected application or resource access by default; it may sign in and view public information. Application access and application-resource access require separate grants. Role definition management and enforcement remain to be designed.
- **PL-19:** An explicit individual restriction takes precedence over a permission for the same person, application, resource, and action, including for a Platform Administrator. An appropriately authorized administrator may explicitly remove a restriction, including their own; the removal must be recorded. Emergency access rules and safeguards remain to be defined separately.
- **PL-49:** Support an application's individual restriction on a category of actions, including future actions classified in that category. JIR3D's view-only printer-control restriction is defined in PR-01 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md); classification and enforcement remain to be designed.
- **PL-17:** Support separately scoped application roles alongside platform-wide and workspace-scoped authority. Application roles and actions are defined by each application; the same display name in different applications does not imply the same role or permissions. A person may hold authority in multiple applications through separate grants. An application manager cannot administer another application, edit a shared account profile, or delete a shared account without separate authority. JIR3D's role definitions are in the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-20:** Coordinate application-specific delegation with the shared authorization mechanism. JIR3D printer delegation is defined in PR-20 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-21:** JIR3D Operator responsibilities and their separation from access management are defined in the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-22:** JIR3D's treatment of existing grants when a manager loses authority is defined in PR-21 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-23:** Support scoped application-user management without exposing the full platform account directory. JIR3D's invitation, user-scope, and direct-assignment rules are defined in PR-22 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md); shared invitation privacy requirements remain in PL-14 and PL-30.
- **PL-24:** A separate Platform Administrator role manages shared accounts, application registrations, and administrative access across applications within its authority. This role does not automatically grant access to application resources, such as printer controls or sensitive application data; those require explicit authorization. Record important administrative actions. Exact permissions, safeguards, and emergency access remain to be defined.
- **PL-25:** The platform owner designates the first Platform Administrator during secure setup. An appropriately authorized Platform Administrator may explicitly grant themselves access to a specific application resource when needed; the grant must be recorded and does not override an applicable explicit restriction. Administrators may be appointed later by an authorized actor. Setup and self-grant safeguards remain to be designed.
- **PL-26:** Require multi-factor authentication for Platform Administrators before the pilot, with a secure account-recovery process. For the pilot, support a password with standard TOTP authenticator apps, including Google Authenticator and Microsoft Authenticator. Passkeys are deferred until after the pilot. SMS, WhatsApp, and email codes are not accepted as factors for Platform Administrator MFA; their use for other verification remains to be decided. A password reset must not silently bypass or disable MFA. Enrollment, recovery, and verification remain to be designed.
- **PL-27:** For a Platform Administrator using a password and authenticator app, provide protected, single-use recovery codes that can be used with the password if the authenticator is unavailable. Allow unused codes to be replaced securely. The flow for replacing an authenticator, passkey recovery, and recovery when all codes are lost remain to be designed.
- **PL-28:** Before the pilot, define a secure owner-controlled last-resort recovery procedure for an administrator who has lost their authenticator and recovery codes. The proposed approach uses a separate recovery email to initiate recovery and a separately stored offline recovery secret as additional proof; email alone must not restore administrator access. The offline secret is single-use: consume it when recovery proof is verified and require a securely stored replacement during recovery before restoring administrator access. If the offline secret is also lost, define and test a separate safeguarded manual recovery process before the pilot, including who may approve it and what evidence is sufficient; email alone remains insufficient. Record recovery. After recovery proof is verified, end the account's existing sign-in sessions and live updates without automatically stopping a running print, and notify both the current verified account email and the recovery email. Notifications must not contain the recovery secret or a link that grants access; they are alerts, not approval. Allow a limited recovery flow for MFA setup and secret replacement, but block administrator actions until a new MFA method is enrolled and verified and the secret is replaced; require sign-in again after recovery. Secret generation and storage, verification, interrupted recovery, recovery-flow expiration, notification-failure and unauthorized-recovery handling, and passkey recovery remain to be designed.
- **PL-29:** Design workspaces as a shared platform capability, starting with the features needed by the JIR3D pilot. A workspace may represent a group or an organization, such as a school or business, and may provide a customized dashboard. Workspace membership is optional; an individual may use JIR3D without belonging to one, subject to the usual access grants. Workspace membership or dashboard access must not automatically grant application or printer access. Workspace boundaries, membership, customization, and application integration remain to be defined.
- **PL-30:** Record invitation attribution independently of workspace membership, including the inviter, intended recipient, invitation time, and outcome. Link an accepted invitation to the resulting or existing account and record when it was accepted. An independently registered account must not be attributed to an unknown inviter. Restrict access to invitation records to authorized people; retention and privacy details remain to be defined.
- **PL-31:** Platform Administrators and other users explicitly granted workspace-creation permission may create workspaces, subject to applicable restrictions. The creator becomes the initial Workspace Manager and can invite or remove workspace members and manage the workspace dashboard within their authority. Creating or managing a workspace does not automatically grant application, application-management, or printer access. Additional workspace management permissions and ownership changes remain to be defined.
- **PL-32:** An authorized Workspace Manager can appoint additional Workspace Managers for the same workspace. This does not grant platform-wide administration or application and printer access. During normal management, the last Workspace Manager cannot be removed until another manager is appointed. Security incidents and recovery when no manager is available require a separate process that remains to be defined.
- **PL-33:** A user may belong to multiple workspaces using one account. Membership and workspace-management authority are determined separately for each workspace; membership in one does not grant access to another. Application and resource permissions remain subject to their own grants.
- **PL-34:** Coordinate workspace associations for application resources with the application that defines them. JIR3D's printer-association rules are defined in PR-24 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-35:** Support authority checks for workspace and application-resource associations. JIR3D's printer-association permissions are defined in PR-24 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-36:** Workspace views must respect the viewer's authority over application resources. JIR3D's printer-visibility rules are defined in PR-25 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-37:** Coordinate workspace-member removal with application-specific access review, respecting the actor's authority and reporting incomplete revocations. JIR3D's printer-grant review is defined in PR-26 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-38:** Coordinate application-resource moves between workspaces with the relevant application. JIR3D's printer-move rules are defined in PR-27 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-39:** Deleting a workspace must not delete shared user accounts. JIR3D's safeguard for associated printers and the treatment of printer records are defined in PR-28 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md). The treatment of workspace records remains to be defined.
- **PL-40:** Support JIR3D's operator monitoring filters for authorized printers by workspace or no workspace. Workspace information and printer visibility must remain subject to the viewer's authority; printing-status and inactivity rules are defined in PR-29 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-41:** The first pilot's workspace essentials are creating a workspace, managing members, associating printers, and filtering authorized printers. Advanced dashboard customization can wait until after the pilot. Applicable authorization and safety requirements still apply; the availability of other workspace operations remains to be reviewed.
- **PL-42:** Before pilot use, verify that JIR3D's printer-list and stream isolation, command-delivery, and configuration-loading blockers are fixed. Coordinate authorization and operational requirements with the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md) and [pending work](../PENDIENTES.md).
- **PL-43:** When a user changes their verified email, require reauthentication with their password and MFA if enabled or required, and send a notification to the current address. Retain the current verified address until the new address is verified; do not treat the new address as verified before confirmation. The notification is an alert, not an approval requirement. Define notification-failure handling and a separate secure recovery process for cases where the old address is inaccessible.
- **PL-44:** Support password recovery using a single-use, time-limited link sent to the user's verified email. Reset requests must not reveal whether an account exists. After a successful reset, end all existing user sign-in sessions, including active live updates, and require sign-in again; required MFA remains in effect. Ending sessions must not automatically cancel an already-running print. Expiration, enforcement, delivery failure, and recovery without access to the verified email remain to be designed.
- **PL-45:** For the pilot, each account has its own email address; accounts cannot share an address. Identify accounts by a unique, stable account ID rather than by name or email, so people may have identical names and may change their email. Define secure handling of unverified addresses, duplicates, and email changes.
- **PL-46:** An authorized Access Manager can remove a user's JIR3D access within their authority without disabling the shared account or removing access to other applications. Block further JIR3D access and stop its active live updates when removal takes effect. An authorized Platform Administrator can disable the shared account, ending its user sessions and live updates across applications without deleting it. An already-running print continues; an authorized operator may decide whether to stop it. Define enforcement and restoration details.
- **PL-47:** Before re-enabling a disabled account, an appropriately authorized person must review its current access. Only authorized actors may change grants. Respect changes and restrictions made while the account was disabled; do not restore an outdated permissions snapshot. The user must sign in again, and old sessions must not resume. Define review visibility, escalation, and enforcement.
- **PL-48:** Coordinate individual application-resource permission changes with the affected application. JIR3D's active-session and queued-command rules are defined in PR-32 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-13:** Account information requires given name(s) and a first last name; a second last name is optional. Support multiple given names and use the provided name for dashboard personalization without assuming the second last name's origin. A verified email address is required for protected application access. A phone number is optional unless needed for a feature such as WhatsApp notifications; support international country codes for Mexico and the United States. Phone verification and the requirements for enabling each messaging channel remain open.
- **PL-14:** Send pilot invitations by email before creating an account for a new invitee. Each invitation expires after seven days, can be accepted only once, and requires verification of the invited email address. A new user creates an account and establishes their own password; an existing user authenticates to the matching account, including MFA if required. After acceptance, the user continues signed in after meeting their account's authentication requirements; an invitation alone must not bypass authentication or MFA. Before acceptance, the sender must not be told whether the email already belongs to a platform account. Expired invitations may be resent. Application and printer access require separate grants; existing grants remain unchanged. Password reset is required as specified in PL-44. Handling existing accounts with unverified emails, delivery failures, and other security details remains to be designed.

### Resource access and integrations

- **PL-04:** Coordinate resource authorization with each application; an application grant alone does not grant its protected resources. JIR3D's printer and job permissions are defined in PR-01, PR-13, and PR-20 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-15:** Coordinate application-resource revocation with the application, including active sessions and live updates. JIR3D's immediate printer revocation and active-print behavior are defined in PR-19 of the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).
- **PL-05:** Authorized administrators can create, scope, rotate, and revoke application API keys. Keys must be protected and not included in shared examples or source control.
- **PL-06:** Authorized integrations and testers can exchange an API key for an application token and use it to access permitted endpoints. User and application identities remain distinct; an application token must not automatically grant a user's printer access.
- **PL-07:** Define token lifetime, browser credential handling, key rotation, and revocation behavior, including the treatment of already-issued tokens. Do not assume revoking a key immediately invalidates an existing token.
- **PL-18:** When an API key is revoked, block further API requests using tokens issued from that key as soon as the revocation takes effect. Define enforcement, availability and failure behavior, and verify this requirement before deployment; current token issuance alone does not establish that it is met.

### API documentation and testing

- **PL-08:** Maintain an Insomnia-importable machine-readable API definition for relevant platform and application endpoints. OpenAPI is the recommended format, subject to technical design.
- **PL-09:** Document each endpoint's method, path, inputs, outputs, errors, authentication, and required permissions. New or changed endpoints must update their documentation and testable definition as part of the same change.
- **PL-10:** Support testing authorized and unauthorized API requests in an appropriate environment without exposing credentials or unintentionally operating physical printers.
- **PL-50:** Support a visible environment switcher for users explicitly granted permission to use it; neither a developer responsibility nor a Platform Administrator role alone grants this permission. Clearly identify the active environment and allow navigation among configured environments. The switcher does not itself grant access to a destination: each environment must enforce its own authentication and authorization, including for direct requests. Support additional configured environments; whether users can create them through the interface remains open.
- **PL-51:** Keep development and testing isolated from production data and side effects, including printer commands and email. Environment selection must not silently route requests to a different environment. Define and verify the isolation boundaries before production use.

### Language and operations

- **PL-11:** Shared platform interfaces support English and Spanish. Start with the browser or device language when supported; otherwise ask the user to choose. Let a signed-in user choose and save a language preference to their account, and use that preference when signed in. Define signed-out behavior and translation boundaries.
- **PL-12:** Define and implement appropriate audit, credential protection, operational recovery, and access controls before pilot deployment. Audit details and retention remain open.

## 4. Draft acceptance examples

These are examples for review, not a complete test plan:

- An authorized Access Manager can invite a participant and grant JIR3D access within their authority; an unauthorized actor cannot make that change.
- A user with an unverified email can sign in and view public information but cannot access JIR3D, even if an application grant exists; access requires a verified email and the necessary grants.
- A user who signs in at the portal without a specific destination enters their only available application; a user with multiple available applications sees the selector, and a user with none sees the empty state.
- A user who explicitly opens the portal or available-applications view can remain there without a redirect loop; an administrator can reach the administration area only within their authority.
- A user entering JIR3D directly reaches it only after required authentication, verification, MFA, and application-access checks. A user without JIR3D access sees a clear message and can switch accounts or view available applications.
- After sign-in, a permitted specific page takes precedence over a previously visited page. With no specific page, an available and authorized last-visited page is restored; if it is unavailable or no longer permitted, a safe application starting page is shown. Returning to a page never repeats a print command or other state-changing action.
- An account can be created with multiple given names, a first last name, and an optional second last name.
- Two accounts can have identical names but have distinct account IDs and email addresses; an email change does not change the account ID.
- Removing JIR3D access blocks that application and its live updates without removing separately authorized access to another application. Disabling the shared account ends user sessions across applications without deleting the account or automatically stopping an active print.
- An account cannot be re-enabled until its current access is reviewed by an appropriately authorized person; revoked grants are not restored from an old snapshot, and prior sessions remain ended.
- A pending email change does not replace the current verified address until the new address is verified.
- An email-change request requires reauthentication and sends an alert to the current address; the new address cannot become active without verification.
- A password-reset link cannot be reused or used after expiration. After a successful reset, existing user sessions and live updates end, required MFA still applies, and an already-running print continues.
- A participant assigned printer A cannot view or control printer B without an explicit grant, including through API and live updates.
- A new account without protected access can sign in and view public information but cannot access protected applications or printers. A role groups its defined permissions without granting unassigned resource access.
- When a role permits an action but an explicit individual restriction applies to that same person, application, resource, and action, the action is denied.
- An explicit individual restriction also blocks a Platform Administrator. An appropriately authorized administrator can explicitly remove it, including their own restriction, and the removal is recorded.
- A person explicitly granted management authority in JIR3D and another application can manage each within its own granted scope; authority in one does not automatically grant authority in the other.
- A person with a JIR3D Access Manager role does not receive a similarly named role in another application unless separately granted.
- A workspace member does not automatically gain access to an application or printer merely through workspace membership.
- A shared workspace can be used by JIR3D and another application without membership automatically granting access to either.
- An individual with the necessary grants can use JIR3D without belonging to a workspace.
- A user without workspace-creation permission cannot create a workspace; an authorized user can create one without automatically gaining application or printer access.
- A workspace creator becomes its initial Workspace Manager but cannot manage JIR3D access or printers without separate authority.
- A Workspace Manager can appoint another manager for their workspace without granting authority over other workspaces or applications.
- Normal removal of the last Workspace Manager is blocked until another manager is appointed.
- A user who belongs to two workspaces can have different membership and management authority in each; neither membership automatically grants access to other workspaces or their resources.
- An authorized reviewer can identify who invited an accepted JIR3D user, including when neither person belongs to a workspace. An independently registered user has no attributed inviter unless an invitation is linked.
- An invitation cannot be accepted after seven days or more than once, and acceptance requires verification of the invited email address. Before acceptance, the sender cannot determine from the invitation flow whether that email already has an account.
- A new invitee who verifies their email, creates credentials, and accepts an invitation continues signed in. An existing invitee authenticates to the matching account, including required MFA, and continues signed in after acceptance without creating a duplicate account.
- A Platform Administrator without explicit resource access cannot control a printer or view protected application data merely because of their platform role.
- An appropriately authorized Platform Administrator can explicitly grant themselves access to a specific resource, and the grant is attributable to that administrator in the audit record.
- A Platform Administrator must complete the required MFA to sign in; resetting the password does not silently bypass or disable MFA.
- A Platform Administrator can enroll and sign in using either Google Authenticator or Microsoft Authenticator with their password.
- A Platform Administrator cannot satisfy the MFA requirement using an SMS, WhatsApp, or email code as a factor.
- An administrator using a password and authenticator app can use a recovery code with their password when the authenticator is unavailable; that code cannot be reused.
- Last-resort administrator recovery cannot restore access using the recovery email alone. The verified offline secret cannot be reused, and administrator actions remain blocked until a replacement is securely stored and a new MFA method is enrolled and verified through the limited recovery flow. Recovery is recorded; verified recovery ends existing sign-in sessions and live updates without automatically stopping a running print, and alerts both the verified account email and the recovery email without exposing a recovery secret or granting access. The administrator must sign in again afterward.
- A valid scoped application credential can obtain a token and access a permitted endpoint; invalid, revoked, or insufficient credentials are rejected as applicable.
- After an API key is revoked, a token previously issued from that key cannot make further authorized API requests once revocation takes effect.
- A permission or credential lifecycle change is attributable to an actor in the audit record.
- A developer can import the maintained API definition into Insomnia and identify the authentication and permissions required for a documented endpoint.
- An endpoint change is accompanied by updated documentation and definition; how this is checked remains to be designed.
- An explicitly authorized user can see the switcher and identify the active environment; a user without that permission cannot use it, even if they are a developer or Platform Administrator.
- Switching environments does not grant destination access, and direct requests without destination authorization are rejected. Test actions do not alter production data or send commands to production printers or real emails.

Existing code and documentation require verification against these examples before any claim of completion.
Additional application-specific acceptance examples are maintained in the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md).

### Pilot-readiness checklist

These checks are required before the pilot and have not yet been verified. This list is being developed and is not complete.

- [ ] **Administrator MFA:** Using a dedicated test administrator account, verify that a password alone cannot access administrator functions, a valid password and authenticator code allow access subject to permissions, and a password reset does not disable or bypass MFA. Pass only if all three checks succeed. Last-resort recovery requires separate verification.

## 5. Existing work and risks

The current backend contains user and application-access routes, role and scope logic, API-key management, and token issuance. See [platform journeys](02-user-journeys.md) and [existing technical documentation](../DOCUMENTATION.md). The [JIR3D inventory](../jir3d/04-current-state-inventory.md) identifies missing per-printer filtering and an in-memory audit log. Previously exposed credentials must be rotated before deployment; see [pending work](../PENDIENTES.md).

## 6. Open decisions

1. How are email and, when needed, phone numbers verified? How are invitations and password recovery delivered and secured?
2. Which specific actions belong to each application and platform role? Which actions may a manager delegate, and how are role permissions, individual additions and restrictions, application access, per-printer access, and delegation enforced? Define administrator and emergency access rules separately.
3. How should printer-access revocation be enforced immediately for active sessions and live updates? How will key revocation block previously issued tokens, and how quickly must other permission changes take effect?
4. How are browser tokens stored and protected, and how are API keys generated, delivered, stored, rotated, and audited?
5. Where will the API definition and documentation be published, how will Insomnia import them, and how will synchronization be checked?
6. What audit events and retention, signed-out language behavior and translation boundaries, operational recovery, administrative interface, and consent and messaging-channel rules are required?
7. Which requirements are already met, which need changes, and how will they be verified before the pilot?
8. Who may grant or revoke switcher permission, how are allowed destinations and identity across environments managed, and can environments be created through the interface? Define switching, revocation, and failure handling.
9. How long and where is the last-visited page stored, does it follow the user across devices, and how are privacy, sensitive destinations, expiration, and unavailable pages handled?
