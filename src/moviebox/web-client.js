import { parse as parseDevalue } from 'devalue';
import { parseHome, parseList, parseSearch, parseDetail, parseEpisodes } from './parser.js';
const ORIGIN = 'https://movieboxhd.net';
const API = 'https://h5-api.aoneroom.com/wefeed-h5api-bff';

// Nuxt serializes shared references as indexes, not ordinary nested JSON.
export function parsePage(html, subjectId) {
  const raw = html.match(/<script\b[^>]*id=["']__NUXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
  if (!raw) throw new Error('MovieBox page did not expose its public Nuxt data.');
  const data = parseDevalue(raw, { ShallowReactive: v => v, Reactive: v => v, NuxtError: v => v });
  const result = Object.values(data?.data || {}).find(item => String(item?.data?.subject?.subjectId) === String(subjectId));
  if (!result) throw new Error('MovieBox detail page did not contain the requested subject.');
  return result.data;
}

export class MovieBoxWebClient {
  constructor(fetchImpl = globalThis.fetch, storage = globalThis.localStorage) { this.fetch = fetchImpl; this.storage = storage; this.paths = new Map(); }
  remember(envelope) {
    const walk = value => { if (!value || typeof value !== 'object') return; if (value.subjectId && value.detailPath) { this.paths.set(String(value.subjectId), value.detailPath); this.storage?.setItem(`moviebox.path.${value.subjectId}`, value.detailPath); } Object.values(value).forEach(v => { if (typeof v === 'object') walk(v); }); };
    walk(envelope.data); return envelope;
  }
  async request(url, body) {
    const r = await this.fetch(url, { method: body === undefined ? 'GET' : 'POST', headers: { accept: 'application/json', referer: `${ORIGIN}/`, 'content-type': 'application/json', 'x-request-lang': 'en', 'x-client-info': '{"timezone":"UTC"}' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    if (!r.ok) throw Object.assign(new Error(`MovieBox returned HTTP ${r.status}`), { code: r.status === 403 ? 'ACCESS_BLOCKED' : 'NETWORK' });
    const text = await r.text();
    return text;
  }
  async api(path, body) { const raw = JSON.parse(await this.request(API + path, body)); if (Number(raw.code) !== 0 || !raw.data) throw new Error(`MovieBox: ${raw.message || 'missing data'}`); return raw.data; }
  async home() { return this.remember(parseHome(await this.api('/home?host=movieboxhd.net'))); }
  async search(query, page = 1, perPage = 24) { return this.remember(parseSearch(await this.api('/subject/search', { keyword: query, page, perPage, subjectType: 0 }), query, page, perPage)); }
  async list(options = {}) { const {type='movie', page=1, perPage=24, ...filter} = options; return this.remember(parseList(await this.api('/subject/filter', {tabId:type==='series'?5:2, page, perPage, filter:{sort:'RECOMMEND',genre:'ALL',country:'ALL',year:'ALL',language:'ALL',...filter}}), options)); }
  async page(input) {
    const route = String(input).match(/^moviebox:(\d+)(?::s(\d+):e(\d+))?/);
    const url = route ? null : new URL(input);
    const id = route?.[1] || url?.searchParams.get('id');
    if (!id) throw new Error('MovieBox subject ID is missing');
    const path = this.paths.get(id) || this.storage?.getItem(`moviebox.path.${id}`) || url?.pathname.split('/').pop();
    if (!path) throw new Error('MovieBox detail path is unavailable. Open this title from search again.');
    const pageUrl = `${ORIGIN}/moviedetail/${encodeURIComponent(path)}?id=${encodeURIComponent(id)}`;
    const result = parsePage(await this.request(pageUrl), id);
    return { ...result, season:Number(route?.[2])||0, episode:Number(route?.[3])||0, pageUrl };
  }
  async detail(input) {
    const page = await this.page(input);
    const result = parseDetail(page.subject, parseEpisodes(page.resource || {}));
    result.data.sources.forEach(s => { s.season=page.season; s.episode=page.episode; });
    result.data.slug = String(input).startsWith('moviebox:') ? input : `moviebox:${page.subject.subjectId}`;
    return result;
  }
  async episodes(input) { const page=await this.page(input); return {schema:'freepi.episodes.v1',ok:true,data:{seasons:parseEpisodes(page.resource||{})}}; }
  async stream(input) {
    const page = await this.page(input);
    if (page.isForbid || page.adUnlockRequired || page.accessStrategy) throw Object.assign(new Error('MovieBox requires access approval or user interaction for this title.'), {code:'ACCESS_BLOCKED'});
    const q = new URLSearchParams({subjectId:page.subject.subjectId,se:String(page.season),ep:String(page.episode),detailPath:page.subject.detailPath,streamSignType:'1'});
    const data = await this.api(`/subject/play?${q}`);
    const media = [...(data.streams||[]),...(data.dash||[])].filter(s=>!s.drm&&s.url).map(s=>({url:s.url,type:s.format||'',headers:{Referer:page.pageUrl,Origin:ORIGIN},quality:s.resolutions}));
    if (!media.length) throw Object.assign(new Error('MovieBox did not expose an authorized playable source. Open the website to check access.'),{code:'ACCESS_BLOCKED'});
    return {schema:'freepi.stream.v1',ok:true,data:{pageUrl:page.pageUrl,media,subtitles:data.captions||[]}};
  }
}
