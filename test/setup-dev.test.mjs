import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  HOOKS_PATH,
  parseSetupArgs,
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

test('parseSetupArgs supports --non-interactive, --endpoint, --check-cdp, and rejects unknown flags', () => {
  assert.deepEqual(parseSetupArgs([]), {
    nonInteractive: false,
    endpoint: null,
    checkCdp: false,
    help: false,
  });
  assert.deepEqual(
    parseSetupArgs(['--non-interactive', '--endpoint', 'http://127.0.0.1:9333/', '--check-cdp']),
    {
      nonInteractive: true,
      endpoint: 'http://127.0.0.1:9333',
      checkCdp: true,
      help: false,
    },
  );
  assert.deepEqual(parseSetupArgs(['--endpoint=http://localhost:9444']), {
    nonInteractive: false,
    endpoint: 'http://localhost:9444',
    checkCdp: false,
    help: false,
  });
  assert.throws(() => parseSetupArgs(['--endpoint']), /Missing value for --endpoint/);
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

    const second = upsertEnvEndpoint(envPath, 'http://127.0.0.1:9555/');
    assert.equal(second.changed, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
