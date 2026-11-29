# JIR3D: Pilot Product Requirements

**Status:** Draft for review

**Scope:** Assisted 3D-printing pilot

**References:** [Vision and current state](01-vision-and-current-state.md) · [User journey](02-user-journey.md)

This draft describes the intended pilot, not a claim that the features already work. Open decisions must be resolved before they become final requirements. Implementation choices will be addressed in technical design.

## 1. Problem and goal

People and small organizations may benefit from 3D printing but find searching for designs, preparing files, and operating a printer difficult. The pilot will test whether guided setup, training, and operator-prepared print jobs make the experience accessible and useful.

The pilot should help determine whether beginners can print independently after training, whether schools use printing regularly, and when in-house printing is worthwhile for small businesses compared with ordering parts.

## 2. Users and scope

- **Participants:** Trusted individuals, small businesses, schools, and homeschooling families using a loaned or personally owned supported printer.
- **Operators:** Provide training and support, review requests, prepare and test jobs, control assigned printers, and record charges and outcomes. An operator may separately hold the Access Manager role to manage user access.
- **Printer administrators:** May receive delegated responsibilities later; their permissions are not yet agreed.

The initial focus is assisted printing with PLA on supported filament printers. The owner has tested the original JIR3D system with an Ender 3 and PLA. Exact supported configurations and Cura profiles require validation. ABS, resin, additional model sources, image-assisted search, and self-service slicing are future research, not commitments for this pilot.

The agreed approach is platform-first with early JIR3D integration: review shared identity and access against JIR3D's needs, build the minimum platform capabilities, then verify an end-to-end authorization example before completing the assisted printing workflow. Real-printer validation and pilot safety checks remain required.

## 3. Proposed pilot requirements

Each requirement is a draft and must be reviewed against existing behavior, safety needs, and pilot constraints.

### Access and training

- **PR-01:** Authorized Access Managers create participant accounts and grant access to specific printers. The pilot's draft default lets trained participants view status and start approved prints, pause, resume, and cancel on assigned printers, subject to individual restrictions. Operators may be explicitly assigned all pilot printers without automatically receiving access to future printers. For view-only access, assign Printer User with restrictions on printer controls instead of a separate Viewer role; newly introduced control actions must not automatically become available to view-only users. Printer configuration requires separate authority; Operator alone does not grant access management. Participants can access only their authorized printers and jobs. Any additional access must be explicitly granted.
- **PR-02:** Participants receive in-person setup and training, including a readiness assessment before operating a printer. Short videos may reinforce topics such as filament replacement, printer connection, and bed leveling.
- **PR-03:** Define training completion, readiness criteria, adult supervision where relevant, and support arrangements before the pilot.

### Search and request

- **PR-04:** Participants can search Thingiverse models, view the results within JIR3D, and select a design for preparation through a cart or equivalent request flow. The integration remains subject to API availability and source terms.
- **PR-05:** Operators can review the selected model and intended use, including its source, creator, license, attribution requirements, and other relevant rights before making it available.
- **PR-06:** Operators can identify pending requests and communicate progress. The owner proposes in-app notifications and WhatsApp notifications for new preparation requests, prepared jobs ready, printer errors or interrupted prints, and completed prints. Recipients, preferences, consent, delivery details, and exact event conditions remain open.

### Preparation and print readiness

- **PR-07:** Operators prepare jobs using Cura and a validated printer/material profile, test prints, and record test outcomes and failures. Acceptance criteria and when retesting is required remain open.
- **PR-08:** Each prepared job has a record linking it to its printer and material profile, Cura version, relevant settings and changes, and test outcome. Relevant settings include layer height, nozzle size, infill, and supports.
- **PR-09:** Participants can see a print summary before starting: compatible printer, material, quality label and layer height, estimated time and material use, and agreed price. Estimates are identified as estimates.
- **PR-10:** Operators review requested setting changes, re-slice, and decide whether another test is needed before making the updated job available.
- **PR-11:** Participants and operators share responsibility for checking printer condition, material, and compatibility. Specific checks and how readiness is confirmed remain to be defined.
- **PR-12:** The participant is informed when a prepared job is available. If a printer is unavailable or disconnected, starting a job is not offered, and the interface explains the issue as clearly as available information permits. Further readiness and compatibility checks must be defined before use.

