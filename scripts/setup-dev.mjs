import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ENDPOINT, normalizeCdpEndpoint, readEnvEndpoint } from './cdp-client.mjs';

export { readEnvEndpoint };

export const MIN_NODE_MAJOR = 22;
export const DEFAULT_ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));
export const HOOKS_PATH = '.githooks';
export const SUPPORTED_LOCALES = ['en', 'pt-BR'];

const MESSAGES = {
  en: {
    usage: [
      'Usage: node scripts/setup-dev.mjs [options]',
      '',
      'Options:',
      '  --non-interactive     Skip interactive prompts and keep existing/default settings',
      '  --endpoint <URL>      Persist a custom ZAPIA_CDP_ENDPOINT in local .env',
      '  --check-cdp           Verify connectivity to the configured CDP endpoint',
      '  --lang, -l <locale>   Output language: en or pt-BR (default: auto/en)',
      '  --help, -h            Show this help message',
    ].join('\n'),
    nodeVersionError: (minMajor, version) =>
      `Node.js ${minMajor}+ is required (detected v${version}). Please upgrade Node.js and re-run setup.`,
    gitInvokeError: (reason) => `Failed to invoke git: ${reason}`,
    gitHooksConfigError: (hooksPath, reason) =>
      `Failed to set git core.hooksPath=${hooksPath}: ${reason}`,
    unknownError: 'unknown error',
    promptEndpoint: (currentEndpoint) =>
      `CDP endpoint [${currentEndpoint}] (press Enter to keep): `,
    promptCheckCdp: (selectedEndpoint) =>
      `Check CDP connectivity at ${selectedEndpoint} now? [y/N]: `,
    summaryHeader: 'Zapia Manager development setup complete:',
    summaryNode: (version, minMajor) =>
      `- Node.js: v${version} (OK, requires >= ${minMajor})`,
    summaryHooks: (hooksPath, status) =>
      `- Git hooks: core.hooksPath=${hooksPath} (${status})`,
    summaryEndpoint: (selectedEndpoint, source) => {
      const suffix = source === 'saved'
        ? ' (saved to .env)'
        : source === 'env-file'
          ? ' (from .env)'
          : ' (default)';
      return `- CDP endpoint: ${selectedEndpoint}${suffix}`;
    },
    summaryCdpReachable: (browser) =>
      `- CDP check: reachable${browser ? ` (${browser})` : ''}`,
    summaryCdpUnreachable: (reason) => `- CDP check: unreachable (${reason})`,
    summaryNextStep: '- Next step: run `node scripts/verify.mjs` to run all local checks.',
  },
  'pt-BR': {
    usage: [
      'Uso: node scripts/setup-dev.mjs [options]',
      '',
      'Opções:',
      '  --non-interactive     Pula os prompts interativos e mantém as configurações atuais/padrão',
      '  --endpoint <URL>      Salva um ZAPIA_CDP_ENDPOINT personalizado no arquivo .env local',
      '  --check-cdp           Verifica a conectividade com o endpoint CDP configurado',
      '  --lang, -l <locale>   Idioma da saída: en ou pt-BR (padrão: automático/en)',
      '  --help, -h            Mostra esta mensagem de ajuda',
    ].join('\n'),
    nodeVersionError: (minMajor, version) =>
      `Node.js ${minMajor}+ é obrigatório (detectado v${version}). Atualize o Node.js e execute o setup novamente.`,
    gitInvokeError: (reason) => `Falha ao executar o git: ${reason}`,
    gitHooksConfigError: (hooksPath, reason) =>
      `Falha ao configurar git core.hooksPath=${hooksPath}: ${reason}`,
    unknownError: 'erro desconhecido',
    promptEndpoint: (currentEndpoint) =>
      `Endpoint CDP [${currentEndpoint}] (pressione Enter para manter): `,
    promptCheckCdp: (selectedEndpoint) =>
      `Verificar conectividade CDP em ${selectedEndpoint} agora? [s/N]: `,
    summaryHeader: 'Configuração de desenvolvimento do Zapia Manager concluída:',
    summaryNode: (version, minMajor) =>
      `- Node.js: v${version} (OK, requer >= ${minMajor})`,
    summaryHooks: (hooksPath, status) => {
      const localizedStatus = status === 'updated'
        ? 'atualizado'
        : status === 'unchanged'
          ? 'inalterado'
          : status;
      return `- Git hooks: core.hooksPath=${hooksPath} (${localizedStatus})`;
    },
    summaryEndpoint: (selectedEndpoint, source) => {
      const suffix = source === 'saved'
        ? ' (salvo em .env)'
        : source === 'env-file'
          ? ' (de .env)'
          : ' (padrão)';
      return `- Endpoint CDP: ${selectedEndpoint}${suffix}`;
    },
    summaryCdpReachable: (browser) =>
      `- Verificação CDP: acessível${browser ? ` (${browser})` : ''}`,
    summaryCdpUnreachable: (reason) => `- Verificação CDP: inacessível (${reason})`,
    summaryNextStep: '- Próximo passo: execute `node scripts/verify.mjs` para rodar todas as verificações locais.',
  },
};

