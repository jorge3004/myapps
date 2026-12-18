# Platform frontend

An initial React, TypeScript, and Vite application with a bilingual sign-in screen based on the Stitch design. Sign-in and password recovery are disabled until the corresponding services exist; do not enter credentials.

The theme switch follows device changes by default. Once manually switched, the light or dark choice is saved in this browser for this site and synchronized between its tabs; it does not follow an account, other browsers, or other sites. A control to return to following the device is deferred. If browser storage is unavailable, the current selection works for the open page but may not be remembered.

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

## Private owner-code setup checkpoint

The approved first-administrator entry is web-based, using a privately provisioned one-time code, not a required owner-terminal authorization command. Only the owner-code entry/status portion is implemented. Email/password setup, authenticator enrollment, recovery-code enrollment, administrator completion and sign-in are **not connected**.

Follow the [backend provisioning instructions](../backend/README.md#owner-code-web-entry-isolated-sql-checkpoint), then run:

```sh
npm run administrator-setup:local --workspace @myapps/platform-frontend
```

Open `http://127.0.0.1:4181/administrator-setup`. Enter only the disposable-test owner code copied privately from the backend file, never a password or production code. Do not share that file/code or include it in a URL/screenshot. The page is DEV-gated and excluded from production builds; ordinary development startup does not enable it. EN/ES and both existing themes are supported.

The page confirms authorization only after a separate cookie-authenticated status request succeeds. If the browser rejects the `Secure` cookie on loopback HTTP, it reports a blocked state; there is no insecure-cookie fallback. Production requires HTTPS and verified deployment behavior. An expired/lost cookie or uncertain exchange can require private backend reauthorization; the page cannot issue a new code or reopen completed bootstrap.

Loopback is a development constraint, not protection against other local processes/users. Cookies are not port-isolated; production needs a deliberately configured, protected origin rather than treating separate localhost ports as security boundaries.
