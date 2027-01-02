import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const defaultPath = fileURLToPath(new URL('../zapia-manager.user.js', import.meta.url));
const targetPath = process.argv[2] ?? defaultPath;

let src;
try {
  src = readFileSync(targetPath, 'utf8');
} catch (error) {
  console.error(`Failed to read userscript at ${targetPath}: ${error.message}`);
  process.exit(1);
}

const EXPECTED_RELEASE_URL = 'https://github.com/luascfl/zapia_manager/releases/latest/download/zapia-manager.user.js';

const header = src.match(/^\/\/\s*@version\s+(\S+)/m)?.[1];
const runtime = src.match(/^\s*const\s+SCRIPT_VERSION\s*=\s*['"]([^'"]+)['"]\s*;?/m)?.[1];
const updateUrl = src.match(/^\/\/\s*@updateURL\s+(\S+)/m)?.[1];
const downloadUrl = src.match(/^\/\/\s*@downloadURL\s+(\S+)/m)?.[1];

if (!header || !runtime) {
  console.error('Failed to extract @version or SCRIPT_VERSION from zapia-manager.user.js');
  process.exit(1);
}

if (header !== runtime) {
  console.error(`Version mismatch: @version (${header}) !== SCRIPT_VERSION (${runtime})`);
  process.exit(1);
}

if (!updateUrl || !downloadUrl) {
  console.error('Failed to extract @updateURL or @downloadURL from zapia-manager.user.js');
  process.exit(1);
}

if (updateUrl !== EXPECTED_RELEASE_URL) {
  console.error(`Invalid @updateURL: expected ${EXPECTED_RELEASE_URL}, got ${updateUrl}`);
  process.exit(1);
}

if (downloadUrl !== EXPECTED_RELEASE_URL) {
  console.error(`Invalid @downloadURL: expected ${EXPECTED_RELEASE_URL}, got ${downloadUrl}`);
  process.exit(1);
}

console.log(`Version verified: ${header}`);
