import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_ENDPOINT,
  connectZapiaTab,
  normalizeCdpEndpoint,
  resolveCdpEndpoint,
} from '../scripts/cdp-client.mjs';
import { parseReloadArgs } from '../scripts/reload-userscript.mjs';
import {
  UNREAD_SUFFIX_PATTERN,
  normalizeHeadingTitle,
  parseSmokeArgs,
} from '../scripts/smoke-zapia.mjs';

function createFakeWebSocketClass(onCreate = () => {}) {
  return class FakeWebSocket extends EventTarget {
    constructor(url) {
      super();
      this.url = url;
      this.sent = [];
      this.closed = false;
      onCreate(this);
      queueMicrotask(() => {
        if (!this.failOpen) {
          this.dispatchEvent(new Event('open'));
        }
      });
    }

    send(payload) {
      this.sent.push(JSON.parse(payload));
    }

    close() {
      this.closed = true;
    }

    emitMessage(payload) {
      const event = new Event('message');
      event.data = JSON.stringify(payload);
      this.dispatchEvent(event);
    }

    emitClose() {
      this.closed = true;
      this.dispatchEvent(new Event('close'));
    }
  };
}

function createMockFetch(targets, onCall = () => {}) {
  return async (url, options) => {
    onCall(url, options);
    return {
      ok: true,
      status: 200,
      async json() {
        return targets;
      },
    };
  };
}

