import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import {
  HOOKS_PATH,
  normalizeLocale,
  parseSetupArgs,
  readEnvEndpoint,
  resolveSetupLocale,
  runSetup,
  upsertEnvEndpoint,
  validateNodeVersion,
} from '../scripts/setup-dev.mjs';

function createTempGitRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'zm-setup-'));
  const init = spawnSync('git', ['init'], { cwd: dir, encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr);
  const customConfig = spawnSync('git', ['config', '--local', 'user.name', 'Test Contributor'], {
    cwd: dir,
    encoding: 'utf8',
  });
  assert.equal(customConfig.status, 0, customConfig.stderr);
  return dir;
}

test('validateNodeVersion enforces Node.js 22+', () => {
  assert.deepEqual(validateNodeVersion('22.0.0'), { version: '22.0.0', major: 22 });
  assert.deepEqual(validateNodeVersion('24.1.2'), { version: '24.1.2', major: 24 });
  assert.throws(() => validateNodeVersion('20.19.0'), /Node\.js 22\+ is required/);
});

test('parseSetupArgs supports --non-interactive, --endpoint, --check-cdp, --lang/-l, and rejects unknown flags', () => {
  assert.deepEqual(parseSetupArgs([]), {
    nonInteractive: false,
    endpoint: null,
    checkCdp: false,
    help: false,
    lang: null,
  });
  assert.deepEqual(
    parseSetupArgs(['--non-interactive', '--endpoint', 'http://127.0.0.1:9333/', '--check-cdp']),
    {
      nonInteractive: true,
      endpoint: 'http://127.0.0.1:9333',
      checkCdp: true,
      help: false,
      lang: null,
    },
  );
  assert.deepEqual(parseSetupArgs(['--endpoint=http://localhost:9444']), {
    nonInteractive: false,
    endpoint: 'http://localhost:9444',
    checkCdp: false,
    help: false,
    lang: null,
  });
  assert.deepEqual(parseSetupArgs(['--lang', 'pt_BR.UTF-8']), {
    nonInteractive: false,
    endpoint: null,
    checkCdp: false,
    help: false,
    lang: 'pt-BR',
  });
  assert.deepEqual(parseSetupArgs(['-l', 'pt']), {
    nonInteractive: false,
    endpoint: null,
    checkCdp: false,
    help: false,
    lang: 'pt-BR',
  });
  assert.deepEqual(parseSetupArgs(['--lang=pt-br']), {
    nonInteractive: false,
    endpoint: null,
    checkCdp: false,
    help: false,
    lang: 'pt-BR',
  });
  assert.deepEqual(parseSetupArgs(['-l=en_US']), {
    nonInteractive: false,
    endpoint: null,
    checkCdp: false,
    help: false,
    lang: 'en',
  });
  assert.throws(() => parseSetupArgs(['--endpoint']), /Missing value for --endpoint/);
  assert.throws(() => parseSetupArgs(['--lang']), /Missing value for --lang/);
  assert.throws(() => parseSetupArgs(['-l']), /Missing value for -l/);
  assert.throws(() => parseSetupArgs(['--lang=']), /Missing value for --lang/);
  assert.throws(() => parseSetupArgs(['-l=']), /Missing value for -l/);
  assert.throws(() => parseSetupArgs(['--lang', '--help']), /Missing value for --lang/);
  assert.throws(() => parseSetupArgs(['--lang', 'fr']), /Unsupported language "fr"/);
  assert.throws(() => parseSetupArgs(['-l=es']), /Unsupported language "es"/);
  assert.throws(() => parseSetupArgs(['--unknown']), /Unknown argument/);
});

