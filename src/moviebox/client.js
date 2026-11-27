import { createHash, createHmac, randomBytes } from 'node:crypto';
import { parseDetail, parseEpisodes, parseHome, parseList, parseSearch, parseSuggestions } from './parser.js';

const API_BASE = 'https://h5-api.aoneroom.com/wefeed-h5api-bff';
const NATIVE_API_BASE = 'https://api3.aoneroom.com';
const BOOTSTRAP_URL = 'https://apig.inmoviebox.com/wefeed-mobile-bff/tab/ranking-list?tabId=0&categoryType=4516404531735022304&page=1&perPage=1';
const WEB_DOMAINS = [
  'https://123moviesfree.club', 'https://movie-box.co', 'https://movieboxonline.net',
  'https://sflix.film', 'https://h5-api.aoneroom.com', 'https://netnaija.film',
  'https://movieboxhd.net'
];
const API_USER_AGENT = 'com.community.mbox.in/50020130 (Linux; U; Android 14; en_IN; Pixel 8; Build/UD1A.230803.041; Cronet/145.0.7582.0)';
const WEB_USER_AGENT = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Mobile Safari/537.36';
const SECRET_KEY_DEFAULT_B64 = 'NzZpUmwwN3MweFNOOWpxbUVXQXQ3OUVCSlp1bElRSXNWNjRGWnIyTw==';
const SECRET_KEY_ALT_B64 = 'WHFuMm5uTzQxL0w5Mm8xaXVYaFNMSFRiWHZZNFo1Wlo2Mm04bVNMQQ==';

export class MovieBoxError extends Error {
  constructor(message, { status = 0, retryable = true, cause } = {}) {
    super(message, { cause });
    this.name = 'MovieBoxError';
    this.status = status;
    this.retryable = retryable;
  }
}

const decodeB64 = (value) => Buffer.from(value.replaceAll('-', '+').replaceAll('_', '/'), 'base64');
const secretBytes = (alternate = false) => decodeB64(decodeB64(alternate ? SECRET_KEY_ALT_B64 : SECRET_KEY_DEFAULT_B64).toString('utf8'));
const md5 = (value) => createHash('md5').update(value).digest('hex');
const string = (value, fallback = '') => value == null ? fallback : String(value);
const array = (value) => Array.isArray(value) ? value : [];
const safeUrl = (raw, base = API_BASE) => {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const url = new URL(raw.trim(), base);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
};
const streamQuality = (value) => {
  const raw = string(value, 'unknown');
  const match = [2160, 1440, 1080, 720, 480, 360, 240].find((n) => raw.includes(String(n)));
  return { value: match || 0, label: match ? `${match}p` : raw };
};
const dataOf = (response, context) => {
  if (!response || typeof response !== 'object') throw new MovieBoxError(`${context}: upstream returned invalid JSON.`);
  if (Number(response.code) !== 0) throw new MovieBoxError(`${context}: ${string(response.message, 'upstream rejected the request')}.`, { status: Number(response.code) || 502 });
  if (!response.data || typeof response.data !== 'object') throw new MovieBoxError(`${context}: response data is missing.`);
  return response.data;
};

function canonicalUrl(rawUrl) {
  const url = new URL(rawUrl);
  const query = url.search.slice(1).split('&').filter(Boolean).map((part) => {
    const index = part.indexOf('=');
    return [index < 0 ? part : part.slice(0, index), part];
  }).sort(([a], [b]) => a.localeCompare(b)).map(([, part]) => part).join('&');
  return url.pathname + (query ? `?${query}` : '');
}

