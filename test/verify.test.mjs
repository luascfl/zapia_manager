import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ROOT_DIR, discoverFiles } from '../scripts/verify.mjs';

const verifyScriptPath = fileURLToPath(new URL('../scripts/verify.mjs', import.meta.url));

function createFixtureRepo(options = {}) {
  const {
    includeUserscript = true,
    preCommitContent = '#!/usr/bin/env bash\nset -euo pipefail\necho ok\n',
    checkVersionContent = 'console.log("Version verified: 1.0.0");\n',
    checkHygieneContent = 'console.log("Hygiene check passed (0 files scanned).");\n',
    extraScripts = {},
    testFiles = {
      'test/alpha.test.mjs': "import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('alpha', () => assert.equal(1 + 1, 2));\n",
      'test/helpers/helper.mjs': 'export const value = 42;\n',
    },
  } = options;

  const rootDir = mkdtempSync(join(tmpdir(), 'zm-verify-'));
  mkdirSync(join(rootDir, '.githooks'), { recursive: true });
  mkdirSync(join(rootDir, 'scripts'), { recursive: true });
  mkdirSync(join(rootDir, 'test'), { recursive: true });

  if (includeUserscript) {
    writeFileSync(join(rootDir, 'zapia-manager.user.js'), 'const SCRIPT_VERSION = "1.0.0";\n', 'utf8');
  }
  if (preCommitContent !== null) {
    writeFileSync(join(rootDir, '.githooks/pre-commit'), preCommitContent, 'utf8');
  }
  if (checkVersionContent !== null) {
    writeFileSync(join(rootDir, 'scripts/check-version.mjs'), checkVersionContent, 'utf8');
  }
  if (checkHygieneContent !== null) {
    writeFileSync(join(rootDir, 'scripts/check-hygiene.mjs'), checkHygieneContent, 'utf8');
  }

  for (const [relPath, content] of Object.entries(extraScripts)) {
    const fullPath = join(rootDir, relPath);
    mkdirSync(join(fullPath, '..'), { recursive: true });
    writeFileSync(fullPath, content, 'utf8');
  }

  for (const [relPath, content] of Object.entries(testFiles)) {
    const fullPath = join(rootDir, relPath);
    mkdirSync(join(fullPath, '..'), { recursive: true });
    writeFileSync(fullPath, content, 'utf8');
  }

  return rootDir;
}

