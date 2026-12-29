// import { open, done } from './phone.mjs'; const { p, link, shot, nav } = await open({ look: 'simple', scheme: 'dark' }); … await done()
// The finished preview on an emulated phone, with a stand-in for Claude (canned answers) and for the account's storage.
import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const dist=process.env.DIST??path.join(os.homedir(),'.cache/shelf-look'); const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.mp3':'audio/mpeg'};
const server=http.createServer((q,r)=>{const f=path.join(dist,decodeURIComponent(q.url.split('?')[0]).replace(/\/$/,'/index.html'));fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':types[path.extname(f)]??'application/octet-stream'});r.end(e?'':d);});}).listen(0,'127.0.0.1');
await new Promise(d=>server.once('listening',d)); const b=await createRequire(new URL('../../app/package.json',import.meta.url))('@playwright/test').chromium.launch({args:[...(process.env.CAM?['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture='+process.env.CAM]:[]),'--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
export const errors=[];
export async function open({w=384,h=700,scheme='dark',look='karoo',dpr=1,answer=(text)=>'Take the short one first. It is on the second shelf of the black bookcase.',docs=new Map(),motion='reduce'}={}){
 const c=await b.newContext({...(process.env.CAM?{permissions:['camera']}:{}),viewport:{width:w,height:h},deviceScaleFactor:dpr,hasTouch:true,isMobile:true,colorScheme:scheme,reducedMotion:motion});
 await c.exposeFunction('__doc',async(op,name,data)=>{ if(op==='get')return docs.get(name)??(/(^|\/)choices$/.test(name)?{kept:{look}}:null); if(op==='set')docs.set(name,data); if(op==='del')docs.delete(name); if(op==='list')return [...docs].filter(([n])=>n.startsWith(name+'/')).map(([n,d])=>[n.slice(name.length+1),d]); return null;});
 const asked=[]; await c.exposeFunction('__ask',async(text)=>{asked.push(text);await new Promise(d=>setTimeout(d,300));return answer(text);});
 await c.addInitScript(()=>{ const snap=(id,d)=>({exists:d!=null,id,data:()=>d??undefined,metadata:{fromCache:false}});
  const doc=n=>({get:async()=>snap(n,await __doc('get',n)),set:d=>__doc('set',n,d),delete:()=>__doc('del',n),acquire:async()=>({acquired:true}),release:async()=>{}});
  const db={doc,collection:n=>({limit:()=>({get:async()=>({metadata:{fromCache:false},docs:(await __doc('list',n)).map(([i,d])=>snap(i,d))})})})};
  const flat=i=>typeof i==='string'?i:i.map(t=>typeof t.content==='string'?t.content:t.content.map(x=>x.text??'[image]').join('\n')).join('\n');
  const sample=Object.assign(async(i,o)=>{const text=await __ask(flat(i));o?.onText?.({text,delta:text});return{text,truncated:false};},{json:async i=>JSON.parse(await __ask(flat(i))),limits:async()=>({images:{maxCount:5},tools:{maxCount:5}})});
  window.claude={use:async n=>({db,user:{id:async()=>'u1'},sample})[n]??null};});
 const p=await c.newPage(); p.setDefaultTimeout(12000); p.on('pageerror',e=>errors.push('PAGE '+e.message)); p.on('console',m=>m.type()==='error'&&errors.push('CONSOLE '+m.text().slice(0,200)));
 await p.goto(`http://127.0.0.1:${server.address().port}/`); await p.waitForSelector('nav',{timeout:40000}); await p.waitForTimeout(1000);
 const link=n=>p.getByRole('link',{name:n}), nav=async n=>{await p.getByRole('navigation',{name:'Main'}).getByRole('link',{name:n}).tap();await p.waitForTimeout(500);};
 const shot=async(file,full=false)=>{await p.waitForTimeout(400);await p.screenshot({path:file,fullPage:full});return file;};
 return {c,p,link,nav,shot,asked,docs};}
export const done=async()=>{if(errors.length)console.log('ERRORS',[...new Set(errors)].slice(0,8).join('\n'));await b.close();server.close();};
