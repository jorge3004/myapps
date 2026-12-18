# Walkthrough canvas conventions

**Scope:** Stitch design and review organization, not implemented product behavior.

## Reading direction

- Move down for a new process or goal; move left to right through the steps of that process. A new page alone does not require a new row.
- Start every process row at the same left edge. Use a short group heading to the left of the row, away from screen titles. Arrange steps left to right without adding generic step numbers to screen titles.
- When a branch starts on its own row, give it a concise left-side heading that identifies its parent process and purpose; do not imply that it is a required step.
- Treat desktop and mobile as one step: desktop on the left, its mobile counterpart immediately to the right, with a larger gap before the next step.
- Reserve vertical space for the tallest screen, including expanded disclosures, before starting another row. Never overlap screens or headings.
- Keep row spacing consistent where practical, and allow extra room for taller screens, branches, and visible titles. Check rendered titles as well as node bounds at the zoom levels used for review.
- A row's position is a reading order, not an automatic transition or proof that its prerequisites are satisfied. Label handoffs and prerequisites explicitly, especially when the actor changes.
- Keep alternative, expired, declined, and error states in a labeled branch area below their parent process, before the next process row. Do not mix them into the main sequence.
- Shared screens have one physical location on the canvas. Record handoffs in review-only controls or this map rather than duplicating screens or adding per-screen canvas labels. Shared account registration and recovery have their own process rows; use Prototype controls for states within the same screen rather than adding a row for each outcome.
- Group related subrows under the product families below, using Platform or JIR3D prefixes for product headings. Keep Prototype utilities separate from product workflows. Shared account-support screens remain in Platform Accounts & Access; record handoffs from onboarding instead of duplicating them.

## Proposed process map

This is a target review layout, not a claim that every screen exists, has been verified, or that the entire workflow is approved. Stitch-reported screens and placement still need verification. Order and branch positions are for canvas review only.

```text
Platform setup
   First administrator setup: exploratory secure setup design
      Trusted-terminal initiation -> account setup and shared verification /
      password handoff -> authenticator enrollment -> one recovery code and
      saved-code acknowledgment -> completion -> fresh password and
      authenticator sign-in (conceptual handoff).
      One ordinary recovery code is the ONLY registration backup: one screen
      and one saved-safely acknowledgment. No routine expiry; single-use.
      No separate recovery-email/offline-secret enrollment step or gate.
   Interrupted/expired/current-status branches belong in the setup pair's
   Prototype controls, not separate families. Resume requires valid limited
   authority and server checks; expired/lost authority requires trusted-terminal
   owner authorization again. Completed bootstrap remains closed.
   Secure handoff, expiry and transactional enforcement remain open.

Platform Access Management
   Shared participants, invitations and authorized platform access.
   Platform Access Management · exploratory roles & invitations
      Exploratory access and role designs remain separate drafts.

Platform app management
   App registry: Empty (default), JIR3D only, Multiple apps
      Independently selected synthetic scenarios in Prototype controls.
      Example App is fictional; switching states does not register an app.
   Registration workflow: App registry -> Enter Details -> Review
      -> conceptual return to App registry, JIR3D-only scenario.
   Keep details and review as separate steps. Preserve edit/disable actions
   and roles handoffs when consolidating registry variants; remove originals
   only after verifying their meaningful behavior in the consolidated pair.

JIR3D Manager Onboarding (Administrator -> invitee -> Administrator)
   Configure / review invitation
      -> shared Accept Invitation (physically here; also used by user management)
      -> assignment outcomes
      -> Access Manager First Visit [Stitch-reported draft; verify]
   JIR3D Manager Onboarding · later review
      Review Access and Role: later authorized changes or review,
      not a mandatory repeat after successful invitation activation.
Platform Accounts & Access
   Public Rivera Ideas homepage [exploratory draft] -> shared account entry
   Shared registration, verification, sign-in, application selection and recovery
   JIR3D direct entry: contextual sign-in and alternative outcomes
   Email and WhatsApp, independent registration and invitation acceptance,
   and new/existing accounts are alternative paths with their own rules.
   The public homepage, signed-in application selector and administrator
   application registry are different views.
   Platform Accounts & Access · registration
   Platform Accounts & Access · email verification
   Platform Accounts & Access · recovery & JIR3D entry
      Administrator verification already includes password-context +
      single-use recovery code. Successful proof permits only limited recovery:
      issue one replacement -> acknowledge safe storage -> conceptual normal
      access, subject to current checks. No skip; failed/expired recovery cannot
      restore the consumed code. Keep these states in the existing verification
      pair's Prototype controls, not new families or rows.
      Last-resort administrator recovery is distinct from initial setup and
      password reset: one exploratory Platform admin recovery pair on this
      existing subgroup row, with request/proof/limited/replacement/completed/
      secret-lost states in Prototype controls, not six new rows.
      Email alone is insufficient; initial provisioning of the separate
      recovery email/offline secret still needs a separate authorized design,
      outside registration. Keep it a pre-pilot gap, not an implied
      registration prerequisite or a method already configured by sign-up.

JIR3D Printers (one family; authorized registrar -> Operator)
   JIR3D Printers · registration & pairing
      Registered Printers: Empty -> Register Printer: Details -> Pair Gateway
      -> Connection Result
   JIR3D Printers · registry, presets & readiness
      Registered Printers: One Printer [simulation]
      -> Configure Preset -> Readiness Overview
   The one-printer example is a separately simulated state, not evidence
   that the preceding preview created a printer. Initial material recording
   and physical safety checks: Not Yet Designed.

JIR3D User Management & Delegation
   Manager scope and delegation (Platform Administrator):
   Manager Scope & Delegation [Stitch-reported draft; verify]
   Authority-loss branch: Grant Review [Stitch-reported draft; verify]
   Grant Review is not a mandatory onboarding step.
   JIR3D User Management · users & invitations
      JIR3D users (authorized Access Manager -> invitee):
      Users List -> User Details -> Review Access Changes
      Branch from Users List: Invite User -> shared Accept Invitation above
   Preserve both origins and account paths without duplicating screens.
   Invitation resend / cancel states: Not Yet Designed.

JIR3D Printing
   JIR3D Printing · prepare & monitor
   Home -> Search -> Model Details -> Prepare -> Monitor
   Exploratory states remain drafts, not implementation approval.

Prototype utilities (separate from product families)
   Temporary tester-code entry -> simulated outcome.
   Fictional preview only: does not check the local API code, authenticate
   a person or replace secure administrator setup.
```

