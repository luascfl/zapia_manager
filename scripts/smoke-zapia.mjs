import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectZapiaTab } from './cdp-client.mjs';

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
  let targetId = null;
  let expectedVersion = null;
  let endpoint = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--target') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new Error(USAGE);
      targetId = value;
      i += 1;
      continue;
    }
    if (arg.startsWith('--target=')) {
      const value = arg.slice('--target='.length);
      if (!value) throw new Error(USAGE);
      targetId = value;
      continue;
    }
    if (arg === '--version') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new Error(USAGE);
      expectedVersion = value;
      i += 1;
      continue;
    }
    if (arg.startsWith('--version=')) {
      const value = arg.slice('--version='.length);
      if (!value) throw new Error(USAGE);
      expectedVersion = value;
      continue;
    }
    if (arg === '--endpoint') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) throw new Error(USAGE);
      endpoint = value;
      i += 1;
      continue;
    }
    if (arg.startsWith('--endpoint=')) {
      const value = arg.slice('--endpoint='.length);
      if (!value) throw new Error(USAGE);
      endpoint = value;
      continue;
    }
    throw new Error(USAGE);
  }

  return { targetId, expectedVersion, endpoint };
}

async function main() {
  const { targetId, expectedVersion, endpoint } = parseSmokeArgs(process.argv.slice(2));

  const { target, send, close } = await connectZapiaTab({
    targetId,
    endpoint,
    matchPathname: (pathname) => pathname === '/chat',
    targetLabel: 'Zapia /chat tab',
  });

  async function inspect() {
    const result = await send('Runtime.evaluate', {
      expression: `JSON.stringify((() => {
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
      })())`,
      returnByValue: true,
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return JSON.parse(result.result.value);
  }

  try {
    const deadline = Date.now() + 30000;
    let snapshot;
    while (Date.now() < deadline) {
      snapshot = await inspect();
      if (
        snapshot.ready
        && snapshot.diagnostics.status.chats > 0
        && snapshot.diagnostics.catalogue.complete
        && !snapshot.diagnostics.status.scanning
      ) {
        break;
      }
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 100));
    }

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
