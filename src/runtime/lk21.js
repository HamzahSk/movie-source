import common from '../lk21/common.js?raw';
import home from '../lk21/home.js?raw';
import list from '../lk21/list.js?raw';
import detail from '../lk21/detail.js?raw';
const programs = {home,list,detail};
export function createLk21(fetchImpl) {
  const base='https://tv13.lk21official.cc';
  async function extract(kind,path) {
    const url=new URL(path,base).href;
    const r=await fetchImpl(url,{headers:{referer:base+'/'}});
    if(!r.ok)throw Object.assign(new Error(`LK21 returned HTTP ${r.status}`),{code:r.status===403?'ACCESS_BLOCKED':'NETWORK'});
    const html=await r.text();const doc=new DOMParser().parseFromString(html,'text/html');
    const location=new URL(r.url||url);
    return new Promise((resolve,reject)=>{
      const w={location,__freepiRequestUrl:url,__freepiRequestId:'runtime',FreepiScrapeBridge:{postMessage:(_,raw)=>{const value=JSON.parse(raw);if(value.ok)resolve(value);else reject(Object.assign(new Error(value.error.message),{code:value.error.code}));}}};
      new Function('window','document','location',common+'\n'+programs[kind])(w,doc,location);
    });
  }
  return {
    home:()=>extract('home','/'),list:args=>extract('list',args.url||'/'),
    search:args=>extract('list','/search?'+new URLSearchParams({s:args.query})),
    stream:async args=>{ throw Object.assign(new Error('LK21 playback must be resolved by the dedicated browser stream pipeline.'),{code:'ACCESS_BLOCKED'});},
    detail:async args=>{let url=args.url;for(let i=0;i<4;i++){const result=await extract('detail',url);if(!result.data.redirectUrl)return result;url=new URL(result.data.redirectUrl,url.startsWith('http')?url:base).href;}throw new Error('LK21 detail redirected too many times');},
  };
}