function authHeaders(method, url, body, token, deviceId, now = Date.now(), alternate = false) {
  const timestamp = String(now);
  const parsedBody = body == null ? '' : String(body);
  const bodyBytes = Buffer.from(parsedBody, 'utf8');
  const bodyLength = bodyBytes.length ? String(bodyBytes.length) : '';
  const bodyHash = bodyBytes.length ? md5(bodyBytes.subarray(0, 102400)) : '';
  const contentType = 'application/json';
  const accept = 'application/json';
  const canonical = [method.toUpperCase(), accept, contentType, bodyLength, timestamp, bodyHash, canonicalUrl(url)].join('\n');
  const signature = createHmac('md5', secretBytes(alternate)).update(canonical).digest('base64');
  const clientInfo = JSON.stringify({
    package_name: 'com.community.mbox.in', version_name: '4.0.03.0920.03', version_code: 50020130,
    os: 'android', os_version: '14', device_id: deviceId, install_store: 'official',
    gaid: '1b2212c1-dadf-43c3-a0c8-bd6ce48ae22d', brand: 'Google', model: 'Pixel 8',
    system_language: 'en', net: 'NETWORK_WIFI', region: 'IN', timezone: 'Asia/Calcutta', sp_code: ''
  });
  const headers = {
    'user-agent': API_USER_AGENT,
    accept,
    'content-type': contentType,
    connection: 'keep-alive',
    'x-client-token': `${timestamp},${md5(timestamp.split('').reverse().join(''))}`,
    'x-tr-signature': `${timestamp}|2|${signature}`,
    'x-client-info': clientInfo,
    'x-client-status': '0'
  };
  if (token) headers.authorization = `Bearer ${token}`;
  return headers;
}

export class MovieBoxClient {
  constructor({ fetchImpl = globalThis.fetch, now = Date.now, deviceId = randomBytes(16).toString('hex') } = {}) {
    if (typeof fetchImpl !== 'function') throw new TypeError('MovieBoxClient requires fetch');
    this.fetch = fetchImpl;
    this.now = now;
    this.deviceId = deviceId;
    this.token = null;
  }

  async request(url, init, label) {
    let response;
    try { response = await this.fetch(url, init); }
    catch (cause) { throw new MovieBoxError(`${label}: could not reach MovieBox.`, { cause }); }
    const text = await response.text();
    if (!response.ok) throw new MovieBoxError(`${label}: upstream returned HTTP ${response.status}.`, { status: response.status });
    try { return { response, value: JSON.parse(text) }; }
    catch (cause) { throw new MovieBoxError(`${label}: upstream returned invalid JSON.`, { cause }); }
  }

  async bootstrapToken(force = false) {
    if (this.token && !force) return this.token;
    const headers = authHeaders('GET', BOOTSTRAP_URL, null, null, this.deviceId, this.now());
    const { response } = await this.request(BOOTSTRAP_URL, { method: 'GET', headers }, 'MovieBox token bootstrap');
    const raw = response.headers.get('x-user');
    if (!raw) throw new MovieBoxError('MovieBox token bootstrap was denied or omitted its x-user response header.', { status: 502 });
    let token;
    try { token = JSON.parse(raw)?.token; } catch (cause) {
      throw new MovieBoxError('MovieBox token bootstrap returned an invalid x-user header.', { cause });
    }
    if (!token || typeof token !== 'string') throw new MovieBoxError('MovieBox token bootstrap returned no token.', { status: 502 });
    this.token = token;
    return token;
  }

  async apiRequest(method, pathOrUrl, body = null, { useToken = true, retryAuth = true } = {}) {
    const url = /^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : `${NATIVE_API_BASE}${pathOrUrl}`;
    const token = useToken ? await this.bootstrapToken() : null;
    const bodyText = body == null ? null : JSON.stringify(body);
    const headers = authHeaders(method, url, bodyText, token, this.deviceId, this.now());
    try {
      const { value } = await this.request(url, {
        method: method.toUpperCase(), headers, ...(bodyText == null ? {} : { body: bodyText })
      }, 'MovieBox API');
      return value;
    } catch (error) {
      if (useToken && retryAuth && error instanceof MovieBoxError && [401, 441].includes(error.status)) {
        this.token = null;
        await this.bootstrapToken(true);
        return this.apiRequest(method, pathOrUrl, body, { useToken, retryAuth: false });
      }
      throw error;
    }
  }

