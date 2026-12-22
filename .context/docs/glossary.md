---
type: doc
name: glossary
description: Project terminology, domain concepts, and runtime invariants for Zapia Manager
category: glossary
generated: 2026-09-06
status: curated
---
## Glossary & Domain Concepts

This glossary defines the terminology used across `zapia-manager.user.js`, development scripts, tests, and documentation.

## Core Terms

- **Catalogue**: The in-memory list of discovered Zapia conversations maintained by Zapia Manager, including title, thread identity, unread state, and pinned membership.
- **Managed prefix**: One of two configurable leading emoji markers (defaults: `✔` for completed and `🟡` for agents/skills) applied through Zapia's native rename flow. Applying a managed prefix replaces any existing managed prefix rather than stacking them.
- **Pending ID**: A conversation whose title starts with a numeric bracket tag (such as `[12]`) and does not yet have the completed (`✔`) prefix.
- **Sidebar surface**: The integrated DOM panel rendered by Zapia Manager inside the bounds of Zapia's left sidebar chat list, positioned below primary navigation and above the user profile bar.
- **Pinned membership**: Whether a conversation belongs to Zapia's pinned (`Fixados`) section versus the regular (`Conversas`) section.
- **Stale chat**: A conversation still present in local Zapia browser cache that no longer exists on Zapia's backend (typically returning HTTP 404 when opened).
- **Hot replacement**: Injecting an updated `zapia-manager.user.js` into an existing authenticated Zapia tab via `scripts/reload-userscript.mjs` so the previous runtime cleans up its listeners/observers and the new runtime reuses the completed catalogue without reloading the page.

## Acronyms & Abbreviations

| Acronym | Expansion | Context |
| --- | --- | --- |
| CDP | Chrome DevTools Protocol | Local browser automation used by `scripts/reload-userscript.mjs` and `scripts/smoke-zapia.mjs` |
| DOM | Document Object Model | Browser element tree used to mount the integrated sidebar panel and inspect Flutter semantics |
| IDB | IndexedDB | Browser database inspected during stale-cache backup and cleanup |
| SPA | Single-Page Application | Zapia Web's client-side routing model observed via `MutationObserver` |

## Personas / Actors

- **End user**: Installs `zapia-manager.user.js` in Tampermonkey or Violentmonkey via the one-click GitHub raw URL and uses the integrated sidebar to search, filter, organize, and clean up Zapia chats.
- **Contributor**: Clones the repository, runs `node scripts/setup-dev.mjs` and `node scripts/verify.mjs`, and optionally validates live UI changes via local CDP scripts.

## Domain Rules & Invariants

1. Managed prefixes are mutually exclusive: applying one replaces the other rather than duplicating prefixes.
2. Deletion always confirms through Zapia's native confirmation dialog after verifying the active chat header.
3. Diagnostics never include conversation titles, message text, credentials, or query strings.
4. `zapia-manager.user.js` remains zero-dependency and keeps `// @version` synchronized with `SCRIPT_VERSION`.

## Related Resources

- [project-overview.md](./project-overview.md)
- [architecture.md](./architecture.md)