test('runSetup is idempotent across repeated runs and preserves unrelated git config and .env keys', async () => {
  const dir = createTempGitRepo();
  try {
    const envPath = join(dir, '.env');
    writeFileSync(envPath, 'UNRELATED_KEY=keep-me\n', 'utf8');

    const logs1 = [];
    const first = await runSetup({
      argv: ['--non-interactive', '--endpoint', 'http://127.0.0.1:9333/'],
      rootDir: dir,
      nodeVersion: '22.10.0',
      env: {},
      log: (msg) => logs1.push(msg),
    });

    assert.equal(first.hooks.status, 'updated');
    assert.equal(first.hooks.hooksPath, HOOKS_PATH);
    assert.equal(first.endpoint, 'http://127.0.0.1:9333');
    assert.equal(first.env.changed, true);
    assert.equal(readFileSync(envPath, 'utf8'), 'UNRELATED_KEY=keep-me\nZAPIA_CDP_ENDPOINT=http://127.0.0.1:9333\n');

    // Second run with no --endpoint preserves existing .env and reports unchanged hooks.
    const logs2 = [];
    const second = await runSetup({
      argv: ['--non-interactive'],
      rootDir: dir,
      nodeVersion: '22.10.0',
      env: {},
      log: (msg) => logs2.push(msg),
    });

    assert.equal(second.hooks.status, 'unchanged');
    assert.equal(second.endpoint, 'http://127.0.0.1:9333');
    assert.equal(second.env.changed, false);
    assert.equal(readFileSync(envPath, 'utf8'), 'UNRELATED_KEY=keep-me\nZAPIA_CDP_ENDPOINT=http://127.0.0.1:9333\n');

    // Verify git config preserved unrelated keys and kept core.hooksPath=.githooks.
    const hooksPath = spawnSync('git', ['config', '--local', '--get', 'core.hooksPath'], {
      cwd: dir,
      encoding: 'utf8',
    }).stdout.trim();
    const userName = spawnSync('git', ['config', '--local', '--get', 'user.name'], {
      cwd: dir,
      encoding: 'utf8',
    }).stdout.trim();
    assert.equal(hooksPath, '.githooks');
    assert.equal(userName, 'Test Contributor');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runSetup does not create .env when using the default endpoint and checks CDP connectivity when requested', async () => {
  const dir = createTempGitRepo();
  try {
    let probedUrl = null;
    const result = await runSetup({
      argv: ['--non-interactive', '--check-cdp'],
      rootDir: dir,
      nodeVersion: '22.10.0',
      env: {},
      fetchImpl: async (url) => {
        probedUrl = url;
        return {
          ok: true,
          status: 200,
          async json() {
            return { Browser: 'Chrome/134.0.0.0' };
          },
        };
      },
      log: () => {},
    });

    assert.equal(existsSync(join(dir, '.env')), false);
    assert.equal(probedUrl, 'http://127.0.0.1:9222/json/version');
    assert.equal(result.cdp.reachable, true);
    assert.equal(result.cdp.browser, 'Chrome/134.0.0.0');

    const unreachable = await runSetup({
      argv: ['--non-interactive', '--check-cdp'],
      rootDir: dir,
      nodeVersion: '22.10.0',
      env: {},
      fetchImpl: async () => {
        throw new Error('ECONNREFUSED');
      },
      log: () => {},
    });
    assert.equal(unreachable.cdp.reachable, false);
    assert.match(unreachable.cdp.reason, /ECONNREFUSED/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('upsertEnvEndpoint avoids rewriting when value is unchanged', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zm-env-'));
  try {
    const envPath = join(dir, '.env');
    const first = upsertEnvEndpoint(envPath, 'http://127.0.0.1:9555');
    assert.equal(first.changed, true);
    assert.equal(first.created, true);
    assert.equal(readEnvEndpoint(envPath), 'http://127.0.0.1:9555');

    const second = upsertEnvEndpoint(envPath, 'http://127.0.0.1:9555/');
    assert.equal(second.changed, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('normalizeLocale normalizes pt-BR and en tags and rejects unknown locales', () => {
  assert.equal(normalizeLocale('pt'), 'pt-BR');
  assert.equal(normalizeLocale('pt-br'), 'pt-BR');
  assert.equal(normalizeLocale('pt_BR'), 'pt-BR');
  assert.equal(normalizeLocale('pt_BR.UTF-8'), 'pt-BR');
  assert.equal(normalizeLocale('pt_BR.utf8@euro'), 'pt-BR');
  assert.equal(normalizeLocale('en'), 'en');
  assert.equal(normalizeLocale('en-US'), 'en');
  assert.equal(normalizeLocale('en_GB.UTF-8'), 'en');
  assert.equal(normalizeLocale('fr_FR.UTF-8'), null);
  assert.equal(normalizeLocale('C'), null);
  assert.equal(normalizeLocale(''), null);
  assert.equal(normalizeLocale(null), null);
});

test('resolveSetupLocale respects explicit flag > ZAPIA_LANG > LC_ALL > LC_MESSAGES > LANG > en', () => {
  assert.equal(resolveSetupLocale({ env: {} }), 'en');
  assert.equal(resolveSetupLocale({ env: { LANG: 'pt_BR.UTF-8' } }), 'pt-BR');
  assert.equal(
    resolveSetupLocale({ env: { LC_MESSAGES: 'pt-br', LANG: 'en_US.UTF-8' } }),
    'pt-BR',
  );
  assert.equal(
    resolveSetupLocale({ env: { LC_ALL: 'en_US.UTF-8', LC_MESSAGES: 'pt_BR.UTF-8', LANG: 'pt_BR.UTF-8' } }),
    'en',
  );
  assert.equal(
    resolveSetupLocale({ env: { ZAPIA_LANG: 'pt', LC_ALL: 'en_US.UTF-8', LANG: 'en_US.UTF-8' } }),
    'pt-BR',
  );
  assert.equal(
    resolveSetupLocale({ lang: 'en', env: { ZAPIA_LANG: 'pt-BR', LANG: 'pt_BR.UTF-8' } }),
    'en',
  );
  // Unknown environment locales fall back to English without throwing.
  assert.equal(resolveSetupLocale({ env: { LANG: 'fr_FR.UTF-8' } }), 'en');
  assert.equal(resolveSetupLocale({ env: { LC_ALL: 'C', LANG: 'pt_BR.UTF-8' } }), 'en');
  assert.equal(resolveSetupLocale({ env: { ZAPIA_LANG: '   ', LANG: 'pt_BR.UTF-8' } }), 'pt-BR');
  // Explicit unsupported language throws.
  assert.throws(() => resolveSetupLocale({ lang: 'de', env: {} }), /Unsupported language "de"/);
});

test('runSetup localizes --help, validation errors, and completion summary in pt-BR while keeping commands exact', async () => {
  const helpLogs = [];
  const helpResult = await runSetup({
    argv: ['--help', '--lang', 'pt-BR'],
    env: {},
    log: (msg) => helpLogs.push(msg),
  });
  assert.deepEqual(helpResult, { help: true, lang: 'pt-BR' });
  assert.match(helpLogs[0], /Uso: node scripts\/setup-dev\.mjs \[options\]/);
  assert.match(helpLogs[0], /--lang, -l <locale>/);

  const envHelpLogs = [];
  const envHelpResult = await runSetup({
    argv: ['-h'],
    env: { LANG: 'pt_BR.UTF-8' },
    log: (msg) => envHelpLogs.push(msg),
  });
  assert.deepEqual(envHelpResult, { help: true, lang: 'pt-BR' });
  assert.match(envHelpLogs[0], /Opções:/);

  assert.throws(
    () => validateNodeVersion('20.19.0', { lang: 'pt-BR' }),
    /Node\.js 22\+ é obrigatório \(detectado v20\.19\.0\)/,
  );

  const dir = createTempGitRepo();
  try {
    const logs = [];
    const result = await runSetup({
      argv: ['--non-interactive', '--lang=pt-br', '--endpoint', 'http://127.0.0.1:9333', '--check-cdp'],
      rootDir: dir,
      nodeVersion: '22.10.0',
      env: {},
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        async json() {
          return { Browser: 'Chrome/134.0.0.0' };
        },
      }),
      log: (msg) => logs.push(msg),
    });

    assert.equal(result.help, false);
    assert.equal(result.lang, 'pt-BR');
    assert.equal(result.hooks.status, 'updated');
    assert.match(logs[0], /Configuração de desenvolvimento do Zapia Manager concluída:/);
    assert.match(logs[0], /core\.hooksPath=\.githooks \(atualizado\)/);
    assert.match(logs[0], /Endpoint CDP: http:\/\/127\.0\.0\.1:9333 \(salvo em \.env\)/);
    assert.match(logs[0], /Verificação CDP: acessível \(Chrome\/134\.0\.0\.0\)/);
    assert.match(logs[0], /`node scripts\/verify\.mjs`/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runSetup interactive TTY prompts in pt-BR accept s and sim for CDP connectivity check', async () => {
  const dir = createTempGitRepo();
  try {
    async function runInteractive({ argv, answers, fetchImpl }) {
      const input = new PassThrough();
      input.isTTY = true;
      const output = new PassThrough();
      let promptOutput = '';
      const queue = [...answers];
      output.on('data', (chunk) => {
        promptOutput += chunk.toString('utf8');
        if (promptOutput.endsWith(': ') && queue.length > 0) {
          const next = queue.shift();
          setImmediate(() => input.write(`${next}\n`));
        }
      });

      const result = await runSetup({
        argv,
        rootDir: dir,
        nodeVersion: '22.10.0',
        env: {},
        input,
        output,
        fetchImpl,
        log: () => {},
      });
      return { result, promptOutput };
    }

    for (const answer of ['s', 'sim']) {
      let probedUrl = null;
      const { result, promptOutput } = await runInteractive({
        argv: ['-l', 'pt-BR'],
        answers: ['', answer],
        fetchImpl: async (url) => {
          probedUrl = url;
          return {
            ok: true,
            status: 200,
            async json() {
              return { Browser: 'Chrome/134.0.0.0' };
            },
          };
        },
      });

      assert.equal(result.lang, 'pt-BR');
      assert.match(promptOutput, /Endpoint CDP \[http:\/\/127\.0\.0\.1:9222\] \(pressione Enter para manter\):/);
      assert.match(promptOutput, /Verificar conectividade CDP em http:\/\/127\.0\.0\.1:9222 agora\? \[s\/N\]:/);
      assert.equal(probedUrl, 'http://127.0.0.1:9222/json/version');
      assert.equal(result.cdp?.reachable, true);
    }

    // English mode rejects 's' as a confirmation.
    let enProbed = false;
    const { result: enResult } = await runInteractive({
      argv: ['--lang', 'en'],
      answers: ['', 's'],
      fetchImpl: async () => {
        enProbed = true;
        return { ok: true, status: 200, async json() { return {}; } };
      },
    });
    assert.equal(enResult.lang, 'en');
    assert.equal(enProbed, false);
    assert.equal(enResult.cdp, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