### Print and support

- **PR-13:** Authorized participants and operators can start, pause, resume, and cancel jobs as permitted for the printer and its current state. Confirmations and precise role permissions remain open.
- **PR-19:** When a participant's access to a printer is revoked, block new viewing and control requests and stop its live updates immediately, including in an active session. An already-running print continues; an authorized operator can decide whether to pause or cancel it. Enforcement and failure handling require technical design and testing.
- **PR-20:** A JIR3D Access Manager can assign participants only to printers they are authorized to manage, and grant only print actions they can personally perform on the same printer. This limit also applies when granting access through a role or removing an individual restriction. Access Manager does not automatically grant printer-control permissions or authority to edit a shared account profile or delete the account. For example, a participant may be allowed to pause and cancel without being allowed to start. Managers must not gain access to or assign printers outside their authorized set.
- **PR-21:** If an Access Manager loses authority over a printer or an action, participant grants they previously made remain in effect until an authorized person changes or revokes them. The manager cannot make new grants outside their remaining authority.
- **PR-22:** A JIR3D Access Manager can see only JIR3D users within their assigned management scope, not the full platform account directory. After an invitee accepts a JIR3D invitation, they enter the inviting manager's user-management scope, subject to the manager's authority. For the pilot, an authorized Platform Administrator may directly assign an existing JIR3D user to another manager's scope without a new invitation; record the assignment. Application and printer access require separate grants. Define how invitations protect account privacy.
- **PR-23:** Coordinate JIR3D pilot workspace needs with the shared platform workspace design. A workspace may represent a group or organization, but an individual can use JIR3D without one if they have the necessary grants. Membership alone does not grant JIR3D or printer access. The pilot essentials are workspace creation, member management, printer association, and filtering authorized printers; advanced dashboard customization can wait. Applicable authorization and safety requirements still apply; other pilot features and boundaries remain to be reviewed.
- **PR-24:** A printer may exist independently or be associated with at most one workspace for the pilot. Association requires authority to manage the printer and to add it to that workspace. Association does not automatically grant workspace members printer access; an authorized person from another workspace may receive an explicit individual grant.
- **PR-25:** A workspace dashboard shows a person only the printers they are authorized to view, including for Workspace Managers. Workspace membership or management alone does not grant printer-view permission.
- **PR-26:** When a member is removed from a workspace, provide an authorized actor a review of that person's existing grants to printers associated with the workspace and a choice of which grants to revoke. Do not expose printer details or revoke grants beyond the actor's authority. Warn when access may remain and report revocation failures.
- **PR-27:** Moving a printer between workspaces requires authority over the printer and both workspaces. Review existing grants within the actor's authority; destination workspace members do not automatically gain access. The detailed review and handling of existing grants remain to be designed.
- **PR-28:** Block deletion of a workspace while printers remain associated with it; an authorized person must first move or disassociate them. Deleting a workspace must not delete the printers. The treatment of existing printer grants remains to be defined.
- **PR-29:** Provide an operator printer-monitoring dashboard with filters for all authorized printers, a specific workspace, printers without a workspace, currently printing, and printing inactivity over a selected period. Only show printers the operator is authorized to view. Measure inactivity from the end of the most recent print, including failed and cancelled prints; do not classify a currently printing printer as inactive. Distinguish no recorded prints from unknown history, and show unavailable or outdated status as unknown rather than idle. History completeness, status freshness, and filter behavior require technical design and verification.
- **PR-30:** Before pilot use, fix and verify the current printer-list and stream isolation, command-delivery, and configuration-loading issues. Printer data must be limited to authorized viewers; commands must not be silently lost or reported as completed without confirmation; configured settings must be loaded correctly. Command failure and unconfirmed outcomes require explicit handling. See [pending work](../PENDIENTES.md) for the current implementation issues.
- **PR-31:** Removing a user's JIR3D access blocks further JIR3D access and stops its active live updates without disabling the shared account or removing access to other applications. Disabling the shared account ends its sessions across applications. Neither action automatically stops an already-running print; an authorized operator may decide whether to stop it. Enforcement and restoration behavior remain to be designed.
- **PR-32:** When an individual printer action is revoked, block new requests for that action as soon as the change takes effect, including in an active session, while preserving other authorized actions. An already-running print continues. Recheck authorization before executing a queued command; reject it and report the outcome if permission has been removed. If execution has already begun, report what is known without claiming cancellation or completion without confirmation. Define and verify enforcement and race handling.
- **PR-14:** Participants can view relevant printer and job status; operators can monitor authorized printers and provide support. A camera is an option to evaluate, subject to consent, privacy, access controls, and safe supervision.
- **PR-15:** Record significant print and permission actions with the actor, action, relevant printer or job, time, and outcome where available. Record failures and support activity for pilot learning without collecting unnecessary personal information.

