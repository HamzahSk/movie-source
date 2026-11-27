export const source = {
  id: 'moviebox',
  scriptKinds: ['client'],
  schemas: {
    home: 'freepi.home.v1',
    list: 'freepi.list.v1',
    detail: 'freepi.detail.v1',
    stream: 'freepi.stream.v1'
  }
};

export function scriptPath(kind) {
  if (kind !== 'client') throw new Error(`Unsupported MovieBox script: ${kind}`);
  return 'src/moviebox/client.js';
}
