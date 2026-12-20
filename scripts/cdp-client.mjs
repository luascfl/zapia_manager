const DEFAULT_ENDPOINT = 'http://127.0.0.1:9222';
const DEFAULT_ORIGIN = 'https://app.zapia.com';
const DEFAULT_DISCOVERY_TIMEOUT_MS = 5000;
const DEFAULT_COMMAND_TIMEOUT_MS = 15000;

export async function connectZapiaTab({
  targetId = null,
  matchPathname = (pathname) => pathname.startsWith('/chat'),
  targetLabel = 'Zapia tab',
  endpoint = DEFAULT_ENDPOINT,
  origin = DEFAULT_ORIGIN,
  discoveryTimeoutMs = DEFAULT_DISCOVERY_TIMEOUT_MS,
  commandTimeoutMs = DEFAULT_COMMAND_TIMEOUT_MS,
  fetchImpl = globalThis.fetch,
  WebSocketImpl = globalThis.WebSocket,
} = {}) {
  const response = await fetchImpl(`${endpoint}/json/list`, {
    signal: AbortSignal.timeout(discoveryTimeoutMs),
  });
  if (response.ok === false) {
    throw new Error(`CDP target discovery failed with HTTP ${response.status}.`);
  }
  const targets = await response.json();
  const matches = targets.filter((target) => {
    if (target?.type !== 'page' || (targetId && target.id !== targetId)) return false;
    let url;
    try {
      url = new URL(target.url);
    } catch {
      return false;
    }
    return url.origin === origin && matchPathname(url.pathname);
  });

  if (matches.length !== 1) {
    throw new Error(`Expected one ${targetLabel}, found ${matches.length}. Choose its exact CDP id with --target.`);
  }

  const [target] = matches;
  const socket = new WebSocketImpl(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const onOpen = () => {
      socket.removeEventListener('error', onError);
      resolve();
    };
    const onError = (event) => {
      socket.removeEventListener('open', onOpen);
      reject(event?.error ?? new Error('CDP WebSocket connection failed.'));
    };
    socket.addEventListener('open', onOpen, { once: true });
    socket.addEventListener('error', onError, { once: true });
  });

  let sequence = 0;
  let closed = false;
  const pending = new Map();

  function rejectPending(error) {
    for (const task of pending.values()) {
      clearTimeout(task.timer);
      task.reject(error);
    }
    pending.clear();
  }

  socket.addEventListener('message', ({ data }) => {
    const result = JSON.parse(data);
    const task = pending.get(result.id);
    if (!task) return;
    pending.delete(result.id);
    clearTimeout(task.timer);
    if (result.error) task.reject(new Error(result.error.message));
    else task.resolve(result.result);
  });

  socket.addEventListener('close', () => {
    closed = true;
    rejectPending(new Error('CDP tab disconnected.'));
  });

  function send(method, params = {}) {
    if (closed) {
      return Promise.reject(new Error('CDP tab disconnected.'));
    }
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timed out: ${method}`));
      }, commandTimeoutMs);
      pending.set(id, { resolve, reject, timer });
      try {
        socket.send(JSON.stringify({ id, method, params }));
      } catch (error) {
        pending.delete(id);
        clearTimeout(timer);
        reject(error);
      }
    });
  }

  function close() {
    closed = true;
    rejectPending(new Error('CDP tab disconnected.'));
    socket.close();
  }

  return { target, send, close };
}
