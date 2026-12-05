# JIR3D frontend foundation

This is a bilingual placeholder, not the JIR3D application or demo. It does not connect to accounts, printers, or a backend.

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
```