export function normalizeLocale(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const base = trimmed.split(/[.@]/)[0].trim().replace(/_/g, '-').toLowerCase();
  if (base === 'pt' || base === 'pt-br') return 'pt-BR';
  if (base === 'en' || base.startsWith('en-')) return 'en';
  return null;
}

export function resolveSetupLocale({ lang = null, env = process.env } = {}) {
  if (lang !== null && lang !== undefined) {
    const normalized = normalizeLocale(String(lang));
    if (!normalized) {
      throw new Error(
        `Unsupported language "${lang}". Supported values: ${SUPPORTED_LOCALES.join(', ')}.`,
      );
    }
    return normalized;
  }

  const candidates = [env?.ZAPIA_LANG, env?.LC_ALL, env?.LC_MESSAGES, env?.LANG];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return normalizeLocale(candidate) ?? 'en';
    }
  }
  return 'en';
}

function getMessages(lang = 'en') {
  return MESSAGES[lang] ?? MESSAGES.en;
}

export function formatUsage(lang = 'en') {
  return getMessages(lang).usage;
}

const USAGE = formatUsage('en');

export function parseSetupArgs(argv = []) {
  let nonInteractive = false;
  let endpoint = null;
  let checkCdp = false;
  let help = false;
  let lang = null;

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
    if (arg === '--lang' || arg === '-l') {
      const value = argv[i + 1];
      if (!value || value.startsWith('-')) {
        throw new Error(`Missing value for ${arg}.\n\n${USAGE}`);
      }
      const normalized = normalizeLocale(value);
      if (!normalized) {
        throw new Error(
          `Unsupported language "${value}". Supported values: ${SUPPORTED_LOCALES.join(', ')}.\n\n${USAGE}`,
        );
      }
      lang = normalized;
      i += 1;
      continue;
    }
    if (arg.startsWith('--lang=') || arg.startsWith('-l=')) {
      const flag = arg.startsWith('--lang=') ? '--lang' : '-l';
      const value = arg.slice(flag.length + 1);
      if (!value) {
        throw new Error(`Missing value for ${flag}.\n\n${USAGE}`);
      }
      const normalized = normalizeLocale(value);
      if (!normalized) {
        throw new Error(
          `Unsupported language "${value}". Supported values: ${SUPPORTED_LOCALES.join(', ')}.\n\n${USAGE}`,
        );
      }
      lang = normalized;
      continue;
    }
    throw new Error(`Unknown argument: ${arg}\n\n${USAGE}`);
  }

  return { nonInteractive, endpoint, checkCdp, help, lang };
}

export function validateNodeVersion(versionString = process.versions.node, { lang = 'en' } = {}) {
  const match = String(versionString ?? '').match(/^(\d+)\.(\d+)\.(\d+)/);
  const major = match ? Number(match[1]) : 0;
  if (major < MIN_NODE_MAJOR) {
    throw new Error(getMessages(lang).nodeVersionError(MIN_NODE_MAJOR, versionString));
  }
  return { version: String(versionString), major };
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

export function configureGitHooks(rootDir, { lang = 'en' } = {}) {
  const messages = getMessages(lang);
  const readResult = spawnSync('git', ['config', '--local', '--get', 'core.hooksPath'], {
    cwd: rootDir,
    encoding: 'utf8',
  });
  if (readResult.error) {
    throw new Error(messages.gitInvokeError(readResult.error.message));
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
    const reason = writeResult.stderr?.trim() || writeResult.error?.message || messages.unknownError;
    throw new Error(messages.gitHooksConfigError(HOOKS_PATH, reason));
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
  const lang = resolveSetupLocale({ lang: options.lang, env });
  const messages = getMessages(lang);

  if (options.help) {
    log(messages.usage);
    return { help: true, lang };
  }

  const resolvedRoot = resolve(rootDir);
  const nodeInfo = validateNodeVersion(nodeVersion, { lang });
  const hooksResult = configureGitHooks(resolvedRoot, { lang });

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
        const answer = await rl.question(messages.promptEndpoint(currentEndpoint));
        const trimmed = answer.trim();
        if (trimmed) {
          selectedEndpoint = normalizeCdpEndpoint(trimmed);
        }
      }
      if (!options.checkCdp) {
        const probeAnswer = await rl.question(messages.promptCheckCdp(selectedEndpoint));
        const confirmPattern = lang === 'pt-BR' ? /^(?:y|yes|s|sim)$/i : /^(?:y|yes)$/i;
        shouldCheckCdp = confirmPattern.test(probeAnswer.trim());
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

  const endpointSource = envResult.changed
    ? 'saved'
    : existingEnvEndpoint
      ? 'env-file'
      : 'default';
  const summaryLines = [
    messages.summaryHeader,
    messages.summaryNode(nodeInfo.version, MIN_NODE_MAJOR),
    messages.summaryHooks(hooksResult.hooksPath, hooksResult.status),
    messages.summaryEndpoint(selectedEndpoint, endpointSource),
  ];
  if (cdpResult) {
    summaryLines.push(
      cdpResult.reachable
        ? messages.summaryCdpReachable(cdpResult.browser)
        : messages.summaryCdpUnreachable(cdpResult.reason),
    );
  }
  summaryLines.push(messages.summaryNextStep);
  log(summaryLines.join('\n'));

  return {
    help: false,
    lang,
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
