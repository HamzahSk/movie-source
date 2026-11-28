/**
 * Regenerates every module sha256 in manifest.json from the on-disk bundles,
 * and rewrites the manifest `version` to the highest extension version plus a
 * patch bump. This is the "add / update an extension" step.
 *
 * Usage:
 *   node tools/bump-manifest.js                  # recompute hashes, bump version
 *   node tools/bump-manifest.js --no-bump     # recompute hashes only
 */
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUMP = !process.argv.includes('--no-bump');

const manifestPath = path.join(ROOT, 'manifest.json');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));

for (const [id, module] of Object.entries(manifest.modules)) {
  const file = path.join(ROOT, module.path);
  const content = await readFile(file, 'utf8');
  module.sha256 = createHash('sha256').update(content).digest('hex');
}

if (BUMP) {
  const highest = manifest.sources
    .map((source) => source.version.split('.').map(Number))
    .reduce((best, parts) => (parts[0] > best[0] || (parts[0] === best[0] && parts[1] > best[1])
      ? parts : best), [1, 0, 0]);
  manifest.version = `${highest[0]}.${highest[1]}.${highest[2] + 1}`;
}

await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`manifest ${BUMP ? `bumped to v${manifest.version}` : 'hashes refreshed'} (${Object.keys(manifest.modules).length} modules, ${manifest.sources.length} sources)`);