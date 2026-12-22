import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ENDPOINT, normalizeCdpEndpoint } from './cdp-client.mjs';

export const MIN_NODE_MAJOR = 22;
export const DEFAULT_ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));
export const HOOKS_PATH = '.githooks';

const USAGE = [
  'Usage: node scripts/setup-dev.mjs [options]',
  '',
  'Options:',
  '  --non-interactive     Skip interactive prompts and keep existing/default settings',
  '  --endpoint <URL>      Persist a custom ZAPIA_CDP_ENDPOINT in local .env',
  '  --check-cdp           Verify connectivity to the configured CDP endpoint',
  '  --help, -h            Show this help message',
].join('\n');

export function parseSetupArgs(argv = []) {
  let nonInteractive = false;
  let endpoint = null;
  let checkCdp = false;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--non-interactive') {
      nonInteractive = true;
      continue;
    }
    if (arg === '--check-cdp') {
      checkCdp = true;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    if (arg === '--endpoint') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(`Missing value for --endpoint.\n\n${USAGE}`);
      }
      endpoint = normalizeCdpEndpoint(value);
      i += 1;
      continue;
    }
    if (arg.startsWith('--endpoint=')) {
      const value = arg.slice('--endpoint='.length);
      if (!value) {
        throw new Error(`Missing value for --endpoint.\n\n${USAGE}`);
      }
      endpoint = normalizeCdpEndpoint(value);
      continue;
    }
    throw new Error(`Unknown argument: ${arg}\n\n${USAGE}`);
  }

  return { nonInteractive, endpoint, checkCdp, help };
}

export function validateNodeVersion(versionString = process.versions.node) {
  const match = String(versionString ?? '').match(/^(\d+)\.(\d+)\.(\d+)/);
  const major = match ? Number(match[1]) : 0;
  if (major < MIN_NODE_MAJOR) {
    throw new Error(
      `Node.js ${MIN_NODE_MAJOR}+ is required (detected v${versionString}). Please upgrade Node.js and re-run setup.`,
    );
  }
  return { version: String(versionString), major };
}

