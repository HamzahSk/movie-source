#!/usr/bin/env node
/**
 * Scaffolds a new extension folder from a template.
 *
 * Usage:
 *   node tools/new-extension.js <id> [--name "Display Name"] [--lang en] [--ops home,search,...]
 *
 * Creates:
 *   extensions/<id>/index.js    (ESM source, bundled by `npm run build`)
 *   extensions/<id>/config.json
 *   extensions/<id>/README.md
 *   extensions/<id>/.gitkeep
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const id = process.argv[2];
if (!id || !/^[a-z0-9-]+$/.test(id)) {
  console.error('usage: node tools/new-extension.js <id> [--name "Name"] [--lang xx] [--ops a,b,c]');
  process.exit(1);
}
const nameArg = process.argv.indexOf('--name');
const name = nameArg >= 0 ? process.argv[nameArg + 1] : id.charAt(0).toUpperCase() + id.slice(1);
const langArg = process.argv.indexOf('--lang');
const lang = langArg >= 0 ? process.argv[langArg + 1] : 'en';
const opsArg = process.argv.indexOf('--ops');
const operations = opsArg >= 0 ? process.argv[opsArg + 1].split(',') : ['home', 'search', 'list', 'detail', 'stream'];

const dir = path.join(ROOT, 'extensions', id);
await mkdir(dir, { recursive: true });
await mkdir(path.join(ROOT, 'extensions', id, 'scripts'), { recursive: true });

const config = {
  id,
  name,
  version: '1.0.0',
  language: lang,
  homepage: '',
  sourceType: 'catalog',
  entry: 'extension.js',
  runtime: { version: 1, export: id },
  operations,
  capabilities: ['catalog', 'search', 'details', 'stream-resolution'],
  dependencies: [],
  description: `${name} catalog extension.`
};

const index = `/**
 * ${name} extension.
 *
 * Reach for the shared runtime and extractors instead of duplicating them:
 *   const RT = globalThis.FreepiRuntime;
 *   const EX = globalThis.FreepiExtractors;
 *
 * All HTTP must go through RT.fetch (native bridge / WebView-safe).
 * Bundle source: \`npm run build\` produces extension.js from this file.
 */
(function registerExtension(global) {
  'use strict';

  const RT = global.FreepiRuntime;
  if (!RT) throw new Error('${id} extension requires shared-runtime');

  async function home() {
    return RT.envelope(RT.SCHEMAS.HOME, {
      sections: { featured: [], popular: [], latest: [], recommended: [], series: [] },
      filters: { genres: [], countries: [], years: [], qualities: [] }
    }, RT.sourceInfo('', '', '${name}'));
  }

  function safe(operation) {
    return (args) => Promise.resolve().then(operation).catch((error) => RT.errorEnvelope(
      error && /^[A-Z_]+$/.test(String(error.code || '')) ? error.code : 'JS_ERROR',
      error && error.message || String(error),
      RT.sourceInfo('', '', '${name}')
    ));
  }

  global.MovieSources = global.MovieSources || {};
  global.MovieSources.${id} = {
    ${operations.map((op) => `${op}: safe(${op})`).join(',\n    ')}
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
`;

const readme = `# ${name} extension

${name} is a JavaScript catalog extension. It registers into
\`globalThis.MovieSources.${id}\` and exposes:
${operations.map((op) => `- \`${op}()\``).join('\n')}

## Development

1. Edit \`index.js\` and \`config.json\`.
2. Run \`npm run build\` to bundle \`extension.js\` and refresh \`manifest.json\`
   hashes.
3. Run \`npm run verify\`.

Public data must be normalized into the \`freepi.*.v1\` envelopes documented in
\`schemas/\` and the root \`README.md\`.
`;

await writeFile(path.join(dir, 'config.json'), JSON.stringify(config, null, 2) + '\n');
await writeFile(path.join(dir, 'index.js'), index);
await writeFile(path.join(dir, 'README.md'), readme);
await writeFile(path.join(dir, '.gitkeep'), '');
console.log(`created extensions/${id}/ (index.js, config.json, README.md, scripts/)`);