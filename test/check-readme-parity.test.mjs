import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_ROOT_DIR,
  extractDefaultLocale,
  extractMarkdownHeadings,
  runReadmeParityCheck,
} from '../scripts/check-readme-parity.mjs';

const parityScriptPath = fileURLToPath(new URL('../scripts/check-readme-parity.mjs', import.meta.url));
const verifyScriptPath = fileURLToPath(new URL('../scripts/verify.mjs', import.meta.url));

const VALID_EN_README = [
  '# Zapia Manager',
  '',
  '[![CI](https://img.shields.io/github/actions/workflow/status/luascfl/zapia_manager/ci.yml?branch=main&label=CI)](https://github.com/luascfl/zapia_manager/actions/workflows/ci.yml)',
  '[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)',
  '',
  '**English** | [Português (Brasil)](./README.pt-BR.md)',
  '',
  'Summary paragraph.',
  '',
  '## One-Click Install',
  '',
  'Install steps.',
  '',
  '## Configuration',
  '',
  '- **Language**: `en` (default), `auto` (browser locale detection), or `pt-BR` (Brazilian Portuguese).',
  '',
  '```sh',
  '# Comment inside fenced code block should not count as a heading',
  'node scripts/verify.mjs',
  '```',
  '',
  '### Verification Commands',
  '',
  'Commands here.',
  '',
  '## License',
  '',
  'MIT.',
].join('\n');

const VALID_PT_README = [
  '# Zapia Manager',
  '',
  '[![CI](https://img.shields.io/github/actions/workflow/status/luascfl/zapia_manager/ci.yml?branch=main&label=CI)](https://github.com/luascfl/zapia_manager/actions/workflows/ci.yml)',
  '[![Licença: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)',
  '',
  '[English](./README.md) | **Português (Brasil)**',
  '',
  'Parágrafo de resumo.',
  '',
  '## Instalação em um clique',
  '',
  'Passos de instalação.',
  '',
  '## Configuração',
  '',
  '- **Idioma**: `en` (padrão), `auto` (detecção pelo idioma do navegador) ou `pt-BR` (português do Brasil).',
  '',
  '```sh',
  '# Comentário dentro do bloco de código não deve contar como título',
  '# Outro comentário',
  'node scripts/verify.mjs',
  '```',
  '',
  '### Comandos de verificação',
  '',
  'Comandos aqui.',
  '',
  '## Licença',
  '',
  'MIT.',
].join('\n');

const VALID_USERSCRIPT = [
  '// ==UserScript==',
  '// @version 0.5.98',
  '// ==/UserScript==',
  "const SCRIPT_VERSION = '0.5.98';",
  'const DEFAULT_PREFERENCES = Object.freeze({',
  "  locale: 'en',",
  "  prefixes: ['✔', '🟡'],",
  '});',
].join('\n');

function createFixtureRepo(overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'zm-readme-parity-'));
  mkdirSync(join(dir, '.github', 'workflows'), { recursive: true });

  const files = {
    'README.md': VALID_EN_README,
    'README.pt-BR.md': VALID_PT_README,
    'zapia-manager.user.js': VALID_USERSCRIPT,
    '.github/workflows/ci.yml': 'name: CI\n',
    LICENSE: 'MIT License\n',
    ...overrides,
  };

  for (const [relPath, content] of Object.entries(files)) {
    if (content === null) continue;
    const fullPath = join(dir, relPath);
    mkdirSync(join(fullPath, '..'), { recursive: true });
    writeFileSync(fullPath, content, 'utf8');
  }

  return dir;
}

test('runReadmeParityCheck passes on the actual repository root', () => {
  const result = runReadmeParityCheck({ rootDir: DEFAULT_ROOT_DIR });
  assert.deepEqual(result.findings, []);
  assert.equal(result.defaultLocale, 'en');
  assert.ok(result.topLevelSections >= 5);
});

test('extractDefaultLocale extracts locale from DEFAULT_PREFERENCES', () => {
  assert.equal(extractDefaultLocale(VALID_USERSCRIPT), 'en');
  assert.equal(extractDefaultLocale("const DEFAULT_PREFERENCES = { locale: 'pt-BR' };"), 'pt-BR');
  assert.equal(extractDefaultLocale('const OTHER = {};'), null);
});

test('extractMarkdownHeadings ignores hash comments inside fenced code blocks', () => {
  const headings = extractMarkdownHeadings(VALID_PT_README);
  assert.deepEqual(
    headings.map((h) => h.level),
    [1, 2, 2, 3, 2]
  );
});

test('extractMarkdownHeadings handles tilde fences and isolates backtick vs tilde delimiters', () => {
  const markdown = [
    '# Title',
    '',
    '~~~md',
    '## Ignored inside tilde fence',
    '```',
    '## Still ignored because backticks do not close tilde fence',
    '~~~',
    '',
    '## Real Section',
    '',
    '```md',
    '~~~',
    '### Ignored because tildes do not close backtick fence',
    '```',
    '',
    '### Real Subsection',
  ].join('\n');

  assert.deepEqual(extractMarkdownHeadings(markdown), [
    { level: 1, text: 'Title', line: 1 },
    { level: 2, text: 'Real Section', line: 9 },
    { level: 3, text: 'Real Subsection', line: 16 },
  ]);
});