  async webRequest(path, { method = 'GET', body, referer = 'https://movieboxhd.net/' } = {}) {
    const url = `${API_BASE}${path}`;
    const headers = {
      'user-agent': WEB_USER_AGENT,
      referer,
      accept: 'application/json',
      ...(body === undefined ? {} : { 'content-type': 'application/json' })
    };
    return (await this.request(url, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }, 'MovieBox catalog')).value;
  }

  async home() {
    let response;
    try { response = await this.webRequest('/home?host=movieboxhd.net'); }
    catch (error) {
      // The canonical browser host is movieboxhd.net; retain the documented alias as a retryable CDN fallback.
      if (!(error instanceof MovieBoxError) || ![401, 403, 404].includes(error.status)) throw error;
      response = await this.webRequest('/home?host=moviebox.ph', { referer: 'https://moviebox.ph/' });
    }
    return parseHome(dataOf(response, 'MovieBox home'));
  }

  async list({ type = 'movie', page = 1, perPage = 24, sort = 'RECOMMEND', genre = 'ALL', country = 'ALL', year = 'ALL', language = 'ALL' } = {}) {
    const tabId = type === 'series' || type === 'tv' ? 5 : 2;
    const raw = dataOf(await this.webRequest('/subject/filter', {
      method: 'POST',
      body: { tabId, filter: { sort, genre, country, year, language }, page, perPage }
    }), 'MovieBox listing');
    return parseList(raw, { type, page, perPage, sort, genre, country, year, language });
  }

  async search(query, page = 1, perPage = 20) {
    const raw = dataOf(await this.webRequest('/subject/search', { method: 'POST', body: { keyword: query, page, perPage, subjectType: 0 } }), 'MovieBox search');
    return parseSearch(raw, query, page, perPage);
  }

  async suggestions(query) {
    const data = dataOf(await this.webRequest('/subject/search-suggest', { method: 'POST', body: { keyword: query, perPage: 10 } }), 'MovieBox suggestions');
    return parseSuggestions(data);
  }

  async details(subjectId) {
    const data = dataOf(await this.apiRequest('GET', `/wefeed-mobile-bff/subject-api/get?subjectId=${encodeURIComponent(subjectId)}`), 'MovieBox details');
    const id = string(data.subjectId || subjectId);
    const seasons = Number(data.subjectType) === 1 ? [] : await this.episodes(id);
    return parseDetail({ ...data, subjectId: id }, seasons);
  }

  async episodes(subjectId) {
    const data = dataOf(await this.apiRequest('GET', `/wefeed-mobile-bff/subject-api/season-info?subjectId=${encodeURIComponent(subjectId)}`), 'MovieBox seasons');
    return parseEpisodes(data);
  }

  async streams(subjectId, season = 0, episode = 0, detailPath = '') {
    const token = await this.bootstrapToken();
    const found = [];
    const seen = new Set();
    for (const domain of WEB_DOMAINS) {
      const url = new URL(`${domain}/wefeed-h5api-bff/subject/play`);
      url.search = new URLSearchParams({
        subjectId: String(subjectId), se: String(season), ep: String(episode), detailPath,
        streamSignType: '1', 'supportCodecs[hevc]': '1', 'supportCodecs[h264]': '1'
      }).toString();
      const referer = `${domain}/movies/${encodeURIComponent(detailPath)}?id=${encodeURIComponent(subjectId)}&type=/movie/detail&detailSe=&detailEp=&lang=en`;
      try {
        const raw = await this.request(url.href, { headers: {
          'user-agent': WEB_USER_AGENT, referer, accept: 'application/json',
          'x-client-info': '{"timezone":"Asia/Calcutta"}', 'x-request-lang': 'en',
          'x-vip-restrict': '0', 'x-no-high-risk-restrict': '0', 'x-source': 'moviebox',
          authorization: `Bearer ${token}`
        } }, 'MovieBox web playback');
        const data = raw.value?.data || {};
        const webItems = [...array(data.streams), ...array(data.dash)];
        if (!webItems.length) continue;
        for (const stream of webItems) {
          const streamUrl = safeUrl(stream.url);
          if (!streamUrl || seen.has(streamUrl)) continue;
          seen.add(streamUrl);
          const quality = streamQuality(stream.resolutions);
          const isDash = array(data.dash).includes(stream) || string(stream.format).toUpperCase() === 'DASH';
          const headers = { 'User-Agent': WEB_USER_AGENT, Referer: `${domain}/`, Origin: domain };
          if (stream.signCookie) headers.Cookie = string(stream.signCookie);
          found.push({
            source: `Web CDN (${new URL(domain).hostname})`, format: string(stream.format, isDash ? 'DASH' : 'MP4'),
            quality: quality.label, quality_value: quality.value, resolution_tag: string(stream.resolutions),
            url: streamUrl, size_mb: Number(stream.size) ? Math.round(Number(stream.size) / 104857.6) / 10 : 0,
            codec: stream.codecName || null, duration_sec: stream.duration ?? null, headers,
            id: stream.id == null ? null : String(stream.id)
          });
        }
        if (found.length) break;
      } catch (error) {
        if (error instanceof MovieBoxError && [401, 441].includes(error.status)) throw error;
      }
    }
    try {
      const data = dataOf(await this.apiRequest('GET', `/wefeed-mobile-bff/subject-api/play-info?subjectId=${encodeURIComponent(subjectId)}&se=${season}&ep=${episode}`), 'MovieBox playback');
      for (const stream of array(data.streams)) {
        const url = safeUrl(stream.url);
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const quality = streamQuality(stream.resolutions);
        const isDash = string(stream.format).toUpperCase() === 'DASH' || /\.mpd(?:\?|$)/i.test(url);
        const headers = { 'User-Agent': API_USER_AGENT, Referer: `${NATIVE_API_BASE}/` };
        if (stream.signCookie) headers.Cookie = string(stream.signCookie);
        found.push({ source: 'Mobile Native CDN', format: isDash ? 'DASH' : string(stream.format, 'MP4'), quality: quality.label, quality_value: quality.value, resolution_tag: string(stream.resolutions), url, size_mb: Number(stream.size) ? Math.round(Number(stream.size) / 104857.6) / 10 : 0, codec: stream.codecName || null, duration_sec: stream.duration ?? null, headers, id: stream.id == null ? null : String(stream.id) });
      }
    } catch (error) {
      if (!(error instanceof MovieBoxError) || !found.length) throw error;
    }
    return found.sort((a, b) => b.quality_value - a.quality_value);
  }

  async captions(subjectId, streamId = null, season = 0, episode = 0) {
    if (!streamId) {
      const data = dataOf(await this.apiRequest('GET', `/wefeed-mobile-bff/subject-api/play-info?subjectId=${encodeURIComponent(subjectId)}&se=${season}&ep=${episode}`), 'MovieBox playback metadata');
      streamId = array(data.streams).find((item) => item?.id)?.id ?? null;
    }
    const result = [];
    const seen = new Set();
    const add = (item) => {
      const url = safeUrl(item?.url);
      if (!url || seen.has(url)) return;
      seen.add(url);
      result.push({ id: string(item.id), language: string(item.lanName || item.language, 'English'), code: string(item.lan), url, size: item.size ?? null });
    };
    if (streamId) {
      const data = dataOf(await this.apiRequest('GET', `/wefeed-mobile-bff/subject-api/get-stream-captions?subjectId=${encodeURIComponent(subjectId)}&streamId=${encodeURIComponent(streamId)}`), 'MovieBox subtitles');
      const captions = Array.isArray(data) ? data : data.extCaptions || data.captions || [];
      array(captions).forEach(add);
    }
    const resourceId = streamId || '0';
    const external = dataOf(await this.apiRequest('GET', `/wefeed-mobile-bff/subject-api/get-ext-captions?subjectId=${encodeURIComponent(subjectId)}&resourceId=${encodeURIComponent(resourceId)}&episode=${episode}`), 'MovieBox external subtitles');
    const captions = Array.isArray(external) ? external : external.extCaptions || external.captions || [];
    array(captions).forEach(add);
    return result;
  }
}

export const createMovieBoxClient = (options) => new MovieBoxClient(options);
