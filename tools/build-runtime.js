import {build} from 'esbuild';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
await mkdir('dist',{recursive:true});
await build({entryPoints:['src/runtime/entry.js'],bundle:true,format:'iife',target:'es2018',outfile:'dist/runtime.js',plugins:[{name:'raw',setup(b){b.onResolve({filter:/\?raw$/},a=>({path:new URL(a.path.slice(0,-4),`file://${a.resolveDir}/`).pathname,namespace:'raw'}));b.onLoad({filter:/.*/,namespace:'raw'},async a=>({contents:await readFile(a.path,'utf8'),loader:'text'}));}}]});
const m=JSON.parse(await readFile('manifest.json','utf8'));
m.runtimeVersion=1;m.version='1.1.0';
m.modules={'catalog-runtime':{path:'dist/runtime.js',version:'1.1.0',sha256:createHash('sha256').update(await readFile('dist/runtime.js')).digest('hex'),dependencies:[]}};
for(const s of m.sources){s.runtime={version:1,module:'catalog-runtime',export:s.id};s.version='1.1.0';s.operations=['home','search','list','detail','stream',...(s.id==='moviebox'?['episodes']:[])];}
await writeFile('manifest.json',JSON.stringify(m,null,2)+'\n');
