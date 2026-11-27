(() => {
  // node_modules/devalue/src/constants.js
  var UNDEFINED = -1;
  var HOLE = -2;
  var NAN = -3;
  var POSITIVE_INFINITY = -4;
  var NEGATIVE_INFINITY = -5;
  var NEGATIVE_ZERO = -6;
  var SPARSE = -7;
  var MAX_ARRAY_LEN = 2 ** 32 - 1;
  var MAX_ARRAY_INDEX = MAX_ARRAY_LEN - 1;

  // node_modules/devalue/src/utils.js
  var surrogate = /[\ud800-\udfff]/;
  var is_well_formed = typeof String.prototype.isWellFormed === "function" ? (str) => str.isWellFormed() : (str) => !surrogate.test(str);
  function is_valid_array_index(n) {
    if (!Number.isInteger(n)) return false;
    if (n < 0) return false;
    if (n > MAX_ARRAY_INDEX) return false;
    return true;
  }
  function is_valid_array_len(n) {
    if (!Number.isInteger(n)) return false;
    if (n < 0) return false;
    if (n > MAX_ARRAY_LEN) return false;
    return true;
  }

  // node_modules/devalue/src/base64.js
  function decode_native(base64) {
    return Uint8Array.fromBase64(base64).buffer;
  }
  function decode_buffer(base64) {
    return Uint8Array.from(Buffer.from(base64, "base64")).buffer;
  }
  function decode_legacy(base64) {
    const binary_string = atob(base64);
    const len = binary_string.length;
    const array2 = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      array2[i] = binary_string.charCodeAt(i);
    }
    return array2.buffer;
  }
  var native = typeof Uint8Array.fromBase64 === "function";
  var _a;
  var buffer = typeof process === "object" && ((_a = process.versions) == null ? void 0 : _a.node) !== void 0;
  var decode64 = native ? decode_native : buffer ? decode_buffer : decode_legacy;

  // node_modules/devalue/src/operations.js
  function merge_operations(defaults, overrides) {
    var _a4;
    if (!overrides) return defaults;
    const merged = (
      /** @type {T} */
      {}
    );
    for (
      const key of
      /** @type {(keyof T)[]} */
      Object.keys(defaults)
    ) {
      merged[key] = (_a4 = overrides[key]) != null ? _a4 : defaults[key];
    }
    return merged;
  }
  var _a2;
  var array_buffer_byte_length = (
    /** @type {() => number} */
    (_a2 = Object.getOwnPropertyDescriptor(ArrayBuffer.prototype, "byteLength")) == null ? void 0 : _a2.get
  );
  var _a3;
  var shared_array_buffer_byte_length = typeof SharedArrayBuffer === "undefined" ? void 0 : (_a3 = Object.getOwnPropertyDescriptor(SharedArrayBuffer.prototype, "byteLength")) == null ? void 0 : _a3.get;
  var parse_operations = {
    fromPrimitive: (primitive) => primitive,
    fromISOString: (iso) => new Date(iso),
    fromStringValue: (tag, text) => {
      if (tag === "URL") return new URL(text);
      if (tag === "URLSearchParams") return new URLSearchParams(text);
      return Temporal[tag.slice(9)].from(text);
    },
    fromArrayBuffer: (buffer2) => buffer2,
    fromRegExpInfo: (source, flags) => new RegExp(source, flags),
    fromViewInfo: (tag, buffer2, byteOffset, length) => {
      try {
        array_buffer_byte_length.call(buffer2);
      } catch (error) {
        if (!shared_array_buffer_byte_length) throw error;
        shared_array_buffer_byte_length.call(buffer2);
      }
      const Constructor = (
        /** @type {any} */
        globalThis[tag]
      );
      return byteOffset !== void 0 ? new Constructor(buffer2, byteOffset, length) : new Constructor(buffer2);
    },
    box: (value) => Object(value),
    createArray: (length) => new Array(length),
    createSparseArray: (length) => {
      const array2 = [];
      array2[MAX_ARRAY_INDEX] = void 0;
      delete array2[MAX_ARRAY_INDEX];
      array2.length = length;
      return array2;
    },
    createObject: () => ({}),
    createNullPrototypeObject: () => /* @__PURE__ */ Object.create(null),
    createSet: () => /* @__PURE__ */ new Set(),
    createMap: () => /* @__PURE__ */ new Map(),
    set: (target, key, value) => {
      target[key] = value;
    },
    addValue: (set, value) => {
      set.add(value);
    },
    addEntry: (map, key, value) => {
      map.set(key, value);
    }
  };
  var default_parse_operations = /* @__PURE__ */ Object.freeze(parse_operations);

  // node_modules/devalue/src/parse.js
  function invalid() {
    throw new Error("Invalid input");
  }
  function parse(serialized, revivers, options) {
    return unflatten(JSON.parse(serialized), revivers, options);
  }
  function unflatten(parsed, revivers, options) {
    const ops = merge_operations(default_parse_operations, options == null ? void 0 : options.operations);
    if (typeof parsed === "number") return hydrate(parsed, true);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      invalid();
    }
    const values = (
      /** @type {any[]} */
      parsed
    );
    const hydrated = Array(values.length);
    let hydrating = null;
    function get_raw(index) {
      if (!is_valid_array_index(index) || index >= values.length) {
        invalid();
      }
      return values[index];
    }
    function hydrate(index, standalone = false) {
      if (index === UNDEFINED) return ops.fromPrimitive(void 0);
      if (index === NAN) return ops.fromPrimitive(NaN);
      if (index === POSITIVE_INFINITY) return ops.fromPrimitive(Infinity);
      if (index === NEGATIVE_INFINITY) return ops.fromPrimitive(-Infinity);
      if (index === NEGATIVE_ZERO) return ops.fromPrimitive(-0);
      if (standalone || typeof index !== "number") {
        invalid();
      }
      if (index in hydrated) return hydrated[index];
      if (index >= values.length) {
        invalid();
      }
      const value = values[index];
      if (!value || typeof value !== "object") {
        hydrated[index] = ops.fromPrimitive(value);
      } else if (Array.isArray(value)) {
        if (typeof value[0] === "string") {
          const type = value[0];
          const reviver = revivers && Object.hasOwn(revivers, type) ? revivers[type] : void 0;
          if (reviver) {
            let i = value[1];
            if (typeof i !== "number") {
              i = values.push(value[1]) - 1;
            }
            if (Object.hasOwn(hydrated, i)) {
              return hydrated[index] = reviver(hydrated[i]);
            }
            hydrating != null ? hydrating : hydrating = /* @__PURE__ */ new Set();
            if (hydrating.has(i)) {
              throw new Error("Invalid circular reference");
            }
            hydrating.add(i);
            hydrated[index] = reviver(hydrate(i));
            hydrating.delete(i);
            return hydrated[index];
          }
          switch (type) {
            case "Date":
              hydrated[index] = ops.fromISOString(value[1]);
              break;
            case "Set":
              const set = ops.createSet();
              hydrated[index] = set;
              for (let i = 1; i < value.length; i += 1) {
                ops.addValue(set, hydrate(value[i]));
              }
              break;
            case "Map":
              const map = ops.createMap();
              hydrated[index] = map;
              for (let i = 1; i < value.length; i += 2) {
                ops.addEntry(map, hydrate(value[i]), hydrate(value[i + 1]));
              }
              break;
            case "RegExp":
              hydrated[index] = ops.fromRegExpInfo(value[1], value[2]);
              break;
            case "Object": {
              const wrapped_index = value[1];
              const is_boxable_sentinel = wrapped_index === NAN || wrapped_index === POSITIVE_INFINITY || wrapped_index === NEGATIVE_INFINITY || wrapped_index === NEGATIVE_ZERO;
              if (!is_boxable_sentinel) {
                const wrapped = get_raw(wrapped_index);
                const is_bigint = Array.isArray(wrapped) && wrapped[0] === "BigInt";
                if ((wrapped === void 0 || typeof wrapped === "object") && !is_bigint) {
                  invalid();
                }
              }
              hydrated[index] = ops.box(hydrate(wrapped_index));
              break;
            }
            case "BigInt":
              hydrated[index] = ops.fromPrimitive(BigInt(value[1]));
              break;
            case "null":
              const obj = ops.createNullPrototypeObject();
              hydrated[index] = obj;
              for (let i = 1; i < value.length; i += 2) {
                const key = value[i];
                if (typeof key !== "string") {
                  throw new Error("Cannot parse an object with a non-string key");
                }
                if (key === "__proto__") {
                  throw new Error("Cannot parse an object with a `__proto__` property");
                }
                ops.set(obj, key, hydrate(value[i + 1]));
              }
              break;
            case "Int8Array":
            case "Uint8Array":
            case "Uint8ClampedArray":
            case "Int16Array":
            case "Uint16Array":
            case "Float16Array":
            case "Int32Array":
            case "Uint32Array":
            case "Float32Array":
            case "Float64Array":
            case "BigInt64Array":
            case "BigUint64Array":
            case "DataView": {
              const buffer_index = value[1];
              const raw = get_raw(buffer_index);
              if (!Array.isArray(raw) || raw[0] !== "ArrayBuffer") {
                invalid();
              }
              const buffer2 = hydrate(buffer_index);
              hydrated[index] = ops.fromViewInfo(type, buffer2, value[2], value[3]);
              break;
            }
            case "ArrayBuffer": {
              const base64 = value[1];
              if (typeof base64 !== "string") {
                throw new Error("Invalid ArrayBuffer encoding");
              }
              hydrated[index] = ops.fromArrayBuffer(decode64(base64));
              break;
            }
            case "URL":
            case "URLSearchParams":
            case "Temporal.Duration":
            case "Temporal.Instant":
            case "Temporal.PlainDate":
            case "Temporal.PlainTime":
            case "Temporal.PlainDateTime":
            case "Temporal.PlainMonthDay":
            case "Temporal.PlainYearMonth":
            case "Temporal.ZonedDateTime": {
              hydrated[index] = ops.fromStringValue(type, value[1]);
              break;
            }
            default:
              throw new Error(`Unknown type ${type}`);
          }
        } else if (value[0] === SPARSE) {
          const len = value[1];
          if (!is_valid_array_len(len)) {
            invalid();
          }
          const array2 = ops.createSparseArray(len);
          hydrated[index] = array2;
          for (let i = 2; i < value.length; i += 2) {
            const idx = value[i];
            if (!is_valid_array_index(idx) || idx >= len) {
              invalid();
            }
            ops.set(array2, idx, hydrate(value[i + 1]));
          }
        } else {
          const array2 = ops.createArray(value.length);
          hydrated[index] = array2;
          for (let i = 0; i < value.length; i += 1) {
            const n = value[i];
            if (n === HOLE) continue;
            ops.set(array2, i, hydrate(n));
          }
        }
      } else {
        const object = ops.createObject();
        hydrated[index] = object;
        for (const key of Object.keys(value)) {
          if (key === "__proto__") {
            throw new Error("Cannot parse an object with a `__proto__` property");
          }
          ops.set(object, key, hydrate(value[key]));
        }
      }
      return hydrated[index];
    }
    return hydrate(0);
  }

  // src/moviebox/parser.js
  var array = (value) => Array.isArray(value) ? value : [];
  var string = (value, fallback = "") => value == null ? fallback : String(value);
  var safeUrl = (raw, base = "https://h5-api.aoneroom.com") => {
    if (typeof raw !== "string" || !raw.trim()) return null;
    try {
      const url = new URL(raw.trim(), base);
      return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch (e) {
      return null;
    }
  };
  var coverUrl = (value) => safeUrl(typeof value === "object" ? value == null ? void 0 : value.url : value);
  var releaseYear = (value) => {
    var _a4;
    return ((_a4 = string(value).match(/\d{4}/)) == null ? void 0 : _a4[0]) || null;
  };
  var nested = (item) => (item == null ? void 0 : item.subject) && typeof item.subject === "object" ? item.subject : item || {};
  function normalizeCard(raw) {
    var _a4, _b;
    const item = nested(raw);
    const id = (_a4 = item.subjectId) != null ? _a4 : raw == null ? void 0 : raw.subjectId;
    if (id == null) return null;
    const still = (_b = array(item.stills).find((entry) => entry == null ? void 0 : entry.url)) == null ? void 0 : _b.url;
    return {
      slug: `moviebox:${String(id)}`,
      subjectId: String(id),
      title: string(item.title || (raw == null ? void 0 : raw.word), "Untitled"),
      type: Number(item.subjectType) === 1 ? "movie" : "series",
      url: safeUrl(item.detailPath ? `https://movieboxhd.net/moviedetail/${item.detailPath}?id=${encodeURIComponent(id)}` : "https://movieboxhd.net/"),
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
  function parseHome(data) {
    var _a4;
    const sections = { featured: [], popular: [], latest: [], recommended: [], series: [] };
    const shelves = [];
    for (const group of array(data.operatingList)) {
      const entries = group.type === "BANNER" ? array((_a4 = group.banner) == null ? void 0 : _a4.items).filter((item) => !item.isAd && item.subject) : array(group.subjects);
      const items = entries.map((raw) => {
        const card = normalizeCard(raw);
        if (card && raw.subject) {
          card.title = raw.title || card.title;
          card.backdrop = coverUrl(raw.image) || card.backdrop;
        }
        return card;
      }).filter(Boolean);
      shelves.push({ title: string(group.title), type: string(group.type), items, genreTopId: string(group.genreTopId), detailPath: string(group.detailPath) });
      if (!items.length) continue;
      const name = `${group.type || ""} ${group.title || ""}`.toLowerCase();
      if (name.includes("banner")) sections.featured.push(...items);
      else if (/series|tv/.test(name)) sections.series.push(...items);
      else if (/popular|trending|hot|top/.test(name)) sections.popular.push(...items);
      else if (/latest|new|update|release/.test(name)) sections.latest.push(...items);
      else sections.recommended.push(...items);
    }
    const genreNames = /* @__PURE__ */ new Map();
    for (const group of array(data.operatingList)) {
      const filters = Array.isArray(group.filters) ? group.filters : Object.values(group.filters || {});
      for (const filter of filters) {
        if (!filter || typeof filter !== "object") continue;
        const name = string(filter.name || filter.title || filter.value).trim();
        const value = string(filter.value || filter.id || filter.name).trim();
        if (!name) continue;
        let query = {};
        try {
          const raw = String(filter.query || "").replace(/^.*?\?/, "");
          const params = new URLSearchParams(raw);
          query = JSON.parse(params.get("filterType") || "{}");
        } catch (e) {
        }
        const tabId = Number(new URLSearchParams(String(filter.query || "").replace(/^.*?\?/, "")).get("tabId")) || 2;
        const genre = String(query.genre || value || "ALL");
        if (name && !/^all$/i.test(name)) {
          const route = new URLSearchParams({
            type: tabId === 5 ? "series" : "movie",
            tabId: String(tabId),
            genre,
            country: String(query.country || "ALL"),
            year: String(query.year || "ALL"),
            language: String(query.classify || query.language || "ALL"),
            sort: String(query.sort || "RECOMMEND")
          });
          genreNames.set(name, { name, path: `moviebox://filter?${route}` });
        }
      }
    }
    return {
      schema: "freepi.home.v1",
      ok: true,
      data: {
        sections,
        shelves,
        filters: { genres: [...genreNames.values()], countries: [], years: [], qualities: [] },
        rawSections: array(data.operatingList),
        platformList: array(data.platformList)
      }
    };
  }
  function parseList(data, { type = "movie", page = 1, perPage = 24, sort = "RECOMMEND", genre = "ALL", country = "ALL", year = "ALL", language = "ALL" } = {}) {
    const items = array(data.items || data.subjects).map(normalizeCard).filter(Boolean);
    const pager = data.pager || {};
    const actualPage = Number(pager.page) || page;
    const pageSize = Number(pager.perPage) || perPage;
    const total = Number(pager.totalCount) || items.length;
    const totalPages = Math.max(actualPage, Math.ceil(total / Math.max(pageSize, 1)));
    const hasMore = pager.hasMore === true || Number(pager.nextPage) > actualPage || actualPage < totalPages;
    const nextPage = hasMore ? Number(pager.nextPage) || actualPage + 1 : null;
    const nextPageUrl = nextPage == null ? null : `moviebox://filter?type=${encodeURIComponent(type)}&page=${nextPage}&perPage=${pageSize}&sort=${encodeURIComponent(sort)}&genre=${encodeURIComponent(genre)}&country=${encodeURIComponent(country)}&year=${encodeURIComponent(year)}&language=${encodeURIComponent(language)}`;
    return { schema: "freepi.list.v1", ok: true, data: { title: type === "series" || type === "tv" ? "TV Series" : "Movies", items, page: actualPage, totalPages, nextPageUrl, total } };
  }
  function parseSearch(data, query, page = 1, perPage = 20) {
    const items = array(data.items || data.list).map(normalizeCard).filter(Boolean);
    const pager = data.pager || {};
    const actualPage = Number(pager.page) || page;
    const pageSize = Number(pager.perPage) || perPage;
    const total = Number(pager.totalCount) || items.length;
    return { schema: "freepi.list.v1", ok: true, data: { title: `Search: ${query}`, items, page: actualPage, totalPages: Math.max(actualPage, Math.ceil(total / Math.max(pageSize, 1))), nextPageUrl: actualPage * pageSize < total ? `moviebox://search?q=${encodeURIComponent(query)}&page=${actualPage + 1}&perPage=${pageSize}` : null, total } };
  }
  function parseEpisodes(data) {
    return array(data.seasons).map((season) => ({
      season: Number(season.se) || 1,
      episode_count: Math.max(0, Number(season.maxEp) || 0),
      episode_numbers: string(season.allEp).trim() ? string(season.allEp).split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0 && n <= Number(season.maxEp)) : Array.from({ length: Math.min(500, Math.max(0, Number(season.maxEp) || 0)) }, (_, i) => i + 1),
      resolutions: array(season.resolutions)
    }));
  }
  function parseDetail(data, episodes = []) {
    var _a4;
    const detailPath = string(data.detailPath) || string(data.detailUrl).split("?")[0].split("/").filter(Boolean).at(-1) || "";
    const id = string(data.subjectId);
    const isMovie = Number(data.subjectType) === 1;
    const still = (_a4 = array(data.stills).find((entry) => entry == null ? void 0 : entry.url)) == null ? void 0 : _a4.url;
    const url = safeUrl(`https://movieboxhd.net/moviedetail/${encodeURIComponent(detailPath)}?id=${encodeURIComponent(id)}`);
    return {
      schema: "freepi.detail.v1",
      ok: true,
      data: {
        slug: `moviebox:${id}`,
        subjectId: id,
        title: string(data.title, "Untitled"),
        url,
        poster: coverUrl(data.cover),
        backdrop: safeUrl(still),
        synopsis: string(data.description),
        year: releaseYear(data.releaseDate),
        durationText: data.duration == null ? null : `${Math.floor(Number(data.duration) / 3600)}h ${Math.floor(Number(data.duration) % 3600 / 60)}m`,
        rating: data.imdbRatingValue == null ? null : string(data.imdbRatingValue),
        ratingCount: data.imdbRatingCount == null ? null : string(data.imdbRatingCount),
        type: isMovie ? "movie" : "series",
        genres: string(data.genre).split(/[,|]/).map((value) => value.trim()).filter(Boolean),
        countries: string(data.countryName).split(",").map((s) => s.trim()).filter(Boolean),
        country: string(data.countryName),
        language: string(data.language),
        detailPath,
        dubs: array(data.dubs).filter((dub) => dub && typeof dub === "object").map((dub) => ({ subjectId: string(dub.subjectId), language: string(dub.lanName || dub.language) })),
        seasons: episodes.map((season) => ({
          number: season.season,
          episodes: (season.episode_numbers || Array.from({ length: Math.min(500, season.episode_count) }, (_, i) => i + 1)).map((number) => ({
            number,
            title: `Episode ${number}`,
            slug: `moviebox:${id}:s${season.season}:e${number}`
          }))
        })),
        sources: [{ provider: "MovieBox", label: "MovieBox", embedUrl: url, decodedUrl: url, qualities: [], maxQuality: null, sourceId: "moviebox", externalId: id, detailPath }],
        subtitles: [],
        related: []
      }
    };
  }

  // src/moviebox/web-client.js
  var ORIGIN = "https://movieboxhd.net";
  var API = "https://h5-api.aoneroom.com/wefeed-h5api-bff";
  function parsePage(html, subjectId) {
    var _a4;
    const raw = (_a4 = html.match(/<script\b[^>]*id=["']__NUXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i)) == null ? void 0 : _a4[1];
    if (!raw) throw new Error("MovieBox page did not expose its public Nuxt data.");
    const data = parse(raw, { ShallowReactive: (v) => v, Reactive: (v) => v, NuxtError: (v) => v });
    const result = Object.values((data == null ? void 0 : data.data) || {}).find((item) => {
      var _a5, _b;
      return String((_b = (_a5 = item == null ? void 0 : item.data) == null ? void 0 : _a5.subject) == null ? void 0 : _b.subjectId) === String(subjectId);
    });
    if (!result) throw new Error("MovieBox detail page did not contain the requested subject.");
    return result.data;
  }
  var MovieBoxWebClient = class {
    constructor(fetchImpl = globalThis.fetch, storage = globalThis.localStorage) {
      this.fetch = fetchImpl;
      this.storage = storage;
      this.paths = /* @__PURE__ */ new Map();
    }
    remember(envelope) {
      const walk = (value) => {
        var _a4;
        if (!value || typeof value !== "object") return;
        if (value.subjectId && value.detailPath) {
          this.paths.set(String(value.subjectId), value.detailPath);
          (_a4 = this.storage) == null ? void 0 : _a4.setItem(`moviebox.path.${value.subjectId}`, value.detailPath);
        }
        Object.values(value).forEach((v) => {
          if (typeof v === "object") walk(v);
        });
      };
      walk(envelope.data);
      return envelope;
    }
    async request(url, body) {
      const r = await this.fetch(url, { method: body === void 0 ? "GET" : "POST", headers: { accept: "application/json", referer: `${ORIGIN}/`, "content-type": "application/json", "x-request-lang": "en", "x-client-info": '{"timezone":"UTC"}' }, ...body === void 0 ? {} : { body: JSON.stringify(body) } });
      if (!r.ok) throw Object.assign(new Error(`MovieBox returned HTTP ${r.status}`), { code: r.status === 403 ? "ACCESS_BLOCKED" : "NETWORK" });
      const text = await r.text();
      return text;
    }
    async api(path, body) {
      const raw = JSON.parse(await this.request(API + path, body));
      if (Number(raw.code) !== 0 || !raw.data) throw new Error(`MovieBox: ${raw.message || "missing data"}`);
      return raw.data;
    }
    async home() {
      return this.remember(parseHome(await this.api("/home?host=movieboxhd.net")));
    }
    async search(query, page = 1, perPage = 24) {
      return this.remember(parseSearch(await this.api("/subject/search", { keyword: query, page, perPage, subjectType: 0 }), query, page, perPage));
    }
    async list(options = {}) {
      const { type = "movie", page = 1, perPage = 24, ...filter } = options;
      return this.remember(parseList(await this.api("/subject/filter", { tabId: type === "series" ? 5 : 2, page, perPage, filter: { sort: "RECOMMEND", genre: "ALL", country: "ALL", year: "ALL", language: "ALL", ...filter } }), options));
    }
    async page(input) {
      var _a4;
      const route = String(input).match(/^moviebox:(\d+)(?::s(\d+):e(\d+))?/);
      const url = route ? null : new URL(input);
      const id = (route == null ? void 0 : route[1]) || (url == null ? void 0 : url.searchParams.get("id"));
      if (!id) throw new Error("MovieBox subject ID is missing");
      const path = this.paths.get(id) || ((_a4 = this.storage) == null ? void 0 : _a4.getItem(`moviebox.path.${id}`)) || (url == null ? void 0 : url.pathname.split("/").pop());
      if (!path) throw new Error("MovieBox detail path is unavailable. Open this title from search again.");
      const pageUrl = `${ORIGIN}/moviedetail/${encodeURIComponent(path)}?id=${encodeURIComponent(id)}`;
      const result = parsePage(await this.request(pageUrl), id);
      return { ...result, season: Number(route == null ? void 0 : route[2]) || 0, episode: Number(route == null ? void 0 : route[3]) || 0, pageUrl };
    }
    async detail(input) {
      const page = await this.page(input);
      const result = parseDetail(page.subject, parseEpisodes(page.resource || {}));
      result.data.sources.forEach((s) => {
        s.season = page.season;
        s.episode = page.episode;
      });
      result.data.slug = String(input).startsWith("moviebox:") ? input : `moviebox:${page.subject.subjectId}`;
      return result;
    }
    async episodes(input) {
      const page = await this.page(input);
      return { schema: "freepi.episodes.v1", ok: true, data: { seasons: parseEpisodes(page.resource || {}) } };
    }
    async stream(input) {
      const page = await this.page(input);
      if (page.isForbid || page.adUnlockRequired || page.accessStrategy) throw Object.assign(new Error("MovieBox requires access approval or user interaction for this title."), { code: "ACCESS_BLOCKED" });
      const q = new URLSearchParams({ subjectId: page.subject.subjectId, se: String(page.season), ep: String(page.episode), detailPath: page.subject.detailPath, streamSignType: "1" });
      const data = await this.api(`/subject/play?${q}`);
      const media = [...data.streams || [], ...data.dash || []].filter((s) => !s.drm && s.url).map((s) => ({ url: s.url, type: s.format || "", headers: { Referer: page.pageUrl, Origin: ORIGIN }, quality: s.resolutions }));
      if (!media.length) throw Object.assign(new Error("MovieBox did not expose an authorized playable source. Open the website to check access."), { code: "ACCESS_BLOCKED" });
      return { schema: "freepi.stream.v1", ok: true, data: { pageUrl: page.pageUrl, media, subtitles: data.captions || [] } };
    }
  };

  // raw:/home/runner/work/_temp/movie-source/src/lk21/common.js
  var common_default = `/**
 * Freepi Stream - shared DOM extraction helpers.
 *
 * Runs inside the hidden scraping WebView (Chromium). Exposes window.__freepi
 * with everything the per-page extractors need, and posts the final JSON back
 * to Kotlin through window.FreepiScrapeBridge.
 */
(function () {
  'use strict';

  var REQUEST_ID = window.__freepiRequestId || '';
  var REQUEST_URL = window.__freepiRequestUrl || '';
  var BRIDGE = window.FreepiScrapeBridge;

  function send(payload) {
    try {
      if (!BRIDGE || !BRIDGE.postMessage) return;
      BRIDGE.postMessage(REQUEST_ID, JSON.stringify(payload));
    } catch (e) {
      // Never let a bridge failure kill the WebView task silently.
      try {
        BRIDGE.postMessage(REQUEST_ID, JSON.stringify(errorPayload('JS_ERROR', String(e))));
      } catch (ignore) {
        /* nothing left to do */
      }
    }
  }

  function errorPayload(code, message) {
    return {
      schema: 'freepi.error.v1',
      ok: false,
      source: sourceInfo(),
      error: { code: code, message: String(message || '').slice(0, 500) }
    };
  }

  function sourceInfo() {
    return {
      requestedUrl: REQUEST_URL,
      finalUrl: window.location.href,
      title: document.title || '',
      readyState: document.readyState,
      fetchedAt: Date.now()
    };
  }

  function isChallenge() {
    var title = document.title || '';
    var body = '';
    try { body = (document.body && document.body.innerText || '').slice(0, 4000); } catch (e) {}
    var haystack = title + ' ' + body;
    return /just a moment|attention required|tunggu sebentar|melakukan verifikasi keamanan|verify you are human|cf_browser_verification|challenge-platform|cf-chl/i.test(haystack) ||
      !!document.querySelector('#challenge-form, #challenge-running, #challenge-stage, .cf-browser-verification, #cf-chl-running');
  }

  function error(msg) { return String(msg && msg.message || msg || 'extraction error'); }

  function finish(builder) {
    try {
      if (isChallenge()) {
        send(errorPayload('ACCESS_BLOCKED',
          'The data source is protected by an anti-bot challenge. Try again in a moment.'));
        return;
      }
      builder();
    } catch (e) {
      send(errorPayload('JS_ERROR', error(e)));
    }
  }

  function waitFor(fn, timeoutMs) {
    return new Promise(function (resolve) {
      var start = Date.now();
      function tick() {
        var value = null;
        try { value = fn(); } catch (e) {}
        if (value) return resolve(value);
        if (Date.now() - start >= timeoutMs) return resolve(null);
        setTimeout(tick, 120);
      }
      tick();
    });
  }

  function text(el) {
    if (!el) return '';
    return (el.textContent || el.innerText || '').replace(/\\s+/g, ' ').trim();
  }

  function cleanTitle(raw) {
    var t = String(raw || '').replace(/\\s+/g, ' ').trim();
    t = t.split(' Film Subtitle')[0];
    t = t.split(' Sub Indo')[0];
    t = t.split(' | Streaming')[0];
    t = t.replace(/^(?:Lk21\\s+Nonton|Nonton|Streaming)\\s+/i, '');
    t = t.replace(/\\s*\\|.*$/, '');
    return t.trim();
  }

  function num(raw) {
    var m = String(raw || '').match(/\\d+(?:[.,]\\d+)?/);
    return m ? m[0] : null;
  }

  function abs(raw) {
    if (!raw) return null;
    var value = String(raw).trim();
    if (!value) return null;
    if (value.indexOf('data:') === 0 || value.indexOf('blob:') === 0) return null;
    try { return new URL(value, window.location.href).href; } catch (e) { return null; }
  }

  function isMedia(u) {
    return /\\.(?:m3u8|mp4|m4v|webm|mpd|mov)(\\?|#|$)/i.test(u);
  }

  var RESERVED = {
    genre: 1, country: 1, year: 1, quality: 1, size: 1, artist: 1, director: 1,
    tag: 1, playlist: 1, page: 1, movie: 1, series: 1, release: 1, rating: 1,
    title: 1, populer: 1, latest: 1, 'latest-series': 1, 'search.php': 1,
    search: 1, 'nd.php': 1, dmca: 1, 'wp-content': 1, 'wp-json': 1, feed: 1,
    rss: 1, amp: 1, 'rekomendasi-film-pintar': 1, 'daftar-playlist': 1,
    'petunjuk-cara-download-film': 1, 'subtitle-maker': 1, author: 1, category: 1
  };

  function slugOf(u) {
    try {
      var path = new URL(u).pathname.replace(/^\\/+|\\/+$/g, '');
      var seg = path.split('/').filter(Boolean);
      if (seg.length !== 1) return null;
      if (RESERVED[seg[0].toLowerCase()]) return null;
      return seg[0];
    } catch (e) { return null; }
  }

  var CARD_CONTAINERS = [
    'article', '.mega-item', '.widget-item', '.featured-item', '.search-item',
    'li.slider', '.slider-item', '.ml-item', '.item', '.item-media', 'li.ml-item'
  ].join(', ');

  function cardAnchor(el, a) {
    if (a.getAttribute('href') === '#') return false;
    var href = a.getAttribute('href') || '';
    if (/^javascript:/i.test(href)) return false;
    if (el.querySelector('.poster-title a')) return a !== el.querySelector('.poster-title a') ? a : a;
    return true;
  }

  /** Taxonomy links that are part of a single card (not navigation). */
  function cardGenres(el) {
    var genres = [];
    var els = el.querySelectorAll('figcaption .genre, [itemprop="genre"], a[href*="/genre/"]');
    for (var i = 0; i < els.length; i++) {
      var value = els[i].getAttribute('content') || text(els[i]);
      if (value && genres.indexOf(value) < 0) genres.push(value);
    }
    // The captured theme splits genres with commas inside one .genre node.
    var flat = genres.join(',').split(',').map(function (s) { return s.trim(); })
      .filter(function (s) { return s && s.length < 40; })
      .filter(function (s, idx, arr) { return arr.indexOf(s) === idx; });
    return flat.slice(0, 6);
  }

  /** Card in the captured \`li.slider/article a[itemprop=url]\` theme. */
  function cardFromContainer(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el.closest('.header, header, nav, .navbar, .widget-header, .breadcrumb, .sidebar, #pagination, .mobile-menu, .filter-overlay, .pop-movie-info')) return null;
    var a = el.querySelector('a[itemprop="url"]') || el.querySelector('a[rel="bookmark"]') || null;
    if (!a) {
      var links = el.querySelectorAll('a[href]');
      for (var i = 0; i < links.length; i++) {
        var l = links[i];
        var href = l.getAttribute('href') || '';
        if (/^javascript:/i.test(href)) continue;
        if (l.closest('.pop-movie-info, .following, .breadcrumb, nav, .pagination')) continue;
        if (slugOf(abs(href))) { a = l; break; }
      }
    }
    if (!a) return null;
    var hrefVal = abs(a.getAttribute('href'));
    var slug = slugOf(hrefVal);
    if (!slug) return null;

    var img = el.querySelector('img') || null;
    var poster = null;
    if (img) {
      poster = img.getAttribute('data-src') || img.getAttribute('data-original') ||
        img.getAttribute('data-lazy-src') || img.getAttribute('src');
    }
    poster = abs(poster);

    var title = text(el.querySelector('.poster-title, .grid-title, .entry-title, .video-info .video-title, h1, h2, h3, .title')) ||
      cleanTitle(a.getAttribute('title')) ||
      cleanTitle(img && img.getAttribute('alt')) ||
      cleanTitle(text(a));
    title = cleanTitle(title);
    if (!title) return null;

    var year = text(el.querySelector('.year, .date, .video-year, [itemprop="datePublished"]')) ||
      (title.match(/\\((\\d{4})\\)/) || [])[1] || null;

    var ratingEl = el.querySelector('.rating [itemprop="ratingValue"], [itemprop="ratingValue"], .rating, .score');
    var rating = num(ratingEl ? text(ratingEl) : null);
    var quality = text(el.querySelector('.poster .label, .quality, .label-HD, .label-SD, .quality-badge, .poster .label-HD')) || null;
    // Series cards label "S.1" in .duration and "EPS 9" in .episode strong;
    // movies label the runtime in .duration.
    var epsEl = el.querySelector('.episode strong');
    var duration = text(el.querySelector('.duration, .runtime, .video-duration')) || null;
    if (epsEl) {
      var eps = text(epsEl);
      var seasonLabel = text(el.querySelector('.duration')) || '';
      duration = ((seasonLabel && seasonLabel !== '') ? seasonLabel + ' \\u00b7 ' : '') + eps + ' eps';
    }

    return {
      slug: slug,
      title: title,
      url: hrefVal,
      poster: poster,
      rating: rating,
      quality: quality,
      duration: duration,
      genres: cardGenres(el),
      year: year
    };
  }

  function collectCards(root) {
    root = root || document;
    var seen = Object.create(null);
    var out = [];

    function push(c) {
      if (!c || !c.slug || !c.title || seen[c.slug]) return;
      seen[c.slug] = 1;
      out.push(c);
    }

    var containers = [];
    try {
      root.querySelectorAll(CARD_CONTAINERS).forEach(function (el) {
        if (containers.indexOf(el) < 0) containers.push(el);
      });
    } catch (e) {}

    containers.forEach(function (el) { push(cardFromContainer(el)); });

    if (!out.length) {
      root.querySelectorAll('a[rel="bookmark"], a[itemprop="url"]').forEach(function (a) {
        var parent = a.closest(CARD_CONTAINERS) || a.parentElement;
        push(cardFromContainer(parent));
      });
    }
    if (!out.length) {
      var anchorLinks = root.querySelectorAll('a[href]');
      for (var i = 0; i < anchorLinks.length && out.length < 200; i++) {
        var anchor = anchorLinks[i];
        var href = anchor.getAttribute('href') || '';
        if (/^javascript:/i.test(href)) continue;
        if (!slugOf(abs(href))) continue;
        if (!anchor.querySelector('img') && !(anchor.closest('article'))) continue;
        var parent = anchor.closest(CARD_CONTAINERS) || anchor.parentElement;
        push(cardFromContainer(parent));
      }
    }
    return out;
  }

  function collectFilters() {
    var groups = { genres: {}, countries: {}, years: {}, qualities: {} };
    var order = { genres: 'genre', countries: 'country', years: 'year', qualities: 'quality' };

    document.querySelectorAll('a[href]').forEach(function (a) {
      var href = a.getAttribute('href') || '';
      if (!href || /^javascript:/i.test(href)) return;
      var url;
      try { url = new URL(href, window.location.href); } catch (e) { return; }
      var match = url.pathname.match(/^\\/(genre|country|year|quality)\\/([^\\/]+)\\/?$/);
      if (!match) return;
      var name = text(a);
      if (!name || name.indexOf(' ') >= 0 && name.length > 40) return;
      var key = Object.keys(order).find(function (k) { return order[k] === match[1]; });
      var entry = { name: name, path: '/' + match[1] + '/' + match[2] + '/' };
      if (!groups[key][entry.path]) groups[key][entry.path] = entry;
    });

    var result = {};
    Object.keys(order).forEach(function (key) {
      result[key] = Object.keys(groups[key]).map(function (p) { return groups[key][p]; })
        .sort(function (x, y) { return x.name.localeCompare(y.name); });
    });
    result.years.sort(function (x, y) { return y.name.localeCompare(x.name); });
    return result;
  }

  function paginationInfo(fallbackPage) {
    var textVal = '';
    ['#pagination', '.pagination', 'nav.pagination', '.page-nav', 'ul.page-numbers']
      .forEach(function (sel) {
        if (!textVal) { var el = document.querySelector(sel); if (el) textVal = text(el); }
      });

    var match = /(?:Halaman|Page|Hal)\\s+(\\d+)\\s+(?:dari|of)\\s+([\\d.,]+)/i.exec(textVal);
    var current = match ? parseInt(match[1], 10) : (fallbackPage || 1);
    var totalPages = match ? parseInt(match[2].replace(/[.,]/g, ''), 10) : null;

    var pages = [];
    document.querySelectorAll('#pagination a, .pagination a, a.page-numbers, a[href*="/page/"]')
      .forEach(function (a) {
        var m = /\\/page\\/(\\d+)/.exec(a.getAttribute('href') || '');
        if (m) pages.push(parseInt(m[1], 10));
      });
    if (totalPages === null && pages.length) totalPages = Math.max.apply(null, pages);

    var nextUrl = null;
    var nextEl = document.querySelector(
      '#pagination a.next, .pagination a.next, a.next.page-numbers, a[rel="next"], .nextpostslink, a.pagination-next'
    );
    if (nextEl) nextUrl = abs(nextEl.getAttribute('href'));

    if (!nextUrl) {
      var nextText = document.querySelector('#pagination a, .pagination a');
      document.querySelectorAll('#pagination a, .pagination a').forEach(function (a) {
        var t = text(a);
        if (!nextUrl && /^(\xBB|next|selanjutnya|berikutnya)$/i.test(t)) nextUrl = abs(a.getAttribute('href'));
      });
    }
    if (!nextUrl && totalPages === null) totalPages = current;
    if (!nextUrl && totalPages !== null && totalPages > current) {
      // Fallback: construct /page/N+1 preserving the query string (?s=, filters).
      var base = window.location.pathname.replace(/\\/page\\/\\d+\\/?$/, '').replace(/\\/+$/, '');
      var query = window.location.search || '';
      var path = ((base || '') + '/page/' + (current + 1) + '/').replace(/^\\/+/, '');
      nextUrl = window.location.origin + '/' + path + query;
    }
    if (totalPages === null) totalPages = current;

    return {
      page: current,
      totalPages: Math.max(totalPages, current),
      nextPageUrl: nextUrl
    };
  }

  function pageFromUrl() {
    var m = /\\/page\\/(\\d+)/.exec(window.location.pathname);
    return m ? parseInt(m[1], 10) : 1;
  }

  function subtitlesFromHtml() {
    var seen = Object.create(null);
    var out = [];
    var html;
    try { html = (document.documentElement.outerHTML || '').replace(/\\\\\\//g, '/'); } catch (e) { return out; }
    var re = /(?:https?:)?\\/\\/[^\\s"'<>\\\\]+?\\.(?:srt|vtt)(?:\\?[^\\s"'<>\\\\]*)?/gi;
    var m;
    while ((m = re.exec(html)) && out.length < 50) {
      var raw = m[0];
      if (raw.indexOf('//') === 0) raw = 'https:' + raw;
      var u = abs(raw);
      if (!u || seen[u]) continue;
      seen[u] = 1;
      out.push({ label: decodeURIComponent(u.split('/').pop().split('?')[0] || 'subtitle'), url: u });
    }
    return out;
  }

  /** Parses the \`#season-data\` JSON block (series hub + episode pages). */
  function seasonData() {
    var el = document.querySelector('#season-data');
    if (!el) return null;
    try {
      var raw = JSON.parse(el.textContent || '');
      return parseSeasons(raw);
    } catch (e) { return null; }
  }

  function parseSeasons(raw) {
    var seasons = [];
    if (raw && typeof raw === 'object') {
      Object.keys(raw).forEach(function (key) {
        var list = raw[key];
        if (!Array.isArray(list)) return;
        var eps = [];
        for (var i = 0; i < list.length; i++) {
          var item = list[i] || {};
          if (item.slug && (item.title || item.episode_no !== undefined)) {
            eps.push({ number: parseInt(item.episode_no, 10) || i + 1, title: String(item.title || ''), slug: String(item.slug) });
          }
        }
        if (eps.length) {
          seasons.push({ number: parseInt(key, 10) || 0, episodes: eps });
        }
      });
    }
    seasons.sort(function (a, b) { return a.number - b.number; });
    return seasons;
  }

  /** \`#watch-history-data\` JSON (id/title/rating/poster/slug/year/next/...). */
  function watchHistory() {
    var el = document.querySelector('#watch-history-data');
    if (!el) return null;
    try { return JSON.parse(el.textContent || ''); } catch (e) { return null; }
  }

  /** Taxonomy chips in \`.tag-list\` (type from href first segment). */
  function tagList() {
    var tags = [];
    var els = document.querySelectorAll('.tag-list .tag a, .tag-list a, .tag a[href], [itemprop="genre"]');
    for (var i = 0; i < els.length; i++) {
      var a = els[i];
      var href = a.getAttribute('href') || '';
      var type = href.split('/').filter(Boolean)[0] || '';
      var name = text(a);
      if (name) tags.push({ type: type, name: name });
    }
    return tags;
  }

  /** Streaming providers from \`#player-list\` / \`#player-select\`. */
  function playerSources(iframeBase) {
    var out = [];
    var seen = Object.create(null);

    function add(raw, server) {
      var u = abs(raw);
      if (!u) return;
      if (/youtube\\.com|youtu\\.be|recaptcha|googlevideo\\.com|doubleclick|googleads|javascript:/i.test(u)) return;
      if (seen[u]) return;
      seen[u] = 1;
      out.push({
        provider: server, label: server, embedUrl: u, decodedUrl: u,
        maxQuality: null, qualities: []
      });
    }

    document.querySelectorAll('#player-list li a, #player-select option').forEach(function (a) {
      var raw = a.getAttribute('data-url') || a.getAttribute('href') || a.getAttribute('value') || '';
      if (!raw || raw === '#' || /^javascript:/i.test(raw)) return;
      var server = a.getAttribute('data-server') || text(a) || 'Provider';
      add(raw, server.toUpperCase());
    });

    // The already-active main player iframe is also a valid provider entry.
    if (iframeBase) add(iframeBase, 'MAIN');
    return out;
  }

  window.__freepi = {
    REQUEST_ID: REQUEST_ID,
    send: send,
    errorPayload: errorPayload,
    sourceInfo: sourceInfo,
    isChallenge: isChallenge,
    finish: finish,
    waitFor: waitFor,
    text: text,
    cleanTitle: cleanTitle,
    num: num,
    abs: abs,
    isMedia: isMedia,
    slugOf: slugOf,
    cardFromContainer: cardFromContainer,
    collectCards: collectCards,
    collectFilters: collectFilters,
    paginationInfo: paginationInfo,
    pageFromUrl: pageFromUrl,
    subtitlesFromHtml: subtitlesFromHtml,
    seasonData: seasonData,
    watchHistory: watchHistory,
    tagList: tagList,
    playerSources: playerSources
  };
})();`;

  // raw:/home/runner/work/_temp/movie-source/src/lk21/home.js
  var home_default = `/**
 * Home page extraction. Produces freepi.home.v1.
 */
(function () {
  'use strict';
  var F = window.__freepi;
  F.finish(function () {
    var sections = { featured: [], popular: [], latest: [], recommended: [], series: [] };
    var all = {};
    var seen = Object.create(null);

    function merge(key, cards) {
      cards.forEach(function (c) {
        if (c && c.slug && !seen[c.slug]) {
          seen[c.slug] = 1;
          sections[key].push(c);
        }
      });
    }

    // Captured theme (lk21-request/): sidebar .pop-movie-item widgets (most popular).
    document.querySelectorAll('.pop-movie-item').forEach(function (item) {
      var a = item.querySelector('a[href]') || null;
      if (!a) return;
      var href = a.getAttribute('href') || '';
      var slug = F.slugOf(F.abs(href));
      if (!slug || seen[slug]) return;
      var img = item.querySelector('img');
      var poster = null;
      if (img) poster = img.getAttribute('data-src') || img.getAttribute('src');
      seen[slug] = 1;
      sections.popular.push({
        slug: slug,
        title: F.cleanTitle(F.text(item.querySelector('.pop-movie-title, h3')) || (img && img.getAttribute('alt')) || F.cleanTitle(F.text(a))),
        url: F.abs(href),
        poster: F.abs(poster),
        rating: null,
        quality: null,
        duration: null,
        genres: [],
        year: F.text(item.querySelector('.pop-movie-year')) || null
      });
    });

    // New theme: .widget[data-type="latest-movies"] etc.
    document.querySelectorAll('.widget[data-type]').forEach(function (widget) {
      var type = (widget.getAttribute('data-type') || '').toLowerCase();
      if (widget.id === 'you-may-wrapper') type = 'recommendation';
      all[type] = (all[type] || []).concat(F.collectCards(widget));
    });

    // Old theme: section[id="populer"], #latest, #recomendation, #series-unggulan
    document.querySelectorAll('section[id], div[id]').forEach(function (el) {
      var id = (el.id || '').toLowerCase();
      if (!/populer|latest|recomend|recommend|series|featured/i.test(id)) return;
      if (el.id === 'you-may-wrapper') return;
      var sectionCards = F.collectCards(el);
      if (!sectionCards.length) return;
      all['by-id-' + id] = (all['by-id-' + id] || []).concat(sectionCards);
    });

    Object.keys(all).forEach(function (key) {
      var cards = all[key];
      if (key.indexOf('featured') >= 0 || key.indexOf('slider') >= 0) merge('featured', cards);
      else if (key.indexOf('popular') >= 0 || key.indexOf('trending') >= 0 ||
          key.indexOf('populer') >= 0 || key.indexOf('top-movie') >= 0) merge('popular', cards);
      else if (key.indexOf('series') >= 0 || key.indexOf('serial') >= 0) merge('series', cards);
      else if (key.indexOf('recommend') >= 0 || key.indexOf('you-may') >= 0) merge('recommended', cards);
      else if (key.indexOf('latest-movie') >= 0 || key.indexOf('latest-film') >= 0 || key === 'latest' ||
          key === 'by-id-latest') merge('latest', cards);
      else merge('recommended', cards); // extra rails: latest-action, top-series-today, korea, ...
    });

    // Featured hero sliders (old and new theme).
    var hero = document.querySelector('.featured .slider, .featured .swiper-wrapper, .hero-slider');
    if (hero) merge('featured', F.collectCards(hero));

    // Latest from the main post grid (list-style home) and the captured
    // theme's "Nonton Film Terbaru" grid (.video-list li / main .column).
    var mainGrid = document.querySelector('#post-container, .gallery-grid, main');
    if (mainGrid && !sections.latest.length) {
      var gridCards = F.collectCards(mainGrid);
      if (gridCards.length) {
        merge('latest', gridCards.slice(0, 24));
      } else {
        // Captured theme: <li><a href="/slug"> with .video-info/.video-title.
        var videoItems = mainGrid.querySelectorAll('.video-info, .video-list li, .column li');
        videoItems.forEach(function (el) {
          var a = el.querySelector('a[href]') || (el.tagName === 'A' ? el : null);
          if (!a) return;
          var href = a.getAttribute('href') || '';
          var slug = F.slugOf(F.abs(href));
          if (!slug || seen[slug]) return;
          var img = a.querySelector('img');
          if (!img) return;
          seen[slug] = 1;
          sections.latest.push({
            slug: slug,
            title: F.cleanTitle(F.text(el.querySelector('.video-title, .poster-title, h3')) || (img && img.getAttribute('alt')) || F.cleanTitle(F.text(a))),
            url: F.abs(href),
            poster: F.abs(img.getAttribute('data-src') || img.getAttribute('src')),
            rating: F.num(F.text(el.querySelector('.rating'))),
            quality: F.text(el.querySelector('.label-HD, .quality')) || null,
            duration: F.text(el.querySelector('.video-year, .year')) || null,
            genres: [],
            year: F.text(el.querySelector('.video-year, .year')) || null
          });
        });
      }
    }

    // Absolute fallback: the entire document (only if nothing matched found).
    var total = sections.featured.length + sections.popular.length + sections.latest.length +
      sections.recommended.length + sections.series.length;
    if (total === 0) merge('latest', F.collectCards(document).slice(0, 30));

    F.send({
      schema: 'freepi.home.v1',
      ok: true,
      source: F.sourceInfo(),
      data: {
        sections: sections,
        filters: F.collectFilters()
      }
    });
  });
})();`;

  // raw:/home/runner/work/_temp/movie-source/src/lk21/list.js
  var list_default = "/**\n * Catalog listing / search result extraction. Produces freepi.list.v1.\n */\n(function () {\n  'use strict';\n  var F = window.__freepi;\n\n  function isEmptyHint() {\n    var body = '';\n    try { body = (document.body && document.body.innerText || '').slice(0, 3000); } catch (e) {}\n    return /tidak ditemukan|tidak ada (?:hasil|film)|no results?|nothing found|not found|maaf,?\\s*(?:hasil|film)|searched for.*no results/i\n      .test(body) || !!document.querySelector('.no-results, .search-no-results, #no-results, .not-found');\n  }\n\n  var requested = new URL(window.__freepiRequestUrl || location.href);\n  var isSearch = requested.searchParams.has('s');\n\n  function collectGrid() {\n    var scope = document.querySelector('.search-results, #search-results, #search-result, #post-container, .gallery-grid, .movies-list, .video-list-wrapper, main') || document.body;\n    var items = F.collectCards(scope);\n    if (!items.length && !isSearch) items = F.collectCards(document).slice(0, 200);\n    return { items: items, scope: scope };\n  }\n\n  function collectFiltered() {\n    // Captured theme: filter/archive pages list <li> cards under .video-list / .column.\n    var out = [];\n    var seen = Object.create(null);\n    document.querySelectorAll('.video-list li, .video-list-wrapper li, .column li, .movie-list li')\n      .forEach(function (el) {\n        if (el.closest('.footer, footer, .mob-list-eps, .episode')) return;\n        var a = el.querySelector('a[href]') || (el.tagName === 'A' ? el : null);\n        if (!a) return;\n        var href = a.getAttribute('href') || '';\n        var slug = F.slugOf(F.abs(href));\n        if (!slug || seen[slug]) return;\n        var img = a.querySelector('img');\n        if (!img && !el.querySelector('.video-info')) return;\n        seen[slug] = 1;\n        out.push({\n          slug: slug,\n          title: F.cleanTitle(F.text(el.querySelector('.video-title, .poster-title, h3, h2')) || (img && img.getAttribute('alt')) || F.cleanTitle(F.text(a))),\n          url: F.abs(href),\n          poster: F.abs(img && (img.getAttribute('data-src') || img.getAttribute('src'))),\n          rating: F.num(F.text(el.querySelector('.rating'))),\n          quality: F.text(el.querySelector('.label-HD, .quality')) || null,\n          duration: F.text(el.querySelector('.video-year, .year')) || null,\n          genres: [],\n          year: F.text(el.querySelector('.video-year, .year')) || null\n        });\n      });\n    return out;\n  }\n\n  F.finish(function () {\n    var grid = collectGrid();\n    var items = grid.items;\n    if (!items.length && !isSearch) items = collectFiltered();\n    if (isSearch) {\n      var heading = F.text(document.querySelector('h1, .page-title'));\n      if (!/search|pencarian|hasil|cari/i.test(heading) && !document.querySelector('.search-results, #search-results, #search-result, .search-no-results')) {\n        F.send(F.errorPayload('MALFORMED', 'LK21 did not return a recognizable search results page.'));\n        return;\n      }\n    }\n\n    var page = F.pageFromUrl();\n    var pagination = F.paginationInfo(page);\n    var emptyHint = items.length === 0 && isEmptyHint();\n\n    var title = F.text(document.querySelector('h1')) ||\n      F.text(document.querySelector('.page-title')) || '';\n\n    F.send({\n      schema: 'freepi.list.v1',\n      ok: true,\n      source: F.sourceInfo(),\n      data: {\n        title: title,\n        items: items,\n        page: pagination.page,\n        totalPages: pagination.totalPages,\n        nextPageUrl: pagination.nextPageUrl,\n        emptyHint: emptyHint\n      }\n    });\n  });\n})();";

  // raw:/home/runner/work/_temp/movie-source/src/lk21/detail.js
  var detail_default = `/**
 * Movie/series/episode detail page extraction. Produces freepi.detail.v1.
 *
 * Handles the markup captured from the live site (lk21-request/):
 *  - TVSeries hub:  .info-tag, .tag-list, .rating-number[data-base-rating],
 *    .rating-users[data-base-votes], .synopsis, .detail p, #season-data,
 *    #watch-history-data, "Play Awal"/"Play Terbaru" links, no player.
 *  - TVEpisode:     #player-list li a[data-url][data-server], #main-player,
 *    #watch-history-data {next, current_season, current_eps}, "Series:" link.
 *  - Movie:         JSON-LD Movie, #player-list, .yt-lightbox trailer,
 *    .info-tag [17+, WEBDL, 1080p, 1h 42m], runtime in #watch-history-data.
 */
(function () {
  'use strict';
  var F = window.__freepi;

  function parseJsonLd() {
    var found = null;
    document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
      if (found) return;
      try {
        var parsed = JSON.parse(s.textContent || '');
        var list = Array.isArray(parsed) ? parsed : [parsed];
        for (var i = 0; i < list.length; i++) {
          var o = list[i] || {};
          if (/movie|tvseries|tvepisode|creativework|videoobject/i.test(o['@type'] || '')) {
            found = o;
            break;
          }
        }
      } catch (e) { /* skip malformed blocks */ }
    });
    return found || null;
  }

  function metaMap() {
    var meta = {};

    // Captured theme: .detail p / .meta-info p with a <span> label.
    document.querySelectorAll('.detail p, .meta-info p').forEach(function (p) {
      if (p.closest('.synopsis, .trailer-series')) return;
      var span = p.querySelector('span');
      if (!span) return;
      var label = F.text(span).replace(/:$/, '').trim();
      if (!label) return;
      var clone = p.cloneNode(true);
      var s = clone.querySelector('span');
      if (s) s.remove();
      var value = F.text(clone);
      if (value && !meta[label]) meta[label] = value;
    });

    // Old theme: #movie-detail .content > div with h2 label + h3 values.
    document.querySelectorAll('#movie-detail .content > div').forEach(function (row) {
      var label = F.text(row.querySelector('h2'));
      var vals = [];
      row.querySelectorAll('h3').forEach(function (h3) { var t = F.text(h3); if (t) vals.push(t); });
      if (label && vals.length && !meta[label]) meta[label] = vals.join(', ');
    });

    return meta;
  }

  function infoTags() {
    var out = [];
    document.querySelectorAll('.info-tag span, .tags span, .tag-item')
      .forEach(function (el) { var t = F.text(el); if (t) out.push(t); });
    return out;
  }

  function synopsis() {
    var s = document.querySelector('.synopsis');
    if (s) {
      var full = s.getAttribute('data-full');
      if (full && full.length > 20) return String(full).replace(/\\s+/g, ' ').trim();
      var clone = s.cloneNode(true);
      clone.querySelectorAll('a, button, script, style').forEach(function (a) { a.remove(); });
      return F.text(clone);
    }
    var block = document.querySelector('#movie-detail blockquote');
    if (block) {
      var c = block.cloneNode(true);
      c.querySelectorAll('strong, .hidden, script, style, a').forEach(function (el) { el.remove(); });
      return F.text(c);
    }
    var desc = document.querySelector('.entry-content p, .post-content p, [itemprop="description"]');
    return desc ? F.text(desc) : '';
  }

  // -------------------------------------------------------------- sources

  function gatherSources() {
    var out = [];
    var seen = Object.create(null);

    function add(rawUrl, server, qualities, rel) {
      var u = F.abs(rawUrl);
      if (!u) return;
      if (/youtube\\.com|youtu\\.be|recaptcha|googlevideo\\.com|doubleclick|googleads/i.test(u)) return;
      if (seen[u]) return;
      seen[u] = 1;
      var decoded = null;
      try {
        var parsed = new URL(u, window.location.href);
        var q = parsed.searchParams.get('url');
        if (q) decoded = q;
      } catch (e) {}
      out.push({
        provider: server,
        label: server,
        embedUrl: u,
        decodedUrl: decoded || u,
        maxQuality: /^\\d{3,4}$/.test(rel || '') ? rel : qualities[0] || null,
        qualities: qualities
      });
    }

    // Captured theme: #player-list li a[data-url][data-server] (+ main iframe).
    document.querySelector('#player-list, .player-options') && F.playerSources().forEach(function (src) {
      add(src.embedUrl, src.provider, src.qualities || [], '');
    });

    // Old theme: #loadProviders.
    document.querySelectorAll(
      '#loadProviders li a, #loadProviders a[target="iframe"], .player-list li a, ' +
      '.player-select li a, #player-list a[data-iframe]'
    ).forEach(function (a) {
      var raw = a.getAttribute('data-url') || a.getAttribute('data-iframe') ||
        a.getAttribute('href') || '';
      if (!raw || /^javascript:/i.test(raw) || raw === '#') return;
      var li = a.closest('li') || a.parentElement;
      var server = a.getAttribute('data-server') || F.text(a);
      if (!server) server = (a.className || '').trim().split(/\\s+/)[0] || 'Provider';
      var qualities = [];
      if (li) {
        li.querySelectorAll('.label').forEach(function (el) {
          var t = F.text(el);
          if (/^\\d{3,4}$/.test(t) && qualities.indexOf(t) < 0) qualities.push(t);
        });
      }
      add(raw, server, qualities, a.getAttribute('rel') || '');
    });

    // Embeds embedded directly on the page (excluding the already-added main one).
    document.querySelectorAll('iframe[src]').forEach(function (iframe) {
      var src = iframe.getAttribute('src') || '';
      if (!/playeriframe|iframe\\.php|embed|player\\.php|filemoon|turbovid|hownet|luxubu|hydrax|short\\.ink|videonode/i.test(src)) return;
      if (iframe.id === 'main-player' && maybeAlreadyAdded(src)) return;
      add(src.split('?')[0], 'Embed ' + (out.length + 1), []);
    });

    return out;
  }

  function maybeAlreadyAdded(url) {
    var u = F.abs(url);
    if (!u) return false;
    var base = u.split('?')[0].replace(/\\/+$/, '');
    var existing = collectionContains(u) || collectionContains(base);
    return existing;
  }

  var __sourceUrls = [];
  function collectionContains(u) {
    for (var i = 0; i < __sourceUrls.length; i++) {
      if (__sourceUrls[i] === u) return true;
      var a = __sourceUrls[i].split('?')[0].replace(/\\/+$/, '');
      if (a === u.split('?')[0].replace(/\\/+$/, '')) return true;
    }
    return false;
  }

  function related() {
    // Captured: .mob-related-video .sliders / .mob-related-series .sliders,
    // plus #you-may wrapper and old #related rail.
    var scope = document.querySelector(
      '.mob-related-video .sliders, .mob-related-series .sliders, .mob-related-video .slider-wrapper,' +
      '.mob-related-series .slider-wrapper, #you-may-wrapper, #related, .related, .related-movies'
    );
    var cards = scope ? F.collectCards(scope) : [];
    if (!cards.length) cards = F.collectCards(document).slice(0, 24);
    return cards.slice(0, 24);
  }

  function seasonData() {
    var seasons = F.seasonData() || [];
    var flatten = [];
    for (var i = 0; i < seasons.length; i++) {
      for (var j = 0; j < seasons[i].episodes.length; j++) {
        flatten.push(seasons[i].episodes[j]);
      }
    }
    return { seasons: seasons, episodes: flatten };
  }

  function ldNames(value) {
    var out = [];
    if (Array.isArray(value)) {
      value.forEach(function (per) {
        var n = typeof per === 'string' ? per : (per && per.name);
        if (n) out.push(String(n));
      });
    } else if (value && typeof value === 'object' && value.name) {
      out.push(String(value.name));
    }
    return out;
  }

  F.finish(function () {
    var ld = parseJsonLd();
    var meta = metaMap();
    var tags = F.tagList();
    var info = infoTags();
    var watch = F.watchHistory() || {};
    var sd = seasonData();
    var flatten = sd.episodes;

    var ogTitle = '';
    var og = document.querySelector('meta[property="og:title"]');
    if (og) ogTitle = og.getAttribute('content') || '';
    var ogType = '';
    var ogt = document.querySelector('meta[property="og:type"]');
    if (ogt) ogType = ogt.getAttribute('content') || '';

    var title = F.cleanTitle(
      F.text(document.querySelector('.movie-info h1, .detail h1, .post-header h1, h1, .post-title h1')) ||
      (watch.title ? String(watch.title) : '') ||
      (ld && ld.name ? String(ld.name) : '') ||
      ogTitle
    );
    if (!title && ld && /tvseries|tvepisode/i.test(ld['@type'] || '') && ld.partOfSeries) {
      title = F.cleanTitle(ld.partOfSeries.name || '');
    }

    // Hero poster: the captured theme puts it inside the \`.detail\`/\`.movie-info\`
    // meta block. \`img[itemprop=image]\` is intentionally NOT used here - every
    // related card carries that attribute and it would win by document order.
    var posterRel = document.querySelector(
      '.movie-info picture img, .content-left picture img, .detail a img, .meta-info a img, ' +
      '#movie-detail img.img-thumbnail, .content-poster img'
    );
    var poster = '';
    if (posterRel) poster = posterRel.getAttribute('data-src') || posterRel.getAttribute('src') || '';
    if (!poster) {
      var posterLink = document.querySelector('.movie-info a[href*="poster"], .detail a[href*="poster"], a[href*="poster"][target="_blank"]');
      if (posterLink) {
        var pimg = posterLink.querySelector('img');
        if (pimg) poster = pimg.getAttribute('data-src') || pimg.getAttribute('src') || '';
      }
    }
    if (!poster) {
      var ogImg = document.querySelector('meta[property="og:image"]');
      if (ogImg) poster = ogImg.getAttribute('content') || '';
    }
    if (!poster && ld) poster = ld.image || '';
    if (!poster && watch.poster) poster = String(watch.poster);

    var year = watch && watch.year ? String(watch.year) : '';
    if (!year && ld) year = String(ld.dateCreated || '').slice(0, 4) || String(ld.datePublished || '').slice(0, 4);
    if (!year) year = (title.match(/\\((\\d{4})\\)/) || [])[1] || '';

    var rating = watch && watch.rating ? String(watch.rating) : '';
    var ratingEl = document.querySelector('.rating-number');
    if (!rating && ratingEl) rating = ratingEl.getAttribute('data-base-rating') || '';
    if (!rating && ld && ld.aggregateRating) rating = String(ld.aggregateRating.ratingValue || '');
    if (!rating && meta['IMDb']) rating = meta['IMDb'];
    var ratingVal = F.num(rating) || null;

    var ratingCount = '';
    var votesEl = document.querySelector('.rating-users');
    if (votesEl) ratingCount = votesEl.getAttribute('data-base-votes') || '';
    if (!ratingCount && ld && ld.aggregateRating) ratingCount = String(ld.aggregateRating.reviewCount || '');
    if (!ratingCount && meta['Votes']) ratingCount = F.num(meta['Votes']) || '';
    if (!ratingCount) {
      var imdbMatch = /from\\s+([\\d.,]+)/i.exec(meta['IMDb'] || '');
      if (imdbMatch) ratingCount = imdbMatch[1];
    }
    if (!ratingCount) {
      var big = info.filter(function (t) { return /^\\d{3,}$/.test(t); })[0];
      if (!big) var big = /[\\d.,]+/.exec(meta['Votes'] || '');
      if (big) ratingCount = big[0] || big;
    }

    // .info-tag: [17+, WEBDL|1080p|1h 42m, West, Ongoing] - classify with priority.
    var quality = '';
    var durationText = '';
    info.forEach(function (t) {
      if (!quality && /WEBDL|WEB-DL|WEBRip|BluRay|BDRip|HDCAM|HDTS|HDRip|CAM|DVD|1080p|720p|480p/i.test(t)) quality = t;
    });
    if (!quality) {
      var qSel = document.querySelector('.detail .quality, [itemprop="videoQuality"], .movie-quality, .quality-label');
      if (qSel) quality = F.text(qSel);
    }
    info.forEach(function (t) {
      if (!durationText && (/\\d{1,2}:\\d{2}|\\d+\\s*(?:h|jam|min|menit)\\b/i.test(t) || /^\\d{3,4}$/.test(t))) {
        if (!/^\\d{3,4}$/.test(t)) durationText = t;
      }
    });
    if (!durationText) durationText = meta['Durasi'] || '';
    if (!durationText && watch && watch.runtime) durationText = String(watch.runtime);
    if (!durationText && ld && ld.duration) durationText = String(ld.duration);
    // "1h 42m" -> "01:42" style from watch.runtime is a nicer durationText.
    if ((!durationText || !/\\d/.test(durationText)) && watch && watch.runtime) {
      durationText = String(watch.runtime);
    }

    var genres = tags.filter(function (t) { return t.type === 'genre'; }).map(function (t) { return t.name; });
    if (!genres.length && ld && Array.isArray(ld.genre)) genres = ld.genre.slice();
    if (!genres.length && meta['Genre']) genres = splitValues(meta['Genre']);

    var countries = tags.filter(function (t) { return t.type === 'country'; }).map(function (t) { return t.name; });
    if (!countries.length && meta['Negara']) countries = splitValues(meta['Negara']);

    var directors = ldNames(ld && ld.director);
    if (!directors.length && meta['Sutradara']) directors = splitValues(meta['Sutradara']);

    var cast = [];
    if (meta['Bintang film'] || meta['Bintang Film']) {
      cast = splitValues(meta['Bintang film'] || meta['Bintang Film'] || '');
    }
    if (!cast.length && ld && Array.isArray(ld.actor)) cast = ldNames(ld.actor);

    var imdbId = '';
    var imdbStr = (meta['IMDb'] || '') + ' ' + (ld && ld.sameAs || '') + ' ' +
      document.documentElement.outerHTML.slice(0, 300000);
    var tt = /tt\\d+/.exec(imdbStr);
    if (tt) imdbId = tt[0];

    var trailer = '';
    var trailerEl = document.querySelector(
      '.trailer-series iframe, .simple-box iframe, a.fancybox[href*="youtube"], ' +
      'a[href*="youtube.com/watch"], a[href*="youtu.be"], iframe[src*="youtube.com/embed"], ' +
      'a.yt-lightbox[href*="youtube"]'
    );
    if (trailerEl) trailer = trailerEl.getAttribute('src') || trailerEl.getAttribute('href') || '';

    var published = meta['Diterbitkan'] || meta['Release'] || (ld && ld.datePublished) || '';
    var uploaded = meta['Diunggah'] || meta['Updated'] || '';
    var translator = meta['Penerjemah'] || meta['Subtitle'] || '';

    var redirectUrl = '';
    var openNow = document.querySelector('#openNow');
    if (openNow && openNow.getAttribute('href')) redirectUrl = openNow.getAttribute('href');

    // Series/next-episode navigation (captured watch payload + eps nav).
    var nextSlug = watch.next || '';
    var prevSlug = '';
    var currentSeason = watch.current_season !== undefined ? parseInt(watch.current_season, 10) : null;
    var currentEp = watch.current_eps !== undefined ? parseInt(watch.current_eps, 10) : null;
    var seriesSlug = '';
    var seriesTitle = '';
    document.querySelectorAll('.detail p, .meta-info p').forEach(function (p) {
      if (seriesSlug) return;
      var a = p.querySelector('a[href]');
      var span = p.querySelector('span');
      if (a && span && /series/i.test(F.text(span))) {
        var href = a.getAttribute('href') || '';
        var s = F.slugOf(F.abs(href));
        if (s) { seriesSlug = s; seriesTitle = F.text(a); }
      }
    });
    // Also honour a JSON-LD partOfSeries for TVEpisode pages.
    if (!seriesSlug && ld && ld.partOfSeries && ld.partOfSeries.url) {
      var ps = F.slugOf(F.abs(ld.partOfSeries.url));
      if (ps) { seriesSlug = ps; seriesTitle = ld.partOfSeries.name || ''; }
    }

    var firstSlug = '';
    var latestSlug = '';
    document.querySelectorAll('.movie-action a[href]').forEach(function (a) {
      var t = F.text(a);
      var href = a.getAttribute('href') || '';
      if (/play\\s*awal|mulai\\s*putar/i.test(t) && !firstSlug) firstSlug = F.slugOf(F.abs(href)) || '';
      if (/play\\s*terbaru|episode\\s*terbaru/i.test(t) && !latestSlug) latestSlug = F.slugOf(F.abs(href)) || '';
    });
    // Series hub \u201CTerbaru: Season 1 Episode 8\u201D info row -> latestSlug.
    if (!latestSlug) {
      document.querySelectorAll('.meta-info p, .detail p').forEach(function (p) {
        var span = p.querySelector('span');
        var a = p.querySelector('a[href]');
        if (span && a && /terbaru|latest/i.test(F.text(span))) {
          var s2 = F.slugOf(F.abs(a.getAttribute('href')));
          if (s2) latestSlug = s2;
        }
      });
    }

    // Episode navigation links inside .player-action (.action-right):
    // <a>EPS 1</a> <li>EPS 2</li> <a>EPS 3</a>. The anchor before the current
    // episode is the previous one, the anchor after it the next one. These
    // always win for prev; watch.next is a fallback for next.
    var epsSlugs = [];
    document.querySelectorAll('.player-action .action-right li a[href]').forEach(function (a) {
      var s3 = F.slugOf(F.abs(a.getAttribute('href')));
      if (s3) epsSlugs.push(s3);
    });
    if (epsSlugs.length > 0 && !prevSlug) prevSlug = epsSlugs[0];
    if (epsSlugs.length > 1 && !nextSlug) nextSlug = epsSlugs[1];

    // When there is no explicit Play Awal / Play Terbaru button (episode
    // pages), fall back to the season list order.
    if (flatten.length > 0) {
      if (!firstSlug) firstSlug = flatten[0].slug || '';
      if (!latestSlug) latestSlug = flatten[flatten.length - 1].slug || '';
    }

    var sources = gatherSources();
    var subtitles = F.subtitlesFromHtml();

    F.send({
      schema: 'freepi.detail.v1',
      ok: true,
      source: F.sourceInfo(),
      data: {
        title: title,
        year: year,
        poster: poster,
        backdrop: poster,
        synopsis: synopsis(),
        jsonLd: ld || {},
        meta: meta,
        infoTags: info,
        watch: watch || {},
        ogType: ogType,
        rating: ratingVal,
        ratingCount: ratingCount,
        quality: quality,
        durationText: durationText,
        genres: genres,
        countries: countries,
        directors: directors,
        cast: cast,
        imdbId: imdbId,
        imdbUrl: (ld && ld.sameAs) || '',
        trailerUrl: trailer,
        published: published,
        uploaded: uploaded,
        translator: translator,
        redirectUrl: F.abs(redirectUrl),
        postId: watch.id !== undefined ? String(watch.id) : '',
        seasons: sd.seasons,
        episodes: flatten,
        totalSeasons: watch.total_season !== undefined ? watch.total_season : sd.seasons.length,
        totalEpisodes: watch.total_eps !== undefined ? watch.total_eps : flatten.length,
        currentSeason: currentSeason,
        currentEpisode: currentEp,
        firstSlug: firstSlug,
        latestSlug: latestSlug,
        nextSlug: nextSlug || '',
        prevSlug: prevSlug || '',
        seriesSlug: seriesSlug,
        seriesTitle: seriesTitle,
        sources: sources,
        subtitles: subtitles,
        related: related()
      }
    });
  });

  function splitValues(v) {
    return String(v || '').split(/[,/]/).map(function (s) { return s.trim(); })
      .filter(function (s) { return s && s !== 'N/A' && s.length < 60; });
  }
})();`;

  // src/runtime/lk21.js
  var programs = { home: home_default, list: list_default, detail: detail_default };
  function createLk21(fetchImpl) {
    const base = "https://tv13.lk21official.cc";
    async function extract(kind, path) {
      const url = new URL(path, base).href;
      const r = await fetchImpl(url, { headers: { referer: base + "/" } });
      if (!r.ok) throw Object.assign(new Error(`LK21 returned HTTP ${r.status}`), { code: r.status === 403 ? "ACCESS_BLOCKED" : "NETWORK" });
      const html = await r.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const location = new URL(r.url || url);
      return new Promise((resolve, reject) => {
        const w = { location, __freepiRequestUrl: url, __freepiRequestId: "runtime", FreepiScrapeBridge: { postMessage: (_, raw) => {
          const value = JSON.parse(raw);
          if (value.ok) resolve(value);
          else reject(Object.assign(new Error(value.error.message), { code: value.error.code }));
        } } };
        new Function("window", "document", "location", common_default + "\n" + programs[kind])(w, doc, location);
      });
    }
    return {
      home: () => extract("home", "/"),
      list: (args) => extract("list", args.url || "/"),
      search: (args) => extract("list", "/search?" + new URLSearchParams({ s: args.query })),
      stream: async (args) => {
        throw Object.assign(new Error("LK21 playback must be resolved by the dedicated browser stream pipeline."), { code: "ACCESS_BLOCKED" });
      },
      detail: async (args) => {
        let url = args.url;
        for (let i = 0; i < 4; i++) {
          const result = await extract("detail", url);
          if (!result.data.redirectUrl) return result;
          url = new URL(result.data.redirectUrl, url.startsWith("http") ? url : base).href;
        }
        throw new Error("LK21 detail redirected too many times");
      }
    };
  }

  // src/runtime/entry.js
  var nativeFetch = async (url, init = {}) => {
    var _a4;
    if (!globalThis.MovieSourceHttp) return fetch(url, init);
    const r = JSON.parse(MovieSourceHttp.request(JSON.stringify({ url: String(url), method: init.method || "GET", headers: init.headers || {}, body: (_a4 = init.body) != null ? _a4 : null })));
    if (r.error) throw new Error(r.error);
    return { ok: r.status >= 200 && r.status < 300, status: r.status, url: r.url, text: async () => r.body };
  };
  var moviebox = new MovieBoxWebClient(nativeFetch);
  var lk21 = createLk21(nativeFetch);
  globalThis.MovieSources = {
    lk21,
    moviebox: { home: () => moviebox.home(), search: (a) => moviebox.search(a.query, a.page, a.perPage), list: (a) => moviebox.list(a), detail: (a) => moviebox.detail(a.url), episodes: (a) => moviebox.episodes(a.url), stream: (a) => moviebox.stream(a.url) }
  };
})();