In the canvas, each actual screen step above represents a desktop/mobile pair: desktop first, mobile immediately to its right. Text describing a handoff, outcome, or missing step does not assert that a separate screen exists. The first production administrator's secure creation process remains under design and is not implemented; it must not be represented as the test-only code-entry shortcut.

Sign In V7 is the shared platform account sign-in, not a replacement for the contextual JIR3D direct-entry design. The Platform Administrator's manager invitation and the scoped JIR3D manager's user invitation have different origins, even though both can hand off to shared invitation acceptance.

### Reusable instruction for Stitch

> Keep the canvas organized for review: arrange processes in vertical rows and steps left to right, with each desktop screen immediately followed by its mobile counterpart. Place concise group headings to the left, clear of screen titles; do not add per-screen canvas labels. Put branches below their parent process, leave space for the tallest screens, and prevent all overlap. Keep shared screens in one location and put verified handoff context in prototype controls or this map. Preserve meaningful states and decisions; remove redundant minor variations only after reviewing their content. Report placement and any unresolved gaps. This is a canvas convention, not a product navigation requirement.

## Screen and status labels

- Name each canvas screen with its purpose and distinguishing context first, followed by device, existing version, and draft status when present: for example, `Platform sign-in · Desktop · V7` or `JIR3D sign-in · Mobile · V3`. Use the same base name for each desktop/mobile pair.
- Avoid generic prefixes such as "Happy Path Step" or "Local Walkthrough" in screen names. Use process headings and local step labels for sequence; do not imply that registration or another action has already completed.
- Keep arrival and simulated handoff explanations in a clearly marked prototype-only area, not as intended product copy. Identify actual preceding actions and actor changes without inventing navigation.
- Use process headings and a shared legend, not external per-screen notes for unique screens. Version-change notes explain actual version changes only.
- Mark missing steps as "Not Yet Designed" and exploratory screens as drafts. Sending an invitation does not create accounts or grant access; acceptance can activate explicitly proposed assignments only after the checks required by PL-63.
- When a gap receives a draft, update its status marker without suggesting the entire process is complete.
- Before adding a screen, place it in its process row and check the whole affected area for overlaps, branch clarity, and correct desktop/mobile pairing.

## Product UI versus prototype scaffolding

- The normal screen preview should show the intended product surface: concise labels, meaningful data, primary actions, and relevant states. A draft is not implementation approval.
- Put simulated viewers, test-state selectors, and design rationale in a compact, clearly marked prototype-only panel outside the product surface, collapsed by default. Keep a visible simulation indicator so preview actions cannot be mistaken for real delivery or access changes.
- Unify existing designer-only preview bars into this same prototype area, not a second competing toolbar. Keep one compact visible simulation indicator and one collapsed Prototype controls disclosure; preserve useful review content inside it. Neither belongs in production UI.
- Review older drafts by screen family and owning process. Keep historical versions when they preserve significant decisions or unique states; consolidate meaningful content into current designs and remove redundant minor variations after checking what they contain. Prototype controls alone do not prove that screens are duplicates. Move review-only controls out of product UI without hiding essential product states.
- Preserve authorization and privacy behavior without repeating requirement paragraphs on every screen. Keep essential safety warnings, errors, blocking reasons, and change confirmations visible where needed.
- Use labeled icons and concise contextual help rather than walls of text. Help must work by keyboard, click, and tap as well as hover; do not make essential information hover-only.
- On mobile, keep search and results prominent; put extensive filters in an expandable panel or drawer with an active-filter summary and clear/reset controls. Preserve scoped options, counts, and filtering semantics.
- Review changes in small desktop/mobile batches, including EN/ES and existing scenarios, before using them as React implementation references.

## Channel order

- In pilot registration and invitation channel choices, show WhatsApp first (above Email in a vertical list, or left of it in a horizontal selector) and selected by default. Keep Email available as an explicit alternative.
- Label this as the pilot default if a label is needed, not "Most used": usage has not been measured.
- Preserve the administrator exception: Platform Administrator setup requires verified email and the required MFA; WhatsApp is not an administrator MFA factor.

Product rules remain in the [platform PRD](platform/03-pilot-prd.md) and [JIR3D PRD](jir3d/03-pilot-prd.md).
