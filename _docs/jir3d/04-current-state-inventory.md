# JIR3D: Current-State Inventory

**Status:** Draft for review

**Scope:** Selected evidence relevant to the [pilot PRD](03-pilot-prd.md)

**Assessment:** Read-only code and documentation review; no live end-to-end testing

This is a targeted inventory, not a complete audit. A code path's presence does not establish that it works in a deployed system or meets a pilot requirement. The original JIR3D reference and the newer `myapps` work are separate implementations.

Both implementations are now [archived](../../archive/README.md); the inventory describes historical code, not functionality in the new workspace.

## Evidence against pilot requirements

| PRD area | Original JIR3D reference | Newer `myapps` implementation | Remaining assessment |
| --- | --- | --- | --- |
| **PR-01: Accounts and printer access** | The owner reports assigning clients a specific printer, with the ability to grant access to others. The owner considers the earlier access model insufficiently safe; its enforcement still needs review. | The central backend exposes [user creation and app-access routes](../../archive/legacy/backend/src/routes/userRoutes.ts) and defines [roles and scopes](../../archive/legacy/backend/src/services/authorizationService.ts). The printing routes use app-level printer scopes. | Per-printer authorization is listed as pending; a more granular and robust model and exact participant and operator permissions remain to be designed and verified. |
| **PR-02–03: Training** | Not established by this review. | Not established by this review. | Define training, readiness assessment, supervision, and support. |
| **PR-04: Search and selection** | [Search UI](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/components/navbar/NavBardDashboardSearchBar.jsx) and [cart API operations](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/store/thunks/thunksCarrito.js) exist. The owner reports an integrated Thingiverse search and cart workflow. | [Thingiverse search and detail routes](../../archive/legacy/apps/3dprinting/backend/src/routes/thingiverseRoutes.ts) exist; the new search screen is listed as pending. | Verify the original end-to-end flow and current Thingiverse API access; determine what to reuse. |
| **PR-05: Rights** | Rights-review workflow not established by this review. | The [model contract](../../archive/legacy/apps/3dprinting/backend/src/contracts/thingiverse.ts) includes creator and source URL, but no license field. | Define and verify a rights-review process; do not assume every retrieved model can be used commercially. |
| **PR-06: Requests and notifications** | The owner reports checking an orders or pending-items page for preparation requests. Cart operations and printer-related socket events exist; customer notification delivery was not verified. | No complete request-notification workflow was established by this review. | Trace request changes and decide which portal and WhatsApp events are needed. |
| **PR-07–10: Prepare, test, and summarize** | A [G-code upload flow](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/store/thunks/thunksRepositorio.js) exists. The owner described manually slicing and testing jobs. | The complete prepared-job workflow and profile/test records were not established by this review. | Verify upload-to-print behavior and define profile records, print summary, test criteria, and retesting rules. |
| **PR-11–14: Readiness, controls, monitoring** | A [printer dashboard](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/components/dashboard/printers/PrinterGridBody.jsx) exists. The owner reports testing the original system with an Ender 3 and PLA. | The [dashboard](../../archive/legacy/apps/3dprinting/frontend/src/components/PrinterCard.tsx) displays printer status and pause/resume/cancel controls. The backend accepts start commands, but the reviewed dashboard has no start control. | Verify the full flow on real hardware, readiness checks, state-dependent controls, camera privacy, and per-printer access. |
| **PR-15: Audit and failures** | Complete actor-level print auditing was not established by this review. | The central [audit log](../../archive/legacy/backend/src/audit/auditLog.ts) is in memory; complete durable print-action auditing was not established. | Define auditable events and retention; verify failure, permission, and print-action records. |
| **PR-16–17: Pricing and records** | A [cart display](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/components/dashboard/cart/CartManagementGridItem/CartItemPrintInfo.jsx) calculates using weight and printer price. | A complete successful-print and cash-payment record was not established by this review. | Agree prices, success and cancellation rules, and the initial manual record-keeping process. |
| **PR-18: Language** | [Language selection](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/components/navbar/rightSideBar/LanguageComponent.jsx) includes English and Spanish and saves a user setting. | The reviewed new dashboard contains Spanish text. | Assess translation coverage, language selection and persistence across the platform and JIR3D, and treatment of third-party content. |

## Important constraints observed

