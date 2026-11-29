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

- **Participants:** Sign in and access the applications and resources authorized for them.
- **Operators:** Prepare and test jobs, provide support, and control assigned printers. An operator may separately hold the Access Manager role to manage user access.
- **Platform administrators:** Manage applications, credentials, and permissions within their authority.
- **Developers and integration operators:** Discover and test APIs using appropriately scoped credentials.
- **Printer administrators:** May receive limited delegated responsibilities later; their exact authority is undecided.

The platform is intended to provide shared identity and application access. JIR3D requires per-printer and job permissions; the storage and enforcement boundary between the platform and JIR3D must be designed and verified. Per-printer isolation is required for the pilot, not deferred until afterward.

## 3. Draft requirements

### Accounts and application access

- **PL-01:** Authorized Access Managers can create participant accounts and grant or revoke access to JIR3D. Required account information, credential setup, and recovery remain to be defined.
- **PL-02:** Participants can authenticate as users and access only applications they are authorized to use. A user with an unverified email may sign in and view public information but cannot access protected applications until their email is verified. Authentication and authorization failures must be distinguishable without exposing sensitive information.
- **PL-03:** Permission changes are restricted to authorized actors and recorded for review. The effect of changes on existing sessions remains an open security decision.
- **PL-16:** Support roles that group common permissions and allow authorized administrators to add or restrict individual permissions when needed. A newly created account has no protected application or resource access by default; it may sign in and view public information. Application access and per-printer access require separate grants. Role definitions and enforcement remain to be designed.
- **PL-19:** An explicit individual restriction takes precedence over a permission for the same person, application, resource, and action, including for a Platform Administrator. An appropriately authorized administrator may explicitly remove a restriction, including their own; the removal must be recorded. Emergency access rules and safeguards remain to be defined separately.
- **PL-17:** Use application-scoped roles for application management, alongside separate platform-wide administrator authority. The agreed JIR3D role names include **Printer User** for using assigned printers with permitted actions and **Access Manager** for managing JIR3D user access within assigned authority. Access Manager does not automatically grant printer-control permissions. An Access Manager cannot administer another application, edit a shared account profile, or delete a shared platform account without separate authority. A person may be granted management authority in more than one application, with separate grants and limits for each. For the pilot, provide view-only access through Printer User with individual restrictions on printer-control actions rather than a separate Viewer role. View-only users must not gain newly introduced control actions automatically. Printer access remains a separate grant. Exact role permissions and enforcement remain to be defined.
- **PL-20:** A JIR3D Access Manager can invite or create participant accounts and grant or remove JIR3D access within their authority. They can assign participants only to printers the manager is authorized to manage, and grant only print actions the manager can personally perform on the same printer. This limit also applies when granting access through a role or removing an individual restriction. For example, a participant may be allowed to pause and cancel without being allowed to start. The manager must not gain access to or assign printers outside their own authorized set.
- **PL-21:** A JIR3D Operator can prepare and test jobs, provide support, and control assigned printers as authorized. Operator does not grant user-access management; a person needs separate authority, such as the Access Manager role. Operators may be explicitly assigned all pilot printers without automatically receiving access to future printers.
- **PL-22:** If an Access Manager loses authority over a printer or an action, existing participant grants they made remain in effect until an authorized person changes or revokes them. The former manager cannot make new grants outside their remaining authority. How grants are reviewed and revoked remains to be defined.
- **PL-23:** A JIR3D Access Manager can see only JIR3D users within their assigned management scope, not the full platform account directory. They may invite an existing account to JIR3D within their authority without gaining access to its other applications. After an invitee accepts, they enter the inviting manager's JIR3D user-management scope, subject to the manager's authority. For the pilot, an authorized Platform Administrator may directly assign an existing JIR3D user to another manager's scope without a new invitation; record the assignment. Application and printer access require separate grants. Define how invitations protect account privacy.
- **PL-24:** A separate Platform Administrator role manages shared accounts, application registrations, and administrative access across applications within its authority. This role does not automatically grant access to application resources, such as printer controls or sensitive application data; those require explicit authorization. Record important administrative actions. Exact permissions, safeguards, and emergency access remain to be defined.
- **PL-25:** The platform owner designates the first Platform Administrator during secure setup. An appropriately authorized Platform Administrator may explicitly grant themselves access to a specific application resource when needed; the grant must be recorded and does not override an applicable explicit restriction. Administrators may be appointed later by an authorized actor. Setup and self-grant safeguards remain to be designed.
- **PL-26:** Require multi-factor authentication for Platform Administrators before the pilot, with a secure account-recovery process. For the pilot, support a password with standard TOTP authenticator apps, including Google Authenticator and Microsoft Authenticator. Passkeys are deferred until after the pilot. SMS, WhatsApp, and email codes are not accepted as factors for Platform Administrator MFA; their use for other verification remains to be decided. A password reset must not silently bypass or disable MFA. Enrollment, recovery, and verification remain to be designed.
- **PL-27:** For a Platform Administrator using a password and authenticator app, provide protected, single-use recovery codes that can be used with the password if the authenticator is unavailable. Allow unused codes to be replaced securely. The flow for replacing an authenticator, passkey recovery, and recovery when all codes are lost remain to be designed.
- **PL-28:** Before the pilot, define a secure owner-controlled last-resort recovery procedure for an administrator who has lost their authenticator and recovery codes. The proposed approach uses a separate recovery email to initiate recovery and a separately stored offline recovery secret as additional proof; email alone must not restore administrator access. Record recovery and require MFA enrollment again. Secret lifecycle, verification, passkey recovery, and recovery if the secret is also lost remain to be designed.
- **PL-29:** Design workspaces as a shared platform capability, starting with the features needed by the JIR3D pilot. A workspace may represent a group or an organization, such as a school or business, and may provide a customized dashboard. Workspace membership is optional; an individual may use JIR3D without belonging to one, subject to the usual access grants. Workspace membership or dashboard access must not automatically grant application or printer access. Workspace boundaries, membership, customization, and application integration remain to be defined.
- **PL-30:** Record invitation attribution independently of workspace membership, including the inviter, intended recipient, invitation time, and outcome. Link an accepted invitation to the resulting or existing account and record when it was accepted. An independently registered account must not be attributed to an unknown inviter. Restrict access to invitation records to authorized people; retention and privacy details remain to be defined.
- **PL-31:** Platform Administrators and other users explicitly granted workspace-creation permission may create workspaces, subject to applicable restrictions. The creator becomes the initial Workspace Manager and can invite or remove workspace members and manage the workspace dashboard within their authority. Creating or managing a workspace does not automatically grant application, application-management, or printer access. Additional workspace management permissions and ownership changes remain to be defined.
- **PL-32:** An authorized Workspace Manager can appoint additional Workspace Managers for the same workspace. This does not grant platform-wide administration or application and printer access. During normal management, the last Workspace Manager cannot be removed until another manager is appointed. Security incidents and recovery when no manager is available require a separate process that remains to be defined.
- **PL-33:** A user may belong to multiple workspaces using one account. Membership and workspace-management authority are determined separately for each workspace; membership in one does not grant access to another. Application and resource permissions remain subject to their own grants.
- **PL-34:** A JIR3D printer may exist independently or be associated with at most one workspace for the pilot. Association does not automatically grant workspace members access to the printer. An authorized person from another workspace may receive an explicit individual grant.
- **PL-35:** Associating a printer with a workspace requires authority to manage that printer and authority to add it to that workspace. Workspace management alone does not grant printer-management authority.
- **PL-36:** Workspace dashboards show a person only the printers they are authorized to view, including for Workspace Managers. Workspace membership or management alone does not grant printer-view permission.
- **PL-37:** When removing a workspace member, offer an authorized actor a review of that person's existing grants to printers associated with the workspace and a choice of which grants to revoke. Do not expose printer details or revoke grants beyond the actor's authority. Warn when printer access may remain, and clearly report any revocation that could not be completed. The detailed review and escalation process remain to be designed.
- **PL-38:** Moving a printer between workspaces requires authority over the printer, its current workspace, and the destination workspace. Existing printer grants must be reviewed within the actor's authority; the move must not automatically grant access to destination workspace members. The detailed review and handling of existing grants remain to be designed.
- **PL-39:** Block workspace deletion while printers remain associated with it. An authorized person must first move or disassociate them. Deleting a workspace must not delete shared user accounts or the printers themselves. The treatment of existing printer grants and workspace records remains to be defined.
- **PL-40:** Support JIR3D's operator monitoring filters for authorized printers by workspace or no workspace. Workspace information and printer visibility must remain subject to the viewer's authority. Printing-status and inactivity requirements are defined in the JIR3D pilot PRD.
- **PL-41:** The first pilot's workspace essentials are creating a workspace, managing members, associating printers, and filtering authorized printers. Advanced dashboard customization can wait until after the pilot. Applicable authorization and safety requirements still apply; the availability of other workspace operations remains to be reviewed.
- **PL-42:** Before pilot use, verify that JIR3D's printer-list and stream isolation, command-delivery, and configuration-loading blockers are fixed. Coordinate authorization and operational requirements with the [JIR3D pilot PRD](../jir3d/03-pilot-prd.md) and [pending work](../PENDIENTES.md).
- **PL-43:** When a user changes their verified email, require reauthentication with their password and MFA if enabled or required, and send a notification to the current address. Retain the current verified address until the new address is verified; do not treat the new address as verified before confirmation. The notification is an alert, not an approval requirement. Define notification-failure handling and a separate secure recovery process for cases where the old address is inaccessible.
- **PL-44:** Support password recovery using a single-use, time-limited link sent to the user's verified email. Reset requests must not reveal whether an account exists. After a successful reset, end all existing user sign-in sessions, including active live updates, and require sign-in again; required MFA remains in effect. Ending sessions must not automatically cancel an already-running print. Expiration, enforcement, delivery failure, and recovery without access to the verified email remain to be designed.
- **PL-45:** For the pilot, each account has its own email address; accounts cannot share an address. Identify accounts by a unique, stable account ID rather than by name or email, so people may have identical names and may change their email. Define secure handling of unverified addresses, duplicates, and email changes.
- **PL-46:** An authorized Access Manager can remove a user's JIR3D access within their authority without disabling the shared account or removing access to other applications. Block further JIR3D access and stop its active live updates when removal takes effect. An authorized Platform Administrator can disable the shared account, ending its user sessions and live updates across applications without deleting it. An already-running print continues; an authorized operator may decide whether to stop it. Define enforcement and restoration details.
- **PL-47:** Before re-enabling a disabled account, an appropriately authorized person must review its current access. Only authorized actors may change grants. Respect changes and restrictions made while the account was disabled; do not restore an outdated permissions snapshot. The user must sign in again, and old sessions must not resume. Define review visibility, escalation, and enforcement.
- **PL-48:** When an individual printer action is revoked, block new requests for that action as soon as the change takes effect, including in an active session, while preserving other authorized actions. An already-running print continues. Recheck authorization before executing a queued command; reject it and report the outcome if permission has been removed. If execution has already begun, report what is known without claiming cancellation or completion without confirmation. Define and verify enforcement and race handling.
- **PL-13:** Account information requires given name(s) and a first last name; a second last name is optional. Support multiple given names and use the provided name for dashboard personalization without assuming the second last name's origin. A verified email address is required for protected application access. A phone number is optional unless needed for a feature such as WhatsApp notifications; support international country codes for Mexico and the United States. Phone verification and the requirements for enabling each messaging channel remain open.
- **PL-14:** Send pilot invitations by email. Each invitation expires after seven days, can be accepted only once, and requires verification of the invited email address. An existing user signs in; a new user creates an account and establishes their own password. Before acceptance, the sender must not be told whether the email already belongs to a platform account. Expired invitations may be resent. Acceptance does not automatically grant printer access. Password reset is required as specified in PL-44; invitation delivery failures and other security details remain to be designed.

