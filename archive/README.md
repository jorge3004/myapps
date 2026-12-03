# Archive

[legacy](legacy/) preserves the previous platform backend, JIR3D and catalog implementations, shared packages, workspace configuration, startup scripts, Docker placeholder, and Git helper. They are historical references, not part of the new workspace.

The archived backend also contains the local email-verification prototype and its tests. It was never integrated and must be assessed before use.

Archived configuration and scripts have not been validated after the move. The Git helper stages all changes and pushes automatically; do not use it as an unattended workflow. Previously exposed credentials still require rotation; archiving does not remove them from Git history.
