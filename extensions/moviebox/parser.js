const array = (value) => Array.isArray(value) ? value : [];
const string = (value, fallback = '') => value == null ? fallback : String(value);
const safeUrl = (raw, base = 'https://h5-api.aoneroom.com') => {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const url = new URL(raw.trim(), base);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
};
const coverUrl = (value) => safeUrl(typeof value === 'object' ? value?.url : value);
const releaseYear = (value) => string(value).match(/\d{4}/)?.[0] || null;
const nested = (item) => item?.subject && typeof item.subject === 'object' ? item.subject : item || {};

export function normalizeCard(raw) {
  const item = nested(raw);
  const id = item.subjectId ?? raw?.subjectId;
  if (id == null) return null;
  const still = array(item.stills).find((entry) => entry?.url)?.url;
  return {
    slug: `moviebox:${String(id)}`,
    subjectId: String(id),
    title: string(item.title || raw?.word, 'Untitled'),
    type: Number(item.subjectType) === 1 ? 'movie' : 'series',
    url: safeUrl(item.detailPath ? `https://movieboxhd.net/moviedetail/${item.detailPath}?id=${encodeURIComponent(id)}` : 'https://movieboxhd.net/'),
    poster: coverUrl(item.cover),
    backdrop: safeUrl(still),
    rating: item.imdbRatingValue == null ? null : string(item.imdbRatingValue),
    quality: array(item.resolutions).length ? string(item.resolutions[0]) : null,
    duration: item.duration == null ? null : string(item.duration),
    genres: string(item.genre).split(/[,|]/).map((value) => value.trim()).filter(Boolean),
    year: releaseYear(item.releaseDate),
    detailPath: string(item.detailPath)
  };
}

export function parseHome(data) {
  const sections = { featured: [], popular: [], latest: [], recommended: [], series: [] };
  const shelves = [];
  for (const group of array(data.operatingList)) {
    const entries = group.type === 'BANNER' ? array(group.banner?.items).filter(item => !item.isAd && item.subject) : array(group.subjects);
    const items = entries.map(raw => {
      const card = normalizeCard(raw);
      if (card && raw.subject) { card.title = raw.title || card.title; card.backdrop = coverUrl(raw.image) || card.backdrop; }
      return card;
    }).filter(Boolean);
    shelves.push({ title: string(group.title), type: string(group.type), items, genreTopId: string(group.genreTopId), detailPath: string(group.detailPath) });
    if (!items.length) continue;
    const name = `${group.type || ''} ${group.title || ''}`.toLowerCase();
    if (name.includes('banner')) sections.featured.push(...items);
    else if (/series|tv/.test(name)) sections.series.push(...items);
    else if (/popular|trending|hot|top/.test(name)) sections.popular.push(...items);
    else if (/latest|new|update|release/.test(name)) sections.latest.push(...items);
    else sections.recommended.push(...items);
  }
  const genreNames = new Map();
  for (const group of array(data.operatingList)) {
    const filters = Array.isArray(group.filters) ? group.filters : Object.values(group.filters || {});
    for (const filter of filters) {
      if (!filter || typeof filter !== 'object') continue;
      const name = string(filter.name || filter.title || filter.value).trim();
      const value = string(filter.value || filter.id || filter.name).trim();
      if (!name) continue;
      let query = {};
      try {
        const raw = String(filter.query || '').replace(/^.*?\?/, '');
        const params = new URLSearchParams(raw);
        query = JSON.parse(params.get('filterType') || '{}');
      } catch { /* malformed optional category query */ }
      const tabId = Number(new URLSearchParams(String(filter.query || '').replace(/^.*?\?/, '')).get('tabId')) || 2;
      const genre = String(query.genre || value || 'ALL');
      if (name && !/^all$/i.test(name)) {
        const route = new URLSearchParams({ type: tabId === 5 ? 'series' : 'movie', tabId: String(tabId), genre,
          country: String(query.country || 'ALL'), year: String(query.year || 'ALL'),
          language: String(query.classify || query.language || 'ALL'), sort: String(query.sort || 'RECOMMEND') });
        genreNames.set(name, { name, path: `moviebox://filter?${route}` });
      }
    }
  }
  return {
    schema: 'freepi.home.v1', ok: true,
    data: {
      sections,
      shelves,
      filters: { genres: [...genreNames.values()], countries: [], years: [], qualities: [] },
      rawSections: array(data.operatingList),
      platformList: array(data.platformList)
    }
  };
}

