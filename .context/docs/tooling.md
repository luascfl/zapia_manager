---
type: doc
name: tooling
description: Scripts, git hooks, CDP helpers, and developer workflow commands for Zapia Manager
category: tooling
generated: 2026-09-06
status: curated
---
## Tooling & Productivity Guide

Zapia Manager is a strictly zero-dependency repository. There is no `package.json`, no third-party package install, and no build or bundling step.

## Required Tooling

- **Node.js 22+**: Required for the built-in test runner (`node --test`), native global `WebSocket` used by CDP helpers, and `node --check` syntax validation.
- **Git**: Used for version control and repository-local hooks via `.githooks/`.
- **Optional (live browser checks)**: Chrome or Chromium started with `--remote-debugging-port=9222` (or a custom port).

## Local Setup & Pre-commit Hooks

Run the idempotent setup script once per clone to verify Node.js 22+, set `git config core.hooksPath .githooks`, and optionally configure a custom CDP endpoint:

```sh
node scripts/setup-dev.mjs
# Non-interactive mode for scripted environments:
node scripts/setup-dev.mjs --non-interactive
```

When enabled, `.githooks/pre-commit` automatically runs `node scripts/verify.mjs` (which includes `scripts/check-hygiene.mjs`) before every commit.

## Repository Scripts

| Script | Purpose |
| --- | --- |
| `node scripts/setup-dev.mjs` | Idempotent developer setup (Node.js version check, `.githooks` activation, optional CDP endpoint config and connectivity probe). |
| `node scripts/verify.mjs` | Full CI-equivalent verification: `bash -n .githooks/pre-commit`, `node --check` across the userscript/scripts/tests, `check-version.mjs`, `check-hygiene.mjs`, and `node --test test/*.test.mjs`. |
| `node scripts/check-version.mjs` | Verifies that `// @version` in `zapia-manager.user.js` matches `const SCRIPT_VERSION`. |
| `node scripts/check-hygiene.mjs` | Fails fast if tracked files contain personal filesystem paths, private tool references, fictional package-manager commands, or unfilled doc templates. |
| `node scripts/bump-version.mjs` | Increments the patch version in both `// @version` and `SCRIPT_VERSION`. |
| `node scripts/reload-userscript.mjs` | Hot-replaces `zapia-manager.user.js` in an open authenticated Zapia CDP tab without reloading the page. Supports `--endpoint URL`, `--target ID`, and `--migrate`. |
| `node scripts/smoke-zapia.mjs` | Runs non-destructive runtime and layout assertions against an open authenticated `/chat` tab. Supports `--endpoint URL`, `--target ID`, and `--version X.Y.Z`. |

## CDP Endpoint Configuration

Both `scripts/reload-userscript.mjs` and `scripts/smoke-zapia.mjs` default to `http://127.0.0.1:9222`. Override the endpoint in either of two ways (`--endpoint` takes precedence):

```sh
# Per-command flag
node scripts/smoke-zapia.mjs --endpoint http://127.0.0.1:9333

# Environment variable (or via Node 22 --env-file=.env)
ZAPIA_CDP_ENDPOINT=http://127.0.0.1:9333 node scripts/reload-userscript.mjs
```

## Related Resources

- [development-workflow.md](./development-workflow.md)
- [testing-strategy.md](./testing-strategy.md)
