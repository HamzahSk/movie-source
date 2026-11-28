# movie-source

`movie-source` is the public, source-agnostic extension registry consumed by
`rofil.movie.app`. It owns catalog scraping, source APIs, and stream-provider
extraction. The Android client reads `manifest.json`, verifies the listed
module hashes, concatenates each source's dependency tree, executes the
registered module in an isolated JavaScript runtime (WebView), and consumes
normalized `freepi.*.v1` envelopes. Source selectors and provider rules do not
need to be copied into the Android repository.

The project is a **JavaScript extension system** in the spirit of Tachiyomi
Extensions, minus the build step: every provider is one folder under
`extensions/` containing plain `.js` modules, a `config.json` descriptor, and
`README`; no Kotlin, no Gradle, no APK, no Tachiyomi dependencies.

## Repository layout

```text
manifest.json               versioned registry: sources, extractors, modules, SHA-256
runtime/                    WebView runtime contract documentation and loading notes
shared/                     shared runtime helpers (fetch bridge, envelopes, errors)
extractors/                 REUSABLE stream resolvers (videasy, p2p, hydrax, okru, …)
  index.js                  extractor registry: resolve(urlOrProvider, options)
extensions/                 one folder per provider/source
  movy/                     extension: TMDB catalog + Videasy streams
  lk21/                     extension: WordPress DOM scraping source
  moviebox/                 extension: MovieBox API source
schemas/                    JSON Schemas for manifest + every freepi.*.v1 envelope
tools/                      build, manifest verification, extension tests, scaffolding
```

`dist/`, `src/` and the old `extractor/` folder were removed in v2.0.0; all
modules are emitted from `extensions/` and `shared/` + `extractors/` directly.

## Current registry

`manifest.json` schema version `1`, runtime version `1` (unchanged; the
Android client keeps `SourceModuleStore` / `RemoteSourceRuntime` exactly as
they are). Sources:

| id | extension | operations | stream resolver |
| --- | --- | --- | --- |
| `movy` | `extensions/movy/` | home, search, list, detail, episodes, stream | shared `extractors/videasy.js` |
| `lk21` | `extensions/lk21/` | home, search, list, detail, stream | dedicated browser pipeline |
| `moviebox` | `extensions/moviebox/` | home, search, list, detail, episodes, stream | inline API streams |

Shared stream extractors registered under `extractors/` — **videasy**, **p2p**,
**hydrax**, plus generic **okru**, **dailymotion**, and **direct**. Any
extension may resolve through them:

```js
const result = await globalThis.FreepiExtractors.resolve('videasy', {
  server: 'Miami', path: 'movie/123', title, year, imdbId, tmdbId,
  baseUrl: 'https://db.wecollege.net'
});
// → { extractor, media: [...], subtitles: [...] }
```

## How extensions load on Android

`SourceModuleStore` validates the manifest, then `RemoteSourceRuntime`:

1. reads the active source's `runtime.module`;
2. concatenates that module's `dependencies` tree in manifest order;
3. evaluates the whole bundle in a blank WebView, so **every module is a plain
   script** (IIFE) — no `import`, no `require`, no Node APIs;
4. calls `MovieSources[export][operation](args)` and receives a JSON envelope.

Module order is not optional: `extractors/videasy.js` depends on
`extractor-registry` + `extractor-shared` + `extractor-playlist`, and each of
those is listed in `manifest.json` with its own SHA-256.

## Source execution contract

Each source declares an `id`, `entry`, `capabilities`, `operations`, and a
`runtime` object in `manifest.json`. The runtime invokes:

| Operation | Input | Result |
| --- | --- | --- |
| `home` | `{}` | `freepi.home.v1` (sections + filters) |
| `search` | `{ query, page?, … }` | `freepi.list.v1` |
| `list` | `{ url, page?, … }` | `freepi.list.v1` |
| `detail` | `{ url }` | `freepi.detail.v1` |
| `episodes` | `{ url }` | `freepi.episodes.v1` |
| `stream` | `{ url, source, pageUrl }` | `freepi.stream.v1` |

