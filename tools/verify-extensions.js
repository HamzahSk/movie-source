/**
 * Extension runtime tests.
 *
 * Loads the exact module tree the Android app would concatenate (shared +
 * extractor + extension), then exercises every operation in fixture mode
 * (deterministic, offline) and — with `--live` — against the real Movy
 * catalog APIs. Stream resolution is attempted live and reported even when the
 * CDN blocks the runner.
 *
 * Usage:
 *   node tools/verify-extensions.js            # fixtures only
 *   node tools/verify-extensions.js --live     # fixtures + live catalog
 */
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadModuleTree, createRuntime, syncBridge } from './lib/harness.js';
import { compile, loadSchema, collectRefs } from './lib/schema-validate.js';

const LIVE = process.argv.includes('--live');
const ROOT = new URL('../', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));

const fixtureDir = (name) => new URL(`../tools/movy/fixtures/${name}`, import.meta.url);
const movieFixtures = new URL('../tools/moviebox/fixtures/', import.meta.url);
const readFixture = (url) => JSON.parse(readFileSync(url, 'utf8'));

function expectEnvelope(value, schema) {
  assert.ok(value && typeof value === 'object', 'operation must return an envelope');
  assert.equal(value.schema, schema, `expected ${schema}, got ${JSON.stringify(value).slice(0, 160)}`);
  assert.equal(value.ok, true);
  return value.data;
}

// ------------------------------------------------------- schema wiring
const schemas = {};
const refs = collectRefs(loadSchema('card.json'));
for (const name of ['home.v1.json', 'list.v1.json', 'detail.v1.json', 'episodes.v1.json', 'stream.v1.json', 'error.v1.json']) {
  const schema = loadSchema(name);
  for (const [key, value] of collectRefs(schema)) refs.set(key, value);
  schemas[name.replace('.v1.json', '')] = schema;
}
function validateAgainst(kind, payload) {
  const check = compile(schemas[kind], refs);
  assert.doesNotThrow(() => check(payload), `${payload.schema} payload failed schema validation`);
}

// ------------------------------------------------------- module tree
function moduleFiles() {
  const out = {};
  for (const [id, module] of Object.entries(manifest.modules)) {
    const file = new URL(`../${module.path}`, import.meta.url);
    assert.ok(existsSync(file), `missing module ${id}`);
    out[id] = { ...module, path: fileURLToPath(file) };
  }
  return out;
}

function moduleFor(id) { return manifest.modules[manifest.sources.find((s) => s.id === id).runtime.module]; }
const movyModule = moduleFor('movy');
const movieboxModule = moduleFor('moviebox');

async function loadExtension(moduleId) {
  const tree = loadModuleTree(moduleFiles(), moduleId, [], new Set());
  const context = createRuntime({ modules: tree });
  return context;
}

