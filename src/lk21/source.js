// LK21 page-to-script registry. The Android client resolves these paths through manifest.json.
export const source = {
  id: 'lk21',
  scriptKinds: ['common', 'home', 'list', 'detail', 'stream'],
  schemas: {
    home: 'freepi.home.v1',
    list: 'freepi.list.v1',
    detail: 'freepi.detail.v1',
    stream: 'freepi.stream.v1'
  }
};

export function scriptPath(kind) {
  if (!source.scriptKinds.includes(kind)) throw new Error(`Unsupported LK21 script: ${kind}`);
  return `src/lk21/${kind}.js`;
}
