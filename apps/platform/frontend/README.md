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

The approved first-administrator entry is web-based, using a privately provisioned one-time code, not a required owner-terminal authorization command. Owner entry/status, verification, restart, fictional password/TOTP, recovery acknowledgment and explicit permanent completion are implemented for the designated synthetic account. Completion does not sign in; sign-in remains **not connected**.

**Test values and steps:** keep the [manual test card](../backend/README.md#manual-test-card-fictional-values-only) handy. It lists the allowed fictional names/password and where to find the separate private owner/inbox codes; private code values are never committed.

Follow the [backend provisioning instructions](../backend/README.md#owner-code-web-entry-isolated-sql-checkpoint), then run:

```sh
npm run administrator-setup:local --workspace @myapps/platform-frontend
```

Open `http://127.0.0.1:4181/administrator-setup`. Enter only the disposable-test owner code copied privately from the backend file, never a password or production code. Do not share that file/code or include it in a URL/screenshot. The page is DEV-gated and excluded from production builds; ordinary development startup does not enable it. EN/ES and both existing themes are supported.

The page confirms authorization only after a separate cookie-authenticated status request succeeds. If the browser rejects the `Secure` cookie on loopback HTTP, it reports a blocked state; there is no insecure-cookie fallback. Production requires HTTPS and verified deployment behavior. An expired/lost cookie or uncertain exchange can require private backend reauthorization; the page cannot issue a new code or reopen completed bootstrap.

After authorization, request verification for the designated email. Requests are neutral and have a server-enforced 60-second wait. The separate, collapsed developer inbox requires `SETUP_ADMIN_INBOX_CODE` from the private backend `.env.setup-owner-inbox` file; it never sends real email. See the [persistent verification checkpoint](../backend/README.md#persistent-owner-email-verification-isolated-sql-checkpoint). Do not use the owner code as the inbox key or share screenshots of either code or link.

Opening a simulated fragment link only displays confirmation and removes the fragment from the visible URL. Explicit confirmation verifies the persisted address and creates a separate 15-minute initial-password-only permission, not sign-in. A matching page-memory marker and returned Secure HttpOnly cookie must pass an independent readiness check before showing the address and Continue; Continue checks again. Links last 24 hours, while owner authority still ends at its original 30-minute deadline.

Continue opens the fictional profile/password form. The server rejects values outside the documented fixtures, prepares Argon2id outside SQL, then atomically rechecks both cookies, marker, account/address and deadlines before saving. A cookie replaced by another tab cannot authorize a stale form. The password input is cleared on submission and nothing is saved in browser storage. Known blocked/check-unavailable failures allow a manual retry while permission remains valid; unknown outcomes do not automatically repeat submission. Success clears the password cookie and reads authorized server status for the next missing step (normally test authenticator enrollment), never assuming a browser-selected stage or sign-in.

Authenticator setup starts/resumes only after an explicit button press. Use the locally generated private QR or expandable manual key with a standard authenticator app; never share them or use this test entry for a real account. The same pending QR may resume for up to ten minutes under original owner authority without extending its deadline. Expiry/private reauthorization requires explicit matching-ID replacement and rescanning. The page removes expired/confirmed QR material and clears submitted codes. Verification or unknown outcomes trigger an authorized status check, never automatic confirmation replay. Verified setup never displays the secret again. See the [protected enrollment and private-key instructions](../backend/README.md#protected-test-authenticator-enrollment).

The recovery screen reads only protected generation/saved metadata on opening. Explicitly generate **one** private test recovery code, save it in a trusted password manager or secure offline location, then use its single saved-code checkbox and explicit acknowledgment. Only a verifier is stored in SQL; no code goes into browser storage, URLs, logs or acknowledgment requests. Reload/lost response cannot redisplay the code: explicitly replace it using the current generation, invalidating the old one. Stale tabs cannot replace/acknowledge newer generations. Unknown responses read current status without automatic replay. Success clears the displayed code and refreshes authenticated server progress, normally final checks. See the [show-once delivery instructions](../backend/README.md#one-show-once-test-recovery-code-and-acknowledgment).

At final checks, opening/status reads do not complete setup. **Complete initial administrator setup** explicitly submits an empty protected POST. Only confirmed `204` shows permanent completion and fresh-sign-in guidance, hides enrollment controls and clears both setup cookies; the persisted transaction grants initial platform administration and closes bootstrap without creating a session, application/printer access or consuming recovery. Sign-in remains disabled.

`409` follows the current missing step; `429` requires waiting at least one minute before a manual retry. Lost/unknown completion results read current authenticated status without automatically repeating the action. A valid final step permits only manual retry. If authority is unavailable, the current page blocks completion and old-code entry and requests private verification before reauthorization. There is no public receipt: reload loses the page-memory success display, and generic `403` does not prove completion. Old codes, restarts or administrator loss cannot reopen bootstrap. See the [completion boundary](../backend/README.md#permanent-final-completion-isolated-test-only).

Reload loses the page marker. **Restart unfinished setup** requests a simulated setup email with a neutral response and no owner cookie requirement. Opening it does nothing until explicit confirmation; confirmation consumes only that link and creates fresh limited permission without invalidating other live links/permissions. Saving still requires current owner authorization in this browser profile; authorize in another tab if necessary. Recovery cannot renew its 30-minute deadline or replace an established password. Successful password setup invalidates all remaining verification/setup links and permissions. Independent registration remains its separate in-memory simulation.

Loopback is a development constraint, not protection against other local processes/users. Cookies are not port-isolated; production needs a deliberately configured, protected origin rather than treating separate localhost ports as security boundaries.
