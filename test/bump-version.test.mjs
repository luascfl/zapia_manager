import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

    // Multi-commit push where an earlier commit bumped the version skips bumping against the pre-push SHA
    const beforeSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repoDir, encoding: 'utf8' }).trim();
    execFileSync('git', ['add', 'zapia-manager.user.js'], { cwd: repoDir });
    execFileSync('git', ['commit', '-m', 'feat: manual bump to 0.5.65'], { cwd: repoDir, stdio: 'ignore' });
    writeFileSync(filePath, makeSampleUserscript('0.5.65', 'const a = 3;'), 'utf8');
    execFileSync('git', ['add', 'zapia-manager.user.js'], { cwd: repoDir });
    execFileSync('git', ['commit', '-m', 'chore: follow-up edit without second bump'], { cwd: repoDir, stdio: 'ignore' });

    const multiCommitOutput = execFileSync(
      process.execPath,
      [bumpScriptPath, '--if-unchanged-since', beforeSha, filePath],
      { encoding: 'utf8' },
    );
    assert.match(multiCommitOutput, /Version already bumped: 0\.5\.64 -> 0\.5\.65/);
    assert.deepEqual(extractVersions(readFileSync(filePath, 'utf8')), { header: '0.5.65', runtime: '0.5.65' });
  } finally {
    rmSync(repoDir, { recursive: true, force: true });
  }
});

function extractBumpRunScript(workflow) {
  const bumpMatch = workflow.match(/^  bump:\n([\s\S]*)$/m);
  assert.ok(bumpMatch, 'Expected bump job');
  const runMatch = bumpMatch[1].match(/^        run:\s*\|\n((?:          [^\n]*\n|\n)+)/m);
  assert.ok(runMatch, 'Expected multiline run: | block in bump job');
  return runMatch[1].replace(/^          /gm, '');
}