### Resource access and integrations

- **PL-04:** Coordinate with JIR3D to enforce access to individual printers and jobs. The draft default lets trained participants view status and start an approved print, pause, resume, and cancel on assigned printers, subject to individual restrictions. Operator and participant printer access require explicit grants. Printer configuration and access management require separately authorized permissions.
- **PL-15:** When printer access is revoked, block the affected participant's new viewing and control requests immediately, including live updates, even if the participant is signed in. An already-running print continues; an authorized operator may decide whether to pause or cancel it. Enforcement and behavior during network failures require technical design and testing.
- **PL-05:** Authorized administrators can create, scope, rotate, and revoke application API keys. Keys must be protected and not included in shared examples or source control.
- **PL-06:** Authorized integrations and testers can exchange an API key for an application token and use it to access permitted endpoints. User and application identities remain distinct; an application token must not automatically grant a user's printer access.
- **PL-07:** Define token lifetime, browser credential handling, key rotation, and revocation behavior, including the treatment of already-issued tokens. Do not assume revoking a key immediately invalidates an existing token.
- **PL-18:** When an API key is revoked, block further API requests using tokens issued from that key as soon as the revocation takes effect. Define enforcement, availability and failure behavior, and verify this requirement before deployment; current token issuance alone does not establish that it is met.

