# JIR3D: Initial Pilot Technical Requirements

**Status:** Early draft for review; discovery is ongoing.

**Scope:** Technical needs specific to the assisted printing pilot.

**References:** [JIR3D pilot PRD](03-pilot-prd.md) · [Shared platform technical requirements](../platform/04-pilot-technical-requirements.md) · [Pending work](../PENDIENTES.md)

The PRD defines intended product, permission, readiness, and safety behavior. This document does not establish that the current implementation meets those requirements. Shared hosting, deployment, monitoring, security, and recovery are described in the platform technical requirements.

## 1. Pilot equipment and scale

- Plan initially for approximately 1-2 printers and 1-5 participants, with a few printers potentially printing concurrently. These are planning estimates, not capacity guarantees.
- A supervised test printer will be available. The starting equipment is an Ender 3 with OctoPrint on a Raspberry Pi 3B; compare gateway approaches and verify the actual configuration, compatibility, performance, and safety before pilot use.
- Pilot printers may be in participants' homes, on networks controlled by different people. An Operator is expected to prepare and set up the equipment.
- Prefer a secure outgoing connection from the printer gateway to the hosted service, avoiding router changes where practical. Compare home internet and a preconfigured cellular connection; restrictive networks or coverage may still prevent connectivity.
- Evaluate a 2 GB/month cellular data plan per printer as one option. Payment may vary by participant. Measure data consumption, coverage, file transfers, and software updates before assuming the allowance is sufficient. Live printer-camera integration is deferred under PR-14; user-submitted photos remain separate pilot features.

### Preferred pairing and communication path

- Start with OctoPrint as the only supported, default connection method. Keep printer identity, permissions, and management scope independent of the method so additional implementations can be evaluated later; unsupported methods must not appear as working UI choices.
- Prefer an OctoPrint gateway/plugin that pairs through a short-lived, single-use code generated for an authorized printer registration and establishes an outgoing authenticated TLS connection. Bind the approved gateway to the stable printer ID and issue a revocable credential restricted to that gateway/printer; do not require users to invent IDs or share a platform-wide API key. Define pairing expiry, authorized confirmation, duplicate binding prevention, credential storage, rotation, and revocation before implementation.
- Evaluate OctoPrint application-key approval through a component on the local network as a later pairing alternative. A hosted backend must not assume it can reach a private OctoPrint address; do not expose OctoPrint publicly to enable pairing.
- Prefer event-driven gateway updates with heartbeats and reconnect recovery. Periodic HTTPS status reporting is acceptable for initial supervised tests; start by evaluating a two-second active interval and a slower idle interval, not as established performance guarantees. Exact persistent transport and command-delivery protocol remain to be selected and validated.
- Maintain a latest-state cache keyed by printer ID and send authorized browsers an initial snapshot followed by SSE updates. Evaluate browser polling only as an explicit fallback. Check authorization for snapshots and live updates, end unauthorized subscriptions on revocation, and use timestamps and sequence information to distinguish fresh, stale, and unknown state after loss or reconnection.
- Persist printer configuration, audit records, job events, and selected telemetry snapshots rather than writing every live update to the database solely to refresh the page. Define retention, snapshot frequency, and cache recovery.
- Distinguish registered, paired, gateway-connected, printer-connected, and ready-to-print states. Pairing or a successful connection test must not grant user permissions, establish readiness, or report physical command execution as confirmed.
- Validate the Raspberry Pi 3B with the actual OctoPrint/plugin versions: CPU, memory, temperatures, end-to-end status latency, network use, reconnect behavior, and command outcomes. Do not add live-camera setup or streaming to this first implementation. Later camera evaluation may justify a Raspberry Pi upgrade or a separate suitable camera-processing device; choose hardware from measured requirements, not an assumed microcontroller capability.

## 2. Application behavior and records

- Implement and verify the PRD's distinct application access, per-printer permissions, restrictions, delegation, and readiness checks. A gateway connection alone must not grant access or readiness.
- Preserve the PRD's disconnected-printer, queued-command, revocation, and confirmed-versus-unknown outcome behavior. Do not report a command as completed without confirmation. Remote monitoring does not replace physical supervision or emergency procedures.
- Support the shared English/Spanish language selection and phone/desktop browser targets. Third-party and operator-entered content translation boundaries remain open.
- Apply the pilot photo retention targets in PR-34 and PR-35: the current spool photo while recorded as loaded and 90 days after replacement, and an optional completed-print photo for 90 days after capture. Preserve the PRD's photo access limits. Define deletion, backup retention, and handling of records when photos expire.
- Send useful gateway connection information to the authorized platform administration view without exposing printer information to unauthorized people. Define how stale or missing gateway data is represented.

## 3. Open technical decisions and verification

- Detailed gateway protocol and implementation of the preferred path, device provisioning, authentication, connection recovery, secure updates, and how home-network and cellular alternatives are supported. Additional pairing and communication methods remain future evaluations, not pilot implementation requirements.
- Exact Ender 3, Raspberry Pi, OctoPrint, firmware, and material configurations; applicable physical safety and operator procedures; and measurable compatibility and performance tests.
- Network data allowance, plan/provider, coverage, costs, and whether home internet or cellular is primary for each deployment.
- File storage, backup and restoration coverage, upload limits, storage growth, and photo deletion semantics, including retained backups.
- Verify printer isolation, command delivery, configuration loading, authorization, readiness, and revocation as required by the [pilot PRD](03-pilot-prd.md) and [pending work](../PENDIENTES.md). Use simulated printers where appropriate and separately verify a supervised real-printer scenario; neither test substitutes for the other.

No printer, network connection, or integration has been validated by this draft.
