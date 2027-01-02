import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runHygieneCheck, scanContent } from '../scripts/check-hygiene.mjs';

// Construct forbidden tokens dynamically so this test file never triggers raw grep matches.
const PERSONAL_HOME = ['/', 'home', '/', 'lucas'].join('');
const CODEX_REPO = ['codex', '_', 'luascfl'].join('');
const SUPER_MCP = ['super', '_', 'mcp', '_', 'servers'].join('');
const JARVIS_SCRIPT = ['jarvis', '.', 'py'].join('');
const NPM_RUN_CMD = ['npm', ' ', 'run', ' ', 'lint'].join('');
const HUSKY_WORD = ['hus', 'ky'].join('');
const UNFILLED_LINE = ['status:', ' ', 'unfilled'].join('');
const PLACEHOLDER_LINE = ['_Add descriptive', ' content here (optional)._'].join('');
const BRACKET_PLACEHOLDER = ['[', 'ServiceName', ']'].join('');
const RAW_MAIN_USERSCRIPT_URL = [
  'https://raw',
  '.githubusercontent.com/',
  'luascfl/zapia_manager/main/',
  'zapia-manager.user.js',
].join('');
const RELEASE_ASSET_URL = 'https://github.com/luascfl/zapia_manager/releases/latest/download/zapia-manager.user.js';

test('scanContent accepts clean English docs and code', () => {
  const cleanDoc = [
    '---',
    'status: curated',
    '---',
    '# Zapia Manager',
    'Run `node scripts/verify.mjs` to validate.',
    `Install: ${RELEASE_ASSET_URL}`,
    'See [architecture.md](./architecture.md).',
  ].join('\n');

  assert.deepEqual(scanContent('README.md', cleanDoc), []);
  assert.deepEqual(
    scanContent('zapia-manager.user.js', `// @updateURL ${RELEASE_ASSET_URL}\nconsole.log("[Zapia Manager] ready");\n`),
    [],
  );
});

test('scanContent rejects raw main userscript URLs in both docs and code', () => {
  const docFindings = scanContent('README.md', `[Install](${RAW_MAIN_USERSCRIPT_URL})\n`);
  assert.equal(docFindings.length, 1);
  assert.equal(docFindings[0].rule, 'raw-main-userscript-url');

  const scriptFindings = scanContent('zapia-manager.user.js', `// @updateURL ${RAW_MAIN_USERSCRIPT_URL}\n`);
  assert.equal(scriptFindings.length, 1);
  assert.equal(scriptFindings[0].rule, 'raw-main-userscript-url');
});

test('scanContent detects personal paths, private tools, fictional npm commands, and unfilled templates', () => {
  const dirtyDoc = [
    '---',
    UNFILLED_LINE,
    '---',
    `Path: ${PERSONAL_HOME}/projects/${CODEX_REPO}/${SUPER_MCP}`,
    `Run python3 ${JARVIS_SCRIPT}`,
    `Use ${HUSKY_WORD} and \`${NPM_RUN_CMD}\``,
    `Service: ${BRACKET_PLACEHOLDER}`,
    PLACEHOLDER_LINE,
  ].join('\n');

  const findings = scanContent('.context/docs/tooling.md', dirtyDoc);
  const ruleIds = new Set(findings.map((f) => f.rule));

  assert.ok(ruleIds.has('unfilled-status'));
  assert.ok(ruleIds.has('personal-home-path'));
  assert.ok(ruleIds.has('private-codex-repo'));
  assert.ok(ruleIds.has('private-mcp-repo'));
  assert.ok(ruleIds.has('private-jarvis-script'));
  assert.ok(ruleIds.has('fictional-husky'));
  assert.ok(ruleIds.has('fictional-npm-run'));
  assert.ok(ruleIds.has('bracketed-template-placeholder'));
  assert.ok(ruleIds.has('unfilled-placeholder-comment'));
});

test('runHygieneCheck scans fixture directory and ignores .context/graphify-out/', () => {
  const dir = mkdtempSync(join(tmpdir(), 'zm-hygiene-'));
  try {
    mkdirSync(join(dir, '.context', 'graphify-out'), { recursive: true });
    writeFileSync(join(dir, 'README.md'), '# Clean Repo\n\nZero dependencies.\n', 'utf8');
    writeFileSync(join(dir, '.context', 'graphify-out', 'graph.json'), `{"note":"${PERSONAL_HOME}"}\n`, 'utf8');

    const cleanResult = runHygieneCheck({ rootDir: dir });
    assert.equal(cleanResult.findings.length, 0);
    assert.equal(cleanResult.scannedFiles, 1);

    writeFileSync(join(dir, 'AGENTS.md'), `Symlink: ${PERSONAL_HOME}/AGENTS.md\n`, 'utf8');
    const dirtyResult = runHygieneCheck({ rootDir: dir });
    assert.equal(dirtyResult.findings.length, 1);
    assert.equal(dirtyResult.findings[0].file, 'AGENTS.md');
    assert.equal(dirtyResult.findings[0].line, 1);
    assert.equal(dirtyResult.findings[0].rule, 'personal-home-path');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
