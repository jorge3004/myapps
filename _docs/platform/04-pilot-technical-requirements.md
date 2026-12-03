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