function fixtureRouter() {
  const movyFixtures = {
    '/3/trending/all/week': () => readFixture(fixtureDir('trending.json')),
    '/3/discover/movie': () => readFixture(fixtureDir('discover_movie.json')),
    '/3/discover/tv': () => readFixture(fixtureDir('discover_tv.json')),
    '/3/search/multi': () => readFixture(fixtureDir('search_multi.json')),
    '/3/movie/27205?append': () => readFixture(fixtureDir('movie_27205.json')),
    '/3/search/movie': () => readFixture(fixtureDir('search_multi.json')),
    '/3/tv/1396?append': () => readFixture(fixtureDir('tv_1396.json')),
    '/3/tv/1396/season/1': () => readFixture(fixtureDir('tv_1396_season1.json'))
  };
  const movieboxFixtures = {
    '/wefeed-h5api-bff/home?host=movieboxhd.net': () => readFixture(new URL('home.json', movieFixtures)),
    '/wefeed-h5api-bff/home?host=moviebox.ph': () => readFixture(new URL('home.json', movieFixtures)),
    '/wefeed-h5api-bff/subject/filter': () => readFixture(new URL('list.json', movieFixtures))
  };
  return ({ url, method }) => {
    const parsed = new URL(url);
    if (parsed.hostname === 'db.wecollege.net') {
      const append = parsed.searchParams.get('append_to_response') || '';
      let key = parsed.pathname;
      if (append) key += '?append';
      let handler = movyFixtures[key];
      if (!handler && /^\/3\/tv\/\d+$/.test(parsed.pathname) && !append) {
        // tv hub without append -> return the full fixture anyway
        handler = () => readFixture(fixtureDir('tv_1396.json'));
      }
      if (!handler && /^\/3\/(movie|tv)\/\d+$/.test(parsed.pathname)) {
        const kind = parsed.pathname.split('/')[2];
        const id = parsed.pathname.split('/')[3];
        handler = () => readFixture(fixtureDir(kind === 'tv' ? 'tv_1396.json' : 'movie_27205.json'));
      }
      if (!handler && /^\/3\/tv\/\d+\/season\/\d+$/.test(parsed.pathname)) {
        handler = () => readFixture(fixtureDir('tv_1396_season1.json'));
      }
      if (handler) return { status: 200, body: JSON.stringify(handler()) };
      if (parsed.pathname.startsWith('/3/')) return { status: 404, body: JSON.stringify({ page: 1, total_pages: 1, results: [] }) };
      // api.wecollege.net seed / sources / decryption
      return { status: 403, body: '<html>Attention Required! | Cloudflare</html>' };
    }
    if (parsed.hostname === 'h5-api.aoneroom.com') {
      const key = parsed.pathname + (parsed.search ? '?' + parsed.search : '');
      const handler = movieboxFixtures[key];
      if (handler) return { status: 200, body: JSON.stringify(handler()) };
      return { status: 200, body: JSON.stringify({ code: 0, data: { items: [], pager: { page: 1, perPage: 24, totalCount: 0 } } }) };
    }
    if (parsed.hostname === 'api3.aoneroom.com' || parsed.hostname === 'apig.inmoviebox.com') {
      return { status: 200, body: JSON.stringify({ code: 0, data: {} }) };
    }
    if (parsed.hostname === 'api.wecollege.net') {
      if (parsed.pathname === '/seed') return { status: 200, body: JSON.stringify({ seed: 'seed-1' }) };
      if (parsed.pathname.endsWith('/sources')) return { status: 200, body: 'ENCRYPTED_VIDEASY_PAYLOAD' };
      return { status: 403, body: '<html>Attention Required! | Cloudflare</html>' };
    }
    if (parsed.hostname === 'enc-dec.app' && parsed.pathname === '/api/dec-videasy') {
      return {
        status: 200,
        body: JSON.stringify({ status: 200, result: {
          sources: [{ url: 'https://cdn.example/master.m3u8', quality: '1080p' }],
          subtitles: [{ url: 'https://cdn.example/sub/id.vtt', language: 'Indonesian' }]
        } })
      };
    }
    if (parsed.hostname === 'cdn.example') {
      const body = '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080\nvariant1080.m3u8\n';
      return { status: 200, body };
    }
    // en
    return { status: 403, body: '<html>Attention Required! | Cloudflare</html>' };
  };
}