export function readEnvEndpoint(envFilePath) {
  if (!existsSync(envFilePath)) return null;
  const content = readFileSync(envFilePath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^ZAPIA_CDP_ENDPOINT\s*=\s*(.*)$/);
    if (match) {
      const rawValue = match[1].trim().replace(/^['"]|['"]$/g, '');
      if (!rawValue) return null;
      try {
        return normalizeCdpEndpoint(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return null;
}

export function upsertEnvEndpoint(envFilePath, endpoint) {
  const normalized = normalizeCdpEndpoint(endpoint);
  const hasFile = existsSync(envFilePath);

  if (!hasFile) {
    if (normalized === DEFAULT_ENDPOINT) {
      return { changed: false, created: false, value: normalized };
    }
    writeFileSync(envFilePath, `ZAPIA_CDP_ENDPOINT=${normalized}\n`, 'utf8');
    return { changed: true, created: true, value: normalized };
  }

  const original = readFileSync(envFilePath, 'utf8');
  const newline = original.includes('\r\n') ? '\r\n' : '\n';
  const lines = original.split(/\r?\n/);
  const hasTrailingNewline = original.endsWith('\n');
  if (hasTrailingNewline && lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  let foundIndex = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (/^\s*ZAPIA_CDP_ENDPOINT\s*=/.test(lines[i])) {
      foundIndex = i;
      break;
    }
  }

  if (foundIndex === -1 && normalized === DEFAULT_ENDPOINT) {
    return { changed: false, created: false, value: normalized };
  }

  const targetLine = `ZAPIA_CDP_ENDPOINT=${normalized}`;
  if (foundIndex >= 0) {
    if (lines[foundIndex].trim() === targetLine) {
      return { changed: false, created: false, value: normalized };
    }
    lines[foundIndex] = targetLine;
  } else {
    lines.push(targetLine);
  }

  const updated = `${lines.join(newline)}${newline}`;
  if (updated === original) {
    return { changed: false, created: false, value: normalized };
  }
  writeFileSync(envFilePath, updated, 'utf8');
  return { changed: true, created: false, value: normalized };
}

export function configureGitHooks(rootDir) {
  const readResult = spawnSync('git', ['config', '--local', '--get', 'core.hooksPath'], {
    cwd: rootDir,
    encoding: 'utf8',
  });
  if (readResult.error) {
    throw new Error(`Failed to invoke git: ${readResult.error.message}`);
  }
  const current = readResult.status === 0 ? readResult.stdout.trim() : '';
  if (current === HOOKS_PATH) {
    return { status: 'unchanged', hooksPath: HOOKS_PATH };
  }

  const writeResult = spawnSync('git', ['config', '--local', 'core.hooksPath', HOOKS_PATH], {
    cwd: rootDir,
    encoding: 'utf8',
  });
  if (writeResult.error || writeResult.status !== 0) {
    throw new Error(
      `Failed to set git core.hooksPath to ${HOOKS_PATH}: ${writeResult.stderr?.trim() || writeResult.error?.message || 'unknown error'}`,
    );
  }
  return { status: 'updated', previous: current || null, hooksPath: HOOKS_PATH };
}

export async function checkCdpConnectivity(endpoint, { fetchImpl = globalThis.fetch, timeoutMs = 2000 } = {}) {
  const normalized = normalizeCdpEndpoint(endpoint);
  try {
    const response = await fetchImpl(`${normalized}/json/version`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      return { reachable: false, endpoint: normalized, reason: `HTTP ${response.status}` };
    }
    const payload = await response.json().catch(() => ({}));
    return {
      reachable: true,
      endpoint: normalized,
      browser: payload?.Browser ?? null,
    };
  } catch (error) {
    return {
      reachable: false,
      endpoint: normalized,
      reason: error?.message || 'connection failed',
    };
  }
}

export async function runSetup({
  argv = [],
  rootDir = DEFAULT_ROOT_DIR,
  nodeVersion = process.versions.node,
  env = process.env,
  input = process.stdin,
  output = process.stdout,
  fetchImpl = globalThis.fetch,
  log = console.log,
} = {}) {
  const options = parseSetupArgs(argv);
  if (options.help) {
    log(USAGE);
    return { help: true };
  }

  const resolvedRoot = resolve(rootDir);
  const nodeInfo = validateNodeVersion(nodeVersion);
  const hooksResult = configureGitHooks(resolvedRoot);

  const envFilePath = join(resolvedRoot, '.env');
  const existingEnvEndpoint = readEnvEndpoint(envFilePath);
  const currentEndpoint = options.endpoint
    ?? existingEnvEndpoint
    ?? (typeof env?.ZAPIA_CDP_ENDPOINT === 'string' && env.ZAPIA_CDP_ENDPOINT.trim()
      ? normalizeCdpEndpoint(env.ZAPIA_CDP_ENDPOINT)
      : DEFAULT_ENDPOINT);

  const isInteractive = !options.nonInteractive && Boolean(input?.isTTY);
  let selectedEndpoint = currentEndpoint;
  let shouldCheckCdp = options.checkCdp;

  if (isInteractive) {
    const rl = createInterface({ input, output });
    try {
      if (!options.endpoint) {
        const answer = await rl.question(
          `CDP endpoint [${currentEndpoint}] (press Enter to keep): `,
        );
        const trimmed = answer.trim();
        if (trimmed) {
          selectedEndpoint = normalizeCdpEndpoint(trimmed);
        }
      }
      if (!options.checkCdp) {
        const probeAnswer = await rl.question(
          `Check CDP connectivity at ${selectedEndpoint} now? [y/N]: `,
        );
        shouldCheckCdp = /^(?:y|yes)$/i.test(probeAnswer.trim());
      }
    } finally {
      rl.close();
    }
  }

  let envResult = { changed: false, created: false, value: selectedEndpoint };
  const shouldPersistEnv = Boolean(options.endpoint)
    || selectedEndpoint !== currentEndpoint
    || (existingEnvEndpoint !== null && selectedEndpoint !== existingEnvEndpoint);
  if (shouldPersistEnv) {
    envResult = upsertEnvEndpoint(envFilePath, selectedEndpoint);
  }

  let cdpResult = null;
  if (shouldCheckCdp) {
    cdpResult = await checkCdpConnectivity(selectedEndpoint, { fetchImpl });
  }

  const summaryLines = [
    'Zapia Manager development setup complete:',
    `- Node.js: v${nodeInfo.version} (OK, requires >= ${MIN_NODE_MAJOR})`,
    `- Git hooks: core.hooksPath=${hooksResult.hooksPath} (${hooksResult.status})`,
    `- CDP endpoint: ${selectedEndpoint}${envResult.changed ? ' (saved to .env)' : existingEnvEndpoint ? ' (from .env)' : ' (default)'}`,
  ];
  if (cdpResult) {
    summaryLines.push(
      cdpResult.reachable
        ? `- CDP check: reachable${cdpResult.browser ? ` (${cdpResult.browser})` : ''}`
        : `- CDP check: unreachable (${cdpResult.reason})`,
    );
  }
  summaryLines.push('- Next step: run `node scripts/verify.mjs` to run all local checks.');
  log(summaryLines.join('\n'));

  return {
    help: false,
    node: nodeInfo,
    hooks: hooksResult,
    endpoint: selectedEndpoint,
    env: envResult,
    cdp: cdpResult,
  };
}

const isDirectRun = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  try {
    await runSetup({ argv: process.argv.slice(2) });
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
