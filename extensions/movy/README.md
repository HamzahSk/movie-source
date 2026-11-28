# Movy extension

Movy is a TMDB-backed catalog (trending / discover / search) whose playback is
resolved through the shared **Videasy** extractor (`extractors/videasy.js`).

This extension contains **zero stream parsing code**. It provides the TMDB
identity (title, year, imdb id, tmdb id, season, episode, chosen server) and
delegates seed → `/sources` → decryption → HLS/DASH expansion to the shared
registry:

```js
const result = await FreepiExtractors.resolve('videasy', {
  server: 'Miami', path: 'movie/123', title, year, imdbId,
  tmdbId: 123, baseUrl: 'https://db.wecollege.net'
});
// => { media: [{url, type, quality, label, headers}], subtitles: [...] }
```

## API

| Operation | Input | Result |
| --- | --- | --- |
| `home` | `{}` | `freepi.home.v1` (trending/discover sections + genre filters) |
| `search` | `{ query, page, type, genre, provider }` | `freepi.list.v1` |
| `list` | `{ url }` (synthetic `https://movy.example/list?…` or `https://movy.example/filter?…`) | `freepi.list.v1` |
| `detail` | `{ url }` (`movy:movie:123`, `movy:tv:123`, `movy:tv:123:s1:e2` or synthetic URL) | `freepi.detail.v1` |
| `episodes` | `{ url }` | `freepi.episodes.v1` |
| `stream` | `{ url, source }` | `freepi.stream.v1` |

## Slug scheme

- Movies: `movy:movie:<tmdbId>`
- TV hub: `movy:tv:<tmdbId>`
- Episode: `movy:tv:<tmdbId>:s<season>:e<episode>`

Every card, detail page, and episode reference uses this scheme, so the app
never needs source-specific routing code.

## Files

- `index.js` — extension entry (bundled into `extension.js`)
- `filters.js` — TMDB genre maps / filter lists