Envelope shape:

```json
{
  "schema": "freepi.home.v1",
  "ok": true,
  "source": { "id": "movy", "finalUrl": "https://movy.example/home" },
  "data": { "sections": {}, "filters": {} }
}
```

Failures use `freepi.error.v1` with `ok:false` and `error: { code, message }`.
Codes are uppercase (`ACCESS_BLOCKED`, `NETWORK`, `TIMEOUT`, `MALFORMED`,
`EMPTY_PAGE`, `PLAYER_METADATA`, `API_RESPONSE`, `JS_ERROR`, `UNSUPPORTED`).
The Android `ScrapeValidator` maps them to typed exceptions.

Full JSON Schemas are in `schemas/`: `manifest.json`, `extension-config.json`,
`home.v1.json`, `list.v1.json`, `detail.v1.json`, `episodes.v1.json`,
`stream.v1.json`, `error.v1.json` and `card.json`.

## Add a new source (extension)

1. Scaffold:
   ```bash
   npm run new -- my-site --name "My Site" --lang en --ops home,search,list,detail,stream
   ```
2. Implement `extensions/my-site/index.js`. Start from the template and use the
   shared runtime:
   ```js
   const RT = globalThis.FreepiRuntime;      // fetch bridge, envelopes, errors
   const EX = globalThis.FreepiExtractors;   // shared stream resolvers
   ```
   Keep network access behind `RT.fetch`; never import ESM or Node modules (the
   WebView has none).
3. Set `config.json` (id, version, operations, `runtime.export`, `dependencies`).
4. `npm run build` — bundles `index.js` → `extension.js`, recomputes hashes and
   rewrites `manifest.json`.
5. `npm run verify` — manifest schema, every module hash, response schemas, and
   the full fixture flow.

## Add or update an extension independently

- **Update**: bump `version` in `extensions/<id>/config.json`, edit the code,
  `npm run build` (regenerates `extension.js` + manifest hashes).
- **Add dependency on a shared module**: put `"dependencies": ["extractor-<x>",
  "shared-runtime"]` in `config.json`; see the `MODULES` map in
  `tools/build-extensions.js`.
- **Recompute hashes without bumping**: `node tools/bump-manifest.js --no-bump`.

The Android app re-syncs `manifest.json` on the Setting screen. Modules are
cached by SHA-256; a failed refresh falls back to the last verified snapshot
with unchanged hashes.

## Using a shared extractor

```js
async function getStream(urlOrProvider, options) {
  return globalThis.FreepiExtractors.resolve(urlOrProvider, options);
}
```

- Resolution is by **explicit id**, **host**, or `options.provider`.
- Every extractor returns `{ extractor, media, subtitles }`.
- If a source has a custom stream format no shared extractor covers, it may
  implement it locally — with a single server table it should still reuse
  `FreepiExtractors.playlist.expand` to normalize HLS/DASH.

## Verification

```bash
npm install
npm run build     # bundles extensions, rewrites manifest hashes
npm run verify    # manifest + schemas + fixture extension flows (offline)
npm run verify:live  # Movy live catalog + MovieBox live catalog
npm test          # alias of verify
```

Live stream resolution is attempted too; providers behind Cloudflare report a
typed `ACCESS_BLOCKED` error instead of failing other sources (see
`tools/verify-extensions.js` for the exact behavior).

## Moving the old sources

LK21 and MovieBox were migrated from `src/` to `extensions/` with the same
wired envelopes; the legacy `src/runtime/entry.js` bundle (`dist/runtime.js`)
and its `verify-*` tooling have been removed. `manifest.json` now registers all
three sources as independent IIFE modules with their own dependency trees, all
SHA-256-verified, using the same `freepi.*.v1` contract the Android
`RemoteSourceRuntime` already understands.