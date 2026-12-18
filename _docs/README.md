# Documentation

## Product documentation

- **Shared platform:** [Vision and current state](platform/01-vision-and-current-state.md), [user journeys](platform/02-user-journeys.md), [pilot PRD](platform/03-pilot-prd.md), and [initial technical requirements](platform/04-pilot-technical-requirements.md).
- **JIR3D:** [Vision and current state](jir3d/01-vision-and-current-state.md), [user journey](jir3d/02-user-journey.md), [pilot PRD](jir3d/03-pilot-prd.md), [current-state inventory](jir3d/04-current-state-inventory.md), and [initial technical requirements](jir3d/05-pilot-technical-requirements.md).

The PRDs are drafts describing intended outcomes, not proof of implementation. Future technical designs and API contracts should follow the agreed product and technical requirements.

The previous platform, JIR3D, catalog, and shared packages are preserved in [the archive](../archive/README.md). References to their implementation describe historical code, not the new workspace.

## Shared work and references

- **Platform contracts:** [OpenAPI draft](../apps/platform/backend/api/openapi.draft.json) for API operations; [versioned SQL migrations](../apps/platform/backend/schema/) for database structure, with [migration and schema-check instructions](../apps/platform/backend/README.md#schema-migrations-and-version-tracking). Database contents require separate backups.
- [Walkthrough canvas conventions](WALKTHROUGH-CONVENTIONS.md): process rows, step order, desktop/mobile pairing, branches, and channel defaults for Stitch reviews.
- [System roles and access overview](system-roles.md): cross-platform and JIR3D roles, scopes, and access boundaries.
- [Pending work](PENDIENTES.md): the global list of open tasks.
- [System documentation](DOCUMENTATION.md) and [endpoint guide](ENDPOINTS_GUIDE.md): references for the archived implementation; verify them against the code.
- [Learning notes](notas/README.md): shared notes on technologies and troubleshooting.
- [Implementation timeline](TIMELINE.md): historical milestones, not the current source of requirements or status.
- [JIR3D implementation notes](notas/notas_3dprinting_implementacion.md) and [historical analysis](jir3d/archive/notas_3dprinting.md): dated technical and migration context, not automatic requirements for future work.