### API documentation and testing

- **PL-08:** Maintain an Insomnia-importable machine-readable API definition for relevant platform and application endpoints. OpenAPI is the recommended format, subject to technical design.
- **PL-09:** Document each endpoint's method, path, inputs, outputs, errors, authentication, and required permissions. New or changed endpoints must update their documentation and testable definition as part of the same change.
- **PL-10:** Support testing authorized and unauthorized API requests in an appropriate environment without exposing credentials or unintentionally operating physical printers.

### Language and operations

- **PL-11:** Shared platform interfaces support English and Spanish. Language selection, defaults, persistence, and translation boundaries remain to be decided.
- **PL-12:** Define and implement appropriate audit, credential protection, operational recovery, and access controls before pilot deployment. Audit details and retention remain open.

## 4. Draft acceptance examples

These are examples for review, not a complete test plan:

- An authorized Access Manager can create a participant and grant JIR3D access; an unauthorized actor cannot make that change.
- A user with an unverified email can sign in and view public information but cannot access JIR3D, even if an application grant exists; access requires a verified email and the necessary grants.
- An account can be created with multiple given names, a first last name, and an optional second last name.
- Two accounts can have identical names but have distinct account IDs and email addresses; an email change does not change the account ID.
- Removing JIR3D access blocks that application and its live updates without removing separately authorized access to another application. Disabling the shared account ends user sessions across applications without deleting the account or automatically stopping an active print.
- An account cannot be re-enabled until its current access is reviewed by an appropriately authorized person; revoked grants are not restored from an old snapshot, and prior sessions remain ended.
- After start permission is revoked for printer A, a signed-in user cannot make new start requests but retains other authorized actions, and an already-running print continues.
- A queued printer command is rejected and its outcome reported if authorization is removed before execution; an already-started command is not reported as cancelled or completed without confirmation.
- A pending email change does not replace the current verified address until the new address is verified.
- An email-change request requires reauthentication and sends an alert to the current address; the new address cannot become active without verification.
- A password-reset link cannot be reused or used after expiration. After a successful reset, existing user sessions and live updates end, required MFA still applies, and an already-running print continues.
- A participant assigned printer A cannot view or control printer B without an explicit grant, including through API and live updates.
- A new account without protected access can sign in and view public information but cannot access protected applications or printers. A role groups its defined permissions without granting unassigned resource access.
- When a role permits an action but an explicit individual restriction applies to that same person, application, resource, and action, the action is denied.
- An explicit individual restriction also blocks a Platform Administrator. An appropriately authorized administrator can explicitly remove it, including their own restriction, and the removal is recorded.
- A view-only Printer User can view an assigned printer but cannot start, pause, resume, or cancel it, or automatically receive a newly introduced control action.
- A JIR3D Access Manager can manage authorized JIR3D access but cannot manage another application's access, edit a shared account profile, or delete a shared account without separate authority.
- A person explicitly granted management authority in JIR3D and another application can manage each within its own granted scope; authority in one does not automatically grant authority in the other.
- A workspace member does not automatically gain access to an application or printer merely through workspace membership.
- An individual with the necessary grants can use JIR3D without belonging to a workspace.
- A user without workspace-creation permission cannot create a workspace; an authorized user can create one without automatically gaining application or printer access.
- A workspace creator becomes its initial Workspace Manager but cannot manage JIR3D access or printers without separate authority.
- A Workspace Manager can appoint another manager for their workspace without granting authority over other workspaces or applications.
- Normal removal of the last Workspace Manager is blocked until another manager is appointed.
- A user who belongs to two workspaces can have different membership and management authority in each; neither membership automatically grants access to other workspaces or their resources.
- A printer can exist without a workspace or be associated with one, without automatically granting its members printer access.
- A printer is associated with at most one workspace, but a person from another workspace can access it through an explicit individual grant.
- A person cannot associate a printer with a workspace unless they have the required authority over both.
- A workspace member assigned only printer A cannot see printer B on the workspace dashboard without a separate view grant.
- During member removal, an authorized actor can choose which eligible printer grants to revoke; unauthorized printer details and revocation actions remain inaccessible, and remaining access is not silently treated as revoked.
- A printer cannot be moved between workspaces without the required authority over the printer and both workspaces; destination members do not automatically gain access.
- A workspace with an associated printer cannot be deleted until the printer is moved or disassociated; deletion does not delete the printer or shared user accounts.
- An authorized reviewer can identify who invited an accepted JIR3D user, including when neither person belongs to a workspace. An independently registered user has no attributed inviter unless an invitation is linked.
- A JIR3D Access Manager cannot list platform accounts outside their authorized JIR3D user scope.
- An accepted JIR3D invitee enters the inviting manager's user-management scope without automatically receiving printer access or exposing their other applications.
- An invitation cannot be accepted after seven days or more than once, and acceptance requires verification of the invited email address. Before acceptance, the sender cannot determine from the invitation flow whether that email already has an account.
- An authorized Platform Administrator can assign an existing JIR3D user to another Access Manager's scope without a new invitation; the assignment is recorded and grants no printer access. An Access Manager without platform authority cannot make that direct assignment.
- A Platform Administrator without explicit resource access cannot control a printer or view protected application data merely because of their platform role.
- An appropriately authorized Platform Administrator can explicitly grant themselves access to a specific resource, and the grant is attributable to that administrator in the audit record.
- A Platform Administrator must complete the required MFA to sign in; resetting the password does not silently bypass or disable MFA.
- A Platform Administrator can enroll and sign in using either Google Authenticator or Microsoft Authenticator with their password.
- A Platform Administrator cannot satisfy the MFA requirement using an SMS, WhatsApp, or email code as a factor.
- An administrator using a password and authenticator app can use a recovery code with their password when the authenticator is unavailable; that code cannot be reused.
- Last-resort administrator recovery cannot restore access using the recovery email alone; successful recovery is recorded and requires MFA enrollment again.
- An Operator without access-management authority cannot grant user access, and cannot access a newly added printer without an explicit grant.
- A manager authorized for printers A and B can assign those printers and configure participant actions within their authority, but cannot access or assign printer C. A participant granted pause and cancel without start cannot start a print.
- A manager who can pause but cannot start on printer A can grant pause, but cannot grant start on A directly, through a role, or by removing a restriction.
- When a manager loses authority over printer A, a participant's existing grant made by that manager remains effective until separately changed or revoked; the manager cannot make new grants for A.
- After printer access is revoked, the participant cannot make new viewing or control requests or continue receiving its live updates, while an already-running print is not automatically stopped.
- A valid scoped application credential can obtain a token and access a permitted endpoint; invalid, revoked, or insufficient credentials are rejected as applicable.
- After an API key is revoked, a token previously issued from that key cannot make further authorized API requests once revocation takes effect.
- A permission or credential lifecycle change is attributable to an actor in the audit record.
- A developer can import the maintained API definition into Insomnia and identify the authentication and permissions required for a documented endpoint.
- An endpoint change is accompanied by updated documentation and definition; how this is checked remains to be designed.

