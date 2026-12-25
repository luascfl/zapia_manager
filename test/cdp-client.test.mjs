import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  DEFAULT_ENDPOINT,
  connectZapiaTab,
  normalizeCdpEndpoint,
  parseCdpScriptArgs,
  pollUntil,
  readEnvEndpoint,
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
    env: {},
    envFilePath: null,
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
      env: {},
      envFilePath: null,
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
      env: {},
      envFilePath: null,
      fetchImpl: createMockFetch(targets),
      WebSocketImpl: createFakeWebSocketClass(),
    }),
    /Expected one Zapia tab, found 2\. Choose its exact CDP id with --target\./,
  );

  const client = await connectZapiaTab({
    targetId: 'tab-2',
    matchPathname: (pathname) => pathname.startsWith('/chat'),
    targetLabel: 'Zapia tab',
    env: {},
    envFilePath: null,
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
    env: {},
    envFilePath: null,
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
    env: {},
    envFilePath: null,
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
    env: {},
    envFilePath: null,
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
  assert.equal(resolveCdpEndpoint({ env: {}, envFilePath: null }), DEFAULT_ENDPOINT);
  assert.equal(
    resolveCdpEndpoint({ env: { ZAPIA_CDP_ENDPOINT: 'http://127.0.0.1:9333/' }, envFilePath: null }),
    'http://127.0.0.1:9333',
  );
  assert.equal(
    resolveCdpEndpoint({
      endpoint: 'http://localhost:9444///',
      env: { ZAPIA_CDP_ENDPOINT: 'http://127.0.0.1:9333' },
      envFilePath: null,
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
    envFilePath: null,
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
    envFilePath: null,
    fetchImpl: createMockFetch(targets, (url) => {
      requestedUrl = url;
    }),
    WebSocketImpl: createFakeWebSocketClass(),
  });
  assert.equal(requestedUrl, 'http://127.0.0.1:9555/json/list');
  flagClient.close();
});

test('readEnvEndpoint, resolveCdpEndpoint, and connectZapiaTab auto-load .env with proper override precedence', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'zm-cdp-env-'));
  try {
    const missingEnvPath = join(dir, 'missing.env');
    assert.equal(readEnvEndpoint(missingEnvPath), null);
    assert.equal(resolveCdpEndpoint({ env: {}, envFilePath: missingEnvPath }), DEFAULT_ENDPOINT);

    const envPath = join(dir, '.env');
    writeFileSync(
      envPath,
      [
        '# Local CDP configuration',
        '',
        'UNRELATED_KEY=value',
        'ZAPIA_CDP_ENDPOINT="http://127.0.0.1:9666/"',
        '',
      ].join('\n'),
      'utf8',
    );

    assert.equal(readEnvEndpoint(envPath), 'http://127.0.0.1:9666');
    assert.equal(resolveCdpEndpoint({ env: {}, envFilePath: envPath }), 'http://127.0.0.1:9666');
    // Process env overrides .env file.
    assert.equal(
      resolveCdpEndpoint({ env: { ZAPIA_CDP_ENDPOINT: 'http://127.0.0.1:9777/' }, envFilePath: envPath }),
      'http://127.0.0.1:9777',
    );
    // Explicit endpoint overrides both process env and .env file.
    assert.equal(
      resolveCdpEndpoint({
        endpoint: 'http://localhost:9888/',
        env: { ZAPIA_CDP_ENDPOINT: 'http://127.0.0.1:9777' },
        envFilePath: envPath,
      }),
      'http://localhost:9888',
    );

    const targets = [
      { id: 'tab-1', type: 'page', url: 'https://app.zapia.com/chat', webSocketDebuggerUrl: 'ws://127.0.0.1:9666/devtools/tab-1' },
    ];
    let requestedUrl = null;
    const dotEnvClient = await connectZapiaTab({
      env: {},
      envFilePath: envPath,
      fetchImpl: createMockFetch(targets, (url) => {
        requestedUrl = url;
      }),
      WebSocketImpl: createFakeWebSocketClass(),
    });
    assert.equal(requestedUrl, 'http://127.0.0.1:9666/json/list');
    dotEnvClient.close();

    // Single-quoted and empty values, plus invalid URL validation error.
    const singleQuotedPath = join(dir, 'single.env');
    writeFileSync(singleQuotedPath, "ZAPIA_CDP_ENDPOINT='http://127.0.0.1:9555'\n", 'utf8');
    assert.equal(readEnvEndpoint(singleQuotedPath), 'http://127.0.0.1:9555');

    const invalidEnvPath = join(dir, 'invalid.env');
    writeFileSync(invalidEnvPath, 'ZAPIA_CDP_ENDPOINT=not-a-valid-url\n', 'utf8');
    assert.throws(
      () => resolveCdpEndpoint({ env: {}, envFilePath: invalidEnvPath }),
      /Invalid CDP endpoint URL: not-a-valid-url/,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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

test('parseCdpScriptArgs parses shared and caller-defined flags and rejects invalid input with usage', () => {
  const usage = 'Usage: custom-script [--endpoint URL] [--target ID] [--mode MODE] [--dry-run]';
  const options = {
    usage,
    booleanFlags: { '--dry-run': 'dryRun' },
    valueFlags: { '--mode': 'mode' },
  };

  assert.deepEqual(
    parseCdpScriptArgs([], options),
    { targetId: null, endpoint: null, dryRun: false, mode: null },
  );
  assert.deepEqual(
    parseCdpScriptArgs(['--endpoint', 'http://127.0.0.1:9333', '--target', 'tab-1', '--mode', 'fast', '--dry-run'], options),
    { targetId: 'tab-1', endpoint: 'http://127.0.0.1:9333', dryRun: true, mode: 'fast' },
  );
  assert.deepEqual(
    parseCdpScriptArgs(['--endpoint=http://localhost:9444', '--target=tab-2', '--mode=safe'], options),
    { targetId: 'tab-2', endpoint: 'http://localhost:9444', dryRun: false, mode: 'safe' },
  );

  for (const badArgv of [
    ['--target'],
    ['--target', '--dry-run'],
    ['--target='],
    ['--target=--dry-run'],
    ['--endpoint'],
    ['--endpoint', '--mode'],
    ['--endpoint='],
    ['--mode'],
    ['--mode', '--dry-run'],
    ['--mode='],
    ['--dry-run=true'],
    ['--unknown'],
  ]) {
    assert.throws(() => parseCdpScriptArgs(badArgv, options), { message: usage });
  }

  assert.throws(() => parseReloadArgs(['--target', '--migrate']), { message: /^Usage: node scripts\/reload-userscript\.mjs / });
  assert.throws(() => parseReloadArgs(['--target=']), { message: /^Usage: node scripts\/reload-userscript\.mjs / });
  assert.throws(() => parseSmokeArgs(['--version', '--target']), { message: /^Usage: node scripts\/smoke-zapia\.mjs / });
  assert.throws(() => parseSmokeArgs(['--version=']), { message: /^Usage: node scripts\/smoke-zapia\.mjs / });
});

test('connectZapiaTab evaluate wraps Runtime.evaluate options and exceptionDetails handling', async () => {
  const targets = [
    { id: 'tab-1', type: 'page', url: 'https://app.zapia.com/chat', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/tab-1' },
  ];
  let socket;
  const client = await connectZapiaTab({
    env: {},
    envFilePath: null,
    fetchImpl: createMockFetch(targets),
    WebSocketImpl: createFakeWebSocketClass((instance) => {
      socket = instance;
    }),
  });

  const defaultEval = client.evaluate('1 + 1');
  const syncEval = client.evaluate('JSON.stringify({ ok: true })', { awaitPromise: false });
  const descErrorEval = client.evaluate('throw new Error("boom")');
  const textErrorEval = client.evaluate('syntax error');

  assert.deepEqual(socket.sent[0], {
    id: 1,
    method: 'Runtime.evaluate',
    params: { expression: '1 + 1', returnByValue: true, awaitPromise: true },
  });
  assert.deepEqual(socket.sent[1], {
    id: 2,
    method: 'Runtime.evaluate',
    params: { expression: 'JSON.stringify({ ok: true })', returnByValue: true, awaitPromise: false },
  });

  socket.emitMessage({ id: 1, result: { result: { value: 2 } } });
  socket.emitMessage({ id: 2, result: { result: { value: '{"ok":true}' } } });
  socket.emitMessage({
    id: 3,
    result: {
      exceptionDetails: {
        text: 'Uncaught',
        exception: { description: 'Error: boom' },
      },
    },
  });
  socket.emitMessage({
    id: 4,
    result: {
      exceptionDetails: {
        text: 'Uncaught SyntaxError',
      },
    },
  });

  assert.equal(await defaultEval, 2);
  assert.deepEqual(JSON.parse(await syncEval), { ok: true });
  await assert.rejects(descErrorEval, { message: 'Error: boom' });
  await assert.rejects(textErrorEval, { message: 'Uncaught SyntaxError' });

  client.close();
});

test('pollUntil retries until ready, handles retryable errors, and respects timeout behavior', async () => {
  let attempts = 0;
  const readyResult = await pollUntil(
    async () => {
      attempts += 1;
      return { attempt: attempts, ready: attempts >= 3 };
    },
    {
      timeoutMs: 500,
      intervalMs: 5,
      isReady: (value) => value.ready,
    },
  );
  assert.deepEqual(readyResult, { attempt: 3, ready: true });

  let errorAttempts = 0;
  const recovered = await pollUntil(
    async () => {
      errorAttempts += 1;
      if (errorAttempts < 3) {
        throw new Error('Execution context was destroyed during navigation');
      }
      return 'mounted';
    },
    {
      timeoutMs: 500,
      intervalMs: 5,
      shouldRetryError: (error) => /context|navigation/i.test(error.message),
      timeoutMessage: 'Timed out waiting for mount.',
    },
  );
  assert.equal(recovered, 'mounted');
  assert.equal(errorAttempts, 3);

  let fatalAttempts = 0;
  await assert.rejects(
    pollUntil(
      async () => {
        fatalAttempts += 1;
        throw new Error('Fatal evaluation error');
      },
      {
        timeoutMs: 500,
        intervalMs: 5,
        shouldRetryError: (error) => /context|navigation/i.test(error.message),
      },
    ),
    { message: 'Fatal evaluation error' },
  );
  assert.equal(fatalAttempts, 1);

  await assert.rejects(
    pollUntil(() => false, {
      timeoutMs: 25,
      intervalMs: 5,
      timeoutMessage: 'Zapia did not reach the expected page state.',
    }),
    { message: 'Zapia did not reach the expected page state.' },
  );

  let snapshotCount = 0;
  const lastSnapshot = await pollUntil(
    () => {
      snapshotCount += 1;
      return { ready: false, count: snapshotCount };
    },
    {
      timeoutMs: 25,
      intervalMs: 5,
      isReady: (snapshot) => snapshot.ready,
    },
  );
  assert.ok(snapshotCount >= 1);
  assert.deepEqual(lastSnapshot, { ready: false, count: snapshotCount });
});
