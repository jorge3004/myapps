# myapps

Monorepo for the shared platform and its applications. The new platform frontend contains an initial sign-in screen without authentication; the JIR3D frontend is an early placeholder without accounts or printer access.

## Structure

- [apps/platform](apps/platform/): shared platform frontend and backend.
- [apps/jir3d](apps/jir3d/): JIR3D frontend and backend.
- [packages](packages/): future shared libraries, when needed.
- [_docs](_docs/README.md): product requirements, technical requirements, and pending work.
- [archive/legacy](archive/legacy/): previous implementation retained for reference.

See the [platform frontend instructions](apps/platform/frontend/README.md) and [JIR3D frontend instructions](apps/jir3d/frontend/README.md) to run and verify them locally.

The archived applications are not part of the new workspace or verified for use. Design and implement new functionality against the agreed product and technical requirements.
