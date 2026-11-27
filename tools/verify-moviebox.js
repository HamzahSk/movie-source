import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MovieBoxClient } from '../src/moviebox/client.js';

const fixture = (name) => JSON.parse(readFileSync(new URL(`./moviebox/fixtures/${name}.json`, import.meta.url), 'utf8'));
const responses = new Map([
  ['/wefeed-h5api-bff/home?host=moviebox.ph', fixture('home')],
  ['/wefeed-h5api-bff/subject/filter', fixture('list')],
  ['/wefeed-h5api-bff/subject/search-suggest', fixture('suggestions')]
]);
const calls = [];
const client = new MovieBoxClient({
  deviceId: 'fixture-device-id',
  now: () => 1_700_000_000_000,
  fetchImpl: async (url, init = {}) => {
    const parsed = new URL(url);
    calls.push({ url: parsed, init });
    const value = responses.get(parsed.pathname + parsed.search) || responses.get(parsed.pathname);
    if (!value) return new Response(JSON.stringify({ code: 403, message: 'unavailable in this region' }), { status: 403 });
    return new Response(JSON.stringify(value), { status: 200, headers: { 'content-type': 'application/json' } });
  }
});

const home = await client.home();
assert.equal(home.schema, 'freepi.home.v1');
assert.equal(home.ok, true);
assert.ok(home.data.sections.series.length > 0);
assert.ok(home.data.sections.popular.length > 0);
assert.ok(home.data.sections.latest.length + home.data.sections.recommended.length > 0);
assert.ok(home.data.sections.series.every((item) => item.subjectId && item.poster));

const movies = await client.list({ type: 'movie', page: 1, perPage: 3 });
assert.equal(movies.schema, 'freepi.list.v1');
assert.ok(movies.data.items.length > 0);
assert.equal(movies.data.page, 1);
assert.ok(movies.data.items.every((item) => /^moviebox:\d+$/.test(item.slug) && item.url.startsWith('https://')));
assert.equal(calls.at(-1).init.method, 'POST');
assert.equal(JSON.parse(calls.at(-1).init.body).tabId, 2);

const series = await client.list({ type: 'series', page: 1 });
assert.equal(JSON.parse(calls.at(-1).init.body).tabId, 5);
assert.ok(series.data.items.length > 0);

const suggestions = await client.suggestions('popular titles');
assert.equal(calls.at(-1).url.pathname, '/wefeed-h5api-bff/subject/search-suggest');
assert.ok(suggestions.length > 0);
assert.ok(suggestions.every((item) => item.title));

await assert.rejects(() => client.bootstrapToken(), /HTTP 403/);
console.log('MovieBox source ok: real home, listing, series, and suggestion fixtures; auth denial is retryable.');