test('bump-version.yml gates bump on a read-only verify job and syncs/retries pushes safely', () => {
  const workflowPath = fileURLToPath(new URL('../.github/workflows/bump-version.yml', import.meta.url));
  const ciPath = fileURLToPath(new URL('../.github/workflows/ci.yml', import.meta.url));
  const workflow = readFileSync(workflowPath, 'utf8');
  const ci = readFileSync(ciPath, 'utf8');

  // Workflow-level permissions default to contents: read and trigger only on zapia-manager.user.js
  const beforeJobs = workflow.split(/^jobs:/m)[0];
  assert.match(beforeJobs, /^permissions:\n  contents: read$/m);
  assert.doesNotMatch(beforeJobs, /contents:\s*write/);
  assert.match(beforeJobs, /^\s+paths:\n\s+- zapia-manager\.user\.js$/m);

  // Extract verify and bump job blocks
  const verifyMatch = workflow.match(/^  verify:\n([\s\S]*?)^  bump:\n/m);
  const bumpMatch = workflow.match(/^  bump:\n([\s\S]*)$/m);
  assert.ok(verifyMatch, 'Expected verify job before bump job');
  assert.ok(bumpMatch, 'Expected bump job');

  const verifyBlock = verifyMatch[1];
  const bumpBlock = bumpMatch[1];

  // verify is read-only, guarded against bump loop, and runs all CI checks
  assert.doesNotMatch(verifyBlock, /contents:\s*write/);
  assert.match(verifyBlock, /if: "!startsWith\(github\.event\.head_commit\.message, 'chore: bump userscript version'\)"/);
  assert.match(ci, /^\s+run:\s*node scripts\/verify\.mjs$/m);
  assert.match(verifyBlock, /^\s+run:\s*node scripts\/verify\.mjs$/m);

  // bump depends on verify, holds contents: write, keeps full history, and passes BEFORE_SHA via env
  assert.match(bumpBlock, /^    needs: verify$/m);
  assert.match(bumpBlock, /^    permissions:\n      contents: write$/m);
  assert.match(bumpBlock, /if: "!startsWith\(github\.event\.head_commit\.message, 'chore: bump userscript version'\)"/);
  assert.match(bumpBlock, /^\s+fetch-depth: 0$/m);
  assert.match(bumpBlock, /^        env:\n          BEFORE_SHA: \$\{\{ github\.event\.before \}\}$/m);
  assert.match(bumpBlock, /\[skip ci\]/);

  // bump script fetches origin/main, resets before bumping, validates before committing, and retries pushes with a bounded limit
  const bumpScript = extractBumpRunScript(workflow);
  const syntaxCheck = spawnSync('bash', ['-n'], { input: bumpScript, encoding: 'utf8' });
  assert.equal(syntaxCheck.status, 0, `bump run script failed bash -n: ${syntaxCheck.stderr}`);

  assert.match(bumpScript, /\bMAX_ATTEMPTS=5\b/);
  assert.match(bumpScript, /for\s+attempt\s+in\s+\$\(seq 1 "\$MAX_ATTEMPTS"\)/);
  assert.match(bumpScript, /\bgit fetch origin main\b/);
  assert.match(bumpScript, /\bgit reset --hard FETCH_HEAD\b/);
  assert.match(bumpScript, /node scripts\/bump-version\.mjs --if-unchanged-since "\$BEFORE_SHA"/);
  assert.match(bumpScript, /if git diff --quiet zapia-manager\.user\.js;/);
  assert.match(bumpScript, /\bnode --check zapia-manager\.user\.js\b/);
  assert.match(bumpScript, /\bnode scripts\/check-version\.mjs\b/);
  assert.match(bumpScript, /git commit -m "chore: bump userscript version to \$\{NEXT_VERSION\} \[skip ci\]"/);
  assert.match(bumpScript, /if git push origin HEAD:main;/);
  assert.match(bumpScript, /\bsleep\b/);
  assert.match(bumpScript, /exit 1\s*$/);

  // Ordering checks: fetch -> reset -> bump -> check -> commit -> push
  const fetchIdx = bumpScript.indexOf('git fetch origin main');
  const resetIdx = bumpScript.indexOf('git reset --hard FETCH_HEAD');
  const bumpIdx = bumpScript.indexOf('node scripts/bump-version.mjs --if-unchanged-since "$BEFORE_SHA"');
  const syntaxIdx = bumpScript.indexOf('node --check zapia-manager.user.js');
  const versionIdx = bumpScript.indexOf('node scripts/check-version.mjs');
  const commitIdx = bumpScript.indexOf('git commit -m');
  const pushIdx = bumpScript.indexOf('git push origin HEAD:main');
  assert.ok(fetchIdx < resetIdx && resetIdx < bumpIdx, 'Expected fetch -> reset -> bump order');
  assert.ok(bumpIdx < syntaxIdx && syntaxIdx < versionIdx && versionIdx < commitIdx, 'Expected bump -> checks -> commit order');
  assert.ok(commitIdx < pushIdx, 'Expected commit -> push order');

  // No run: block interpolates ${{ github.event.* }} directly
  const runBlocks = [...workflow.matchAll(/^        run:[^\n]*(?:\n          [^\n]*|\n)*/gm)].map((m) => m[0]);
  assert.ok(runBlocks.length > 0, 'Expected run: blocks in bump-version.yml');
  for (const block of runBlocks) {
    assert.doesNotMatch(block, /\$\{\{\s*github\.event\./);
  }
});

function setupBumpWorkflowFixture() {
  const rootDir = mkdtempSync(join(tmpdir(), 'zm-bump-workflow-'));
  const bareDir = join(rootDir, 'origin.git');
  const workDir = join(rootDir, 'work');
  const otherDir = join(rootDir, 'other');

  execFileSync('git', ['init', '--bare', '-b', 'main', bareDir], { stdio: 'ignore' });
  execFileSync('git', ['clone', bareDir, workDir], { stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: workDir });
  execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: workDir });

  mkdirSync(join(workDir, 'scripts'), { recursive: true });
  copyFileSync(bumpScriptPath, join(workDir, 'scripts', 'bump-version.mjs'));
  copyFileSync(checkScriptPath, join(workDir, 'scripts', 'check-version.mjs'));
  writeFileSync(join(workDir, 'zapia-manager.user.js'), makeSampleUserscript('0.5.64', 'const a = 1;'), 'utf8');

  execFileSync('git', ['add', '.'], { cwd: workDir });
  execFileSync('git', ['commit', '-m', 'init'], { cwd: workDir, stdio: 'ignore' });
  execFileSync('git', ['push', '-u', 'origin', 'main'], { cwd: workDir, stdio: 'ignore' });
  const beforeSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: workDir, encoding: 'utf8' }).trim();

  // Simulate userscript PR merged to main without bumping version
  writeFileSync(join(workDir, 'zapia-manager.user.js'), makeSampleUserscript('0.5.64', 'const a = 2;'), 'utf8');
  execFileSync('git', ['add', 'zapia-manager.user.js'], { cwd: workDir });
  execFileSync('git', ['commit', '-m', 'feat: update userscript'], { cwd: workDir, stdio: 'ignore' });
  execFileSync('git', ['push', 'origin', 'main'], { cwd: workDir, stdio: 'ignore' });
  const triggerSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: workDir, encoding: 'utf8' }).trim();

  // Detach workDir at triggerSha, matching actions/checkout
  execFileSync('git', ['checkout', '--detach', triggerSha], { cwd: workDir, stdio: 'ignore' });

  // Prepare a second clone to simulate concurrent merges to origin/main
  execFileSync('git', ['clone', bareDir, otherDir], { stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'other@example.com'], { cwd: otherDir });
  execFileSync('git', ['config', 'user.name', 'Other User'], { cwd: otherDir });

  return { rootDir, bareDir, workDir, otherDir, beforeSha, triggerSha };
}

