# JIR3D: User Journey

**Status:** Draft for review

**Scope:** Assisted journey from model selection to a completed print

This document describes a proposed pilot experience, not a claim that every step is implemented. It builds on the [product vision and current state](01-vision-and-current-state.md). Product requirements and acceptance criteria will be defined separately in the PRD.

## Participants

- **Participant:** A beginner, business, school, or family member who wants a printed object and has access to a supported printer.
- **JIR3D operator:** The person who helps with setup and training, prepares the selected design, and provides the agreed support.
- **Printer administrator:** A person who may eventually manage a printer and some associated access. The scope of delegation is undecided.

The pilot may include loaned printers and participants' own printers. Authorized Access Managers invite participants to establish or use an account and grant access; operators may hold that role separately. The draft starting model lets trained participants view and use basic print controls on their assigned printers, subject to individual restrictions. Operators may be explicitly assigned all pilot printers without automatically receiving access to future printers. Additional access must be explicitly granted. Later delegation to printer administrators should be limited and reviewed; exact permissions remain to be defined.

## Previously described workflow

The owner described a workflow in which a client selected a model and added it to a cart. The owner then downloaded and sliced the model, uploaded the resulting G-code, and tested the print on the owner's printer to reduce the client's technical workload.

The owner also reports testing the original JIR3D system with an Ender 3 and PLA. The exact implementation and its behavior across all steps still need to be verified; the new `myapps` integration is a separate implementation.

The owner reports that the original application could search Thingiverse and add a selected model to a cart. The notification and prepared-job workflow below is proposed, not yet implemented. The original source and integration behavior still need verification.

## Proposed pilot journey

| Step | Participant | Operator or administrator | Questions to resolve |
| --- | --- | --- | --- |
| 1. Get started | Accepts an invitation, receives access, in-person training, and a readiness assessment. | An authorized Access Manager invites the participant and grants access; the operator helps set up the printer and assesses readiness. | Define the assessment, adult supervision, support, and any later delegation of access. |
| 2. Find a design | Searches for designs and views Thingiverse results within JIR3D, then selects a design. | Helps identify a design and reviews rights for the intended use. | Confirm API availability, model information, and rights-review process. |
| 3. Request preparation | Adds the design to a cart for preparation. | Receives a proposed portal or WhatsApp notification and reviews the request. | Define submission, changes, notification channels, and whether a quote is needed. |
| 4. Prepare and test | Waits for preparation. | Downloads and slices the model, tests a print, records failures, and uploads a compatible prepared job. | Define acceptable quality, compatibility, test records, and how to report problems. |
| 5. Get ready to print | Receives a proposed notification and checks printer condition and material with operator guidance. | Makes the job available and helps confirm compatibility and readiness. | Define readiness checks and how job availability and estimated price are shown. |
| 6. Start and monitor | Starts an available job and uses basic controls; sees relevant status and errors. | Can monitor and use controls on authorized printers; actions should be audited. | Define permissions, confirmations, safety checks, credit rules, and camera access. |
| 7. Complete or respond to a problem | Collects the print when safe and pays the agreed charge for a successful print, or stops and seeks help if there is a problem. | Helps troubleshoot, records the outcome, and records cash payment when received. | Define success, cancellation, notification channels, and handling of interrupted jobs. |
| 8. Give feedback | Shares whether the part and experience met the need. | Records feedback, print time, estimated material, failures, and support effort. | Define how estimates are collected, when measurements are manual, and pilot success criteria. |

These are proposed steps for discussion, not a commitment to particular screens, statuses, or automation. An unavailable or disconnected printer should not offer a start action; the interface should explain the problem as clearly as the available information allows.

## Training, materials, and future exploration

The initial plan is in-person setup and training, followed by an assessment of participant readiness. Short instructional videos could reinforce basics such as filament replacement, connecting a printer, and bed leveling; AI tools may help produce them under the owner's supervision.

PLA on supported filament printers is the initial focus. ABS is a future possibility; a resin printer has been ordered for separate testing. Resin printing has different equipment, handling, curing, and disposal requirements and is not included in the initial pilot without a separate safety and compatibility assessment.

The owner proposes using Cura, which they already use, starting with a default profile appropriate to the printer and material. Keep a record of the Cura version, printer and material profile, and any changes such as a participant-requested layer height, associated with the prepared job and test. The exact supported printer configurations and acceptable ranges remain to be defined and validated.

Before printing, show the participant a simple summary: material, compatible printer, a quality label and layer height, estimated print time and material use, and the agreed price. Quality depends on more than layer height. Operator details should include the Cura version, profile and changes, nozzle size, infill, and supports. An operator reviews requested setting changes, re-slices, and decides whether another test is necessary before making the job available.

Additional model sources, image-assisted search, and limited self-service slicing for simple models are future research ideas. They are not pilot commitments; suitability, safety, rights, and reliability must be evaluated before use.

## Pricing and notifications to define

The proposed pilot approach is a small charge for successful prints, paid in cash and tracked manually. The participant and operator should agree on the price before printing. Record each print's model, agreed price, outcome, and payment status; record failed prints as well, but do not charge for them under this proposed policy. Define success and treatment of cancellations in advance. The owner is considering supplying printers and material; bank transfers and prepaid credit are possible later options.

In-app notifications are proposed, with WhatsApp notifications for new preparation requests, prepared jobs ready, printer errors or interrupted prints, and completed prints. Recipients, event conditions, consent, delivery costs, and handling failed notifications remain open.

## Important conditions

- A test print can reduce uncertainty but cannot guarantee success or safety on a different printer or setup.
- Printer supervision, safe operation, and adult responsibility when children participate must be agreed before the pilot.
- Model licenses, source terms, and other relevant rights must be reviewed for the intended use.
- Medical or patient-contact uses require appropriate professional, material, hygiene, and regulatory review; a successful print alone does not establish suitability.
- Pricing and payment mechanisms, delivery of printed parts, and future self-service slicing are not yet agreed pilot features.

## Existing-system references

- [Historical JIR3D analysis](archive/notas_3dprinting.md) describes the earlier search, cart, printer, and OctoPrint-related components.
- [Current implementation notes](../notas/notas_3dprinting_implementacion.md) describe the newer `myapps` 3D-printing components.
- [Pending work](../PENDIENTES.md) identifies known gaps and security actions.

These references should be checked against the relevant code and tested behavior during the current-state inventory.

## Decisions before the PRD

1. What must a participant demonstrate independently after training, and how is readiness assessed?
2. How are requests submitted, modified, and tracked, and which events use each notification channel?
3. Which specific PLA printer configurations and Cura profiles qualify, and what measurable checks make a test print acceptable?
4. What exact permissions, confirmations, audit records, and camera privacy controls apply to each role?
5. How are prices and successful prints defined, and how are cancellations handled? When, if ever, should other payment methods or balances be introduced?
6. What minimum safety and support arrangements and pilot success measures are required?
