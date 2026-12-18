# JIR3D frontend foundation

This is a bilingual application foundation, not the completed JIR3D application or demo. It does not connect to real accounts or printers. An explicitly enabled local test mode connects it to the [simulated access API](../backend/README.md#local-browser-simulation) and provides a fictional portal sign-in, application grants, a scoped JIR3D manager and invitation scenario, a header app switcher, an app selector, a second-app placeholder, a dashboard, and local model search. These are fictional or static examples, not real sign-in, production authorization, printing, or Thingiverse search. The manager scenario is limited to fixed fixtures; see the linked instructions for its unimplemented safety and authorization requirements.

In the signed-in local walkthrough, the sticky header has a sliding menu containing navigation, available applications, language, theme, and sign out. Platform access management is available to the fictional administrator; JIR3D access management appears only for its fictional manager. JIR3D's header search is visible on desktop and mobile and filters the same local examples as its search page. The simulation notice scrolls away.

The theme follows device changes until manually switched to light or dark. A manual choice is stored in this browser for this site and synchronized across its tabs; it does not yet follow an account, other browsers, or other sites. Returning to the device setting is deferred. If storage is unavailable, the current choice may not be remembered.

Use Node.js 20.19 or later in the 20.x series, or 22.12 or later. From the repository root:

```sh
npm install
npm run dev --workspace @myapps/jir3d-frontend
```

Verify with:

```sh
npm run test --workspace @myapps/jir3d-frontend
npm run lint --workspace @myapps/jir3d-frontend
npm run build --workspace @myapps/jir3d-frontend
npm run test:production --workspace @myapps/jir3d-frontend
```

The production check builds with the local flag set and confirms that the walkthrough, tester controls, and local test endpoint are excluded.
