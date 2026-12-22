# Agent instructions

Shortcut Patcher is a Decky Loader plugin. The React/TypeScript frontend lives in `src/`. The Python entry point `main.py` starts and stops the Go backend in `backend/src/`.

## Skills

- Use [frontend-specs](.agents/skills/frontend-specs/SKILL.md) for changes under `src/`. It covers React and TypeScript conventions, Decky patch cleanup, styling, and frontend validation.
- Use [backend-specs](.agents/skills/backend-specs/SKILL.md) for Go changes under `backend/src/`. When editing `main.py`, use async Decky APIs and keep process cleanup in `_unload` and `_uninstall`.

## Repository workflow

- Before changing behavior, check `openspec/specs/` and `openspec/changes/` for relevant artifacts. Keep active specs and tasks aligned with the implementation.
- Use `apply_patch` for targeted edits. Avoid scripts or shell redirection for editing project files unless necessary.
- Run commands from the repository root. Use `task package` to build the Decky ZIP. Run the validation relevant to your changes and report any check you could not run.
- Treat `dist/` and `node_modules/` as generated. Add dependencies only when required and compatible with Decky. Keep secrets and machine-specific paths out of source.