test('connectZapiaTab filters by origin, target type, and pathname predicate', async () => {
  const targets = [
    { id: 'worker-1', type: 'service_worker', url: 'https://app.zapia.com/chat', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/worker-1' },
    { id: 'other-origin', type: 'page', url: 'https://example.com/chat', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/other' },
    { id: 'invalid-url', type: 'page', url: '', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/invalid' },
    { id: 'settings', type: 'page', url: 'https://app.zapia.com/settings', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/settings' },
    { id: 'chat-info', type: 'page', url: 'https://app.zapia.com/chat-info', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/chat-info' },
  ];

  let requestedUrl = null;
  let requestedSignal = null;
  let createdSocket = null;

  const client = await connectZapiaTab({
    matchPathname: (pathname) => pathname.startsWith('/chat'),
    targetLabel: 'Zapia tab',
    fetchImpl: createMockFetch(targets, (url, options) => {
      requestedUrl = url;
      requestedSignal = options?.signal;
    }),
    WebSocketImpl: createFakeWebSocketClass((socket) => {
      createdSocket = socket;
    }),
  });

  assert.equal(requestedUrl, 'http://127.0.0.1:9222/json/list');
  assert.ok(requestedSignal instanceof AbortSignal);
  assert.equal(client.target.id, 'chat-info');
  assert.equal(createdSocket.url, 'ws://127.0.0.1:9222/devtools/chat-info');

  client.close();
  assert.equal(createdSocket.closed, true);

  await assert.rejects(
    connectZapiaTab({
      matchPathname: (pathname) => pathname === '/chat',
      targetLabel: 'Zapia /chat tab',
      fetchImpl: createMockFetch(targets),
      WebSocketImpl: createFakeWebSocketClass(),
    }),
    /Expected one Zapia \/chat tab, found 0\. Choose its exact CDP id with --target\./,
  );
});

test('connectZapiaTab rejects multiple matching tabs unless targetId disambiguates', async () => {
  const targets = [
    { id: 'tab-1', type: 'page', url: 'https://app.zapia.com/chat', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/tab-1' },
    { id: 'tab-2', type: 'page', url: 'https://app.zapia.com/chat-info', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/tab-2' },
  ];

  await assert.rejects(
    connectZapiaTab({
      matchPathname: (pathname) => pathname.startsWith('/chat'),
      targetLabel: 'Zapia tab',
      fetchImpl: createMockFetch(targets),
      WebSocketImpl: createFakeWebSocketClass(),
    }),
    /Expected one Zapia tab, found 2\. Choose its exact CDP id with --target\./,
  );

  const client = await connectZapiaTab({
    targetId: 'tab-2',
    matchPathname: (pathname) => pathname.startsWith('/chat'),
    targetLabel: 'Zapia tab',
    fetchImpl: createMockFetch(targets),
    WebSocketImpl: createFakeWebSocketClass(),
  });
  assert.equal(client.target.id, 'tab-2');
  client.close();
});

test('connectZapiaTab correlates out-of-order responses, ignores events, and surfaces CDP errors', async () => {
  const targets = [
    { id: 'tab-1', type: 'page', url: 'https://app.zapia.com/chat', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/tab-1' },
  ];
  let socket;
  const client = await connectZapiaTab({
    fetchImpl: createMockFetch(targets),
    WebSocketImpl: createFakeWebSocketClass((instance) => {
      socket = instance;
    }),
  });

  const first = client.send('Runtime.evaluate', { expression: '1 + 1' });
  const second = client.send('Page.reload');
  const third = client.send('Runtime.evaluate', { expression: 'throw' });

  assert.equal(socket.sent.length, 3);
  assert.deepEqual(socket.sent.map((msg) => msg.id), [1, 2, 3]);

  // Unsolicited CDP event without an id should be ignored.
  socket.emitMessage({ method: 'Page.loadEventFired', params: {} });
  // Out-of-order responses.
  socket.emitMessage({ id: 2, result: { reloaded: true } });
  socket.emitMessage({ id: 1, result: { value: 2 } });
  socket.emitMessage({ id: 3, error: { message: 'Evaluation failed' } });

  assert.deepEqual(await second, { reloaded: true });
  assert.deepEqual(await first, { value: 2 });
  await assert.rejects(third, /Evaluation failed/);

  client.close();
});

test('connectZapiaTab rejects timed-out RPC commands', async () => {
  const targets = [
    { id: 'tab-1', type: 'page', url: 'https://app.zapia.com/chat', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/tab-1' },
  ];
  const client = await connectZapiaTab({
    commandTimeoutMs: 30,
    fetchImpl: createMockFetch(targets),
    WebSocketImpl: createFakeWebSocketClass(),
  });

  await assert.rejects(
    client.send('Page.reload'),
    /CDP timed out: Page\.reload/,
  );

  client.close();
});

test('connectZapiaTab rejects pending commands immediately on WebSocket close', async () => {
  const targets = [
    { id: 'tab-1', type: 'page', url: 'https://app.zapia.com/chat', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/tab-1' },
  ];
  let socket;
  const client = await connectZapiaTab({
    commandTimeoutMs: 15000,
    fetchImpl: createMockFetch(targets),
    WebSocketImpl: createFakeWebSocketClass((instance) => {
      socket = instance;
    }),
  });

  const started = performance.now();
  const first = client.send('Runtime.evaluate', { expression: '1' });
  const second = client.send('Page.reload');

  socket.emitClose();

  await assert.rejects(first, /CDP tab disconnected\./);
  await assert.rejects(second, /CDP tab disconnected\./);
  assert.ok(performance.now() - started < 1000, 'Expected immediate rejection on close without waiting for timeout');

  // Sending after disconnect should also reject immediately.
  await assert.rejects(client.send('Runtime.evaluate', { expression: '2' }), /CDP tab disconnected\./);

  client.close();
});

test('resolveCdpEndpoint and connectZapiaTab respect explicit endpoint, ZAPIA_CDP_ENDPOINT, and default 9222', async () => {
  assert.equal(resolveCdpEndpoint({ env: {} }), DEFAULT_ENDPOINT);
  assert.equal(
    resolveCdpEndpoint({ env: { ZAPIA_CDP_ENDPOINT: 'http://127.0.0.1:9333/' } }),
    'http://127.0.0.1:9333',
  );
  assert.equal(
    resolveCdpEndpoint({
      endpoint: 'http://localhost:9444///',
      env: { ZAPIA_CDP_ENDPOINT: 'http://127.0.0.1:9333' },
    }),
    'http://localhost:9444',
  );
  assert.throws(() => normalizeCdpEndpoint('ws://127.0.0.1:9222'), /Invalid CDP endpoint protocol/);
  assert.throws(() => normalizeCdpEndpoint('not-a-url'), /Invalid CDP endpoint URL/);

  const targets = [
    { id: 'tab-1', type: 'page', url: 'https://app.zapia.com/chat', webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/tab-1' },
  ];

  let requestedUrl = null;
  const envClient = await connectZapiaTab({
    env: { ZAPIA_CDP_ENDPOINT: 'http://127.0.0.1:9333/' },
    fetchImpl: createMockFetch(targets, (url) => {
      requestedUrl = url;
    }),
    WebSocketImpl: createFakeWebSocketClass(),
  });
  assert.equal(requestedUrl, 'http://127.0.0.1:9333/json/list');
  envClient.close();

  const flagClient = await connectZapiaTab({
    endpoint: 'http://127.0.0.1:9555/',
    env: { ZAPIA_CDP_ENDPOINT: 'http://127.0.0.1:9333' },
    fetchImpl: createMockFetch(targets, (url) => {
      requestedUrl = url;
    }),
    WebSocketImpl: createFakeWebSocketClass(),
  });
  assert.equal(requestedUrl, 'http://127.0.0.1:9555/json/list');
  flagClient.close();
});

test('parseReloadArgs and parseSmokeArgs parse --endpoint alongside existing flags', () => {
  assert.deepEqual(
    parseReloadArgs(['--endpoint', 'http://127.0.0.1:9333', '--target', 'abc', '--migrate']),
    { endpoint: 'http://127.0.0.1:9333', targetId: 'abc', migrate: true },
  );
  assert.deepEqual(
    parseReloadArgs(['--endpoint=http://localhost:9444']),
    { endpoint: 'http://localhost:9444', targetId: null, migrate: false },
  );
  assert.throws(() => parseReloadArgs(['--endpoint']), /Usage:/);
  assert.throws(() => parseReloadArgs(['--bogus']), /Usage:/);

  assert.deepEqual(
    parseSmokeArgs(['--endpoint', 'http://127.0.0.1:9333', '--target', 'tab-9', '--version', '0.5.86']),
    { endpoint: 'http://127.0.0.1:9333', targetId: 'tab-9', expectedVersion: '0.5.86' },
  );
  assert.deepEqual(
    parseSmokeArgs(['--endpoint=http://localhost:9444', '--version=1.2.3']),
    { endpoint: 'http://localhost:9444', targetId: null, expectedVersion: '1.2.3' },
  );
  assert.throws(() => parseSmokeArgs(['--endpoint']), /Usage:/);
  assert.throws(() => parseSmokeArgs(['--unknown']), /Usage:/);
});

test('normalizeHeadingTitle strips Portuguese and English unread suffixes and trailing action labels', () => {
  // Portuguese unread suffixes (singular, plural, case-insensitive)
  assert.equal(normalizeHeadingTitle('Projeto Alpha 1 não lida'), 'Projeto Alpha');
  assert.equal(normalizeHeadingTitle('Projeto Alpha 5 não lidas'), 'Projeto Alpha');
  assert.equal(normalizeHeadingTitle('Projeto Alpha 2 NÃO LIDAS'), 'Projeto Alpha');

  // English unread suffixes (singular, plural, case-insensitive)
  assert.equal(normalizeHeadingTitle('Project Alpha 1 unread'), 'Project Alpha');
  assert.equal(normalizeHeadingTitle('Project Alpha 1 unread message'), 'Project Alpha');
  assert.equal(normalizeHeadingTitle('Project Alpha 3 unread messages'), 'Project Alpha');
  assert.equal(normalizeHeadingTitle('Project Alpha 4 UNREAD MESSAGES'), 'Project Alpha');

  // Trailing action labels (English, Portuguese, and combined with unread suffixes)
  assert.equal(normalizeHeadingTitle('Project Alpha Options'), 'Project Alpha');
  assert.equal(normalizeHeadingTitle('Projeto Beta Mais ações'), 'Projeto Beta');
  assert.equal(normalizeHeadingTitle('Design Review 2 unread messages Share'), 'Design Review');
  assert.equal(normalizeHeadingTitle('Revisão Geral 3 não lidas Fixar'), 'Revisão Geral');

  // Plain chat titles and numeric titles without unread keywords stay intact
  assert.equal(normalizeHeadingTitle('Sprint 12'), 'Sprint 12');
  assert.equal(normalizeHeadingTitle('Q4 2026 Plan'), 'Q4 2026 Plan');
  assert.equal(normalizeHeadingTitle('  Weekly   Sync  '), 'Weekly Sync');
  assert.equal(normalizeHeadingTitle(''), '');
  assert.equal(normalizeHeadingTitle(null), '');

  // Pattern preserves case-insensitive Unicode matching and does not match bare numbers
  assert.equal(UNREAD_SUFFIX_PATTERN.flags, 'iu');
  assert.equal(UNREAD_SUFFIX_PATTERN.test('Sprint 12'), false);
  assert.equal(UNREAD_SUFFIX_PATTERN.test('Sprint 12 3 unread messages'), true);
  assert.equal(UNREAD_SUFFIX_PATTERN.test('Sprint 12 1 não lida'), true);
});
