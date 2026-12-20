---
type: doc
name: testing-strategy
description: Validation approach for the Zapia Manager userscript
category: testing
generated: 2026-09-06
status: curated
---

# Testing strategy

## Automated contracts

Enable the tracked pre-commit hook once per clone to run all offline syntax and contract checks automatically on `git commit`:

```sh
git config core.hooksPath .githooks
```

Run offline verification (executed by `.githooks/pre-commit`):

```sh
node --check zapia-manager.user.js
node --check scripts/cdp-client.mjs
node --check scripts/check-version.mjs
node --check scripts/reload-userscript.mjs
node --check scripts/smoke-zapia.mjs
node --check test/cdp-client.test.mjs
node --check test/zapia-manager.test.mjs
node scripts/check-version.mjs
node --test test/zapia-manager.test.mjs test/cdp-client.test.mjs
```

For live authenticated browser validation against an open CDP tab:

```sh
node scripts/smoke-zapia.mjs --target CDP_TARGET_ID --version X.Y.Z
```

The tests cover prefix replacement and idempotence, invalid label rejection, Flutter navigation-label exclusion, leaf chat-row selection, visible selection queueing, text normalization, guarded native deletion, observer self-mutation isolation, complete API catalogue reconciliation from an empty initial list, validated sidebar-divider geometry when native navigation semantics are unavailable, cache recovery that preserves unrelated local storage, catalogue ordering and precedence, pinned bounds, persisted view options and chat title confirmation for deletion.

## Diagnóstico de regressão de interface

Quando o Zapia alterar a árvore Flutter, abra o console da aba e execute:

```js
window.__zapiaManager.reportDiagnostics()
```

O método também retorna o relatório em `window.__zapiaManager.diagnostics()`. Ambos são somente leitura: não abrem conversas, não disparam cliques, não consultam a API e não gravam preferências. O relatório contém versão, rota sem query string, estado do runtime, contagens, presença de semântica Flutter, geometria inteira da sidebar e motivos simbólicos para o painel ficar oculto. Nunca inclui títulos, IDs, mensagens, URL completa, cookies, tokens ou dados de armazenamento.

## Matriz de regressão autenticada

Em cada atualização relevante do Zapia, executar os contratos Node e uma sessão autenticada de leitura:

| Área | Prova não destrutiva |
| --- | --- |
| Inicialização | Nova aba em `/chat`, versão exposta, um estilo e um painel montados. |
| Sidebar | Diagnóstico retorna `semantic-nav` ou fallback válido, limites finitos e painel visível fora de Radar, menus e campos nativos. |
| Catálogo | Lista completa tem entradas, nenhuma linha de navegação ou “Mais ações para …”, filtros mudam e retornam ao estado inicial. |
| Pesquisa e seleção | Abrir e limpar a pesquisa; marcar e desmarcar uma caixa sem abrir conversa. |
| Preferências | Abrir e fechar configurações sem salvar mudanças. |
| Menus e navegação | Abrir um menu nativo e fechá-lo sem ação; abrir uma conversa somente quando a rota puder ser restaurada. |
| Radar | Abrir Radar, conferir ocultação do painel e os atalhos `←`, `→` e `Delete` com o clique nativo interceptado para impedir mudança do cartão. |
| Título da guia | O smoke compara `document.title` ao heading ativo do chat e exige `Título | Zapia`. Em `/chat-info`, um clique físico no heading copia somente o título e mantém a rota. |
| Texto selecionado | Selecionar texto no corpo de `/chat` e usar `Ctrl+C`; a cópia deve conter apenas a seleção, nunca título ou conteúdo da sidebar. |


| Ações mutáveis | Renomear e excluir somente uma conversa descartável criada para o teste. Nunca executar em conversas reais. |

Um smoke não substitui os contratos unitários. Os contratos fixam regras puras e o smoke verifica os seletores, semântica, layout e ciclo real do Tampermonkey.

## Manual browser validation

Use a logged-in Zapia account in a browser with a userscript manager:

1. Install `zapia-manager.user.js` and open `https://app.zapia.com/chat`.
2. Confirm one integrated `Chats` list appears below native navigation and above the profile, with no separate floating panel. Verify catalogue bootstrap even when Zapia exposes no native sidebar semantics: the complete API chain must populate the list without scrolling the canvas.
3. Check numeric and emoji filters against the discovered titles. Use browser text find on a title below the list viewport.
4. Click a visible title, then a title initially outside the native sidebar viewport. Confirm the exact thread route and native header. Check that catalogue refresh uses the API when sidebar semantics are unavailable.
5. Open a row's native menu: both it and the left catalogue must remain visible without overlap. Click another title and confirm the menu closes before navigation.
6. Select a checkbox: only selection and the bulk footer should change, not the current native chat. Open settings and native `Buscar`; verify settings isolation and that the catalogue yields to native search and returns afterward.
7. For rename/delete acceptance, use only a disposable chat created for testing. The script confirms deletion inside Zapia's native dialog; it does not stop for an additional manual confirmation.
8. During development run `node scripts/reload-userscript.mjs --target TARGET_ID`; confirm one sidebar/style remains and no document navigation or repeated catalogue scan occurs.
9. After live validation and a version bump, publish the source and trigger the userscript manager's native update through its raw GitHub URL. Confirm the exact installed version in the dashboard, then load a fresh Zapia page without injection and verify its runtime version and layout.
10. Open an existing chat and verify the browser tab is `Chat title | Zapia`. Reload or switch to another chat and confirm it follows the current native header instead of remaining `Zapia`.


On 2026-09-06, a connected authenticated Chrome session verified prefixing `teste` to `✔ teste`, checkbox selection, the native dialog, and final deletion of that user-created test chat. Since 0.2.11 the script itself confirms the native dialog; automated checks avoid that step on real chats by blocking the final `Renomear`/`Excluir` clicks with a spy.

Version 0.4.0 passed 25 Node tests and an authenticated CDP smoke run: 113 chats, filters (5 numbered, 56 first emoji, 24 second emoji), offscreen text find, native title navigation, menu coexistence/dismissal, selection isolation, settings and native search restoration. Tampermonkey's reopened editor matched the validated source exactly; a fresh Zapia page automatically loaded 0.4.0 with one sidebar and no page errors. No chat was renamed or deleted in this cycle.
Version 0.5.x passed 33 Node tests and authenticated CDP smoke runs covering the four options against real chats (pinned groups from native markers, agents first, hidden completed, unprefixed mode with disabled priorities, persistence across hot replacement). Version 0.5.2 removed the agent deletion lock. Version 0.5.3 added panel minimization (`-`/`+`), gear icon (`⚙`) for settings, and elevated the unprefixed filter to a blank button immediately to the left of `[nº]`, keeping the refresh button (`↻`) pinned to the right.
