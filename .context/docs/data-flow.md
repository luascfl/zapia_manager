---
type: doc
name: data-flow
description: How chat catalogue data, preferences, and native actions move through Zapia Manager
category: data-flow
generated: 2026-09-06
status: curated
---
## Data Flow & Integrations

Zapia Manager operates entirely inside the Zapia Web browser tab (`https://app.zapia.com/chat*` and `/chat-info*`) with no external backend or third-party service.

## Component Boundaries

- **Userscript runtime (`zapia-manager.user.js`)**: Observes Zapia's Flutter semantic DOM and same-origin thread responses, builds an in-memory chat catalogue, renders the integrated sidebar panel, and delegates rename/delete actions to Zapia's native UI controls.
- **Browser storage (`localStorage` / `sessionStorage` / IndexedDB)**: Stores user preferences (`zapia_manager_preferences_v1`), hidden chat IDs, stale-cache backups, and one-time legacy dev-migration snapshots.
- **Local dev tooling (`scripts/cdp-client.mjs`, `scripts/reload-userscript.mjs`, `scripts/smoke-zapia.mjs`)**: Connects over local Chrome DevTools Protocol (CDP) to inject updated source or inspect read-only runtime diagnostics during development.

## High-Level Runtime Flow

```mermaid
flowchart LR
    A[Zapia Flutter DOM & Same-Origin Thread Pages] --> B[In-Memory Chat Catalogue]
    P[localStorage Preferences] --> C[Filters, Priorities & Search]
    B --> C
    C --> D[Integrated Sidebar Panel DOM]
    D --> E[Native Zapia Navigation, Rename & Delete Dialogs]
```

1. **Discovery**: On boot or manual refresh, Zapia Manager reconciles chat entries from same-origin thread pages and/or native sidebar semantic nodes, deriving pinned state and normalizing unread counters.
2. **Filtering & Ordering**: Active search queries, chip filters (unprefixed, numeric `[nº]`, emoji prefixes, unread), and persisted view rules (prioritize agents, prioritize pending IDs, hide completed) compute the visible list without mutating the underlying catalogue.
3. **Rendering**: Pooled DOM rows render inside the native sidebar bounds above the profile bar, preserving scroll position and selection state across background syncs and hot reloads.
4. **Native Actions**: Clicking a row navigates to the exact thread route; prefixing and deletion drive Zapia's visible native rename/delete dialogs with header identity confirmation.

## External Integrations

| Integration | Purpose | Scope / Auth |
| --- | --- | --- |
| Zapia Web (`https://app.zapia.com`) | Host single-page application enhanced by the userscript | Existing authenticated browser session (`@grant none`) |
| GitHub Releases (`github.com/luascfl/zapia_manager/releases/latest/download/zapia-manager.user.js`) | Self-update source for Tampermonkey / Violentmonkey | Public read-only HTTPS (`@updateURL` / `@downloadURL`) |
| Local Chrome DevTools Protocol (dev only) | Hot reload and smoke diagnostics during development | Local loopback endpoint (`http://127.0.0.1:9222` or `ZAPIA_CDP_ENDPOINT`) |

## Observability & Failure Modes

- **Read-only diagnostics**: `window.__zapiaManager.diagnostics()` reports runtime state, catalogue completeness, sidebar bounds, and symbolic hide reasons (such as Radar view, overlapping native menu, or unavailable sidebar geometry).
- **Unavailable chat recovery**: If a chat returns 404 or fails to open, Zapia Manager reverts selection state, offers native deletion or local hiding, and logs a structured privacy-safe report to `console.error` (`[Zapia Manager]`).
- **Storage resilience**: `localStorage` writes handle `QuotaExceededError` gracefully without throwing or corrupting in-memory preferences.

## Related Resources

- [architecture.md](./architecture.md)
- [security.md](./security.md)
