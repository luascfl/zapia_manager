import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectZapiaTab, parseCdpScriptArgs, pollUntil } from './cdp-client.mjs';

const USAGE = 'Usage: node scripts/smoke-zapia.mjs [--endpoint URL] [--target CDP_TARGET_ID] [--version X.Y.Z]';

export const HEADING_ACTION_SUFFIX_PATTERN = /\s*(?:Renomear|Excluir|Fixar|Desafixar|Reportar|Mais ações|Compartilhar|Ouvir|Boa Resposta|Resposta ruim|Editar|Opções|Menu|Share|Delete|Rename|Pin|Unpin|Options|\.\.\.)+$/giu;
export const UNREAD_SUFFIX_PATTERN = /\s+\d+\s+(?:não\s+lidas?|unread(?:\s+messages?)?)$/iu;

export function normalizeHeadingTitle(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(HEADING_ACTION_SUFFIX_PATTERN, '')
    .replace(UNREAD_SUFFIX_PATTERN, '')
    .trim()
    .slice(0, 120);
}

export function parseSmokeArgs(argv = []) {
  return parseCdpScriptArgs(argv, {
    usage: USAGE,
    valueFlags: { '--version': 'expectedVersion' },
  });
}

async function main() {
  const { targetId, expectedVersion, endpoint } = parseSmokeArgs(process.argv.slice(2));

  const { target, evaluate, close } = await connectZapiaTab({
    targetId,
    endpoint,
    matchPathname: (pathname) => pathname === '/chat',
    targetLabel: 'Zapia /chat tab',
  });

  async function inspect() {
    const serialized = await evaluate(`JSON.stringify((() => {
      const manager = window.__zapiaManager;
      if (!manager) return { ready: false, reason: 'runtime-missing' };
      const diagnostics = manager.diagnostics();
      const hasHoverAction = [...document.querySelectorAll('.zapia-manager-chat-title')]
        .some((node) => /^(?:Mais ações(?:\\s+para\\b.*)?|More actions(?:\\s+for\\b.*)?)$/iu.test(node.textContent));
      const heading = [...document.querySelectorAll('h1, h2, h3')].find((node) => {
        const rect = node.getBoundingClientRect();
        return rect.left > 280 && rect.top >= 0 && rect.bottom <= 70
          && rect.width > 0 && rect.height > 0;
      });
      const headingTitle = heading?.textContent?.replace(/\\s+/g, ' ').trim()
        .replace(${HEADING_ACTION_SUFFIX_PATTERN}, '')
        .replace(${UNREAD_SUFFIX_PATTERN}, '')
        .trim()
        .slice(0, 120);
      return {
        ready: true,
        version: manager.version,
        diagnostics,
        hasHoverAction,
        titleSynced: Boolean(headingTitle) && document.title === headingTitle + ' | Zapia',
      };
    })())`, { awaitPromise: false });
    return JSON.parse(serialized);
  }

  try {
    const snapshot = await pollUntil(inspect, {
      isReady: (candidate) => Boolean(
        candidate?.ready
        && candidate.diagnostics.status.chats > 0
        && candidate.diagnostics.catalogue.complete
        && !candidate.diagnostics.status.scanning,
      ),
    });

    if (!snapshot?.ready) throw new Error('Zapia Manager did not start.');
    if (expectedVersion && snapshot.version !== expectedVersion) {
      throw new Error(`Expected Zapia Manager ${expectedVersion}, found ${snapshot.version}.`);
    }
    if (snapshot.diagnostics.status.disposed) throw new Error('Zapia Manager runtime is disposed.');
    if (!snapshot.diagnostics.sidebar.panel || !snapshot.diagnostics.sidebar.styles) {
      throw new Error('Zapia Manager surface is not mounted.');
    }
    if (snapshot.diagnostics.sidebar.hidden) {
      throw new Error(`Zapia Manager sidebar is hidden: ${snapshot.diagnostics.sidebar.hideReasons.join(', ') || 'unknown'}.`);
    }
    if (!snapshot.diagnostics.sidebar.navigation || !snapshot.diagnostics.sidebar.bounds) {
      throw new Error(`Zapia sidebar contract unavailable: ${snapshot.diagnostics.sidebar.source}.`);
    }
    if (snapshot.hasHoverAction) throw new Error('Zapia hover actions were catalogued as chats.');
    if (!snapshot.titleSynced) throw new Error('Browser tab title does not match the visible active chat heading.');

    console.log(JSON.stringify({
      target: target.id,
      version: snapshot.version,
      chats: snapshot.diagnostics.status.chats,
      sidebar: snapshot.diagnostics.sidebar,
    }, null, 2));
  } finally {
    close();
  }
}

const isDirectRun = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  await main();
}