// ------------------------------------------------------- movy (fixture)
async function verifyMovyFixtures() {
  const context = await loadExtension('movy');
  context.MovieSourceHttp = syncBridge(fixtureRouter());
  const source = context.MovieSources.movy;
  assert.ok(source, 'movy extension must register MovieSources.movy');

  const home = await source.home({});
  const homeData = expectEnvelope(home, 'freepi.home.v1');
  validateAgainst('home', home);
  const total = Object.values(homeData.sections).reduce((n, list) => n + (list ? list.length : 0), 0);
  assert.ok(total > 0, 'movy home must return cards');
  assert.ok(homeData.sections.featured.length > 0, 'featured (trending) section must be populated');
  assert.ok(homeData.filters && Array.isArray(homeData.filters.genres) && homeData.filters.genres.length > 0);

  const search = await source.search({ query: 'inception' });
  const searchData = expectEnvelope(search, 'freepi.list.v1');
  validateAgainst('list', search);
  assert.ok(searchData.items.some((item) => item.slug === 'movy:movie:27205'), JSON.stringify(searchData.items.map((i) => i.slug)));

  const list = await source.list({ url: 'https://movy.example/list?type=movie&sort=popular&page=1' });
  const listData = expectEnvelope(list, 'freepi.list.v1');
  assert.ok(listData.items.length > 0, 'list must return cards');
  assert.ok(listData.nextPageUrl && listData.nextPageUrl.includes('page=2'));

  const detail = await source.detail({ url: 'movy:movie:27205' });
  const detailData = expectEnvelope(detail, 'freepi.detail.v1');
  validateAgainst('detail', detail);
  assert.equal(detailData.title, 'Inception');
  assert.ok(detailData.sources.length === 5, `default servers expected 5, got ${detailData.sources.length}`);
  assert.ok(detailData.sources.every((s) => /^https:/.test(s.embedUrl)));
  assert.ok(detailData.related.length > 0, 'movie recommendations expected');

  const tv = await source.detail({ url: 'movy:tv:1396' });
  const tvData = expectEnvelope(tv, 'freepi.detail.v1');
  assert.equal(tvData.title, 'Breaking Bad');
  assert.ok(tvData.seasons.length >= 5, `seasons expected >=5, got ${tvData.seasons.length}`);
  assert.ok(tvData.episodes.length > 0);
  assert.ok(tvData.firstSlug === 'movy:tv:1396:s1:e1', tvData.firstSlug);
  assert.equal(tvData.sources.length, 0, 'tv hub must not offer player sources');

  const episode = await source.detail({ url: 'movy:tv:1396:s1:e1' });
  const episodeData = expectEnvelope(episode, 'freepi.detail.v1');
  assert.equal(episodeData.currentSeason, 1);
  assert.equal(episodeData.currentEpisode, 1);
  assert.ok(episodeData.sources.length === 5);
  assert.equal(episodeData.nextSlug, 'movy:tv:1396:s1:e2', episodeData.nextSlug);

  const episodes = await source.episodes({ url: 'movy:tv:1396' });
  const episodesData = expectEnvelope(episodes, 'freepi.episodes.v1');
  validateAgainst('episodes', episodes);
  assert.ok(episodesData.seasons.length >= 5);
  assert.ok(episodesData.seasons[0].episodes.length > 0);

  // stream with the emulated seed/sources/decryption/playlist -> full media.
  const stream = await source.stream({ url: 'movy:movie:27205', source: { provider: 'Miami', embedUrl: 'https://movy.example/resolve/Miami/movy:movie:27205' } });
  const streamData = expectEnvelope(stream, 'freepi.stream.v1');
  validateAgainst('stream', stream);
  assert.ok(streamData.media.length > 0, JSON.stringify(streamData.media));
  assert.ok(streamData.media.every((m) => m.url.startsWith('https://')));
  assert.ok(streamData.subtitles.some((t) => t.url.includes('.vtt')));

  // unknown server -> typed error envelope, never a thrown raw error.
  const failed = await source.stream({ url: 'movy:movie:27205', source: { provider: 'NotAServer' } });
  assert.equal(failed.schema, 'freepi.error.v1');
  validateAgainst('error', failed);
  assert.match(failed.error.code, /^[A-Z_]+$/);

  return { home: total, search: searchData.items.length, list: listData.items.length, movieSources: detailData.sources.length, episodes: episodesData.totalEpisodes };
}

// ------------------------------------------------------- moviebox fixture
async function verifyMovieboxFixtures() {
  const context = await loadExtension('moviebox');
  context.MovieSourceHttp = syncBridge(fixtureRouter());
  const source = context.MovieSources.moviebox;
  assert.ok(source, 'moviebox extension must register MovieSources.moviebox');
  const home = await source.home({});
  expectEnvelope(home, 'freepi.home.v1');
  const list = await source.list({ type: 'movie', page: 1, perPage: 3 });
  expectEnvelope(list, 'freepi.list.v1');
  return true;
}

// ------------------------------------------------------- lk21 (registration smoke)
async function verifyLk21() {
  // LK21 needs a real DOM and a real browser for server-rendered extraction;
  // out of the box it must still load, register, and degrade to a typed error
  // instead of crashing the runtime.
  const context = await loadExtension('lk21');
  context.MovieSourceHttp = syncBridge(fixtureRouter());
  const source = context.MovieSources.lk21;
  assert.ok(source, 'lk21 extension must register MovieSources.lk21');
  assert.deepEqual(Object.keys(source).sort(), ['detail', 'home', 'list', 'search', 'stream']);
  let failure = null;
  try {
    await source.home({});
  } catch (error) {
    failure = error;
  }
  assert.ok(failure && failure.code, 'lk21 home must surface a typed error without a DOM');
  return Object.keys(source).length;
}

