# Platform backend: local identity model

This is a local-only, in-memory model for testing session and application-access rules. It is not a server and has no authentication API, real users, passwords, email delivery, MFA verification, cookies, or database. Session creation accepts a simulated authentication level; it must never be treated as proof of authentication or used with real users.

The model is not a production storage adapter or an authorization interface. In particular, its fixture methods and account-wide revocation have no actor authorization or audit. Real bootstrap, authentication, session transport, transactions, error handling, and integration are still to be designed and verified.

From the repository root:

```sh
npm install
npm run build --workspace @myapps/platform-backend
npm run test --workspace @myapps/platform-backend
```

In-memory tests cannot verify MySQL concurrency, persistence, browser behavior, or live printer access.