Existing code and documentation require verification against these examples before any claim of completion.

## 5. Existing work and risks

The current backend contains user and application-access routes, role and scope logic, API-key management, and token issuance. See [platform journeys](02-user-journeys.md) and [existing technical documentation](../DOCUMENTATION.md). The [JIR3D inventory](../jir3d/04-current-state-inventory.md) identifies missing per-printer filtering and an in-memory audit log. Previously exposed credentials must be rotated before deployment; see [pending work](../PENDIENTES.md).

## 6. Open decisions

1. How are email and, when needed, phone numbers verified? How are invitations and password recovery delivered and secured?
2. Which specific actions belong to each application and platform role? Which actions may a manager delegate, and how are role permissions, individual additions and restrictions, application access, per-printer access, and delegation enforced? Define administrator and emergency access rules separately.
3. How should printer-access revocation be enforced immediately for active sessions and live updates? How will key revocation block previously issued tokens, and how quickly must other permission changes take effect?
4. How are browser tokens stored and protected, and how are API keys generated, delivered, stored, rotated, and audited?
5. Where will the API definition and documentation be published, how will Insomnia import them, and how will synchronization be checked?
6. What audit events and retention, supported languages and defaults, operational recovery, administrative interface, and consent and messaging-channel rules are required?
7. Which requirements are already met, which need changes, and how will they be verified before the pilot?
