const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');const R=process.env.ROOT,LIB=process.argv[2]!=='-'&&process.argv[2],WITH=process.argv[3]!=='alone',DB=process.env.DB;const store=DB&&fs.existsSync(DB)?JSON.parse(fs.readFileSync(DB)):{};let writes=0;const flush=()=>DB&&fs.writeFileSync(DB,JSON.stringify(store));const U='u_ByzkKtPKNF7eXKsRCGoYng';const db={doc:p=>({get:async()=>({exists:p in store,data:()=>p in store?structuredClone(store[p]):undefined,metadata:{fromCache:false}}),set:async d=>{store[p]=JSON.parse(JSON.stringify(d));writes++;flush()},delete:async()=>{delete store[p];flush()},acquire:async()=>({acquired:true})}),collection:p=>({limit:()=>({get:async()=>({docs:Object.entries(store).filter(([k])=>k.startsWith(p+'/')&&!k.slice(p.length+1).includes('/')).map(([k,v])=>({id:k.slice(p.length+1),data:()=>structuredClone(v)})),metadata:{fromCache:false}})})})};const more={db:DB&&db,user:DB&&{id:async()=>U}};
const vc=new VirtualConsole();vc.on('jsdomError',e=>console.log('ERR',String(e.detail?.stack||e.message).slice(0,400)));vc.on('error',(...a)=>console.log('cerr',String(a[0]).slice(0,300)));
let html=fs.readFileSync(R+'index.html','utf8').replace(/<script type="module"[^>]*><\/script>/,'').replace(/<link rel="stylesheet"[^>]*>/,'');
const miss=new Set(),asked=[];
const d=new JSDOM(html,{url:'https://try.example/',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.fetch=async u=>{const p=R+String(u).replace(/^(https:\/\/try\.example)?\.?\//,'');if(LIB&&/library\.json$/.test(p))return new Response(fs.readFileSync(LIB));if(!fs.existsSync(p)){miss.add(p);return new Response('',{status:404})}return new Response(fs.readFileSync(p))};
 if(WITH){const sample=async()=>({text:'{}',truncated:false});sample.json=async q=>{asked.push(String(q).slice(0,160));return {books:[{title:'Found Title',authors:['Some Writer'],year:1950}]}};sample.limits=async()=>({images:{maxCount:4}});w.claude={use:async n=>n==='sample'?sample:(more[n]||null)}}
 Object.assign(w,{Response,Request,Headers,ReadableStream,TextDecoder,TextEncoder,structuredClone,Blob});
 w.matchMedia=q=>({matches:false,media:q,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});
 class O{observe(){}unobserve(){}disconnect(){}};w.IntersectionObserver=w.ResizeObserver=O;w.scrollTo=()=>{};let n=0;w.URL.createObjectURL=()=>'blob:x'+n++;w.URL.revokeObjectURL=()=>{};
 for(const m of ['togglePopover','showPopover','hidePopover'])w.HTMLElement.prototype[m]=()=>false;w.HTMLDialogElement&&(w.HTMLDialogElement.prototype.showModal=function(){this.open=true},w.HTMLDialogElement.prototype.close=function(){this.open=false});w.Element.prototype.animate=()=>({finished:Promise.resolve(),cancel(){},addEventListener(){}});w.CSS={supports:()=>true,escape:s=>s};w.Uint8Array=Uint8Array;w.ArrayBuffer=ArrayBuffer;w.DataView=DataView;w.HTMLElement.prototype.scrollIntoView=()=>{};
}});
const w=d.window;
let js=fs.readFileSync(R+'assets/'+fs.readdirSync(R+'assets').find(f=>/^index.*js$/.test(f)),'utf8').replace(/import\.meta\.url/g,'"https://try.example/assets/x.js"').replace(/import\.meta/g,'({})');
js=js.replace(/export\s*\{[^}]*\};?\s*$/,'');
const s=w.document.createElement('script');s.textContent='(async()=>{'+js+'\n})().catch(e=>console.error(e.stack))';w.document.head.append(s);

const wait=ms=>new Promise(r=>setTimeout(r,ms)),$=q=>[...w.document.querySelectorAll(q)];
const count=()=>Number((w.document.querySelector('.unnamed .stack b')||{}).textContent??0), rows=()=>$('.unnamed ol li').length;
const toast=()=>$('[class*=toast]').map(e=>e.textContent).filter((x,i,a)=>a.indexOf(x)===i).join(' | ').slice(0,200);
const press=async(el,ms=300)=>{if(!el)throw new Error('no such button');el.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true}));await wait(ms)};
const by=(l,all=false)=>{const f=$('button').filter(b=>l.test(b.getAttribute('aria-label')||b.textContent));return all?f:f[0]};
const type=async(el,v,ms)=>{Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new w.Event('input',{bubbles:true}));await wait(ms)};
let bad=0;const ok=(what,yes,more='')=>{if(!yes)bad++;console.log(yes?'ok  ':'FAIL',what,more)};
async function persist(){const all=count(),b0=writes;console.log('without a name:',all);
 if(process.env.MODE==='write'){
  await press($('.unnamed__book')[0],500);await type(w.document.querySelector('#pick-title'),'My Own Title',100);await type(w.document.querySelector('#pick-author'),'Me Myself',100);await press(by(/^Use “My Own Title”/),900);
  await press(by(/is not a book$/),300);
  if(by(/^Yes, /))await press(by(/^Yes, /),300);
  console.log('left',count());for(let i=0;i<80;i++){await wait(250);if(writes>b0&&i>32)break}
  ok('it was saved with the account',writes>b0,writes-b0+' writes')}
 console.log('left at the end',count(),'red:',$('[class*=toast]').filter(e=>/bad/.test(e.className)).map(e=>e.textContent).join());process.exit(0)}
