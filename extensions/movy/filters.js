/**
 * Movy filter definitions (mirrors the original Tachiyomi Filters.kt).
 *
 * TMDB genre ids are stable across the movie and tv APIs. The Watch Provider
 * ids are TMDB watch-provider ids used by discover with watch_region=US.
 */

export const MOVIE_GENRES = [
  ['Action', '28'],
  ['Adventure', '12'],
  ['Animation', '16'],
  ['Comedy', '35'],
  ['Crime', '80'],
  ['Documentary', '99'],
  ['Drama', '18'],
  ['Family', '10751'],
  ['Fantasy', '14'],
  ['History', '36'],
  ['Horror', '27'],
  ['Music', '10402'],
  ['Mystery', '9648'],
  ['Romance', '10749'],
  ['Science Fiction', '878'],
  ['TV Movie', '10770'],
  ['Thriller', '53'],
  ['War', '10752'],
  ['Western', '37']
].sort((a, b) => a[0].localeCompare(b[0]));

export const TV_GENRES = [
  ['Action & Adventure', '10759'],
  ['Animation', '16'],
  ['Comedy', '35'],
  ['Crime', '80'],
  ['Documentary', '99'],
  ['Drama', '18'],
  ['Family', '10751'],
  ['Kids', '10762'],
  ['Mystery', '9648'],
  ['News', '10763'],
  ['Reality', '10764'],
  ['Sci-Fi & Fantasy', '10765'],
  ['Soap', '10766'],
  ['Talk', '10767'],
  ['War & Politics', '10768'],
  ['Western', '37']
].sort((a, b) => a[0].localeCompare(b[0]));

export const MOVIE_GENRE_MAP = Object.fromEntries(MOVIE_GENRES);
export const TV_GENRE_MAP = Object.fromEntries(TV_GENRES);

export const WATCH_PROVIDERS = [
  ['Netflix', '8'],
  ['Disney+', '337'],
  ['Amazon Prime Video', '9'],
  ['Apple TV+', '350'],
  ['Hulu', '15'],
  ['HBO Max', '1899'],
  ['Paramount+', '531'],
  ['Peacock', '386'],
  ['Crunchyroll', '283'],
  ['Starz', '43'],
  ['fuboTV', '257'],
  ['YouTube', '192'],
  ['The Roku Channel', '207'],
  ['Tubi TV', '73'],
  ['Pluto TV', '300'],
  ['VIX', '457'],
  ['HiDive', '430']
];

/** Sort choices, in the same order as the original extension. */
export const SORTS = [
  ['Most popular', 'popularity.desc'],
  ['Most rating', 'vote_average.desc'],
  ['Most recent', 'recency']
];

export const TYPE_LABELS = {
  all: 'All (Movies + TV)',
  movie: 'Movies only',
  tv: 'TV Shows only',
  anime: 'Animes only'
};

export function genreMapFor(mediaType) {
  return mediaType === 'movie' ? MOVIE_GENRE_MAP : TV_GENRE_MAP;
}