import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectZapiaTab, parseCdpScriptArgs, pollUntil } from './cdp-client.mjs';

const USAGE = 'Usage: node scripts/reload-userscript.mjs [--endpoint URL] [--target CDP_TARGET_ID] [--migrate]';

export function parseReloadArgs(argv = []) {
  return parseCdpScriptArgs(argv, {
    usage: USAGE,
    booleanFlags: { '--migrate': 'migrate' },
  });
}

// Development-only: replace the userscript in one existing, authenticated tab.
async function main() {
  const { migrate, targetId, endpoint } = parseReloadArgs(process.argv.slice(2));
  const sourcePath = fileURLToPath(new URL('../zapia-manager.user.js', import.meta.url));
  const check = spawnSync(process.execPath, ['--check', sourcePath], { encoding: 'utf8' });
  if (check.status !== 0) throw new Error(check.stderr || 'Userscript syntax check failed.');
  const source = await readFile(sourcePath, 'utf8');
  const { target, send, evaluate, close } = await connectZapiaTab({
    targetId,
    endpoint,
    matchPathname: (pathname) => pathname.startsWith('/chat'),
    targetLabel: 'Zapia tab',
  });
  const isChatInfo = new URL(target.url).pathname === '/chat-info';
  const waitOptions = {
    shouldRetryError: (error) => /context|navigation|document is not defined/i.test(error?.message ?? ''),
    timeoutMessage: 'Zapia did not reach the expected page state.',
  };
  const started = performance.now();
  try {
    const before = await evaluate(`({
      origin: performance.timeOrigin,
      runtime: Boolean(window.__zapiaManager),
      status: window.__zapiaManager?.status(),
      legacy: Boolean(document.querySelector('[data-zapia-manager-panel]'))
        || [...document.querySelectorAll('style')].some((s) => s.textContent.includes('.zapia-manager-panel')),
    })`);
    if (before.status?.acting) throw new Error('Wait for the active native chat action to finish.');
    if (before.legacy && !before.runtime) {
      if (!migrate) {
        throw new Error('Legacy userscript has no cleanup hook. Run once with --migrate to preserve its catalogue through a single page reload. Later runs never reload Zapia.');
      }
      await evaluate(`(() => {
        const panel = document.querySelector('[data-zapia-manager-panel]');
        const chats = [...document.querySelectorAll('.zapia-manager-chat-option')].map((row) => ({
          id: 'text:' + row.querySelector('span').textContent,
          title: row.querySelector('span').textContent,
        }));
        if (panel?.textContent.includes('carregando…')) throw new Error('Wait for the legacy scan to finish.');
        sessionStorage.setItem('zapia_manager_dev_snapshot', JSON.stringify({
          chats,
          selection: [...document.querySelectorAll('.zapia-manager-chat-option input:checked')]
            .map((input) => 'text:' + input.closest('label').querySelector('span').textContent),
          filters: [],
          complete: chats.length > 0,
          listScroll: document.querySelector('.zapia-manager-chat-list')?.scrollTop ?? 0,
        }));
      })()`);
      await send('Page.reload');
      await pollUntil(
        () => evaluate(`document.querySelector('flutter-view') && document.readyState !== 'loading'`),
        waitOptions,
      );
    }
    await evaluate(source);
    await pollUntil(
      () => evaluate(isChatInfo
        ? `document.querySelectorAll('flt-semantics').length > 10`
        : `document.querySelector('[data-zapia-manager-panel]')`),
      waitOptions,
    );
    const after = await evaluate(`({
      origin: performance.timeOrigin,
      version: window.__zapiaManager.version,
      status: window.__zapiaManager.status(),
      panels: document.querySelectorAll('[data-zapia-manager-panel]').length,
      styles: document.querySelectorAll('[data-zapia-manager-style]').length,
    })`);
    console.log(JSON.stringify({
      target: target.id,
      version: after.version,
      elapsedMs: Math.round(performance.now() - started),
      page: isChatInfo ? 'chat-info' : 'chat',
      documentReloaded: before.origin !== after.origin,
      ...after.status,
      panels: after.panels,
      styles: after.styles,
    }, null, 2));
  } finally {
    close();
  }
}

const isDirectRun = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  await main();
}