- The new [printer repository](../../archive/legacy/apps/3dprinting/backend/src/repositories/MemoryPrinterRepository.ts) is in memory; the [pending list](../PENDIENTES.md) identifies persistence and per-printer permissions as unfinished.
- The new [printer stream](../../archive/legacy/apps/3dprinting/backend/src/controllers/streamController.ts) sends the printer list and state snapshots without per-printer filtering. This does not meet the proposed participant isolation requirement.
- The new [command queue](../../archive/legacy/apps/3dprinting/backend/src/services/commandQueue.ts) is in memory and keeps one pending command per printer. A command accepted by the backend is not by itself proof that it was executed.
- The implementation notes report tests with a simulated OctoPrint server; the pending list says the newer plugin still needs a real OctoPrint test. The owner's original-system test does not verify the newer implementation.
- Credential rotation remains a priority before deployment; see the [pending list](../PENDIENTES.md).

## Original JIR3D workflow trace

This trace describes code in the local reference snapshot, not verified live behavior or necessarily the latest GitHub versions. The owner reports that the original JIR3D application worked when last tested, including search and cart, uploading G-code, starting a print through JIR3D, and using all the printer controls discussed (pause, resume, and cancel). That historical experience does not establish that this particular snapshot can currently run or that every part of the newer implementation works.

1. **Search:** The [search UI](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/components/navbar/NavBardDashboardSearchBar.jsx) calls a [Thingiverse search thunk](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/store/thunks/thunksThingiverse.js). In this snapshot the thunk calls Thingiverse from the frontend; the newer backend proxy is a separate implementation.
2. **Cart:** A [model action](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/components/dashboard/thingiverse/ThingGrid_LowerBtns.jsx) prepares cart data and dispatches an action. The [cart thunk](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/store/thunks/thunksCarrito.js) posts it to the API, and the [cart controller](../../archive/legacy/apps/3dprinting/_reference/jir3d/NODE/src/js/controllers/carrito_controller.js) creates or reactivates a cart row. The reviewed frontend action file appears to use undeclared dispatch and cart actions, so the path cannot be assumed runnable as checked in.
3. **Pending preparation:** The [orders middleware](../../archive/legacy/apps/3dprinting/_reference/jir3d/NODE/src/js/middlewares/validar-ordenes.js) selects active cart rows that have not been uploaded. This appears to be a derived queue, rather than a separately created order.
4. **Upload:** The [repository upload thunk](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/store/thunks/thunksRepositorio.js) sends G-code; the [repository controller](../../archive/legacy/apps/3dprinting/_reference/jir3d/NODE/src/js/controllers/repositorio_controller.js) saves the file and marks the matching cart row uploaded.
5. **Choose and print:** The [cart item](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/components/dashboard/cart/CartManagementGridItem.jsx) associates repository entries by model ID. The [print modal](../../archive/legacy/apps/3dprinting/_reference/jir3d/REACT/src/components/utilities/ImprimirNivelar_Modal/PrintModal_Footer.jsx) sends a print command and selected filename to the printer record.
6. **OctoPrint:** The [original plugin](../../archive/legacy/apps/3dprinting/_reference/jir3d/OCTOPRINT/OctoPrint-Jir3d/octoprint_jir3d/__init__.py) polls and reports state, reads commands, downloads the selected G-code for printing, and contains calls for other job controls.

The intended links between cart, uploaded repository file, printer command, and plugin are visible in code, but the complete chain has not been tested. In the reviewed [legacy server entry point](../../archive/legacy/apps/3dprinting/_reference/jir3d/NODE/src/js/models/server.js), several relevant route mounts and socket setup are commented out; it is not established whether a different entry point or deployment configuration was used. Live verification would also need a valid Thingiverse setup, a reachable configured API, a registered printer, and a connected OctoPrint instance. No credentials or live printer were used in this review.

### Printer communication

The owner recalls being advised that the original socket-based printer communication should be improved. The [historical analysis](archive/notas_3dprinting.md) describes the plugin sending state to the backend over HTTP and the backend broadcasting updates to frontend clients with Socket.IO; it identifies broadcasting to all clients as a concern and proposes authenticated, per-printer filtering. This is not a conclusion that sockets are inherently unsuitable: the choice of transport and the security and reliability of the implementation should be assessed separately.

The newer implementation uses HTTP for commands and server-sent events (SSE) for browser updates, according to the [implementation notes](../notas/notas_3dprinting_implementacion.md). As observed above, its current stream still needs per-printer filtering. The final communication design remains open and should be validated against pilot requirements and real hardware.

## Next review

Review these findings and decide how to verify the original workflow safely and which parts merit reuse or redesign. The trace does not settle product, permission, or safety decisions; those remain subject to owner approval.
