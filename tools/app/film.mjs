// film.mjs GENRE OUT.jpg [seconds,comma]: the books fly into a room, one frame for each moment. Stepped by hand and with everything loaded, so it does NOT show what
// happens while things load: that is live.mjs. H W DPR LOOK SCHEME COLS SCALE; AGAIN=1 the second visit; HOLD=<s> the room comes only then.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import {execFileSync} from 'node:child_process';
const {open,done,errors}=await import('./phone.mjs');
const [genre='fantasy',out='film.jpg',times='0,.2,.4,.6,.8,1,1.2,1.4,1.55,1.7,1.85,2,2.2,2.4,2.6,2.8,3,3.3,3.7,4.5']=process.argv.slice(2);
const {p}=await open({w:+(process.env.W??384),h:+(process.env.H??832),look:process.env.LOOK??'karoo',scheme:process.env.SCHEME??'dark',dpr:+(process.env.DPR??1),motion:'no-preference'});
await p.evaluate((i)=>{globalThis.IDEA=i;globalThis.genreStage=s=>{s.stepped=true;globalThis.G=s;};},+(process.env.IDEA??0));
const go=async u=>{await p.evaluate(u=>{history.pushState({path:u,depth:1},'');dispatchEvent(new PopStateEvent('popstate',{state:{path:u,depth:1}}))},u);};
p.on('response',r=>r.status()>=400&&console.log(r.url()));p.on('request',r=>/genres/.test(r.url())&&console.log(r.url()));
p.setDefaultTimeout(90000);let free;const freed=new Promise(d=>free=d);if(process.env.HOLD)await p.route('**/genres/*.bin',async r=>{await freed;await r.continue();});
if(process.env.HOLD)await p.evaluate(()=>{const s=setTimeout;globalThis.setTimeout=(f,ms,...a)=>s(f,ms===6000?600000:ms,...a);});
await go('/genres');await p.waitForTimeout(2500);
await go('/genre/'+genre);
await p.waitForSelector(process.env.HOLD?'.genreroom.is-live':'.genreroom.is-ready',{timeout:+(process.env.WAIT??20000)}).catch(e=>console.log('not ready',e.message.slice(0,80)));
console.log(await p.evaluate(()=>[G.pack?1:0,!!G.case,!!G.shell,location.href]));p.on('response',r=>r.status()>=400&&console.log(r.url()));
await p.waitForTimeout(1500); // spines
await p.evaluate(()=>{for(let i=0;i<400&&G.prints.busy;i++)G.prints.step(50);G.prints.looks.forEach((_,n)=>G.books.pictured(n));});
if(process.env.AGAIN){await p.evaluate(()=>{for(let i=0;i<80;i++)G.t<4.5?G.advance(.1):0;});await p.evaluate(()=>history.back());await p.waitForTimeout(1500);globalThis.x=1;await p.evaluate(()=>{delete globalThis.G});await p.locator(`a[href='/genre/${genre}']`).tap();await p.waitForSelector('.genreroom.is-ready');await p.waitForTimeout(1500);await p.evaluate(()=>{for(let i=0;i<400&&G.prints.busy;i++)G.prints.step(50);G.prints.looks.forEach((_,n)=>G.books.pictured(n));});}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'film-'));let t=0;const files=[];
for(const goal of times.split(',').map(Number)){if(process.env.HOLD&&t>=+process.env.HOLD&&free){free();free=0;await p.waitForFunction(()=>G.pack);}
  await p.evaluate(([d])=>{let n=Math.max(1,Math.round(d/0.05));if(d>0)for(let i=0;i<n;i++)G.advance(d/n);},[goal-t]);t=goal;
  if(times.indexOf(',')<0)await p.waitForTimeout(1200);const f=`${dir}/${String(files.length).padStart(2,'0')}.jpg`;await p.screenshot({path:f,type:'jpeg',quality:88});files.push(f);
}
console.log('t',await p.evaluate(()=>[G.t,G.done,G.places.filter(Boolean).length]));
const cols=+(process.env.COLS??Math.min(files.length,7));
execFileSync('python3',['-c',`
import sys;from PIL import Image
f=sys.argv[3:];c=int(sys.argv[2]);k=float(sys.argv[1].split('|')[1]);im=[Image.open(x) for x in f];w,h=[int(v*k) for v in im[0].size]
o=Image.new('RGB',(w*c,h*(-(-len(f)//c))))
for i,m in enumerate(im):o.paste(m.resize((w,h)),(i%c*w,i//c*h))
o.save(sys.argv[1].split('|')[0],quality=88)`,out+'|'+(process.env.SCALE??'.6'),String(cols),...files]);
fs.rmSync(dir,{recursive:true});
await done();
