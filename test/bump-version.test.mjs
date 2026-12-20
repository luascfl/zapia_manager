import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  bumpUserscriptSource,
  extractVersions,
  incrementPatchVersion,
} from '../scripts/bump-version.mjs';

const bumpScriptPath = fileURLToPath(new URL('../scripts/bump-version.mjs', import.meta.url));
const checkScriptPath = fileURLToPath(new URL('../scripts/check-version.mjs', import.meta.url));

function makeSampleUserscript(version, bodyLine = 'console.log("ok");') {
  return [
    '// ==UserScript==',
    '// @name         Zapia Manager',
    `// @version      ${version}`,
    '// ==/UserScript==',
    '',
    '(() => {',
    `  const SCRIPT_VERSION = '${version}';`,
    `  ${bodyLine}`,
    '})();',
    '',
  ].join('\n');
}

test('incrementPatchVersion increments valid X.Y.Z versions and rejects malformed inputs', () => {
  assert.equal(incrementPatchVersion('0.5.64'), '0.5.65');
  assert.equal(incrementPatchVersion('1.2.9'), '1.2.10');
  assert.throws(() => incrementPatchVersion('0.5'), /Invalid semantic version/);
  assert.throws(() => incrementPatchVersion('v1.2.3'), /Invalid semantic version/);
  assert.throws(() => incrementPatchVersion('1.2.x'), /Invalid semantic version/);
});

test('bumpUserscriptSource updates @version and SCRIPT_VERSION and guards against mismatches', () => {
  const result = bumpUserscriptSource(makeSampleUserscript('0.5.64'));
  assert.equal(result.previousVersion, '0.5.64');
  assert.equal(result.nextVersion, '0.5.65');
  assert.deepEqual(extractVersions(result.source), { header: '0.5.65', runtime: '0.5.65' });
  assert.match(result.source, /^\/\/ @version      0\.5\.65$/m);
  assert.match(result.source, /^  const SCRIPT_VERSION = '0\.5\.65';$/m);

  assert.throws(
    () => bumpUserscriptSource('// ==UserScript==\n// @name Test\n// ==/UserScript==\n'),
    /Failed to extract/,
  );

  const mismatched = makeSampleUserscript('0.5.64').replace("SCRIPT_VERSION = '0.5.64'", "SCRIPT_VERSION = '0.5.63'");
  assert.throws(() => bumpUserscriptSource(mismatched), /Version mismatch/);
});

test('CLI bumps once when version is unchanged since git ref and skips when already bumped', () => {
  const repoDir = mkdtempSync(join(tmpdir(), 'zm-bump-version-'));
  const filePath = join(repoDir, 'zapia-manager.user.js');
  try {
    execFileSync('git', ['init'], { cwd: repoDir, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: repoDir });
    execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: repoDir });

    writeFileSync(filePath, makeSampleUserscript('0.5.64', 'const a = 1;'), 'utf8');
    execFileSync('git', ['add', 'zapia-manager.user.js'], { cwd: repoDir });
    execFileSync('git', ['commit', '-m', 'init'], { cwd: repoDir, stdio: 'ignore' });

    // Edit body without bumping version
    writeFileSync(filePath, makeSampleUserscript('0.5.64', 'const a = 2;'), 'utf8');

    const firstOutput = execFileSync(
      process.execPath,
      [bumpScriptPath, '--if-unchanged-since', 'HEAD', filePath],
      { encoding: 'utf8' },
    );
    assert.match(firstOutput, /Bumped version: 0\.5\.64 -> 0\.5\.65/);
    assert.deepEqual(extractVersions(readFileSync(filePath, 'utf8')), { header: '0.5.65', runtime: '0.5.65' });

    const checkOutput = execFileSync(process.execPath, [checkScriptPath, filePath], { encoding: 'utf8' });
    assert.match(checkOutput, /Version verified: 0\.5\.65/);

    // Second run against the same HEAD sees the version already bumped and skips
    const secondOutput = execFileSync(
      process.execPath,
      [bumpScriptPath, '--if-unchanged-since', 'HEAD', filePath],
      { encoding: 'utf8' },
    );
    assert.match(secondOutput, /Version already bumped: 0\.5\.64 -> 0\.5\.65/);
    assert.deepEqual(extractVersions(readFileSync(filePath, 'utf8')), { header: '0.5.65', runtime: '0.5.65' });
  } finally {
    rmSync(repoDir, { recursive: true, force: true });
  }
});
