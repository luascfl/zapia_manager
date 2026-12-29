import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));

function comparePosixPaths(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function toPosixRelativePath(rootDir, fullPath) {
  return relative(rootDir, fullPath).split(sep).join('/');
}

function collectFilesByExtension(rootDir, subdir, extension) {
  const startDir = join(rootDir, subdir);
  if (!existsSync(startDir)) {
    throw new Error(`Required directory not found: ${subdir}`);
  }

  const results = [];
  function walk(currentDir) {
    const entries = readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(extension)) {
        results.push(toPosixRelativePath(rootDir, fullPath));
      }
    }
  }

  walk(startDir);
  results.sort(comparePosixPaths);
  return results;
}

export function discoverFiles(rootDir = DEFAULT_ROOT_DIR) {
  const resolvedRoot = resolve(rootDir);
  const userscriptPath = 'zapia-manager.user.js';

  if (!existsSync(join(resolvedRoot, userscriptPath))) {
    throw new Error(`Required userscript not found: ${userscriptPath}`);
  }

  const scriptFiles = collectFilesByExtension(resolvedRoot, 'scripts', '.mjs');
  if (scriptFiles.length === 0) {
    throw new Error('No .mjs files discovered under scripts/');
  }

  const scriptShellFiles = collectFilesByExtension(resolvedRoot, 'scripts', '.sh');

  const testMjsFiles = collectFilesByExtension(resolvedRoot, 'test', '.mjs');
  if (testMjsFiles.length === 0) {
    throw new Error('No .mjs files discovered under test/');
  }

  const testFiles = testMjsFiles.filter((filePath) => filePath.endsWith('.test.mjs'));
  if (testFiles.length === 0) {
    throw new Error('No *.test.mjs files discovered under test/');
  }

  return {
    rootDir: resolvedRoot,
    userscriptPath,
    scriptFiles,
    shellScriptFiles: ['.githooks/pre-commit', ...scriptShellFiles],
    testMjsFiles,
    syntaxCheckFiles: [userscriptPath, ...scriptFiles, ...testMjsFiles],
    testFiles,
  };
}

function runCommand(command, args, { cwd, stdio = 'inherit' }) {
  const result = spawnSync(command, args, { cwd, stdio });
  if (result.error) {
    throw new Error(`Failed to run "${command} ${args.join(' ')}": ${result.error.message}`);
  }
  if (result.status !== 0) {
    const error = new Error(`Command failed (${result.status ?? 1}): ${command} ${args.join(' ')}`);
    error.exitCode = result.status ?? 1;
    throw error;
  }
}

export function runVerify({ rootDir = DEFAULT_ROOT_DIR, stdio = 'inherit' } = {}) {
  const discovered = discoverFiles(rootDir);
  const cwd = discovered.rootDir;

  for (const filePath of discovered.shellScriptFiles) {
    runCommand('bash', ['-n', filePath], { cwd, stdio });
  }

  for (const filePath of discovered.syntaxCheckFiles) {
    runCommand(process.execPath, ['--check', filePath], { cwd, stdio });
  }

  runCommand(process.execPath, ['scripts/check-version.mjs'], { cwd, stdio });
  runCommand(process.execPath, ['scripts/check-hygiene.mjs'], { cwd, stdio });
  if (existsSync(join(cwd, 'scripts/check-readme-parity.mjs'))) {
    runCommand(process.execPath, ['scripts/check-readme-parity.mjs'], { cwd, stdio });
  }
  runCommand(process.execPath, ['--test', ...discovered.testFiles], { cwd, stdio });

  return discovered;
}

const isDirectRun = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  try {
    const rootArg = process.argv[2];
    runVerify({ rootDir: rootArg ? resolve(rootArg) : DEFAULT_ROOT_DIR });
  } catch (error) {
    console.error(error.message);
    process.exit(error.exitCode ?? 1);
  }
}
