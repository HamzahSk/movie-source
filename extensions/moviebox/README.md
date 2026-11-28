# MovieBox extension

MovieBox h5 API catalog with search, details, seasons/episodes, web playback,
and external/embedded subtitle discovery. Playback URLs are validated and
normalised (`drm` sources are dropped); no shared extractor is needed because
the API exposes `.m3u8/.mpd/.mp4` URLs directly.

## API

- `home()` → `freepi.home.v1`
- `search({ query, page, perPage })` → `freepi.list.v1`
- `list({ type, page, perPage, sort, genre, country, year, language })` → `freepi.list.v1`
- `detail({ url })` → `freepi.detail.v1`
- `episodes({ url })` → `freepi.episodes.v1`
- `stream({ url })` → `freepi.stream.v1`

## Files

- `index.js` — extension entry (bundled into `extension.js`)
- `web-client.js` — web API client (Nuxt page + h5 API, `devalue` bundled)
- `parser.js` — normalised envelope builders