(async()=>{
 let link;for(let i=0;i<60&&!(link=$('a[href*=unnamed]')[0]);i++)await wait(250);ok('the first screen has a way to it',!!link,link&&link.textContent);await press(link,500);for(let i=0;i<40&&!rows();i++)await wait(250);await wait(2500);if(process.env.MODE)return persist();
 const all=count();ok('it opens, and the count is the number of rows',all===rows()&&all>0,all);
 const sum=()=>$('.unnamed__shelf header span').reduce((n,e)=>n+Number(e.textContent.split(' ')[0]),0);ok('the counts of the shelves add up',sum()===all);
 // the cross, and undo
 await press(by(/is not a book$/));ok('cross: one fewer',count()===all-1&&rows()===all-1&&sum()===all-1,toast());
 await press(by(/^Undo$/),800);ok('undo of the cross: it is back',count()===all&&rows()===all,toast());
 // every suggestion
 let n=by(/^Yes, /,true).length;console.log('suggestions:',n);
 if(n){const t=by(/^Yes, /).getAttribute('aria-label');await press(by(/^Yes, /),900);ok('tick: '+t,count()===all-1&&!/no suggestion/i.test(toast()),toast());
  await press(by(/^Undo$/),900);ok('undo of the tick',count()===all&&by(/^Yes, /,true).length===n,toast());
  let left=n;while(left){const b=by(/^Yes, /);const l=b.getAttribute('aria-label');await press(b,250);left--;if(count()!==all-n+left||$('[class*=toast]').some(e=>/bad/.test(e.className))){ok('tick '+l,false,toast());break}}
  await wait(3500);ok('all suggestions taken, also after the library came back',count()===all-n&&rows()===all-n,count())}
 const now=count();
 // naming by typing
 const first=()=>$('.unnamed__book')[0];
 await press(first(),500);ok('a tap on a row opens the search',!!w.document.querySelector('#pick-title'));
 await type(w.document.querySelector('#pick-title'),'My Own Title',100);await type(w.document.querySelector('#pick-author'),'Me Myself',100);
 const use=by(/^Use “My Own Title”/);ok('typed title can be used at once',!!use&&!use.disabled,use&&use.textContent);await press(use,900);
 ok('named by typing: one fewer',count()===now-1&&!w.document.querySelector('#pick-title'),toast());
 await press(by(/^Undo$/),900);ok('undo of typing',count()===now,toast());
 // naming by search
 await press(first(),500);await type(w.document.querySelector('#pick-title'),'Found Tit',2200);
 const hits=$('.found button.bookrow');console.log('search says:',($('.found')[0]||{}).textContent);
 if(WITH){ok('search finds it',hits.length>0,asked.length);await press(hits[0],900);ok('named by search',count()===now-1,toast());await wait(3500);ok('and it stays named',count()===now-1&&rows()===now-1)}
 else{ok('without Claude it says so and still lets you use what you typed',!!by(/Use “Found Tit”/));await press(by(/Use “Found Tit”/),900);ok('named',count()===now-1,toast())}
 // a tap on the spine in the drawing of the shelf
 const spine=$('.unnamed .setrow button').find(b=>!b.disabled&&/Not recognised/.test(b.getAttribute('aria-label')||''));
 if(spine){await press(spine,500);ok('a tap on a bright spine opens the search too',!!w.document.querySelector('#pick-title'));await press(by(/^Close$/)||$('dialog button')[0],500)}
 // the closer photo
 const inputs=$('input[type=file]');ok('a closer photo can be chosen',inputs.length>0,inputs.length);
 let opened=false;w.HTMLInputElement.prototype.click=function(){opened=true};await press(by(/Take a closer photo/),500);ok('its button opens the camera or the files of the phone',opened||/scan/.test(w.document.body.textContent.slice(0,200).toLowerCase()));
 const said=$('[class*=toast]').filter(e=>/bad/.test(e.className)).map(e=>e.textContent);ok('no red message all the way',!said.length,said.join());
 console.log(bad?bad+' FAILED':'everything ok');process.exit(bad?1:0)})().catch(e=>{console.log('STOP',e.stack.slice(0,400),toast());process.exit(1)});
