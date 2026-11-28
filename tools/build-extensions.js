/**
 * Builds each extension's bundle and rewrites manifest.json hashes/versions.
 *
 * - Bundles `extensions/<id>/index.js` (ESM) into `extensions/<id>/extension.js`
 *   (IIFE) with esbuild.
 * - Recomputes sha256 for every shared/extractor/extension module file.
 * - Writes each source's runtime module/export/operations/dependencies from its
 *   `config.json` into manifest.json.
 *
 * Usage: `npm run build` (or `node tools/build-extensions.js`).
 */
import { build } from 'esbuild';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const MODULES = {
  'shared-runtime': { path: 'shared/runtime.js', dependencies: [] },
  'extractor-registry': { path: 'extractors/index.js', dependencies: ['shared-runtime'] },
  'extractor-shared': { path: 'extractors/shared.js', dependencies: ['extractor-registry', 'shared-runtime'] },
  'extractor-playlist': { path: 'extractors/playlist.js', dependencies: ['extractor-registry', 'extractor-shared', 'shared-runtime'] },
  'extractor-videasy': { path: 'extractors/videasy.js', dependencies: ['extractor-registry', 'extractor-shared', 'extractor-playlist', 'shared-runtime'] },
  'extractor-p2p': { path: 'extractors/p2p.js', dependencies: ['extractor-registry', 'extractor-shared', 'extractor-video-node', 'shared-runtime'] },
  'extractor-hydrax': { path: 'extractors/hydrax.js', dependencies: ['extractor-registry', 'extractor-shared', 'extractor-video-node', 'shared-runtime'] },
  'extractor-video-node': { path: 'extractors/video-node.js', dependencies: ['extractor-registry', 'extractor-shared', 'shared-runtime'] },
  'extractor-okru': { path: 'extractors/okru.js', dependencies: ['extractor-registry', 'extractor-shared', 'shared-runtime'] },
  'extractor-dailymotion': { path: 'extractors/dailymotion.js', dependencies: ['extractor-registry', 'extractor-shared', 'shared-runtime'] },
  'extractor-direct': { path: 'extractors/direct.js', dependencies: ['extractor-registry', 'extractor-shared', 'shared-runtime'] }
};

const rawPlugin = {
  name: 'raw',
  setup(build) {
    build.onResolve({ filter: /\?raw$/ }, (args) => ({
      path: path.resolve(args.resolveDir, args.path.slice(0, -4)),
      namespace: 'raw'
    }));
    build.onLoad({ filter: /.*/, namespace: 'raw' }, async (args) => ({
      contents: await readFile(args.path, 'utf8'),
      loader: 'text'
    }));
  }
};

async function bundleExtension(dir) {
  const index = path.join(dir, 'index.js');
  const outfile = path.join(dir, 'extension.js');
  await build({
    entryPoints: [index],
    bundle: true,
    format: 'iife',
    target: 'es2018',
    platform: 'browser',
    outfile,
    legalComments: 'none',
    plugins: [rawPlugin]
  });
  return outfile;
}

function sha256(file) {
  return createHash('sha256').update(file).digest('hex');
}

async function main() {
  const extensionsDir = path.join(ROOT, 'extensions');
  const entries = await readdir(extensionsDir, { withFileTypes: true });
  const extensionIds = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const modules = {};
  for (const [id, def] of Object.entries(MODULES)) {
    const content = await readFile(path.join(ROOT, def.path), 'utf8');
    modules[id] = {
      path: def.path,
      version: def.version || '1.0.0',
      sha256: sha256(content),
      dependencies: def.dependencies || []
    };
  }

  const sources = [];
  const extractors = [];
  for (const id of extensionIds) {
    const configPath = path.join(extensionsDir, id, 'config.json');
    const config = JSON.parse(await readFile(configPath, 'utf8'));
    const bundlePath = await bundleExtension(path.join(extensionsDir, id));
    const bundle = await readFile(bundlePath, 'utf8');
    const moduleId = config.moduleId || id;
    modules[moduleId] = {
      path: `extensions/${id}/extension.js`,
      version: config.version || '1.0.0',
      sha256: sha256(bundle),
      dependencies: config.dependencies || []
    };
    sources.push({
      id,
      version: config.version || '1.0.0',
      name: config.name || id,
      language: config.language || 'en',
      baseUrl: config.homepage || config.api?.base || '',
      entry: `extensions/${id}/extension.js`,
      capabilities: config.capabilities || [],
      operations: config.operations || [],
      runtime: { version: 1, module: moduleId, export: config.runtime?.export || id },
      dependencies: config.dependencies || []
    });
  }

  for (const [id, def] of Object.entries(MODULES)) {
    extractors.push({
      id: id.replace(/^extractor-/, ''),
      version: def.version || '1.0.0',
      name: id,
      entry: def.path,
      module: id,
      dependencies: def.dependencies || []
    });
  }

  const manifest = {
    schemaVersion: 1,
    version: '2.0.0',
    runtimeVersion: 1,
    baseUrl: 'https://raw.githubusercontent.com/HamzahSk/movie-source/main/',
    sources,
    extractors,
    modules
  };

  await writeFile(path.join(ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`built ${sources.map((s) => s.id).join(', ')}; manifest v${manifest.version} with ${Object.keys(modules).length} module(s)`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});