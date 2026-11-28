# Runtime and extension loading

This folder documents how the Android `RemoteSourceRuntime` loads modules, and
what every module in this repository must obey.

## Android loading order

1. `SourceModuleStore.refresh()` downloads `manifest.json`, validates
   `schemaVersion == 1` and `runtimeVersion == 1`, and prepares **every**
   module referenced by the active source's `runtime.module`.
2. For a module it also recursively prepares that module's `dependencies`.
   Each module file is verified with its recorded `sha256` before it is stored
   under `modules/<hash>.js`.
3. `SourceModuleStore.scripts(manifest, moduleId)` concatenates the dependency
   tree's code **in order** followed by the module's own code, returning a
   single string. That string is `evaluateJavascript`'d inside a blank WebView
   whose `MovieSourceHttp` bridge provides HTTPS requests.
4. The runtime then runs:
   ```js
   Promise.resolve()
     .then(() => MovieSources[export][operation](args))   // export from runtime
     .then(v => MovieSourceHttp.result(id, JSON.stringify(v)))
     .catch(e => MovieSourceHttp.result(id, JSON.stringify({
       schema: 'freepi.error.v1', ok: false,
       error: { code: e.code || 'JS_ERROR', message: String(e.message || e) }
     })));
   ```

### Consequences for module authors

- **No ES modules**: every file under `shared/`, `extractors/`, and
  `extensions/*/extension.js` is a plain script (IIFE) that registers onto
  `globalThis` (`FreepiRuntime`, `FreepiExtractors`, `MovieSources`). Extension
  sources (the friendly `index.js`) are **bundled** into `extension.js` by
  esbuild, so importing `./filters.js`, `devalue`, or `?raw` texts is fine
  *during the build* but never at runtime.
- **No Node APIs**: `Buffer`, `node:crypto`, `fs`, `require` do not exist in
  the WebView. Everything network-facing goes through `FreepiRuntime.fetch`
  (which wraps the `MovieSourceHttp` bridge) or `globalThis.fetch`.
- **Order matters**: `extractors/videasy.js` depends on
  `extractor-registry` → `extractor-shared` → ... — the manifest's
  `dependencies` array is the contract.
- **Synchronous bridge**: the Android `MovieSourceHttp.request(raw)` is a
  synchronous `@JavascriptInterface` — extensions must `return` a JSON value,
  they cannot `await` inside the bridge itself. Handle any post-processing via
  promises *after* the bridge call returns.

## Envelope rules

Every operation returns the envelope described in the root README; the
Android `ScrapeValidator` validates them before `ScrapeMapper` converts them to
models. In particular:

- `freepi.home.v1` must contain non-empty catalog cards in at least one of
  `featured/popular/latest/recommended/series`.
- `freepi.list.v1` cards need `slug`, `title`, `url`; URLs must be http(s) or
  root-relative.
- `freepi.detail.v1` needs a non-blank `title`; provider `embedUrl`s must be
  valid URLs.
- `freepi.stream.v1` must offer either playable `media` or provider `iframes`.

## Hash verification and caching

`manifest.json` records `modules.<id>.sha256` for every file. Extensions must
not serve script files that drift from those hashes — `npm run build` and
`tools/bump-manifest.js` recompute them from the on-disk bundles so the checked
in `extension.js`/`manifest.json` pair always matches.