// ------------------------------------------------------- extractors
async function verifyExtractors() {
  // Every registered extractor module is loadable and registered; movy's tree
  // only pulls the ones it needs (videasy), so the test loads all of them.
  const tree = loadModuleTree(moduleFiles(), 'movy', [], new Set());
  const allIds = Object.keys(moduleFiles());
  for (const id of allIds) {
    if (!tree.includes(moduleFiles()[id].path)) {
      for (const dep of moduleFiles()[id].dependencies || []) {
        const depPath = moduleFiles()[dep].path;
        if (!tree.includes(depPath)) tree.push(depPath);
      }
      tree.push(moduleFiles()[id].path);
    }
  }
  const context = createRuntime({ modules: tree, bridge: syncBridge(fixtureRouter()) });
  const EX = context.FreepiExtractors;

  assert.equal(JSON.stringify(EX.list().map((entry) => entry.id).sort()),
    JSON.stringify(['dailymotion', 'direct', 'hydrax', 'okru', 'p2p', 'videasy'].sort()));

  const payload = {
    sources: [{ file: '//media.example/master.m3u8', type: 'hls' }],
    tracks: [{ kind: 'captions', file: '/subtitles/id.vtt', srclang: 'id', label: 'Indonesia' }]
  };
  for (const id of ['p2p', 'hydrax']) {
    const result = await EX.resolve(id, { payload, pageUrl: 'https://provider.example/embed' });
    assert.ok(result.media.some((m) => m.url === 'https://media.example/master.m3u8'), `${id} media`);
    assert.ok(result.subtitles.some((t) => t.url === 'https://provider.example/subtitles/id.vtt' && t.language === 'id'), `${id} subtitles`);
  }
  const direct = await EX.resolve('direct', { url: 'https://cdn.example/movie.mp4' });
  assert.equal(direct.media.length, 1);
  assert.equal(direct.media[0].type, 'mp4');

  const unknown = await EX.resolve('https://not-registered.example/embed').catch((error) => error);
  assert.equal(unknown.code, 'UNSUPPORTED');

  const videasyBlocked = await EX.resolve('videasy', { server: 'Unwind', path: 'movie/550', title: 'x', year: '', imdbId: '', tmdbId: '550', baseUrl: 'https://db.wecollege.net' }).catch((error) => error);
  assert.equal(videasyBlocked.code, 'UNSUPPORTED', 'unknown server must be rejected with UNSUPPORTED');
  return EX.list().length;
}

// ------------------------------------------------------- live mode
async function verifyMovyLive() {
  // Execute shared + movy in the Node realm so global fetch is used by the
  // runtime (the vm syncBridge cannot await real HTTP).
  const tree = loadModuleTree(moduleFiles(), 'movy', [], new Set());
  for (const entry of tree) {
    const { runInThisContext } = await import('node:vm');
    const code = readFileSync(entry, 'utf8');
    runInThisContext(code, { filename: String(entry) });
  }
  const source = globalThis.MovieSources.movy;
  assert.ok(source, 'movy must register in the live realm');

  const report = {};
  const home = await source.home({});
  report.home = Object.values(expectEnvelope(home, 'freepi.home.v1').sections).reduce((n, l) => n + l.length, 0);

  const search = await source.search({ query: 'inception' });
  report.search = expectEnvelope(search, 'freepi.list.v1').items.length;

  const detail = await source.detail({ url: 'movy:movie:27205' });
  report.movie = expectEnvelope(detail, 'freepi.detail.v1').title;

  const tv = await source.detail({ url: 'movy:tv:1396' });
  const tvData = expectEnvelope(tv, 'freepi.detail.v1');
  report.tvSeasons = tvData.seasons.length;
  report.tvEpisodes = tvData.episodes.length;

  const episode = await source.detail({ url: 'movy:tv:1396:s1:e1' });
  report.episode = expectEnvelope(episode, 'freepi.detail.v1').currentEpisode;

  const stream = await source.stream({ url: 'movy:movie:27205', source: { provider: 'Miami', embedUrl: 'https://movy.example/resolve/Miami/movy:movie:27205' } });
  report.stream = stream.ok ? `resolved ${stream.data.media.length} media` : `${stream.error.code}: ${stream.error.message.slice(0, 90)}`;
  return report;
}

// ------------------------------------------------------- main
const lk21Ops = await verifyLk21();
console.log(`lk21 extension ok: registered ${lk21Ops} operations; DOM-dependent calls degrade to typed errors`);
const report = await verifyMovyFixtures();
console.log(`movy fixture flow ok: home=${report.home} cards, search=${report.search}, list=${report.list}, movieSources=${report.movieSources}, episodes=${report.episodes}`);
await verifyMovieboxFixtures();
console.log('moviebox fixture flow ok: home + list through the extension bundle');
const extractorCount = await verifyExtractors();
console.log(`extractors ok: ${extractorCount} registered (videasy/p2p/hydrax/okru/dailymotion/direct); unknown provider rejected; failures are typed`);

if (LIVE) {
  const live = await verifyMovyLive();
  console.log(`movy live catalog ok: home=${live.home} cards, search('inception')=${live.search}, detail movie=${live.movie}, tv=${live.tvSeasons} seasons/${live.tvEpisodes} eps, episode=${live.episode}`);
  console.log(`movy live stream report: ${live.stream}`);
} else {
  console.log('live catalog skipped (run `npm run verify:live` for Movy network tests)');
}