/**
 * WebView-style runtime harness for Node tests.
 *
 * Loads repository modules in dependency order (mirroring the Android
 * SourceModuleStore concatenation), then evaluates the extension bundle inside
 * a single vm context. `MovieSourceHttp` is emulated with a Node fetch so
 * extension code is exercised exactly as the app would run it.
 */
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const MAX_BODY = 8 * 1024 * 1024;

function baseContext() {
  const context = {
    console,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Map,
    Set,
    Promise,
    JSON,
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    RegExp,
    Error,
    TypeError,
    RangeError,
    Intl,
    encodeURIComponent,
    decodeURIComponent,
    atob: (value) => Buffer.from(value, 'base64').toString('binary'),
    btoa: (value) => Buffer.from(value, 'binary').toString('base64'),
    performance
  };
  context.globalThis = context;
  context.self = context;
  context.window = context;
  return context;
}

/**
 * Build the MovieSourceHttp bridge used by the Android runtime. `routing` may
 * map request URLs to fixture files (or return strings); it runs in the Node
 * (outer) realm, so fixtures are read synchronously there.
 */
export function nodeBridge(routing) {
  return {
    request(raw) {
      let parsed;
      try { parsed = JSON.parse(raw); } catch (error) {
        return JSON.stringify({ error: 'invalid bridge payload' });
      }
      const url = String(parsed.url || '');
      if (!/^https:\/\//.test(url)) return JSON.stringify({ error: 'non-https source request' });
      const method = String(parsed.method || 'GET').toUpperCase();
      const headers = parsed.headers || {};
      const promise = Promise.resolve()
        .then(async () => {
          const result = await routing({ url, method, headers, body: parsed.body || null });
          const body = String(result.body == null ? '' : result.body);
          if (Buffer.byteLength(body, 'utf8') > MAX_BODY) return { status: 413, url, body: '' };
          return { status: Number(result.status) || 200, url: result.url || url, body };
        })
        .catch((error) => ({ error: error && error.message || String(error) }));
      // vm cannot await; block on the promise using Atomics patterns is not
      // available, so we return a placeholder and let callers await through
      // the async keyword. This bridge path is synchronous in the WebView only;
      // for Node we synthesize sync by executing in the same tick via deasync-
      // free polling with child process. Simpler: use synchronous reads below.
      return JSON.stringify({ status: 0, url, body: '', __pending: true });
    }
  };
}

export function syncBridge(routing) {
  return {
    request(raw) {
      let parsed;
      try { parsed = JSON.parse(raw); } catch (error) {
        return JSON.stringify({ error: 'invalid bridge payload' });
      }
      const url = String(parsed.url || '');
      if (!/^https:\/\//.test(url)) return JSON.stringify({ error: 'non-https source request' });
      const method = String(parsed.method || 'GET').toUpperCase();
      try {
        const result = routing({
          url,
          method,
          headers: parsed.headers || {},
          body: parsed.body || null
        });
        const body = String(result.body == null ? '' : result.body);
        return JSON.stringify({
          status: Number(result.status) || 200,
          url: result.url || url,
          body: Buffer.byteLength(body, 'utf8') > MAX_BODY ? '' : body
        });
      } catch (error) {
        return JSON.stringify({ error: error && error.message || String(error) });
      }
    }
  };
}

export function hashOf(text) {
  return createHash('sha256').update(text).digest('hex');
}

/**
 * Load module files (paths relative to repo root) in order into a fresh
 * context, exactly like Android's SourceModuleStore concatenation but per-file
 * (each file is already an IIFE).
 */
export function createRuntime({ modules = [], bridge = null, extra = {} } = {}) {
  const context = vm.createContext(baseContext());
  Object.assign(context, extra);
  if (bridge) context.MovieSourceHttp = bridge;
  context.fetch = globalThis.fetch;
  for (const module of modules) {
    const code = readFileSync(module, 'utf8');
    vm.runInContext(code, context, { filename: module });
  }
  return context;
}

export function loadModuleTree(tree, id, order = [], seen = new Set()) {
  if (seen.has(id)) return order;
  seen.add(id);
  const module = typeof tree.get === 'function' ? tree.get(id) : tree[id];
  if (!module) throw new Error(`Unknown module: ${id}`);
  for (const dependency of module.dependencies || []) loadModuleTree(tree, dependency, order, seen);
  order.push(module.path);
  return order;
}