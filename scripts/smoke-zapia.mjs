const args = process.argv.slice(2);
const targetIndex = args.indexOf('--target');
const expectedVersionIndex = args.indexOf('--version');
const targetId = targetIndex < 0 ? null : args[targetIndex + 1];
const expectedVersion = expectedVersionIndex < 0 ? null : args[expectedVersionIndex + 1];

if (
  args.some((arg, index) => (
    arg !== '--target'
    && arg !== '--version'
    && !(targetIndex >= 0 && index === targetIndex + 1)
    && !(expectedVersionIndex >= 0 && index === expectedVersionIndex + 1)
  ))
  || (targetIndex >= 0 && !targetId)
  || (expectedVersionIndex >= 0 && !expectedVersion)
) {
  throw new Error('Usage: node scripts/smoke-zapia.mjs [--target CDP_TARGET_ID] [--version X.Y.Z]');
}

const endpoint = 'http://127.0.0.1:9222';
const targets = await fetch(`${endpoint}/json/list`, { signal: AbortSignal.timeout(5000) }).then((response) => response.json());
const matches = targets.filter((target) => {
  if (target.type !== 'page' || (targetId && target.id !== targetId)) return false;
  const url = new URL(target.url);
  return url.origin === 'https://app.zapia.com' && url.pathname === '/chat';
});

if (matches.length !== 1) {
  throw new Error(`Expected one Zapia /chat tab, found ${matches.length}. Choose its exact CDP id with --target.`);
}

const [target] = matches;
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});

let sequence = 0;
const pending = new Map();
socket.addEventListener('message', ({ data }) => {
  const result = JSON.parse(data);
  const task = pending.get(result.id);
  if (!task) return;
  pending.delete(result.id);
  clearTimeout(task.timer);
  if (result.error) task.reject(new Error(result.error.message));
  else task.resolve(result.result);
});

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP timed out: ${method}`));
    }, 15000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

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
        .replace(/\\s*(?:Renomear|Excluir|Fixar|Desafixar|Reportar|Mais ações|Compartilhar|Ouvir|Boa Resposta|Resposta ruim|Editar|Opções|Menu|Share|Delete|Rename|Pin|Unpin|Options|\\.\\.\\.)+$/giu, '')
        .replace(/\\s+\\d+\\s+não\\s+lidas?$/iu, '')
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
    await new Promise((resolve) => setTimeout(resolve, 100));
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
  socket.close();
}
