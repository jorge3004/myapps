# Platform frontend

An initial React, TypeScript, and Vite application with a bilingual sign-in screen based on the Stitch design. Sign-in and password recovery are disabled until the corresponding services exist; do not enter credentials.

Use Node.js 20.19 or later in the 20.x series, or 22.12 or later.

From the repository root, install the workspace dependencies and start the development server:

```sh
npm install
npm run dev --workspace @myapps/platform-frontend
```

Verify the frontend with:

```sh
npm run build --workspace @myapps/platform-frontend
npm run lint --workspace @myapps/platform-frontend
npm run test --workspace @myapps/platform-frontend
```
