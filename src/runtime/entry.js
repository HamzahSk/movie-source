import { MovieBoxWebClient } from '../moviebox/web-client.js';
import { createLk21 } from './lk21.js';
const nativeFetch=async(url,init={})=>{
  if(!globalThis.MovieSourceHttp)return fetch(url,init);
  const r=JSON.parse(MovieSourceHttp.request(JSON.stringify({url:String(url),method:init.method||'GET',headers:init.headers||{},body:init.body??null})));
  if(r.error)throw new Error(r.error);
  return {ok:r.status>=200&&r.status<300,status:r.status,url:r.url,text:async()=>r.body};
};
const moviebox=new MovieBoxWebClient(nativeFetch);
const lk21=createLk21(nativeFetch);
globalThis.MovieSources={
  lk21,
  moviebox:{home:()=>moviebox.home(),search:a=>moviebox.search(a.query,a.page,a.perPage),list:a=>moviebox.list(a),detail:a=>moviebox.detail(a.url),episodes:a=>moviebox.episodes(a.url),stream:a=>moviebox.stream(a.url)}
};
