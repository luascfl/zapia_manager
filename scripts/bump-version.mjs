import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HEADER_VERSION_RE = /^(\/\/\s*@version\s+)(\S+)/m;
const RUNTIME_VERSION_RE = /^(\s*const\s+SCRIPT_VERSION\s*=\s*['"])([^'"]+)(['"]\s*;?)/m;
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;

export function extractVersions(src) {
  const header = src.match(HEADER_VERSION_RE)?.[2] ?? null;
  const runtime = src.match(RUNTIME_VERSION_RE)?.[2] ?? null;
  return { header, runtime };
}

export function validateUserscriptVersions(src) {
  const { header, runtime } = extractVersions(src);
  if (!header || !runtime) {
    throw new Error('Failed to extract @version or SCRIPT_VERSION from userscript source');
  }
  if (header !== runtime) {
    throw new Error(`Version mismatch: @version (${header}) !== SCRIPT_VERSION (${runtime})`);
  }
  return { header, runtime, version: header };
}

export function incrementPatchVersion(version) {
  const match = String(version ?? '').match(SEMVER_RE);
  if (!match) {
    throw new Error(`Invalid semantic version (expected X.Y.Z): ${version}`);
  }
  const [, major, minor, patch] = match;
  return `${major}.${minor}.${Number(patch) + 1}`;
}

export function bumpUserscriptSource(src) {
  const { header } = validateUserscriptVersions(src);

  const nextVersion = incrementPatchVersion(header);
  const updated = src
    .replace(HEADER_VERSION_RE, `$1${nextVersion}`)
    .replace(RUNTIME_VERSION_RE, `$1${nextVersion}$3`);

  const verified = extractVersions(updated);
  if (verified.header !== nextVersion || verified.runtime !== nextVersion) {
    throw new Error(`Failed to update version cleanly to ${nextVersion}`);
  }

  return { previousVersion: header, nextVersion, source: updated };
}

function parseArgs(argv) {
  let sinceRef = null;
  let targetPath = null;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--if-unchanged-since') {
      sinceRef = argv[i + 1] ?? '';
      i += 1;
      continue;
    }
    if (!targetPath) {
      targetPath = arg;
      continue;
    }
    throw new Error(`Unexpected argument: ${arg}`);
  }
  return { sinceRef, targetPath };
}

function readPreviousSource(gitRef, filePath) {
  if (!gitRef || /^0+$/.test(gitRef)) return null;
  const cwd = dirname(resolve(filePath));
  try {
    const repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd,
      encoding: 'utf8',
    }).trim();
    const relPath = relative(repoRoot, resolve(filePath));
    return execFileSync('git', ['show', `${gitRef}:${relPath}`], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
  } catch {
    return null;
  }
}

function main() {
  const defaultPath = fileURLToPath(new URL('../zapia-manager.user.js', import.meta.url));
  const { sinceRef, targetPath } = parseArgs(process.argv.slice(2));
  const resolvedPath = resolve(targetPath ?? defaultPath);
  const currentSource = readFileSync(resolvedPath, 'utf8');

  if (sinceRef) {
    const previousSource = readPreviousSource(sinceRef, resolvedPath);
    if (previousSource !== null) {
      const oldVersions = extractVersions(previousSource);
      const currentVersions = extractVersions(currentSource);
      if (oldVersions.header && currentVersions.header && oldVersions.header !== currentVersions.header) {
        console.log(`Version already bumped: ${oldVersions.header} -> ${currentVersions.header}`);
        return;
      }
    }
  }

  const { previousVersion, nextVersion, source } = bumpUserscriptSource(currentSource);
  writeFileSync(resolvedPath, source, 'utf8');
  console.log(`Bumped version: ${previousVersion} -> ${nextVersion}`);
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