test('bump-version.yml script syncs origin/main, skips already-bumped versions, retries non-fast-forward pushes, and fails when exhausted', () => {
  const workflowPath = fileURLToPath(new URL('../.github/workflows/bump-version.yml', import.meta.url));
  const bumpScript = extractBumpRunScript(readFileSync(workflowPath, 'utf8'));

  // Scenario 1: Concurrent non-userscript merge lands on origin/main while workDir is detached behind
  {
    const { rootDir, bareDir, workDir, otherDir, beforeSha } = setupBumpWorkflowFixture();
    try {
      writeFileSync(join(otherDir, 'NOTES.md'), 'concurrent docs PR\n', 'utf8');
      execFileSync('git', ['add', 'NOTES.md'], { cwd: otherDir });
      execFileSync('git', ['commit', '-m', 'docs: add notes'], { cwd: otherDir, stdio: 'ignore' });
      execFileSync('git', ['push', 'origin', 'main'], { cwd: otherDir, stdio: 'ignore' });

      const result = spawnSync('bash', ['-eo', 'pipefail', '-c', bumpScript], {
        cwd: workDir,
        env: { ...process.env, BEFORE_SHA: beforeSha, RETRY_DELAY_SECONDS: '0' },
        encoding: 'utf8',
      });
      assert.equal(result.status, 0, `Expected success, got stderr: ${result.stderr}`);
      assert.match(result.stdout, /Pushed version bump 0\.5\.65 on attempt 1\/5/);

      const remoteUserscript = execFileSync('git', ['--git-dir', bareDir, 'show', 'main:zapia-manager.user.js'], { encoding: 'utf8' });
      assert.deepEqual(extractVersions(remoteUserscript), { header: '0.5.65', runtime: '0.5.65' });
      const remoteCommitMsg = execFileSync('git', ['--git-dir', bareDir, 'log', '-1', '--format=%s', 'main'], { encoding: 'utf8' }).trim();
      assert.equal(remoteCommitMsg, 'chore: bump userscript version to 0.5.65 [skip ci]');
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }

  // Scenario 2: Concurrent userscript merge already bumped @version on origin/main
  {
    const { rootDir, bareDir, workDir, otherDir, beforeSha } = setupBumpWorkflowFixture();
    try {
      writeFileSync(join(otherDir, 'zapia-manager.user.js'), makeSampleUserscript('0.5.65', 'const a = 3;'), 'utf8');
      execFileSync('git', ['add', 'zapia-manager.user.js'], { cwd: otherDir });
      execFileSync('git', ['commit', '-m', 'feat: concurrent release 0.5.65'], { cwd: otherDir, stdio: 'ignore' });
      execFileSync('git', ['push', 'origin', 'main'], { cwd: otherDir, stdio: 'ignore' });
      const headBefore = execFileSync('git', ['--git-dir', bareDir, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();

      const result = spawnSync('bash', ['-eo', 'pipefail', '-c', bumpScript], {
        cwd: workDir,
        env: { ...process.env, BEFORE_SHA: beforeSha, RETRY_DELAY_SECONDS: '0' },
        encoding: 'utf8',
      });
      assert.equal(result.status, 0, `Expected clean no-op exit, got stderr: ${result.stderr}`);
      assert.match(result.stdout, /No version bump needed\./);

      const headAfter = execFileSync('git', ['--git-dir', bareDir, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();
      assert.equal(headAfter, headBefore, 'Should not push a duplicate bump commit');
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }

  // Scenario 3: Transient non-fast-forward push rejection on attempt 1 recovers on attempt 2
  {
    const { rootDir, bareDir, workDir, otherDir, beforeSha } = setupBumpWorkflowFixture();
    try {
      const realGit = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
      const shimDir = join(rootDir, 'bin');
      const markerFile = join(rootDir, 'raced-once');
      mkdirSync(shimDir, { recursive: true });
      const gitShimPath = join(shimDir, 'git');
      writeFileSync(
        gitShimPath,
        [
          '#!/usr/bin/env bash',
          `if [ "$1" = "push" ] && [ ! -f "${markerFile}" ]; then`,
          `  touch "${markerFile}"`,
          `  printf "race commit\\n" > "${otherDir}/RACE.md"`,
          `  "${realGit}" -C "${otherDir}" add RACE.md`,
          `  "${realGit}" -C "${otherDir}" commit -m "chore: concurrent push during bump" >/dev/null`,
          `  "${realGit}" -C "${otherDir}" push origin main >/dev/null 2>&1`,
          'fi',
          `exec "${realGit}" "$@"`,
          '',
        ].join('\n'),
        'utf8',
      );
      chmodSync(gitShimPath, 0o755);

      const result = spawnSync('bash', ['-eo', 'pipefail', '-c', bumpScript], {
        cwd: workDir,
        env: {
          ...process.env,
          PATH: `${shimDir}:${process.env.PATH}`,
          BEFORE_SHA: beforeSha,
          RETRY_DELAY_SECONDS: '0',
        },
        encoding: 'utf8',
      });
      assert.equal(result.status, 0, `Expected retry success, got stderr: ${result.stderr}`);
      assert.match(result.stderr, /Push attempt 1\/5 failed; retrying/);
      assert.match(result.stdout, /Pushed version bump 0\.5\.65 on attempt 2\/5/);

      const remoteUserscript = execFileSync('git', ['--git-dir', bareDir, 'show', 'main:zapia-manager.user.js'], { encoding: 'utf8' });
      assert.deepEqual(extractVersions(remoteUserscript), { header: '0.5.65', runtime: '0.5.65' });
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }

  // Scenario 4: Exhausted push retries fail with a clear error message and non-zero exit code
  {
    const { rootDir, workDir, beforeSha } = setupBumpWorkflowFixture();
    try {
      const realGit = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
      const shimDir = join(rootDir, 'bin');
      mkdirSync(shimDir, { recursive: true });
      const gitShimPath = join(shimDir, 'git');
      writeFileSync(
        gitShimPath,
        [
          '#!/usr/bin/env bash',
          'if [ "$1" = "push" ]; then',
          '  echo "simulated non-fast-forward rejection" >&2',
          '  exit 1',
          'fi',
          `exec "${realGit}" "$@"`,
          '',
        ].join('\n'),
        'utf8',
      );
      chmodSync(gitShimPath, 0o755);

      const result = spawnSync('bash', ['-eo', 'pipefail', '-c', bumpScript], {
        cwd: workDir,
        env: {
          ...process.env,
          PATH: `${shimDir}:${process.env.PATH}`,
          BEFORE_SHA: beforeSha,
          RETRY_DELAY_SECONDS: '0',
        },
        encoding: 'utf8',
      });
      assert.notEqual(result.status, 0, 'Expected non-zero exit when all push attempts fail');
      assert.match(result.stderr, /Push attempt 4\/5 failed; retrying/);
      assert.match(result.stderr, /Failed to push bumped version after 5 attempts\./);
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }
});
