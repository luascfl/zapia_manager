import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_ROOT_DIR = fileURLToPath(new URL('..', import.meta.url));

const SUPPORTED_LOCALES = ['en', 'auto', 'pt-BR'];

const CI_BADGE_REGEX =
  /\[!\[[^\]]*\]\(https:\/\/img\.shields\.io\/github\/actions\/workflow\/status\/luascfl\/zapia_manager\/ci\.yml(?:\?[^)]*)?\)\]\(https:\/\/github\.com\/luascfl\/zapia_manager\/actions\/workflows\/ci\.yml\)/;

const LICENSE_BADGE_REGEX =
  /\[!\[[^\]]*\]\(https:\/\/img\.shields\.io\/(?:badge\/[^)]*MIT[^)]*|github\/license\/luascfl\/zapia_manager(?:\?[^)]*)?)\)\]\((?:\.\/)?LICENSE\)/i;

const SWITCHER_TO_PT_BR_REGEX = /\[[^\]]+\]\((?:\.\/)?README\.pt-BR\.md\)/;
const SWITCHER_TO_EN_REGEX = /\[[^\]]+\]\((?:\.\/)?README\.md\)/;

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function extractDefaultLocale(userscriptSource) {
  const defaultsBlock = userscriptSource.match(
    /const\s+DEFAULT_PREFERENCES\s*=\s*(?:Object\.freeze\s*\(\s*)?\{([\s\S]*?)\}\s*\)?\s*;/
  )?.[1];
  if (!defaultsBlock) {
    return null;
  }
  return defaultsBlock.match(/\blocale\s*:\s*['"]([^'"]+)['"]/)?.[1] ?? null;
}

const FENCE_LINE_REGEX = /^\s*(`{3,}|~{3,})/;

function* scanMarkdownLines(content) {
  const lines = content.split(/\r?\n/);
  let inFence = false;
  let fenceChar = '';

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fenceMatch = line.match(FENCE_LINE_REGEX);
    let isFenceLine = false;
    if (fenceMatch) {
      isFenceLine = true;
      const char = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = char;
      } else if (char === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
    }

    yield {
      line,
      lineNumber: i + 1,
      isFenceLine,
      inFence,
    };
  }
}

export function extractMarkdownHeadings(content) {
  const headings = [];

  for (const { line, lineNumber, isFenceLine, inFence } of scanMarkdownLines(content)) {
    if (isFenceLine || inFence) continue;

    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*$/);
    if (headingMatch) {
      headings.push({
        level: headingMatch[1].length,
        text: headingMatch[2],
        line: lineNumber,
      });
    }
  }

  return headings;
}

function extractHeaderSection(content) {
  const headerLines = [];

  for (const { line, isFenceLine, inFence } of scanMarkdownLines(content)) {
    if (!isFenceLine && !inFence && /^##\s+/.test(line)) {
      break;
    }
    headerLines.push(line);
  }

  return headerLines.join('\n');
}

function checkLocaleDocumentation({ file, content, defaultLocale, labelRegex, defaultWordPattern }) {
  const findings = [];
  const lines = content.split(/\r?\n/);
  const languageLine = lines.find((line) => labelRegex.test(line));

  if (!languageLine) {
    findings.push({
      file,
      rule: 'missing-language-config',
      message: `Could not find the Language/Idioma configuration bullet in ${file}`,
    });
    return findings;
  }

  for (const locale of SUPPORTED_LOCALES) {
    const localeCodeRegex = new RegExp(`\`${escapeRegExp(locale)}\``);
    if (!localeCodeRegex.test(languageLine)) {
      findings.push({
        file,
        rule: 'missing-supported-locale',
        message: `Language configuration line in ${file} does not list supported locale \`${locale}\``,
      });
    }
  }

  const defaultLocaleRegex = new RegExp(
    `\`${escapeRegExp(defaultLocale)}\`\\s*\\([^)]*\\b(?:${defaultWordPattern})\\b[^)]*\\)`,
    'i'
  );
  if (!defaultLocaleRegex.test(languageLine)) {
    findings.push({
      file,
      rule: 'default-locale-mismatch',
      message: `Language configuration line in ${file} must document \`${defaultLocale}\` as the default locale (matching DEFAULT_PREFERENCES.locale)`,
    });
  }

  for (const otherLocale of SUPPORTED_LOCALES.filter((locale) => locale !== defaultLocale)) {
    const wrongDefaultRegex = new RegExp(
      `\`${escapeRegExp(otherLocale)}\`\\s*\\([^)]*\\b(?:default|padr[aã]o)\\b[^)]*\\)`,
      'i'
    );
    if (wrongDefaultRegex.test(languageLine)) {
      findings.push({
        file,
        rule: 'wrong-default-locale',
        message: `Language configuration line in ${file} implies \`${otherLocale}\` is the default, but DEFAULT_PREFERENCES.locale is \`${defaultLocale}\``,
      });
    }
  }

  return findings;
}