test('runReadmeParityCheck ignores fenced ## lines inside the header section', () => {
  const enWithFencedHeader = VALID_EN_README.replace(
    '# Zapia Manager\n',
    [
      '# Zapia Manager',
      '',
      '```md',
      '## Fenced backtick heading in header',
      '~~~',
      '## Still inside backtick fence',
      '```',
      '',
      '~~~md',
      '## Fenced tilde heading in header',
      '```',
      '## Still inside tilde fence',
      '~~~',
      '',
    ].join('\n')
  );
  const ptWithFencedHeader = VALID_PT_README.replace(
    '# Zapia Manager\n',
    [
      '# Zapia Manager',
      '',
      '~~~md',
      '## Título cercado no cabeçalho',
      '~~~',
      '',
    ].join('\n')
  );

  const dir = createFixtureRepo({
    'README.md': enWithFencedHeader,
    'README.pt-BR.md': ptWithFencedHeader,
  });
  try {
    const result = runReadmeParityCheck({ rootDir: dir });
    assert.deepEqual(result.findings, []);
    assert.equal(result.topLevelSections, 3);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runReadmeParityCheck fails when README.pt-BR.md is missing', () => {
  const dir = createFixtureRepo({ 'README.pt-BR.md': null });
  try {
    const result = runReadmeParityCheck({ rootDir: dir });
    assert.ok(result.findings.some((f) => f.file === 'README.pt-BR.md' && f.rule === 'missing-required-file'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runReadmeParityCheck fails when mutual language switcher links are missing from top header', () => {
  const dir = createFixtureRepo({
    'README.md': VALID_EN_README.replace('**English** | [Português (Brasil)](./README.pt-BR.md)', ''),
    'README.pt-BR.md': VALID_PT_README.replace('[English](./README.md) | **Português (Brasil)**', ''),
  });
  try {
    const result = runReadmeParityCheck({ rootDir: dir });
    const rules = result.findings.map((f) => `${f.file}:${f.rule}`);
    assert.ok(rules.includes('README.md:missing-language-switcher'));
    assert.ok(rules.includes('README.pt-BR.md:missing-language-switcher'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runReadmeParityCheck fails when CI or MIT license badges are missing', () => {
  const dir = createFixtureRepo({
    'README.md': VALID_EN_README.replace(/^\[!\[CI\].*$/m, ''),
    'README.pt-BR.md': VALID_PT_README.replace(/^\[!\[Licença: MIT\].*$/m, ''),
  });
  try {
    const result = runReadmeParityCheck({ rootDir: dir });
    const rules = result.findings.map((f) => `${f.file}:${f.rule}`);
    assert.ok(rules.includes('README.md:missing-ci-badge'));
    assert.ok(rules.includes('README.pt-BR.md:missing-license-badge'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runReadmeParityCheck fails when top-level section counts or heading structures diverge', () => {
  const dir = createFixtureRepo({
    'README.pt-BR.md': `${VALID_PT_README}\n\n## Seção Extra\n\nConteúdo extra.\n`,
  });
  try {
    const result = runReadmeParityCheck({ rootDir: dir });
    const ruleIds = new Set(result.findings.map((f) => f.rule));
    assert.ok(ruleIds.has('section-count-mismatch'));
    assert.ok(ruleIds.has('heading-structure-mismatch'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runReadmeParityCheck fails when either README misstates the default locale', () => {
  const dir = createFixtureRepo({
    'README.md': VALID_EN_README.replace(
      '- **Language**: `en` (default), `auto` (browser locale detection), or `pt-BR` (Brazilian Portuguese).',
      '- **Language**: `auto` (browser default), `en`, or `pt-BR`.'
    ),
    'README.pt-BR.md': VALID_PT_README.replace(
      '- **Idioma**: `en` (padrão), `auto` (detecção pelo idioma do navegador) ou `pt-BR` (português do Brasil).',
      '- **Idioma**: `auto` (padrão do navegador), `en` ou `pt-BR`.'
    ),
  });
  try {
    const result = runReadmeParityCheck({ rootDir: dir });
    const rules = result.findings.map((f) => `${f.file}:${f.rule}`);
    assert.ok(rules.includes('README.md:default-locale-mismatch'));
    assert.ok(rules.includes('README.md:wrong-default-locale'));
    assert.ok(rules.includes('README.pt-BR.md:default-locale-mismatch'));
    assert.ok(rules.includes('README.pt-BR.md:wrong-default-locale'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('CLI exits 0 on valid fixture and non-zero on invalid fixture', () => {
  const validDir = createFixtureRepo();
  const invalidDir = createFixtureRepo({ 'README.pt-BR.md': null });
  try {
    const okResult = spawnSync(process.execPath, [parityScriptPath, validDir], { encoding: 'utf8' });
    assert.equal(okResult.status, 0, okResult.stderr || okResult.stdout);
    assert.match(okResult.stdout, /README parity check passed/);

    const failResult = spawnSync(process.execPath, [parityScriptPath, invalidDir], { encoding: 'utf8' });
    assert.notEqual(failResult.status, 0);
    assert.match(failResult.stderr, /missing-required-file/);
  } finally {
    rmSync(validDir, { recursive: true, force: true });
    rmSync(invalidDir, { recursive: true, force: true });
  }
});

test('scripts/verify.mjs runs scripts/check-readme-parity.mjs when present and fails if parity breaks', () => {
  const dir = createFixtureRepo({
    '.githooks/pre-commit': '#!/usr/bin/env bash\nset -euo pipefail\necho ok\n',
    'scripts/check-version.mjs': 'console.log("Version verified: 0.5.98");\n',
    'scripts/check-hygiene.mjs': 'console.log("Hygiene check passed (0 files scanned).");\n',
    'scripts/check-readme-parity.mjs': 'console.error("README parity failed"); process.exit(1);\n',
    'test/alpha.test.mjs': "import test from 'node:test';\ntest('ok', () => {});\n",
  });
  try {
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const result = spawnSync(process.execPath, [verifyScriptPath, dir], {
      cwd: tmpdir(),
      encoding: 'utf8',
      env,
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /README parity failed|check-readme-parity/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
