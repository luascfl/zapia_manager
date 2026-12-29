# Agent Guidelines (`zapia_manager`)

This document provides repository-specific instructions for AI coding agents and contributors working in `luascfl/zapia_manager`.

## Reading Order

Before making changes, read the primary repository context in order:

1. `AGENTS.md` (this file)
2. `README.md` (user install guide, features, and contributor quickstart)
3. `.context/docs/README.md` (technical documentation index)
4. `.context/plans/STATE.md` (historical decisions and validation log)

`GEMINI.md` mirrors these repository-local rules for tools that look up `GEMINI.md` directly.

## Architecture & Guardrails

- **Zero-dependency repository**: Do not add `package.json`, third-party runtime dependencies, or a build step. All scripts and tests must run using Node.js 22+ built-ins only.
- **Single production artifact**: `zapia-manager.user.js` is the self-contained browser userscript for Tampermonkey and Violentmonkey targeting `https://app.zapia.com/chat*` and `https://app.zapia.com/chat-info*`.
- **Version synchronization**: `@version` in the userscript header must always match `const SCRIPT_VERSION = '...'`. Use `node scripts/bump-version.mjs` when releasing a new version and verify with `node scripts/check-version.mjs`.
- **English GitHub-facing content**: Write all repository-facing documentation (`README.md`, `AGENTS.md`, `GEMINI.md`, `.context/docs/*`), scripts, and code comments in clear English.
- **Documentation hygiene**: Never commit personal filesystem paths, private machine configs, credentials, fictional package-manager commands, or unfilled template placeholders. Keep `README.md` clean and free of raw terminal dumps.

## Local Setup & Verification

Configure the tracked pre-commit hook once per clone (idempotent):

```sh
node scripts/setup-dev.mjs
# or non-interactive:
node scripts/setup-dev.mjs --non-interactive
```

Run the full local verification suite (matching `.githooks/pre-commit` and `.github/workflows/ci.yml`), which also syntax-checks `.githooks/pre-commit` and `scripts/**/*.sh` with `bash -n`:

```sh
node scripts/verify.mjs
```

Individual checks:

```sh
node scripts/check-hygiene.mjs
node scripts/check-version.mjs
node --test test/*.test.mjs
```

## Live Browser Development (CDP)

When validating against a local authenticated Chrome/Chromium session started with `--remote-debugging-port`, use:

```sh
# Hot-replace the userscript in place without reloading the Zapia tab
node scripts/reload-userscript.mjs [--endpoint URL] [--target CDP_TARGET_ID] [--migrate]

# Run non-destructive smoke checks on an open /chat tab
node scripts/smoke-zapia.mjs [--endpoint URL] [--target CDP_TARGET_ID] [--version X.Y.Z]
```

- Default CDP endpoint: `http://127.0.0.1:9222`.
- Override with `--endpoint <URL>` or the `ZAPIA_CDP_ENDPOINT` environment variable (`--endpoint` takes precedence).
- Never force-kill a persistent authenticated browser profile or run destructive rename/delete checks against real user conversations; use only disposable test chats.

## AI Context References

- Documentation index: `.context/docs/README.md`
- Architecture notes: `.context/docs/architecture.md`
- Development workflow: `.context/docs/development-workflow.md`
- Testing strategy: `.context/docs/testing-strategy.md`
- Tooling guide: `.context/docs/tooling.md`
