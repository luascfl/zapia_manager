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

test('bump-version.yml gates bump and publish-release with least-privilege permissions and injection guards', () => {
  const workflowPath = fileURLToPath(new URL('../.github/workflows/bump-version.yml', import.meta.url));
  const ciPath = fileURLToPath(new URL('../.github/workflows/ci.yml', import.meta.url));
  const workflow = readFileSync(workflowPath, 'utf8');
  const ci = readFileSync(ciPath, 'utf8');

  // Workflow-level permissions default strictly to contents: read
  const beforeJobs = workflow.split(/^jobs:/m)[0];
  assert.match(beforeJobs, /^permissions:\n  contents: read$/m);
  assert.doesNotMatch(beforeJobs, /contents:\s*write/);
  assert.doesNotMatch(beforeJobs, /id-token:\s*write/);
  assert.doesNotMatch(beforeJobs, /attestations:\s*write/);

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

  // bump depends on verify, holds only contents: write, exports release metadata, and passes BEFORE_SHA via env
  assert.match(bumpBlock, /^    needs: verify$/m);
  assert.match(bumpBlock, /^    permissions:\n      contents: write\n(?!      )/m);
  assert.doesNotMatch(bumpBlock, /id-token:\s*write/);
  assert.doesNotMatch(bumpBlock, /attestations:\s*write/);
  assert.match(bumpBlock, /^    outputs:\n(?:      [^\n]+\n)+/m);
  assert.match(bumpBlock, /^      version: \$\{\{ steps\.release_meta\.outputs\.version \}\}$/m);
  assert.match(bumpBlock, /^      target_sha: \$\{\{ steps\.release_meta\.outputs\.target_sha \}\}$/m);
  assert.match(bumpBlock, /^      should_release: \$\{\{ steps\.release_meta\.outputs\.should_release \}\}$/m);
  assert.match(bumpBlock, /^        env:\n          BEFORE_SHA: \$\{\{ github\.event\.before \}\}$/m);
  assert.match(bumpBlock, /run: node scripts\/bump-version\.mjs --if-unchanged-since "\$BEFORE_SHA"/);
  assert.match(bumpBlock, /\[skip ci\]/);

  // publish-release depends on bump, holds exact release/attestation permissions, and publishes idempotently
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
