const PLAYABLE = new Set(['m3u8', 'mpd', 'mp4', 'm4v', 'webm', 'mov']);

export function mediaUrl(value, baseUrl) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.replaceAll('\\/', '/').trim(), baseUrl);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function collectMedia(value, baseUrl) {
  const media = new Map();
  const visit = (node, depth = 0, track = false) => {
    if (depth > 12 || node == null) return;
    if (Array.isArray(node)) return node.forEach(item => visit(item, depth + 1, track));
    if (typeof node !== 'object') return;
    const raw = node.fileUrl || node.file || node.src || node.url;
    if (node.drm && raw) return;
    const url = mediaUrl(raw, baseUrl);
    const kind = String(node.kind || '').toLowerCase();
    if (url && track || url && ['captions', 'subtitles'].includes(kind)) {
      media.set(url, { url, kind: 'subtitle', label: node.label || 'Subtitle', language: node.srclang || node.language || '' });
    } else if (url && (PLAYABLE.has(new URL(url).pathname.split('.').pop().toLowerCase()) || node.type)) {
      media.set(url, { url, kind: 'media', type: node.type || '' });
    }
    for (const [key, child] of Object.entries(node)) {
      if (/^drm$/i.test(key)) continue;
      visit(child, depth + 1, /tracks?|captions|subtitles/i.test(key));
    }
  };
  visit(value);
  return [...media.values()];
}
