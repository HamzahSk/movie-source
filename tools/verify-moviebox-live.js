import assert from 'node:assert/strict';
import { MovieBoxClient, MovieBoxError } from '../src/moviebox/client.js';

const client = new MovieBoxClient();
const home = await client.home();
assert.equal(home.schema, 'freepi.home.v1');
const movies = await client.list({ type: 'movie', page: 1, perPage: 3 });
const series = await client.list({ type: 'series', page: 1, perPage: 3 });
assert.ok(movies.data.items.length > 0);
assert.ok(series.data.items.length > 0);
const suggestions = await client.suggestions(movies.data.items[0].title);
assert.ok(suggestions.length > 0);

let authenticated = false;
let accessFailure = null;
try {
  await client.bootstrapToken();
  authenticated = true;
} catch (error) {
  if (!(error instanceof MovieBoxError)) throw error;
  accessFailure = error.message;
}
console.log(`MovieBox live public flow ok: home sections=${Object.values(home.data.sections).reduce((n, list) => n + list.length, 0)}, movies=${movies.data.items.length}, series=${series.data.items.length}, suggestions=${suggestions.length}.`);
if (!authenticated) console.log(`Authenticated detail/playback endpoints unavailable in this runner: ${accessFailure}`);
