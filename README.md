# movie-source

`movie-source` is the public, source-agnostic registry consumed by
`rofil.movie.app`. It owns catalog
scraping, source APIs, and stream-provider extraction. The Android client reads
`manifest.json`, verifies the listed runtime module hashes, executes the
registered module in an isolated JavaScript runtime, and consumes normalized
`freepi.*.v1` envelopes. Source selectors and provider rules do not need to be
copied into the Android repository.

## Repository layout

```text
manifest.json                 versioned source and extractor registry
src/<source-id>/              source adapters and page/client scripts
src/runtime/                  bundled runtime entrypoint and source exports
src/sources/                  source metadata helpers
extractor/<extractor-id>/     provider-specific stream adapters
extractor/shared/             shared video-node and observer utilities
dist/runtime.js               bundled catalog runtime module
tools/                        build, manifest, extractor, fixture, and live checks
```

The current manifest is schema version `1`, runtime version `1`, and module
version `1.1.0`. It registers these sources:

- **`lk21`** — `src/lk21/source.js`, with `common`, `home`, `list`, `detail`,
  `stream`, and the shared stream observer scripts. It supports catalog,
  search, details, series, and stream resolution.
- **`moviebox`** — `src/moviebox/source.js`, backed by the MovieBox web client
  and parser. It supports catalog, search, details, series, stream resolution,
  subtitles, and the `episodes` operation.

The registered stream extractors are **`p2p`** and **`hydrax`**. Their entries
are `extractor/p2p/index.js` and `extractor/hydrax/index.js`; both normalize
public HLS/DASH/MP4 candidates and subtitle tracks while rejecting DRM or
unsafe URLs. The shared `observer.js` and `video-node.js` files are support
modules rather than separate manifest extractors.

## Source execution contract

Each source declares an `id`, `entry`, capabilities, supported `operations`,
and a `runtime` object in `manifest.json`. The runtime calls the source export
with a JSON object. The usual operation inputs are:

| Operation | Input | Result |
| --- | --- | --- |
| `home` | `{}` | `freepi.home.v1` with catalog sections and filters |
| `search` | `{ query, page?, perPage? }` | `freepi.list.v1` search results |
| `list` | `{ url, page?, ...filters }` | `freepi.list.v1` catalog page |
| `detail` | `{ url }` | `freepi.detail.v1` title, metadata, episodes, providers, and related cards |
| `episodes` | `{ url }` | `freepi.episodes.v1` season/episode data (currently MovieBox) |
| `stream` | `{ url, source, pageUrl }` | `freepi.stream.v1` playable media and subtitles |

Successful responses have this envelope shape:

```json
{
  "schema": "freepi.list.v1",
  "ok": true,
  "source": { "id": "source-id", "finalUrl": "https://…" },
  "data": {}
}
```

The normalized `data` objects are deliberately small and source-neutral:

- Home data has `sections` (`featured`, `popular`, `latest`, `recommended`,
  `series`) and `filters`.
- List data has `title`, `items`, `page`, `totalPages`, `nextPageUrl`, and an
  optional `emptyHint`. Each card contains `slug`, `title`, `url`, `poster`,
  `rating`, `quality`, `duration`, `genres`, and `year`.
- Detail data has title/poster/backdrop/synopsis metadata, `sources`,
  `subtitles`, `related`, and optional series fields (`seasons`, `episodes`,
  `firstSlug`, `nextSlug`, and related counters).
- Episodes data contains `seasons`, each with a season number and episode
  entries.
- Stream data contains `media` entries with an absolute URL, type or MIME
  hint, optional request headers and quality, plus `subtitles`. The stream
  observer may also emit an intermediate video-node envelope containing the
  provider-owned `embedUrl`.

Failures use `freepi.error.v1` with `ok: false` and an `error` object containing
a stable `code` and user-safe `message`. Clients must treat missing optional
fields as absent and validate URLs before playback.

## Add a source

1. Create `src/<source-id>/` and expose the operations your source supports.
   Follow the existing runtime clients or browser scripts; keep network access
   behind the runtime's fetch bridge.
2. Return the normalized envelopes above. Do not return HTML as the Android
   UI contract, and do not put Android-specific classes or selectors in the
   source registry.
3. Add a source entry to `manifest.json` with a unique lowercase ID, entry path,
   capabilities, operations, runtime module/export, and any script paths.
4. If the runtime bundle changed, run `npm run build`. This regenerates
   `dist/runtime.js`, updates its SHA-256 in `manifest.json`, and synchronizes
   source runtime metadata.
5. Run `npm run verify` and inspect the fixture payloads under
   `tools/scrape-verify/out/`. The Android app can then discover the source on
   its next manifest sync without source-specific Android changes.

## Add a stream extractor

1. Create `extractor/<extractor-id>/index.js` with pure parsing/request helpers.
   Return only validated public media and subtitle candidates; do not invent a
   URL when a provider returns no playable media, and filter DRM candidates.
2. Register the extractor's `id`, `version`, `name`, `entry`, and capabilities
   in the `extractors` array of `manifest.json`.
3. Add deterministic fixture assertions to `tools/verify-extractors.js` and
   provider fixtures alongside the extractor when a request/response handoff
   needs coverage.
4. Run `npm run verify`. The Android runtime will load the registered module or
   extractor from the manifest and continue using the same normalized stream
   contract.

## Verification commands

Install the pinned JavaScript dependencies first:

```bash
npm install
npm run verify
```

`npm run verify` checks manifest paths and IDs, P2P/Hydrax parsing and fixtures,
MovieBox parser fixtures, and the Playwright Chromium scraper fixtures for
home/list/detail/stream. It does not require live-site access. Optional live
probes are available with:

```bash
npm run verify:live
```

The live checks require network access and may report access restrictions from a
provider. `npm run build` rebuilds the bundled runtime and updates the module
hash recorded in `manifest.json`.
