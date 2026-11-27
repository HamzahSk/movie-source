# movie-source

JavaScript source and stream-extractor registry consumed by `rofil.movie.app`.
The app reads [`manifest.json`](manifest.json) from the `main` branch and loads
the listed files from `https://raw.githubusercontent.com/HamzahSk/movie-source/main/`.

LK21 browser scripts live in `src/lk21/`. New page parsers should follow the
existing `common.js` bridge contract and add a script path to `manifest.json`.
Add a source module under `src/<source-id>/`, then register its metadata and
script paths in the manifest. Add provider extractors under `extractor/<id>/`
and register their entry and capabilities there. The Android client discovers
registered sources and extractors from the manifest.

Run `npm install` and `npm run verify` to validate the manifest and run the
offline Chromium fixtures. No live-site probe is part of the default check.
