# LK21 extension

Server-rendered WordPress movie catalog. This extension fetches real HTML
through the native bridge and runs the shared DOM scraping scripts
(`scripts/common.js` + per-page scripts) in the isolated WebView. It is a pure
catalog/navigation source; playback for these embeds is handled by the
dedicated browser stream pipeline (`stream` intentionally reports
`ACCESS_BLOCKED`).

## API

- `home()` → `freepi.home.v1`
- `search({ query })` → `freepi.list.v1`
- `list({ url })` → `freepi.list.v1`
- `detail({ url })` → `freepi.detail.v1`
- `stream()` → unsupported (dedicated pipeline)

## Scripts

| Script | Purpose |
| --- | --- |
| `scripts/common.js` | shared DOM helpers (cards, filters, pagination, seasons) |
| `scripts/home.js` | home sections + filters |
| `scripts/list.js` | catalog/search pages |
| `scripts/detail.js` | title/series/provider extraction |