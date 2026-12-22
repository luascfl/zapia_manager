---
type: doc
name: security
description: Security boundaries, privacy guarantees, and safe development practices for Zapia Manager
category: security
generated: 2026-09-06
status: curated
---
## Security & Privacy Notes

Zapia Manager runs inside the browser on `https://app.zapia.com/chat*` and `https://app.zapia.com/chat-info*` with `@grant none` and `@sandbox DOM`.

### Core Security Principles

- **Least privilege**: The userscript requests no privileged userscript manager APIs (`@grant none`), makes no third-party network calls, and never exfiltrates conversation data.
- **Native confirmation guards**: Destructive actions (chat deletion and renaming) operate through Zapia's own visible dialogs and verify the active chat header before proceeding.
- **Privacy-safe diagnostics**: `window.__zapiaManager.diagnostics()` and `reportDiagnostics()` expose only version, pathname without query string, aggregate counts, symbolic reasons, and integer geometry — never chat titles, IDs, message bodies, tokens, or cookies.

## Authentication & Session Boundaries

- **Session ownership**: Authentication is handled exclusively by Zapia Web (`https://app.zapia.com`). Zapia Manager never reads, stores, or transmits credentials or OAuth tokens.
- **Browser storage**: User preferences are stored locally in `localStorage` under `zapia_manager_preferences_v1`. Optional stale-cache backups remain local to the browser profile.
- **Development CDP scripts**: `scripts/reload-userscript.mjs` and `scripts/smoke-zapia.mjs` connect only to a developer-controlled local Chrome DevTools Protocol endpoint (default `http://127.0.0.1:9222`, configurable via `ZAPIA_CDP_ENDPOINT` or `--endpoint`) and strictly match `https://app.zapia.com` page targets.

## Repository Hygiene & Secrets

- Never commit personal paths, local machine configurations, `.env` files, or API tokens.
- Automated checks in `scripts/check-hygiene.mjs` run in `.githooks/pre-commit` and `.github/workflows/ci.yml` to block personal path leaks and unfilled scaffold templates before merge.
- No third-party runtime dependencies exist in this repository, eliminating transitive supply-chain risk from external packages.

## Reporting Security Issues

- Report potential security or privacy issues privately to the repository maintainer via GitHub Security Advisories or by contacting the maintainer of `luascfl/zapia_manager` before public disclosure.

## Related Resources

- [architecture.md](./architecture.md)
- [data-flow.md](./data-flow.md)
