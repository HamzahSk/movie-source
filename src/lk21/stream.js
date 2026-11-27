/**
 * Observe the LK21 video-node PHP response only. Provider-specific metadata is
 * handled by the registered extractor after this request has completed.
 * Requests remain native; this script neither replays nor replaces them.
 */
(function () {
  'use strict';
  if (window.__freepiVideoNodeObserver) return;

  var F = window.__freepi;
  var match = location.pathname.match(/^\/iframe3\/(p2p|hydrax)\/([^/]+)\/?$/i);
  if (!F || !match) return;
  window.__freepiVideoNodeObserver = true;

  var extractor = match[1].toLowerCase();
  var nodeId = match[2];
  var sent = false;
  var originalOpen = XMLHttpRequest.prototype.open;
  var originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url) {
    try {
      this.__freepiVideoNodeRequest = {
        method: String(method || 'GET').toUpperCase(),
        url: new URL(String(url || ''), location.href).href
      };
    } catch (ignore) {
      this.__freepiVideoNodeRequest = null;
    }
    return originalOpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function (body) {
    var request = this.__freepiVideoNodeRequest;
    if (request && request.method === 'POST') {
      var endpoint;
      try { endpoint = new URL(request.url); } catch (ignore) {}
      if (endpoint && endpoint.origin === location.origin && endpoint.pathname === '/api.php') {
        var post = new URLSearchParams(typeof body === 'string' ? body : '');
        var host = post.get('host') || extractor;
        var id = post.get('id') || nodeId;
        this.addEventListener('load', function () {
          if (sent) return;
          if (this.status < 200 || this.status >= 300) {
            sent = true;
            F.send(F.errorPayload('API_RESPONSE', 'The video node returned HTTP ' + this.status + '.'));
            return;
          }
          try {
            var payload = this.responseType === 'json' ? this.response : JSON.parse(this.responseText || '');
            if (!payload || typeof payload !== 'object' || typeof payload.embedUrl !== 'string' || !payload.embedUrl.trim()) {
              throw new Error('missing embedUrl');
            }
            var embed = new URL(payload.embedUrl, endpoint.href);
            if (!/^https?:$/.test(embed.protocol) || embed.username || embed.password) throw new Error('invalid embedUrl');
            sent = true;
            F.send({
              schema: 'freepi.stream.v1',
              ok: true,
              source: F.sourceInfo(),
              data: {
                stage: 'VIDEO_NODE_API',
                extractor: host.toLowerCase(),
                videoNodeUrl: location.href,
                apiUrl: endpoint.href,
                host: host,
                id: id,
                responsePayload: payload,
                embedUrl: embed.href
              }
            });
          } catch (error) {
            sent = true;
            F.send(F.errorPayload('API_RESPONSE', 'The video node response did not contain a valid embedUrl.'));
          }
        }, { once: true });
      }
    }
    return originalSend.apply(this, arguments);
  };
})();