export function runReadmeParityCheck({ rootDir = DEFAULT_ROOT_DIR } = {}) {
  const resolvedRoot = resolve(rootDir);
  const findings = [];

  const requiredFiles = [
    'README.md',
    'README.pt-BR.md',
    'zapia-manager.user.js',
    '.github/workflows/ci.yml',
    'LICENSE',
  ];

  for (const relPath of requiredFiles) {
    if (!existsSync(join(resolvedRoot, relPath))) {
      findings.push({
        file: relPath,
        rule: 'missing-required-file',
        message: `Required file not found: ${relPath}`,
      });
    }
  }

  if (findings.length > 0) {
    return {
      rootDir: resolvedRoot,
      defaultLocale: null,
      topLevelSections: 0,
      findings,
    };
  }

  const enReadme = readFileSync(join(resolvedRoot, 'README.md'), 'utf8');
  const ptReadme = readFileSync(join(resolvedRoot, 'README.pt-BR.md'), 'utf8');
  const userscript = readFileSync(join(resolvedRoot, 'zapia-manager.user.js'), 'utf8');

  const defaultLocale = extractDefaultLocale(userscript);
  if (!defaultLocale) {
    findings.push({
      file: 'zapia-manager.user.js',
      rule: 'missing-default-locale',
      message: 'Could not extract DEFAULT_PREFERENCES.locale from zapia-manager.user.js',
    });
  }

  const enHeader = extractHeaderSection(enReadme);
  const ptHeader = extractHeaderSection(ptReadme);

  if (!SWITCHER_TO_PT_BR_REGEX.test(enHeader)) {
    findings.push({
      file: 'README.md',
      rule: 'missing-language-switcher',
      message: 'Top of README.md must include a language switcher link to README.pt-BR.md',
    });
  }

  if (!SWITCHER_TO_EN_REGEX.test(ptHeader)) {
    findings.push({
      file: 'README.pt-BR.md',
      rule: 'missing-language-switcher',
      message: 'Top of README.pt-BR.md must include a language switcher link to README.md',
    });
  }

  for (const [file, header] of [
    ['README.md', enHeader],
    ['README.pt-BR.md', ptHeader],
  ]) {
    if (!CI_BADGE_REGEX.test(header)) {
      findings.push({
        file,
        rule: 'missing-ci-badge',
        message: `Top of ${file} must include a shields.io CI workflow badge targeting .github/workflows/ci.yml`,
      });
    }
    if (!LICENSE_BADGE_REGEX.test(header)) {
      findings.push({
        file,
        rule: 'missing-license-badge',
        message: `Top of ${file} must include a shields.io MIT license badge linking to LICENSE`,
      });
    }
  }

  const enHeadings = extractMarkdownHeadings(enReadme);
  const ptHeadings = extractMarkdownHeadings(ptReadme);
  const enH2Count = enHeadings.filter((heading) => heading.level === 2).length;
  const ptH2Count = ptHeadings.filter((heading) => heading.level === 2).length;

  if (enH2Count === 0 || ptH2Count === 0) {
    findings.push({
      file: enH2Count === 0 ? 'README.md' : 'README.pt-BR.md',
      rule: 'missing-top-level-sections',
      message: 'README files must contain top-level (##) sections',
    });
  } else if (enH2Count !== ptH2Count) {
    findings.push({
      file: 'README.pt-BR.md',
      rule: 'section-count-mismatch',
      message: `Top-level (##) section count mismatch: README.md has ${enH2Count}, README.pt-BR.md has ${ptH2Count}`,
    });
  }

  const enLevels = enHeadings.map((heading) => heading.level).join(',');
  const ptLevels = ptHeadings.map((heading) => heading.level).join(',');
  if (enLevels !== ptLevels) {
    findings.push({
      file: 'README.pt-BR.md',
      rule: 'heading-structure-mismatch',
      message: `Heading level structure mismatch: README.md has [${enLevels}], README.pt-BR.md has [${ptLevels}]`,
    });
  }

  if (defaultLocale) {
    findings.push(
      ...checkLocaleDocumentation({
        file: 'README.md',
        content: enReadme,
        defaultLocale,
        labelRegex: /^\s*-\s+\*\*Language\*\*:/i,
        defaultWordPattern: 'default',
      }),
      ...checkLocaleDocumentation({
        file: 'README.pt-BR.md',
        content: ptReadme,
        defaultLocale,
        labelRegex: /^\s*-\s+\*\*Idioma\*\*:/i,
        defaultWordPattern: 'padr[aã]o',
      })
    );
  }

  return {
    rootDir: resolvedRoot,
    defaultLocale,
    topLevelSections: enH2Count,
    findings,
  };
}

const isDirectRun = Boolean(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const rootArg = process.argv[2];
  const result = runReadmeParityCheck({ rootDir: rootArg ? resolve(rootArg) : DEFAULT_ROOT_DIR });
  if (result.findings.length > 0) {
    for (const finding of result.findings) {
      console.error(`${finding.file}: [${finding.rule}] ${finding.message}`);
    }
    console.error(`README parity check failed with ${result.findings.length} violation(s).`);
    process.exit(1);
  }
  console.log(
    `README parity check passed (default locale: ${result.defaultLocale}, ${result.topLevelSections} top-level sections).`
  );
}