test('discoverFiles recursively discovers .mjs, .sh, and *.test.mjs in deterministic sorted order', () => {
  const rootDir = createFixtureRepo({
    extraScripts: {
      'scripts/z-tool.mjs': 'export const z = 1;\n',
      'scripts/nested/b-sub.mjs': 'export const b = 2;\n',
      'scripts/nested/a-sub.mjs': 'export const a = 3;\n',
      'scripts/z-shell.sh': '#!/usr/bin/env bash\necho z\n',
      'scripts/nested/b-shell.sh': '#!/usr/bin/env bash\necho b\n',
      'scripts/nested/a-shell.sh': '#!/usr/bin/env bash\necho a\n',
      'scripts/README.md': '# ignore me\n',
    },
    testFiles: {
      'test/zeta.test.mjs': 'export const z = true;\n',
      'test/helpers/fake-dom.mjs': 'export function makeDom() {}\n',
      'test/nested/beta.test.mjs': 'export const b = true;\n',
      'test/alpha.test.mjs': 'export const a = true;\n',
      'test/notes.txt': 'ignore me\n',
    },
  });

  try {
    const discovered = discoverFiles(rootDir);
    assert.deepEqual(discovered.scriptFiles, [
      'scripts/check-hygiene.mjs',
      'scripts/check-version.mjs',
      'scripts/nested/a-sub.mjs',
      'scripts/nested/b-sub.mjs',
      'scripts/z-tool.mjs',
    ]);
    assert.deepEqual(discovered.shellScriptFiles, [
      '.githooks/pre-commit',
      'scripts/nested/a-shell.sh',
      'scripts/nested/b-shell.sh',
      'scripts/z-shell.sh',
    ]);
    assert.deepEqual(discovered.testMjsFiles, [
      'test/alpha.test.mjs',
      'test/helpers/fake-dom.mjs',
      'test/nested/beta.test.mjs',
      'test/zeta.test.mjs',
    ]);
    assert.deepEqual(discovered.syntaxCheckFiles, [
      'zapia-manager.user.js',
      'scripts/check-hygiene.mjs',
      'scripts/check-version.mjs',
      'scripts/nested/a-sub.mjs',
      'scripts/nested/b-sub.mjs',
      'scripts/z-tool.mjs',
      'test/alpha.test.mjs',
      'test/helpers/fake-dom.mjs',
      'test/nested/beta.test.mjs',
      'test/zeta.test.mjs',
    ]);
    assert.deepEqual(discovered.testFiles, [
      'test/alpha.test.mjs',
      'test/nested/beta.test.mjs',
      'test/zeta.test.mjs',
    ]);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('discoverFiles returns only .githooks/pre-commit in shellScriptFiles when scripts/ has no .sh files', () => {
  const rootDir = createFixtureRepo();

  try {
    const discovered = discoverFiles(rootDir);
    assert.deepEqual(discovered.shellScriptFiles, ['.githooks/pre-commit']);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('discoverFiles on repository root includes helpers in syntax checks, excludes them from testFiles, and discovers shell scripts', () => {
  const discovered = discoverFiles(DEFAULT_ROOT_DIR);
  assert.ok(discovered.syntaxCheckFiles.includes('zapia-manager.user.js'));
  assert.ok(discovered.syntaxCheckFiles.includes('scripts/verify.mjs'));
  assert.ok(discovered.syntaxCheckFiles.includes('test/helpers/fake-dom-harness.mjs'));
  assert.ok(discovered.syntaxCheckFiles.includes('test/verify.test.mjs'));
  assert.ok(!discovered.testFiles.includes('test/helpers/fake-dom-harness.mjs'));
  assert.ok(discovered.testFiles.includes('test/verify.test.mjs'));
  assert.equal(discovered.shellScriptFiles[0], '.githooks/pre-commit');
  assert.ok(discovered.shellScriptFiles.includes('scripts/stitch-context.sh'));
});

function runVerifyCli(rootDir) {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, [verifyScriptPath, rootDir], {
    cwd: tmpdir(),
    encoding: 'utf8',
    env,
  });
}

test('CLI succeeds on valid fixture even when invoked from another working directory', () => {
  const rootDir = createFixtureRepo({
    extraScripts: {
      'scripts/nested/util.mjs': 'export const ok = true;\n',
    },
  });

  try {
    const result = runVerifyCli(rootDir);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /Version verified: 1\.0\.0/);
    assert.match(result.stdout, /Hygiene check passed/);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('CLI exits non-zero when scripts/check-hygiene.mjs is missing', () => {
  const rootDir = createFixtureRepo({
    checkHygieneContent: null,
  });

  try {
    const result = runVerifyCli(rootDir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /check-hygiene\.mjs/);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('CLI exits non-zero when scripts/check-hygiene.mjs exits non-zero', () => {
  const rootDir = createFixtureRepo({
    checkHygieneContent: 'console.error("Hygiene check failed");\nprocess.exit(1);\n',
  });

  try {
    const result = runVerifyCli(rootDir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Hygiene check failed/);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('CLI exits non-zero when a discovered .mjs file has a syntax error', () => {
  const rootDir = createFixtureRepo({
    testFiles: {
      'test/alpha.test.mjs': "import test from 'node:test';\ntest('ok', () => {});\n",
      'test/helpers/broken.mjs': 'export const broken = (\n',
    },
  });

  try {
    const result = runVerifyCli(rootDir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /SyntaxError|Command failed/);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('CLI exits non-zero when a discovered unit test fails', () => {
  const rootDir = createFixtureRepo({
    testFiles: {
      'test/failing.test.mjs': "import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('fails', () => assert.equal(1, 2));\n",
    },
  });

  try {
    const result = runVerifyCli(rootDir);
    assert.notEqual(result.status, 0);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('CLI exits non-zero when .githooks/pre-commit has a bash syntax error', () => {
  const rootDir = createFixtureRepo({
    preCommitContent: '#!/usr/bin/env bash\nif true; then\n',
  });

  try {
    const result = runVerifyCli(rootDir);
    assert.notEqual(result.status, 0);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('CLI exits non-zero when .githooks/pre-commit is missing', () => {
  const rootDir = createFixtureRepo({
    preCommitContent: null,
  });

  try {
    const result = runVerifyCli(rootDir);
    assert.notEqual(result.status, 0);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('CLI exits non-zero when a discovered scripts/*.sh file has a bash syntax error', () => {
  const rootDir = createFixtureRepo({
    extraScripts: {
      'scripts/nested/broken.sh': '#!/usr/bin/env bash\nif true; then\n',
    },
  });

  try {
    const result = runVerifyCli(rootDir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /scripts\/nested\/broken\.sh|syntax error/i);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('CLI exits non-zero when no *.test.mjs files match under test/', () => {
  const rootDir = createFixtureRepo({
    testFiles: {
      'test/helpers/only-helper.mjs': 'export const helper = true;\n',
    },
  });

  try {
    const result = runVerifyCli(rootDir);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /No \*\.test\.mjs files discovered/);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test('discoverFiles throws when required userscript or scripts are missing', () => {
  const missingUserscriptDir = createFixtureRepo({ includeUserscript: false });
  const emptyScriptsDir = createFixtureRepo({ checkVersionContent: null, checkHygieneContent: null });

  try {
    assert.throws(() => discoverFiles(missingUserscriptDir), /Required userscript not found/);
    assert.throws(() => discoverFiles(emptyScriptsDir), /No \.mjs files discovered under scripts\//);
  } finally {
    rmSync(missingUserscriptDir, { recursive: true, force: true });
    rmSync(emptyScriptsDir, { recursive: true, force: true });
  }
});