### Pricing and pilot records

- **PR-16:** The proposed pilot charges a small agreed amount for successful prints, initially paid in cash. Price is agreed before printing; record model, price, outcome, and payment status manually if necessary.
- **PR-17:** Record failed prints but do not charge for them under the proposed policy. Define success, cancellations, and disputed outcomes before charging. Bank transfers and prepaid credit are possible later options, not required pilot features.

### Language

- **PR-18:** The JIR3D interface must support English and Spanish. Define the language selection and default behavior, and which operator-entered or third-party model content can be translated; source content must not be assumed to be available in both languages.

## 4. Draft acceptance examples

These examples guide review; detailed and measurable acceptance criteria remain to be agreed.

- A participant without access to a printer cannot view or control that printer; an authorized participant can view its available status.
- An operator can filter authorized printers by workspace and printing status; a currently printing printer is not classified as inactive, and unknown status or history is not treated as idle or known inactivity.
- A selected model can be associated with an operator preparation request, and the operator can identify the request.
- A prepared job's recorded profile and participant-facing summary correspond to the job offered for the compatible printer.
- An unavailable printer cannot be used to start a job, and the participant sees a useful status or error.
- A print action is attributable to the acting user and printer or job in the audit record.
- A successful print's agreed price and cash payment status can be recorded; a failed print can be recorded without a charge.

These examples do not establish that the current implementation meets them.

## 5. Safety and operating constraints

- Define printer placement, ventilation appropriate to the equipment and material, supervision, maintenance, and emergency procedures with reference to the equipment and material manufacturers' guidance.
- A successful operator test does not guarantee success or safety on a participant's printer. Remote monitoring does not replace appropriate physical supervision.
- Assess model licenses, source/API terms, and other relevant rights for each intended use. Medical or patient-contact uses require appropriate professional, material, hygiene, and regulatory review.
- Rotate previously exposed credentials and review access and security before deployment; see [pending work](../PENDIENTES.md).

## 6. Pilot evaluation

Record, where practical, print outcomes, estimated material, print time, support effort, training completion, participant feedback, agreed prices, and payments. Separate estimated from measured values.

Use the records and participant feedback to assess independent operation, school usage, and the cost and convenience of in-house printing versus ordering parts. Pilot size, duration, measurement methods, and success thresholds remain to be decided.

## 7. Open decisions

1. What must a participant demonstrate during training, and who approves readiness?
2. Which specific printers, Cura versions, and PLA profiles qualify? What measurable test-print checks and retesting rules apply?
3. How are requests changed and tracked? Which events require portal or WhatsApp notifications, and how is consent obtained?
4. What are the exact role permissions, action confirmations, audit retention, and camera privacy rules?
5. How are prices calculated, successful prints defined, and cancellations or disputes handled?
6. What are the pilot's minimum safety and support arrangements, duration, participant count, and measurable success thresholds?
7. Which requirements are already met by the original JIR3D system or `myapps`, and which require new work?
8. How is the interface language selected and persisted, and which content is translated?
9. Which identity and permissions capabilities are provided by the shared platform, and how are their requirements coordinated with JIR3D?
