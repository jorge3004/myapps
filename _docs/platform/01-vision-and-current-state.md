# Shared Platform: Vision and Current State

**Status:** Draft for review

**Scope:** Shared application capabilities, initially supporting JIR3D

## Vision

Provide a shared foundation for a family of applications, beginning with JIR3D. The platform should make it easier to manage users, access, and application permissions consistently without requiring each product to build these capabilities independently.

The platform should support both user authentication and scoped application credentials, including the creation and revocation of API keys. Developers and authorized operators should be able to discover and test documented APIs using tools such as Insomnia.

The current project is called `myapps`; Rivera Ideas is the working ecosystem name, and permanent branding remains undecided. A future architecture application is a possibility, not a basis for assuming its requirements today.

## Proposed entry points

The owner reports purchasing `riveraideas.com` as the working shared domain. The following is the preferred navigation direction, not a description of deployed routes. Hosting, subdomain configuration, final branding, and implementation remain unverified or undecided.

| Proposed address or path | Purpose |
| --- | --- |
| `riveraideas.com/` | Shared home and personalized application dashboard |
| `riveraideas.com/applications` | My applications: applications the signed-in user is authorized to open |
| `access.riveraideas.com` | Shared access-management interface |
| `access.riveraideas.com/users` | Manage shared users and their access within the administrator's authority |
| `access.riveraideas.com/applications` | Registered applications the administrator is authorized to manage |
| `access.riveraideas.com/jir3d` | JIR3D roles and permissions within platform access management |
| `jir3d.riveraideas.com/` | Enter the JIR3D application |
| `architecture.riveraideas.com` | Possible future architecture application |

The JIR3D access-management path opens the roles and permissions screen directly rather than adding a separate overview page. More specific paths can be added if administration grows. Custom roles and reusable permission sets remain exploratory; this navigation direction does not approve or implement them.

My applications is for opening authorized applications; registered applications is an administration view and does not itself grant application or resource access. One domain can have multiple subdomains; a separate registered domain for each application is not required. These addresses are not security boundaries. Authentication and authorization must be enforced for each application, action, and resource, regardless of the address used.

Users can enter through the shared portal or directly through an application using the shared account. The agreed navigation rules for a single available application, the application selector, explicit portal visits, and returning to a requested or last-visited page are described in [PL-52 and PL-53](03-pilot-prd.md). Retention, privacy, cross-device behavior, and sensitive or expired destinations remain open. Dashboard customization beyond the pilot's essentials remains deferred.

## People and initial needs

- **Participants:** Access the applications and resources they are authorized to use.
- **Operators:** Prepare and test jobs, provide support, and control assigned printers. An operator may separately hold the Access Manager role to manage user access.
- **Platform administrators:** Manage shared accounts, application registrations, and administrative access across applications within their authority. Application resources require explicit authorization. Exact responsibilities, safeguards, and emergency access remain to be defined.
- **Printer administrators:** May receive limited delegated responsibilities later; the scope and timing of delegation are undecided.

The platform and its applications should support English and Spanish. Language selection, defaults, and responsibility for translating application-specific and third-party content remain open.

## Relationship to JIR3D

JIR3D is the first application expected to rely on the shared platform for accounts and application access. The draft pilot model gives trained participants viewing and basic print controls on assigned printers, subject to individual restrictions. Operators may be explicitly assigned all pilot printers without automatically receiving access to future printers. How these resource-specific permissions interact with the platform remains to be designed.

Workspaces are envisioned as a shared platform capability for groups or organizations, starting with JIR3D pilot needs. Platform Administrators and other explicitly authorized users may create workspaces, subject to applicable restrictions. Membership is optional; individuals can use JIR3D without a workspace if they have the necessary grants. An organization may have a customized dashboard; workspace membership does not automatically grant application or printer access. The boundaries and features remain to be defined.

The [JIR3D pilot PRD](../jir3d/03-pilot-prd.md) describes product-specific needs. The platform's own journeys and requirements should define the shared capabilities and their boundaries without duplicating printing workflows.

## Current state

The earlier platform and application implementations are now [archived](../../archive/README.md). The new platform and JIR3D directories are empty starting points; the historical implementation descriptions below are not evidence of functionality in the new workspace.

The archived `myapps` implementation contained a central backend, application-specific components, and shared packages. Existing [system documentation](../DOCUMENTATION.md) describes central user and application management, authentication, authorization, API keys, and auditing. These descriptions and the archived code require a focused assessment before they are treated as verified pilot capabilities.

The archived central backend and 3D-printing backend are separate components; the archived OctoPrint plugin runs with OctoPrint. Repository organization alone does not determine whether a component is a monolith or how it is deployed.

The [pending list](../PENDIENTES.md) identifies known gaps, including per-printer permissions in 3DPrinting and migration of the catalog application to central login. It also records credential rotation as a security priority. Existing notes and pending items may need review for currency.

## Initial priorities and open decisions

1. Define the user and administrator journeys needed for the JIR3D pilot: account creation, application access, permission changes, and support.
2. Decide the boundary between shared application permissions and JIR3D's printer-specific permissions, including future delegation.
3. Inventory and verify existing behavior, tests, and deployment needs before deciding what to reuse, improve, or replace.
4. Define security, audit, account recovery, language support, and operational requirements appropriate to the pilot.
5. Decide how users discover and enter applications, and whether a shared administration interface is needed for the pilot.
6. Define API-key lifecycle, token and revocation behavior, and a maintainable API documentation and Insomnia testing workflow.

These are areas for discovery, not finalized requirements or a commitment to implement a general-purpose platform before the pilot.
