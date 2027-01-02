# Zapia Manager

[![CI](https://img.shields.io/github/actions/workflow/status/luascfl/zapia_manager/ci.yml?branch=main&label=CI)](https://github.com/luascfl/zapia_manager/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

**English** | [Português (Brasil)](./README.pt-BR.md)

A zero-dependency browser userscript for **Tampermonkey** and **Violentmonkey** that enhances [Zapia Chat](https://app.zapia.com/chat) (`https://app.zapia.com/chat`) with a searchable chat catalogue, filters, bulk selection, native rename/delete actions, and configurable keyboard shortcuts.

## One-Click Install

1. Install a userscript manager in your browser:
   - [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Chromium, Edge, Firefox, LibreWolf, Safari)
   - [Violentmonkey](https://violentmonkey.github.io/) (Chrome, Chromium, Edge, Firefox, LibreWolf)
2. Click the direct install link below and confirm the prompt in your userscript manager:

   **[Install Zapia Manager (`zapia-manager.user.js`)](https://github.com/luascfl/zapia_manager/releases/latest/download/zapia-manager.user.js)**

3. Open [https://app.zapia.com/chat](https://app.zapia.com/chat) and sign in. The integrated **Chats** panel appears inside Zapia's left sidebar below native navigation and above your profile controls.

Updates are delivered automatically via `@updateURL` and `@downloadURL` pointing to the latest attested [GitHub Release](https://github.com/luascfl/zapia_manager/releases/latest) in this repository.

### Verifying Releases

Each published version (`vX.Y.Z`) also has an immutable [GitHub Release](https://github.com/luascfl/zapia_manager/releases) containing `zapia-manager.user.js`, a `SHA256SUMS` digest file, and signed SLSA build provenance attestations.

After downloading `zapia-manager.user.js` and `SHA256SUMS` from a release, verify integrity and build origin:

```sh
# Verify the SHA-256 checksum
sha256sum -c SHA256SUMS

# Verify GitHub Actions build provenance attestations (requires GitHub CLI `gh`)
gh attestation verify zapia-manager.user.js --repo luascfl/zapia_manager
gh attestation verify SHA256SUMS --repo luascfl/zapia_manager
```

## Features

- **Integrated searchable chat catalogue**: Renders complete chat titles inside the native sidebar area while keeping Zapia's logo, primary navigation, and profile controls intact.
- **Fast filtering and real-time search**:
  - Inline accent- and case-insensitive search (`🔍`, transforms into `×` to clear).
  - Quick filter chips for unprefixed chats, numeric IDs (`[nº]`), managed emoji prefixes (`✔`, `🟡`), and unread chats.
  - Persistent **Filters and priorities** options: prioritize agents (`🟡`), prioritize pending numeric IDs, hide completed chats (`✔`), and pause animations.
- **Bulk selection and native actions**:
  - Select multiple chats via checkboxes without switching the active conversation.
  - Apply or swap managed prefixes (`✔`, `🟡`) and delete chats through Zapia's own visible rename and delete confirmation dialogs.
  - Copy chat context or titles (including click-to-copy on `/chat-info` headings).
- **Minimize and recover gracefully**:
  - Collapse the panel (`-` / `+`) to interact directly with native sidebar scrolling without losing scan state or selections.
  - Automatic dynamic browser tab titles (`Chat title | Zapia`), stale cache cleanup with backup/restore, and hidden-chat recovery in settings.
- **Bilingual interface**: Supports English (`en`) and Brazilian Portuguese (`pt-BR`), with automatic browser locale detection (`auto`).

## Configuration

Click the gear icon (`⚙`) in the Zapia Manager panel header to configure:

- **Language**: `en` (default), `auto` (browser locale detection), or `pt-BR` (Brazilian Portuguese).
- **Managed prefixes**: Customize the two status emojis (defaults: `✔` and `🟡`).
- **Keyboard shortcuts**:
  - Apply first prefix (`✔`): `Alt+C`
  - Apply second prefix (`🟡`): `Alt+Y`
  - Delete active chat: `Alt+X`
- **Notifications**: Toggle auto-hiding informational notices.
- **Copy options**: Include or exclude activity metadata when copying chat context.
- **Hidden chats & stale cache backup**: Restore hidden chats or manage local cache backups.

Preferences are stored locally in the browser under `zapia_manager_preferences_v1`.

## Contributing & Local Development

This repository is strictly **zero-dependency** — there is no `package.json`, no third-party runtime dependency, and no build step.

### Prerequisites

- **Node.js 22+** (uses built-in `node:test` and global `WebSocket`)
- **Git**
- Optional for live browser testing: Chrome/Chromium launched with `--remote-debugging-port`

### Quickstart

Run the idempotent setup script once per clone to validate your Node.js version, enable the tracked `.githooks` pre-commit hook, and optionally configure a custom CDP endpoint:

```sh
node scripts/setup-dev.mjs
```

For non-interactive environments (CI or scripts):

```sh
node scripts/setup-dev.mjs --non-interactive
```

### Verification Commands

```sh
# Full verification suite (bash syntax, JS syntax, version sync, hygiene, README parity, and unit tests)
node scripts/verify.mjs

# Individual checks
node scripts/check-version.mjs
node scripts/check-hygiene.mjs
node scripts/check-readme-parity.mjs
node --test test/*.test.mjs

# Bump patch version in both @version header and SCRIPT_VERSION
node scripts/bump-version.mjs
```

### Live Browser Reload & Smoke Testing (CDP)

Both CDP scripts default to `http://127.0.0.1:9222` and support overriding the endpoint via the `ZAPIA_CDP_ENDPOINT` environment variable or the `--endpoint` CLI flag (`--endpoint` takes precedence):

```sh
# Hot-replace the userscript in an open authenticated Zapia tab without reloading the page
node scripts/reload-userscript.mjs
node scripts/reload-userscript.mjs --endpoint http://127.0.0.1:9333 --target CDP_TARGET_ID

# Run non-destructive smoke checks against an open authenticated /chat tab
node scripts/smoke-zapia.mjs
node scripts/smoke-zapia.mjs --endpoint http://127.0.0.1:9333 --version 0.5.86

# Or override via environment variable (or Node 22 --env-file=.env)
ZAPIA_CDP_ENDPOINT=http://127.0.0.1:9333 node scripts/smoke-zapia.mjs
```

## Stitch Loop Context

Requires Node.js 20+ and the `@google/stitch` CLI to be installed globally. Enable Loop with `stitch enable loop`; configure the project workspace with `stitch config set workspace <workspace-id>`. The local `.stitch.json` binding is ignored by Git.

The uploader accepts a JSON payload on standard input, validates it with Stitch's dry-run mode first, and sends nothing unless `--send` is specified.

```bash
cat <<'JSON' | scripts/stitch-context.sh create
{"dataSource":"zapia_manager","description":"Factual description of the selected records","data":{"records":[]}}
JSON
```

To send after reviewing the preview, add `--send` after `create`. To refresh an existing context, use `scripts/stitch-context.sh edit <context-id> [--send]`. Do not send chat transcripts, contact identifiers, auth tokens, or personal data without explicit selection and privacy review.

## License

This project is licensed under the [MIT License](./LICENSE).