export function parseList(data, { type = 'movie', page = 1, perPage = 24, sort = 'RECOMMEND', genre = 'ALL', country = 'ALL', year = 'ALL', language = 'ALL' } = {}) {
  const items = array(data.items || data.subjects).map(normalizeCard).filter(Boolean);
  const pager = data.pager || {};
  const actualPage = Number(pager.page) || page;
  const pageSize = Number(pager.perPage) || perPage;
  const total = Number(pager.totalCount) || items.length;
  const totalPages = Math.max(actualPage, Math.ceil(total / Math.max(pageSize, 1)));
  const hasMore = pager.hasMore === true || Number(pager.nextPage) > actualPage || actualPage < totalPages;
  const nextPage = hasMore ? Number(pager.nextPage) || actualPage + 1 : null;
  const nextPageUrl = nextPage == null ? null : `moviebox://filter?type=${encodeURIComponent(type)}&page=${nextPage}&perPage=${pageSize}&sort=${encodeURIComponent(sort)}&genre=${encodeURIComponent(genre)}&country=${encodeURIComponent(country)}&year=${encodeURIComponent(year)}&language=${encodeURIComponent(language)}`;
  return { schema: 'freepi.list.v1', ok: true, data: { title: type === 'series' || type === 'tv' ? 'TV Series' : 'Movies', items, page: actualPage, totalPages, nextPageUrl, total } };
}

export function parseSearch(data, query, page = 1, perPage = 20) {
  const items = array(data.items || data.list).map(normalizeCard).filter(Boolean);
  const pager = data.pager || {};
  const actualPage = Number(pager.page) || page;
  const pageSize = Number(pager.perPage) || perPage;
  const total = Number(pager.totalCount) || items.length;
  return { schema: 'freepi.list.v1', ok: true, data: { title: `Search: ${query}`, items, page: actualPage, totalPages: Math.max(actualPage, Math.ceil(total / Math.max(pageSize, 1))), nextPageUrl: actualPage * pageSize < total ? `moviebox://search?q=${encodeURIComponent(query)}&page=${actualPage + 1}&perPage=${pageSize}` : null, total } };
}

export function parseSuggestions(data) {
  return array(data.items).map((entry) => {
    const item = normalizeCard(entry);
    const subject = nested(entry);
    return item
      ? { ...item, slug: string(subject.detailPath, item.slug), title: string(subject.title || entry.word, item.title) }
      : { title: string(entry?.word || subject.title, 'Untitled'), subjectId: subject.subjectId == null ? null : String(subject.subjectId), detailPath: string(subject.detailPath) || null };
  });
}

export function parseEpisodes(data) {
  return array(data.seasons).map((season) => ({
    season: Number(season.se) || 1,
    episode_count: Math.max(0, Number(season.maxEp) || 0),
    episode_numbers: string(season.allEp).trim() ? string(season.allEp).split(',').map(Number).filter(n => Number.isInteger(n) && n > 0 && n <= Number(season.maxEp)) : Array.from({ length: Math.min(500, Math.max(0, Number(season.maxEp) || 0)) }, (_, i) => i + 1),
    resolutions: array(season.resolutions)
  }));
}

export function parseDetail(data, episodes = []) {
  const detailPath = string(data.detailPath) || string(data.detailUrl).split('?')[0].split('/').filter(Boolean).at(-1) || '';
  const id = string(data.subjectId);
  const isMovie = Number(data.subjectType) === 1;
  const still = array(data.stills).find((entry) => entry?.url)?.url;
  const url = safeUrl(`https://movieboxhd.net/moviedetail/${encodeURIComponent(detailPath)}?id=${encodeURIComponent(id)}`);
  return {
    schema: 'freepi.detail.v1', ok: true,
    data: {
      slug: `moviebox:${id}`, subjectId: id, title: string(data.title, 'Untitled'), url,
      poster: coverUrl(data.cover), backdrop: safeUrl(still), synopsis: string(data.description),
      year: releaseYear(data.releaseDate), durationText: data.duration == null ? null : `${Math.floor(Number(data.duration) / 3600)}h ${Math.floor(Number(data.duration) % 3600 / 60)}m`,
      rating: data.imdbRatingValue == null ? null : string(data.imdbRatingValue),
      ratingCount: data.imdbRatingCount == null ? null : string(data.imdbRatingCount),
      type: isMovie ? 'movie' : 'series', genres: string(data.genre).split(/[,|]/).map((value) => value.trim()).filter(Boolean),
      countries: string(data.countryName).split(',').map(s => s.trim()).filter(Boolean),
      country: string(data.countryName), language: string(data.language), detailPath,
      dubs: array(data.dubs).filter((dub) => dub && typeof dub === 'object').map((dub) => ({ subjectId: string(dub.subjectId), language: string(dub.lanName || dub.language) })),
      seasons: episodes.map((season) => ({
        number: season.season,
        episodes: (season.episode_numbers || Array.from({ length: Math.min(500, season.episode_count) }, (_, i) => i + 1)).map(number => ({
          number,
          title: `Episode ${number}`,
          slug: `moviebox:${id}:s${season.season}:e${number}`
        }))
      })),
      sources: [{ provider: 'MovieBox', label: 'MovieBox', embedUrl: url, decodedUrl: url, qualities: [], maxQuality: null, sourceId: 'moviebox', externalId: id, detailPath }],
      subtitles: [], related: []
    }
  };
}

export function parseCaptions(data) {
  return array(Array.isArray(data) ? data : data?.extCaptions || data?.captions);
}
