import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateUserscriptVersions } from './bump-version.mjs';

const defaultPath = fileURLToPath(new URL('../zapia-manager.user.js', import.meta.url));
const targetPath = process.argv[2] ?? defaultPath;

let src;
try {
  src = readFileSync(targetPath, 'utf8');
} catch (error) {
  console.error(`Failed to read userscript at ${targetPath}: ${error.message}`);
  process.exit(1);
}

try {
  const { version } = validateUserscriptVersions(src);
  console.log(`Version verified: ${version}`);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
