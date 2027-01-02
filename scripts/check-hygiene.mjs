import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));

const IGNORED_PREFIXES = ['.git/', '.context/graphify-out/', 'node_modules/'];
const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.zip', '.gz', '.woff', '.woff2',
]);

// Assemble forbidden literal tokens dynamically so this file does not self-match raw grep scans.
const PERSONAL_HOME_TOKEN = ['/', 'home', '/', 'lucas'].join('');
const CODEX_REPO_TOKEN = ['codex', '_', 'luascfl'].join('');
const SUPER_MCP_TOKEN = ['super', '_', 'mcp', '_', 'servers'].join('');
const JARVIS_SCRIPT_TOKEN = ['jarvis', '.', 'py'].join('');
const NPM_RUN_TOKEN = ['npm', ' ', 'run'].join('');
const NPM_INSTALL_TOKEN = ['npm', ' ', 'install'].join('');
const HUSKY_TOKEN = ['hus', 'ky'].join('');
const UNFILLED_STATUS_TOKEN = ['status:', ' ', 'unfilled'].join('');
const ADD_CONTENT_TOKEN = ['_Add descriptive', ' content here'].join('');
const REPLACE_FLOW_TOKEN = ['*Replace with', ' actual'].join('');
const RAW_MAIN_USERSCRIPT_TOKEN = [
  'raw',
  '.githubusercontent.com/',
  'luascfl/zapia_manager/main/',
  'zapia-manager.user.js',
].join('');

const GLOBAL_RULES = [
  {
    id: 'personal-home-path',
    message: 'Personal local home path found',
    regex: new RegExp(PERSONAL_HOME_TOKEN, 'i'),
  },
  {
    id: 'private-codex-repo',
    message: 'Private repository reference found',
    regex: new RegExp(CODEX_REPO_TOKEN, 'i'),
  },
  {
    id: 'private-mcp-repo',
    message: 'Private MCP server reference found',
    regex: new RegExp(SUPER_MCP_TOKEN, 'i'),
  },
  {
    id: 'private-jarvis-script',
    message: 'Private helper script reference found',
    regex: new RegExp(JARVIS_SCRIPT_TOKEN, 'i'),
  },
  {
    id: 'raw-main-userscript-url',
    message: 'Raw main branch userscript URL found; use GitHub Releases latest asset URL instead',
    regex: new RegExp(RAW_MAIN_USERSCRIPT_TOKEN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
  },
];

const DOC_RULES = [
  {
    id: 'unfilled-status',
    message: 'Unfilled scaffold frontmatter marker found',
    regex: new RegExp(`^\\s*status:\\s*${UNFILLED_STATUS_TOKEN.split(' ')[1]}\\s*$`, 'i'),
  },
  {
    id: 'unfilled-placeholder-comment',
    message: 'Unfilled scaffold placeholder line found',
    regex: new RegExp(ADD_CONTENT_TOKEN),
  },
  {
    id: 'unfilled-replace-prompt',
    message: 'Unfilled scaffold replacement prompt found',
    regex: new RegExp(REPLACE_FLOW_TOKEN.replace('*', '\\*')),
  },
  {
    id: 'bracketed-template-placeholder',
    message: 'Unfilled bracketed template placeholder found',
    regex: /\[(?:Describe [^\]]+|List [^\]]+|How [^\]]+|Where\/how [^\]]+|Yes\/No[^\]]*|RBAC[^\]]*|Admin[^\]]*|Public[^\]]*|API Key[^\]]*|ServiceName|TypeName|EnumName|Term|Service|Purpose|Description|Duration|security contact)\]/,
  },
  {
    id: 'fictional-npm-run',
    message: 'Fictional npm script command in zero-dependency repository',
    regex: new RegExp(`\\b${NPM_RUN_TOKEN.replace(' ', '\\s+')}\\b`, 'i'),
  },
  {
    id: 'fictional-npm-install',
    message: 'Fictional npm install command in zero-dependency repository',
    regex: new RegExp(`\\b${NPM_INSTALL_TOKEN.replace(' ', '\\s+')}\\b`, 'i'),
  },
  {
    id: 'fictional-husky',
    message: 'Fictional husky reference in zero-dependency repository',
    regex: new RegExp(`\\b${HUSKY_TOKEN}\\b`, 'i'),
  },
];

function toPosixRelativePath(rootDir, fullPath) {
  return relative(rootDir, fullPath).split(sep).join('/');
}

function shouldSkipPath(relPath) {
  if (IGNORED_PREFIXES.some((prefix) => relPath.startsWith(prefix))) return true;
  if (BINARY_EXTENSIONS.has(extname(relPath).toLowerCase())) return true;
  return false;
}

export function listFilesToScan(rootDir = DEFAULT_ROOT_DIR) {
  const resolvedRoot = resolve(rootDir);
  if (existsSync(join(resolvedRoot, '.git'))) {
    const gitResult = spawnSync('git', ['ls-files', '-z'], {
      cwd: resolvedRoot,
      encoding: 'utf8',
    });
    if (!gitResult.error && gitResult.status === 0) {
      return gitResult.stdout
        .split('\0')
        .filter(Boolean)
        .filter((relPath) => !shouldSkipPath(relPath) && existsSync(join(resolvedRoot, relPath)))
        .sort();
    }
  }

  const results = [];
  function walk(currentDir) {
    const entries = readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(currentDir, entry.name);
      const relPath = toPosixRelativePath(resolvedRoot, fullPath);
      if (entry.isDirectory()) {
        if (!shouldSkipPath(`${relPath}/`)) {
          walk(fullPath);
        }
      } else if (entry.isFile() && !shouldSkipPath(relPath)) {
        results.push(relPath);
      }
    }
  }
  walk(resolvedRoot);
  return results.sort();
}

export function scanContent(relPath, content) {
  if (content.includes('\0')) return [];
  const isDocFile = relPath.endsWith('.md');
  const rules = isDocFile ? [...GLOBAL_RULES, ...DOC_RULES] : GLOBAL_RULES;
  const findings = [];
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (const rule of rules) {
      if (rule.regex.test(line)) {
        findings.push({
          file: relPath,
          line: i + 1,
          rule: rule.id,
          message: rule.message,
          snippet: line.trim().slice(0, 120),
        });
      }
    }
  }

  return findings;
}

export function runHygieneCheck({ rootDir = DEFAULT_ROOT_DIR } = {}) {
  const resolvedRoot = resolve(rootDir);
  const files = listFilesToScan(resolvedRoot);
  const findings = [];

  for (const relPath of files) {
    const fullPath = join(resolvedRoot, relPath);
    const content = readFileSync(fullPath, 'utf8');
    findings.push(...scanContent(relPath, content));
  }

  return {
    rootDir: resolvedRoot,
    scannedFiles: files.length,
    findings,
  };
}

const isDirectRun = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const rootArg = process.argv[2];
  const result = runHygieneCheck({ rootDir: rootArg ? resolve(rootArg) : DEFAULT_ROOT_DIR });
  if (result.findings.length > 0) {
    for (const finding of result.findings) {
      console.error(`${finding.file}:${finding.line}: [${finding.rule}] ${finding.message} -> ${finding.snippet}`);
    }
    console.error(`Hygiene check failed with ${result.findings.length} violation(s).`);
    process.exit(1);
  }
  console.log(`Hygiene check passed (${result.scannedFiles} files scanned).`);
}
