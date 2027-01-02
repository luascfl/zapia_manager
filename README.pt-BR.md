# Zapia Manager

[![CI](https://img.shields.io/github/actions/workflow/status/luascfl/zapia_manager/ci.yml?branch=main&label=CI)](https://github.com/luascfl/zapia_manager/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[English](./README.md) | **Português (Brasil)**

Um userscript de navegador sem dependências para **Tampermonkey** e **Violentmonkey** que aprimora o [Zapia Chat](https://app.zapia.com/chat) (`https://app.zapia.com/chat`) com um catálogo pesquisável de conversas, filtros, seleção em lote, ações nativas de renomear/excluir e atalhos de teclado configuráveis.

## Instalação em um clique

1. Instale um gerenciador de userscripts no seu navegador:
   - [Tampermonkey](https://www.tampermonkey.net/) (Chrome, Chromium, Edge, Firefox, LibreWolf, Safari)
   - [Violentmonkey](https://violentmonkey.github.io/) (Chrome, Chromium, Edge, Firefox, LibreWolf)
2. Clique no link direto de instalação abaixo e confirme no seu gerenciador de userscripts:

   **[Instalar Zapia Manager (`zapia-manager.user.js`)](https://github.com/luascfl/zapia_manager/releases/latest/download/zapia-manager.user.js)**

3. Abra [https://app.zapia.com/chat](https://app.zapia.com/chat) e faça login. O painel integrado **Conversas** aparece dentro da barra lateral esquerda do Zapia, abaixo da navegação nativa e acima dos controles do seu perfil.

As atualizações são entregues automaticamente via `@updateURL` e `@downloadURL` apontando para o [GitHub Release](https://github.com/luascfl/zapia_manager/releases/latest) atestado mais recente neste repositório.

### Verificando lançamentos

Cada versão publicada (`vX.Y.Z`) também possui um [GitHub Release](https://github.com/luascfl/zapia_manager/releases) imutável contendo `zapia-manager.user.js`, um arquivo de resumo `SHA256SUMS` e atestações assinadas de proveniência de build SLSA.

Após baixar `zapia-manager.user.js` e `SHA256SUMS` de um lançamento, verifique a integridade e a origem do build:

```sh
# Verificar o checksum SHA-256
sha256sum -c SHA256SUMS

# Verificar as atestações de proveniência de build do GitHub Actions (requer a CLI do GitHub `gh`)
gh attestation verify zapia-manager.user.js --repo luascfl/zapia_manager
gh attestation verify SHA256SUMS --repo luascfl/zapia_manager
```

## Recursos

- **Catálogo pesquisável integrado de conversas**: Exibe os títulos completos das conversas dentro da área nativa da barra lateral, mantendo intactos o logotipo do Zapia, a navegação principal e os controles de perfil.
- **Filtros rápidos e busca em tempo real**:
  - Busca inline insensível a acentos e maiúsculas/minúsculas (`🔍`, que se transforma em `×` para limpar).
  - Chips de filtro rápido para conversas sem prefixo, IDs numéricos (`[nº]`), prefixos de emoji gerenciados (`✔`, `🟡`) e conversas não lidas.
  - Opções persistentes de **Filtros e prioridades**: priorizar agentes (`🟡`), priorizar IDs numéricos pendentes, ocultar conversas concluídas (`✔`) e pausar animações.
- **Seleção em lote e ações nativas**:
  - Selecione várias conversas por meio de caixas de seleção sem trocar a conversa ativa.
  - Aplique ou troque prefixos gerenciados (`✔`, `🟡`) e exclua conversas usando os próprios diálogos visíveis de renomeação e confirmação de exclusão do Zapia.
  - Copie o contexto ou os títulos das conversas (incluindo clique para copiar nos cabeçalhos de `/chat-info`).
- **Minimização e recuperação segura**:
  - Recolha o painel (`-` / `+`) para interagir diretamente com a rolagem da barra lateral nativa sem perder o estado da varredura ou as seleções.
  - Títulos dinâmicos automáticos na aba do navegador (`Título da conversa | Zapia`), limpeza de cache obsoleto com backup/restauração e recuperação de conversas ocultas nas configurações.
- **Interface bilíngue**: Suporta inglês (`en`) e português do Brasil (`pt-BR`), com detecção automática do idioma do navegador (`auto`).

## Configuração

Clique no ícone de engrenagem (`⚙`) no cabeçalho do painel do Zapia Manager para configurar:

- **Idioma**: `en` (padrão), `auto` (detecção pelo idioma do navegador) ou `pt-BR` (português do Brasil).
- **Prefixos gerenciados**: Personalize os dois emojis de status (padrões: `✔` e `🟡`).
- **Atalhos de teclado**:
  - Aplicar primeiro prefixo (`✔`): `Alt+C`
  - Aplicar segundo prefixo (`🟡`): `Alt+Y`
  - Excluir conversa ativa: `Alt+X`
- **Notificações**: Ative ou desative o ocultamento automático de avisos informativos.
- **Opções de cópia**: Inclua ou exclua metadados de atividade ao copiar o contexto de uma conversa.
- **Conversas ocultas e backup de cache obsoleto**: Restaure conversas ocultas ou gerencie backups locais do cache.

As preferências são armazenadas localmente no navegador em `zapia_manager_preferences_v1`.

## Contribuição e desenvolvimento local

Este repositório é estritamente **zero-dependency** — não há `package.json`, nenhuma dependência externa de runtime e nenhuma etapa de build.

### Pré-requisitos

- **Node.js 22+** (usa `node:test` nativo e `WebSocket` global)
- **Git**
- Opcional para testes ao vivo no navegador: Chrome/Chromium iniciado com `--remote-debugging-port`

### Início rápido

Execute o script idempotente de configuração uma vez por clone para validar sua versão do Node.js, habilitar o hook de pre-commit rastreado em `.githooks` e, opcionalmente, configurar um endpoint CDP personalizado:

```sh
node scripts/setup-dev.mjs
```

Para ambientes não interativos (CI ou scripts):

```sh
node scripts/setup-dev.mjs --non-interactive
```

### Comandos de verificação

```sh
# Suíte completa de verificação (sintaxe bash, sintaxe JS, sincronização de versão, higiene, paridade de README e testes unitários)
node scripts/verify.mjs

# Verificações individuais
node scripts/check-version.mjs
node scripts/check-hygiene.mjs
node scripts/check-readme-parity.mjs
node --test test/*.test.mjs

# Incrementar versão patch tanto no cabeçalho @version quanto em SCRIPT_VERSION
node scripts/bump-version.mjs
```

### Recarregamento ao vivo e testes de fumaça no navegador (CDP)

Ambos os scripts CDP usam `http://127.0.0.1:9222` por padrão e permitem sobrescrever o endpoint pela variável de ambiente `ZAPIA_CDP_ENDPOINT` ou pela flag de CLI `--endpoint` (`--endpoint` tem precedência):

```sh
# Substituir o userscript a quente em uma aba autenticada aberta do Zapia sem recarregar a página
node scripts/reload-userscript.mjs
node scripts/reload-userscript.mjs --endpoint http://127.0.0.1:9333 --target CDP_TARGET_ID

# Executar testes de fumaça não destrutivos em uma aba autenticada aberta de /chat
node scripts/smoke-zapia.mjs
node scripts/smoke-zapia.mjs --endpoint http://127.0.0.1:9333 --version 0.5.86

# Ou sobrescrever via variável de ambiente (ou Node 22 --env-file=.env)
ZAPIA_CDP_ENDPOINT=http://127.0.0.1:9333 node scripts/smoke-zapia.mjs
```

## Contexto do Stitch Loop

Exige Node.js 20+ e o CLI `@google/stitch` instalado globalmente. Habilite o Loop com `stitch enable loop`; configure o workspace do projeto com `stitch config set workspace <workspace-id>`. O binding local `.stitch.json` é ignorado pelo Git.

O uploader aceita um payload JSON na entrada padrão e valida primeiro com o modo dry-run do Stitch; nada é enviado sem `--send`.

```bash
cat <<'JSON' | scripts/stitch-context.sh create
{"dataSource":"zapia_manager","description":"Factual description of the selected records","data":{"records":[]}}
JSON
```

Para enviar após revisar a prévia, adicione `--send` após `create`. Para atualizar um contexto existente, use `scripts/stitch-context.sh edit <context-id> [--send]`. Não envie transcripts de chat, identificadores de contato, tokens de autenticação ou dados pessoais sem seleção e revisão de privacidade.

## Licença

Este projeto é licenciado sob a [Licença MIT](./LICENSE).
