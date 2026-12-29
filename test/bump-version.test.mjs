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
  const bumpMatch = workflow.match(/^  bump:\n([\s\S]*?)^  publish-release:\n/m);
  assert.ok(bumpMatch, 'Expected bump job before publish-release job');
  const runMatch = bumpMatch[1].match(/^        run:\s*\|\n((?:          [^\n]*\n|\n)+)/m);
  assert.ok(runMatch, 'Expected multiline run: | block in bump job');
  return runMatch[1].replace(/^          /gm, '');
}

test('bump-version.yml gates bump and publish-release with least-privilege permissions, injection guards, and push retries', () => {
  const workflowPath = fileURLToPath(new URL('../.github/workflows/bump-version.yml', import.meta.url));
  const ciPath = fileURLToPath(new URL('../.github/workflows/ci.yml', import.meta.url));
  const workflow = readFileSync(workflowPath, 'utf8');
  const ci = readFileSync(ciPath, 'utf8');

  // Workflow-level permissions default strictly to contents: read and trigger only on zapia-manager.user.js
  const beforeJobs = workflow.split(/^jobs:/m)[0];
  assert.match(beforeJobs, /^permissions:\n  contents: read$/m);
  assert.doesNotMatch(beforeJobs, /contents:\s*write/);
  assert.doesNotMatch(beforeJobs, /id-token:\s*write/);
  assert.doesNotMatch(beforeJobs, /attestations:\s*write/);
  assert.match(beforeJobs, /^\s+paths:\n\s+- zapia-manager\.user\.js$/m);

  // Extract verify, bump, and publish-release job blocks in order
  const verifyMatch = workflow.match(/^  verify:\n([\s\S]*?)^  bump:\n/m);
  const bumpMatch = workflow.match(/^  bump:\n([\s\S]*?)^  publish-release:\n/m);
  const publishMatch = workflow.match(/^  publish-release:\n([\s\S]*)$/m);
  assert.ok(verifyMatch, 'Expected verify job before bump job');
  assert.ok(bumpMatch, 'Expected bump job before publish-release job');
  assert.ok(publishMatch, 'Expected publish-release job');

  const verifyBlock = verifyMatch[1];
  const bumpBlock = bumpMatch[1];
  const publishBlock = publishMatch[1];

  // verify is read-only, guarded against bump loop, and runs all CI checks
  assert.doesNotMatch(verifyBlock, /contents:\s*write/);
  assert.doesNotMatch(verifyBlock, /id-token:\s*write/);
  assert.doesNotMatch(verifyBlock, /attestations:\s*write/);
  assert.match(verifyBlock, /if: "!startsWith\(github\.event\.head_commit\.message, 'chore: bump userscript version'\)"/);
  assert.match(ci, /^\s+run:\s*node scripts\/verify\.mjs$/m);
  assert.match(verifyBlock, /^\s+run:\s*node scripts\/verify\.mjs$/m);

  // bump depends on verify, holds only contents: write, keeps full history, exports release metadata, and passes BEFORE_SHA + VERIFIED_SHA via env
  assert.match(bumpBlock, /^    needs: verify$/m);
  assert.match(bumpBlock, /^    permissions:\n      contents: write\n(?!      )/m);
  assert.doesNotMatch(bumpBlock, /id-token:\s*write/);
  assert.doesNotMatch(bumpBlock, /attestations:\s*write/);
  assert.match(bumpBlock, /if: "!startsWith\(github\.event\.head_commit\.message, 'chore: bump userscript version'\)"/);
  assert.match(bumpBlock, /^\s+fetch-depth: 0$/m);
  assert.match(bumpBlock, /^    outputs:\n(?:      [^\n]+\n)+/m);
  assert.match(bumpBlock, /^      version: \$\{\{ steps\.release_meta\.outputs\.version \}\}$/m);
  assert.match(bumpBlock, /^      target_sha: \$\{\{ steps\.release_meta\.outputs\.target_sha \}\}$/m);
  assert.match(bumpBlock, /^      verified: \$\{\{ steps\.release_meta\.outputs\.verified \}\}$/m);
  assert.match(bumpBlock, /^      should_release: \$\{\{ steps\.release_meta\.outputs\.should_release \}\}$/m);
  assert.match(
    bumpBlock,
    /^        env:\n          BEFORE_SHA: \$\{\{ github\.event\.before \}\}\n          VERIFIED_SHA: \$\{\{ github\.sha \}\}$/m,
  );
  assert.match(bumpBlock, /\[skip ci\]/);

  // bump script fetches origin/main, tracks verified drift, resets before bumping, validates before committing, retries pushes with a bounded limit, and emits release metadata
  const bumpScript = extractBumpRunScript(workflow);
  const syntaxCheck = spawnSync('bash', ['-n'], { input: bumpScript, encoding: 'utf8' });
  assert.equal(syntaxCheck.status, 0, `bump run script failed bash -n: ${syntaxCheck.stderr}`);

  assert.match(bumpScript, /\bMAX_ATTEMPTS=5\b/);
  assert.match(bumpScript, /for\s+attempt\s+in\s+\$\(seq 1 "\$MAX_ATTEMPTS"\)/);
  assert.match(bumpScript, /\bgit fetch origin main\b/);
  assert.match(bumpScript, /FETCHED_SHA="\$\(git rev-parse FETCH_HEAD\)"/);
  assert.match(bumpScript, /\bgit reset --hard FETCH_HEAD\b/);
  assert.match(bumpScript, /if \[ -n "\$\{VERIFIED_SHA:-\}" \] && \[ "\$FETCHED_SHA" = "\$VERIFIED_SHA" \]; then/);
  assert.match(bumpScript, /node scripts\/bump-version\.mjs --if-unchanged-since "\$BEFORE_SHA"/);
  assert.match(bumpScript, /if git diff --quiet zapia-manager\.user\.js;/);
  assert.match(bumpScript, /\bnode --check zapia-manager\.user\.js\b/);
  assert.match(bumpScript, /\bnode scripts\/check-version\.mjs\b/);
  assert.match(bumpScript, /\bnode scripts\/verify\.mjs\b/);
  assert.match(bumpScript, /echo "verified=\$\{VERIFIED\}"/);
  assert.match(bumpScript, /git commit -m "chore: bump userscript version to \$\{VERSION\} \[skip ci\]"/);
  assert.match(bumpScript, /if git push origin HEAD:main;/);
  assert.match(bumpScript, /\bsleep\b/);
  assert.match(bumpScript, /if \[ "\$DONE" != "true" \]; then[\s\S]*?exit 1\nfi/);

  // Ordering checks: fetch -> record FETCHED_SHA -> reset -> bump -> (no-bump verify) -> syntax -> version -> drift verify -> commit -> push
  const fetchIdx = bumpScript.indexOf('git fetch origin main');
  const fetchedShaIdx = bumpScript.indexOf('FETCHED_SHA="$(git rev-parse FETCH_HEAD)"');
  const resetIdx = bumpScript.indexOf('git reset --hard FETCH_HEAD');
  const bumpIdx = bumpScript.indexOf('node scripts/bump-version.mjs --if-unchanged-since "$BEFORE_SHA"');
  const noBumpIdx = bumpScript.indexOf('if git diff --quiet zapia-manager.user.js;');
  const noBumpVerifyIdx = bumpScript.indexOf('node scripts/verify.mjs', noBumpIdx);
  const syntaxIdx = bumpScript.indexOf('node --check zapia-manager.user.js');
  const versionIdx = bumpScript.indexOf('node scripts/check-version.mjs', syntaxIdx);
  const bumpVerifyIdx = bumpScript.indexOf('node scripts/verify.mjs', versionIdx);
  const commitIdx = bumpScript.indexOf('git commit -m');
  const pushIdx = bumpScript.indexOf('git push origin HEAD:main');
  assert.ok(fetchIdx < fetchedShaIdx && fetchedShaIdx < resetIdx && resetIdx < bumpIdx, 'Expected fetch -> FETCHED_SHA -> reset -> bump order');
  assert.ok(noBumpIdx < noBumpVerifyIdx && noBumpVerifyIdx < syntaxIdx, 'Expected drift verification inside no-bump branch');
  assert.ok(
    bumpIdx < syntaxIdx && syntaxIdx < versionIdx && versionIdx < bumpVerifyIdx && bumpVerifyIdx < commitIdx,
    'Expected bump -> syntax -> version -> drift verify -> commit order',
  );
  assert.ok(commitIdx < pushIdx, 'Expected commit -> push order');

  // publish-release depends on bump, holds exact release/attestation permissions, keeps a fallback verification step, and publishes idempotently
  assert.match(publishBlock, /^    needs: bump$/m);
  assert.match(
    publishBlock,
    /^    permissions:\n      contents: write\n      id-token: write\n      attestations: write\n(?!      )/m,
  );
  assert.match(
    publishBlock,
    /^    if: needs\.bump\.outputs\.should_release == 'true' && needs\.bump\.outputs\.version != '' && needs\.bump\.outputs\.target_sha != ''$/m,
  );
  assert.match(publishBlock, /ref: \$\{\{ needs\.bump\.outputs\.target_sha \}\}/);
  assert.match(publishBlock, /node scripts\/check-version\.mjs/);
  assert.match(
    publishBlock,
    /if: needs\.bump\.outputs\.verified != 'true'\n        run: node scripts\/verify\.mjs/,
  );
  const fallbackVerifyIdx = publishBlock.indexOf("if: needs.bump.outputs.verified != 'true'");
  const stageArtifactsIdx = publishBlock.indexOf('Stage release artifacts and SHA256SUMS');
  assert.ok(
    fallbackVerifyIdx !== -1 && stageArtifactsIdx !== -1 && fallbackVerifyIdx < stageArtifactsIdx,
    'Expected fallback verification step before staging release artifacts in publish-release',
  );
  assert.match(publishBlock, /sha256sum zapia-manager\.user\.js > SHA256SUMS/);
  assert.match(publishBlock, /uses: actions\/attest-build-provenance@[0-9a-f]{40}/);
  assert.match(publishBlock, /dist\/zapia-manager\.user\.js/);
  assert.match(publishBlock, /dist\/SHA256SUMS/);
  assert.match(publishBlock, /gh release view "\$RELEASE_TAG"/);
  assert.match(publishBlock, /gh release upload "\$RELEASE_TAG" dist\/zapia-manager\.user\.js dist\/SHA256SUMS --clobber/);
  assert.match(publishBlock, /gh release create "\$RELEASE_TAG" dist\/zapia-manager\.user\.js dist\/SHA256SUMS/);
  assert.match(publishBlock, /--generate-notes/);

  // Every GitHub Action in bump-version.yml is pinned to a full 40-character commit SHA
  const usesMatches = [...workflow.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)].map((m) => m[1]);
  assert.ok(usesMatches.length >= 5, 'Expected pinned GitHub Actions across verify, bump, and publish-release');
  for (const actionRef of usesMatches) {
    assert.match(actionRef, /@[0-9a-f]{40}$/, `Action must be pinned to a 40-char commit SHA: ${actionRef}`);
  }

  // No run: block interpolates ${{ github.event.* }} or ${{ needs.* }} directly
  const runBlocks = [...workflow.matchAll(/^        run:[^\n]*(?:\n          [^\n]*|\n)*/gm)].map((m) => m[0]);
  assert.ok(runBlocks.length > 0, 'Expected run: blocks in bump-version.yml');
  for (const block of runBlocks) {
    assert.doesNotMatch(block, /\$\{\{\s*github\.event\./);
    assert.doesNotMatch(block, /\$\{\{\s*needs\./);
  }
});

function setupBumpWorkflowFixture() {
  const rootDir = mkdtempSync(join(tmpdir(), 'zm-bump-workflow-'));
  const bareDir = join(rootDir, 'origin.git');
  const workDir = join(rootDir, 'work');
  const otherDir = join(rootDir, 'other');
  const githubOutputPath = join(rootDir, 'github-output.txt');
  const verifyLogPath = join(rootDir, 'verify-calls.log');

  execFileSync('git', ['init', '--bare', '-b', 'main', bareDir], { stdio: 'ignore' });
  execFileSync('git', ['clone', bareDir, workDir], { stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: workDir });
  execFileSync('git', ['config', 'user.name', 'Test User'], { cwd: workDir });

  mkdirSync(join(workDir, 'scripts'), { recursive: true });
  copyFileSync(bumpScriptPath, join(workDir, 'scripts', 'bump-version.mjs'));
  copyFileSync(checkScriptPath, join(workDir, 'scripts', 'check-version.mjs'));
  writeFileSync(
    join(workDir, 'scripts', 'verify.mjs'),
    [
      "import { appendFileSync } from 'node:fs';",
      "import { execFileSync } from 'node:child_process';",
      "const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();",
      "if (process.env.VERIFY_LOG_PATH) appendFileSync(process.env.VERIFY_LOG_PATH, `${head}\\n`, 'utf8');",
      "if (process.env.MOCK_VERIFY_FAIL === '1') {",
      "  console.error('Mock verification failed');",
      '  process.exit(1);',
      '}',
      "console.log('Mock verification passed');",
      '',
    ].join('\n'),
    'utf8',
  );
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

  return { rootDir, bareDir, workDir, otherDir, beforeSha, triggerSha, githubOutputPath, verifyLogPath };
}

function readVerifyCalls(verifyLogPath) {
  try {
    return readFileSync(verifyLogPath, 'utf8').trim().split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

test('bump-version.yml script syncs origin/main, verifies drifted commits, skips already-bumped versions, retries non-fast-forward pushes, and fails when exhausted', () => {
  const workflowPath = fileURLToPath(new URL('../.github/workflows/bump-version.yml', import.meta.url));
  const bumpScript = extractBumpRunScript(readFileSync(workflowPath, 'utf8'));

  // Scenario 0: Fast path when origin/main matches VERIFIED_SHA (no redundant verify.mjs run)
  {
    const { rootDir, bareDir, workDir, beforeSha, triggerSha, githubOutputPath, verifyLogPath } = setupBumpWorkflowFixture();
    try {
      const result = spawnSync('bash', ['-eo', 'pipefail', '-c', bumpScript], {
        cwd: workDir,
        env: {
          ...process.env,
          BEFORE_SHA: beforeSha,
          VERIFIED_SHA: triggerSha,
          RETRY_DELAY_SECONDS: '0',
          GITHUB_OUTPUT: githubOutputPath,
          VERIFY_LOG_PATH: verifyLogPath,
        },
        encoding: 'utf8',
      });
      assert.equal(result.status, 0, `Expected fast-path success, got stderr: ${result.stderr}`);
      assert.match(result.stdout, /Pushed version bump 0\.5\.65 on attempt 1\/5/);
      assert.deepEqual(readVerifyCalls(verifyLogPath), [], 'Should not re-run verify.mjs when origin/main did not advance');

      const remoteHead = execFileSync('git', ['--git-dir', bareDir, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();
      const ghOutput = readFileSync(githubOutputPath, 'utf8');
      assert.match(ghOutput, /^version=0\.5\.65$/m);
      assert.match(ghOutput, new RegExp(`^target_sha=${remoteHead}$`, 'm'));
      assert.match(ghOutput, /^verified=true$/m);
      assert.match(ghOutput, /^should_release=true$/m);
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }

  // Scenario 1: Concurrent non-userscript merge lands on origin/main while workDir is detached behind
  {
    const { rootDir, bareDir, workDir, otherDir, beforeSha, triggerSha, githubOutputPath, verifyLogPath } = setupBumpWorkflowFixture();
    try {
      writeFileSync(join(otherDir, 'NOTES.md'), 'concurrent docs PR\n', 'utf8');
      execFileSync('git', ['add', 'NOTES.md'], { cwd: otherDir });
      execFileSync('git', ['commit', '-m', 'docs: add notes'], { cwd: otherDir, stdio: 'ignore' });
      execFileSync('git', ['push', 'origin', 'main'], { cwd: otherDir, stdio: 'ignore' });
      const driftedHead = execFileSync('git', ['--git-dir', bareDir, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();

      const result = spawnSync('bash', ['-eo', 'pipefail', '-c', bumpScript], {
        cwd: workDir,
        env: {
          ...process.env,
          BEFORE_SHA: beforeSha,
          VERIFIED_SHA: triggerSha,
          RETRY_DELAY_SECONDS: '0',
          GITHUB_OUTPUT: githubOutputPath,
          VERIFY_LOG_PATH: verifyLogPath,
        },
        encoding: 'utf8',
      });
      assert.equal(result.status, 0, `Expected success, got stderr: ${result.stderr}`);
      assert.match(result.stdout, /Pushed version bump 0\.5\.65 on attempt 1\/5/);
      assert.deepEqual(readVerifyCalls(verifyLogPath), [driftedHead], 'Should re-run verify.mjs once on drifted commit');

      const remoteUserscript = execFileSync('git', ['--git-dir', bareDir, 'show', 'main:zapia-manager.user.js'], { encoding: 'utf8' });
      assert.deepEqual(extractVersions(remoteUserscript), { header: '0.5.65', runtime: '0.5.65' });
      const remoteCommitMsg = execFileSync('git', ['--git-dir', bareDir, 'log', '-1', '--format=%s', 'main'], { encoding: 'utf8' }).trim();
      assert.equal(remoteCommitMsg, 'chore: bump userscript version to 0.5.65 [skip ci]');
      const remoteHead = execFileSync('git', ['--git-dir', bareDir, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();
      const ghOutput = readFileSync(githubOutputPath, 'utf8');
      assert.match(ghOutput, /^version=0\.5\.65$/m);
      assert.match(ghOutput, new RegExp(`^target_sha=${remoteHead}$`, 'm'));
      assert.match(ghOutput, /^verified=true$/m);
      assert.match(ghOutput, /^should_release=true$/m);
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }

  // Scenario 2: Concurrent userscript merge already bumped @version on origin/main
  {
    const { rootDir, bareDir, workDir, otherDir, beforeSha, triggerSha, githubOutputPath, verifyLogPath } = setupBumpWorkflowFixture();
    try {
      writeFileSync(join(otherDir, 'zapia-manager.user.js'), makeSampleUserscript('0.5.65', 'const a = 3;'), 'utf8');
      execFileSync('git', ['add', 'zapia-manager.user.js'], { cwd: otherDir });
      execFileSync('git', ['commit', '-m', 'feat: concurrent release 0.5.65'], { cwd: otherDir, stdio: 'ignore' });
      execFileSync('git', ['push', 'origin', 'main'], { cwd: otherDir, stdio: 'ignore' });
      const headBefore = execFileSync('git', ['--git-dir', bareDir, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();

      const result = spawnSync('bash', ['-eo', 'pipefail', '-c', bumpScript], {
        cwd: workDir,
        env: {
          ...process.env,
          BEFORE_SHA: beforeSha,
          VERIFIED_SHA: triggerSha,
          RETRY_DELAY_SECONDS: '0',
          GITHUB_OUTPUT: githubOutputPath,
          VERIFY_LOG_PATH: verifyLogPath,
        },
        encoding: 'utf8',
      });
      assert.equal(result.status, 0, `Expected clean no-op exit, got stderr: ${result.stderr}`);
      assert.match(result.stdout, /No version bump needed\./);
      assert.deepEqual(readVerifyCalls(verifyLogPath), [headBefore], 'Should verify drifted commit before exiting no-bump branch');

      const headAfter = execFileSync('git', ['--git-dir', bareDir, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();
      assert.equal(headAfter, headBefore, 'Should not push a duplicate bump commit');
      const ghOutput = readFileSync(githubOutputPath, 'utf8');
      assert.match(ghOutput, /^version=0\.5\.65$/m);
      assert.match(ghOutput, new RegExp(`^target_sha=${headBefore}$`, 'm'));
      assert.match(ghOutput, /^verified=true$/m);
      assert.match(ghOutput, /^should_release=true$/m);
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }

  // Scenario 3: Transient non-fast-forward push rejection on attempt 1 recovers on attempt 2 and verifies the new FETCH_HEAD
  {
    const { rootDir, bareDir, workDir, otherDir, beforeSha, triggerSha, githubOutputPath, verifyLogPath } = setupBumpWorkflowFixture();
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
          VERIFIED_SHA: triggerSha,
          RETRY_DELAY_SECONDS: '0',
          GITHUB_OUTPUT: githubOutputPath,
          VERIFY_LOG_PATH: verifyLogPath,
        },
        encoding: 'utf8',
      });
      assert.equal(result.status, 0, `Expected retry success, got stderr: ${result.stderr}`);
      assert.match(result.stderr, /Push attempt 1\/5 failed; retrying/);
      assert.match(result.stdout, /Pushed version bump 0\.5\.65 on attempt 2\/5/);
      const verifyCalls = readVerifyCalls(verifyLogPath);
      assert.equal(verifyCalls.length, 1, 'Should skip verify on attempt 1 (no drift) and run verify on attempt 2 (drifted)');
      assert.notEqual(verifyCalls[0], triggerSha, 'Attempt 2 should verify the newly fetched drifted commit');

      const remoteUserscript = execFileSync('git', ['--git-dir', bareDir, 'show', 'main:zapia-manager.user.js'], { encoding: 'utf8' });
      assert.deepEqual(extractVersions(remoteUserscript), { header: '0.5.65', runtime: '0.5.65' });
      const remoteHead = execFileSync('git', ['--git-dir', bareDir, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();
      const ghOutput = readFileSync(githubOutputPath, 'utf8');
      assert.match(ghOutput, /^version=0\.5\.65$/m);
      assert.match(ghOutput, new RegExp(`^target_sha=${remoteHead}$`, 'm'));
      assert.match(ghOutput, /^verified=true$/m);
      assert.match(ghOutput, /^should_release=true$/m);
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }

  // Scenario 4: Exhausted push retries fail with a clear error message and non-zero exit code
  {
    const { rootDir, workDir, beforeSha, triggerSha, githubOutputPath, verifyLogPath } = setupBumpWorkflowFixture();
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
          VERIFIED_SHA: triggerSha,
          RETRY_DELAY_SECONDS: '0',
          GITHUB_OUTPUT: githubOutputPath,
          VERIFY_LOG_PATH: verifyLogPath,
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

  // Scenario 5: Verification failure on a drifted commit aborts non-zero without committing or pushing
  {
    const { rootDir, bareDir, workDir, otherDir, beforeSha, triggerSha, githubOutputPath, verifyLogPath } = setupBumpWorkflowFixture();
    try {
      writeFileSync(join(otherDir, 'NOTES.md'), 'drifted broken commit\n', 'utf8');
      execFileSync('git', ['add', 'NOTES.md'], { cwd: otherDir });
      execFileSync('git', ['commit', '-m', 'docs: drifted commit'], { cwd: otherDir, stdio: 'ignore' });
      execFileSync('git', ['push', 'origin', 'main'], { cwd: otherDir, stdio: 'ignore' });
      const driftedHead = execFileSync('git', ['--git-dir', bareDir, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();

      const result = spawnSync('bash', ['-eo', 'pipefail', '-c', bumpScript], {
        cwd: workDir,
        env: {
          ...process.env,
          BEFORE_SHA: beforeSha,
          VERIFIED_SHA: triggerSha,
          RETRY_DELAY_SECONDS: '0',
          GITHUB_OUTPUT: githubOutputPath,
          VERIFY_LOG_PATH: verifyLogPath,
          MOCK_VERIFY_FAIL: '1',
        },
        encoding: 'utf8',
      });
      assert.notEqual(result.status, 0, 'Expected non-zero exit when verify.mjs fails on drifted commit');
      assert.match(result.stderr, /Mock verification failed/);
      assert.deepEqual(readVerifyCalls(verifyLogPath), [driftedHead]);

      const remoteHead = execFileSync('git', ['--git-dir', bareDir, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();
      assert.equal(remoteHead, driftedHead, 'Should not push a version bump when drift verification fails');
      const remoteUserscript = execFileSync('git', ['--git-dir', bareDir, 'show', 'main:zapia-manager.user.js'], { encoding: 'utf8' });
      assert.deepEqual(extractVersions(remoteUserscript), { header: '0.5.64', runtime: '0.5.64' });
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }

  // Scenario 6: Verification failure on a drifted commit in the no-bump branch aborts non-zero without emitting release outputs
  {
    const { rootDir, bareDir, workDir, otherDir, beforeSha, triggerSha, githubOutputPath, verifyLogPath } = setupBumpWorkflowFixture();
    try {
      writeFileSync(join(otherDir, 'zapia-manager.user.js'), makeSampleUserscript('0.5.65', 'const a = 3;'), 'utf8');
      execFileSync('git', ['add', 'zapia-manager.user.js'], { cwd: otherDir });
      execFileSync('git', ['commit', '-m', 'feat: concurrent bumped commit'], { cwd: otherDir, stdio: 'ignore' });
      execFileSync('git', ['push', 'origin', 'main'], { cwd: otherDir, stdio: 'ignore' });
      const driftedHead = execFileSync('git', ['--git-dir', bareDir, 'rev-parse', 'main'], { encoding: 'utf8' }).trim();

      const result = spawnSync('bash', ['-eo', 'pipefail', '-c', bumpScript], {
        cwd: workDir,
        env: {
          ...process.env,
          BEFORE_SHA: beforeSha,
          VERIFIED_SHA: triggerSha,
          RETRY_DELAY_SECONDS: '0',
          GITHUB_OUTPUT: githubOutputPath,
          VERIFY_LOG_PATH: verifyLogPath,
          MOCK_VERIFY_FAIL: '1',
        },
        encoding: 'utf8',
      });
      assert.notEqual(result.status, 0, 'Expected non-zero exit when verify.mjs fails in no-bump branch');
      assert.match(result.stderr, /Mock verification failed/);
      assert.deepEqual(readVerifyCalls(verifyLogPath), [driftedHead]);
      assert.throws(() => readFileSync(githubOutputPath, 'utf8'), { code: 'ENOENT' }, 'Should not emit GITHUB_OUTPUT on failed verification');
    } finally {
      rmSync(rootDir, { recursive: true, force: true });
    }
  }
});
