// live.mjs GENRE FOLDER: every frame that is really shown, from the tap on. log.json has the times. MS=<how long>; LATE=<ms> the room comes that much later
import fs from 'node:fs';
const {open,done}=await import('./phone.mjs');
const [genre='classic',dir='tmp/live']=process.argv.slice(2);fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir,{recursive:true});
const {p}=await open({w:384,h:678,look:'simple',scheme:'dark',dpr:1,motion:'no-preference'});
await p.evaluate(()=>{globalThis.genreStage=s=>{globalThis.G=s;};});
if(process.env.LATE)await p.route('**/genres/*.bin',async r=>{await new Promise(f=>setTimeout(f,+process.env.LATE));await r.continue();});
await p.evaluate(()=>{history.pushState({path:'/genres',depth:1},'');dispatchEvent(new PopStateEvent('popstate',{state:{path:'/genres',depth:1}}))});
await p.waitForTimeout(2500);const link=p.locator(`a[href$='/genre/${genre}']`).first();await link.scrollIntoViewIfNeeded();await p.waitForTimeout(800);
const c=await p.context().newCDPSession(p);let n=0;const log=[];
c.on('Page.screencastFrame',async f=>{const i=n++;fs.writeFileSync(`${dir}/${String(i).padStart(3,'0')}.jpg`,Buffer.from(f.data,'base64'));log.push([i,f.metadata.timestamp]);c.send('Page.screencastFrameAck',{sessionId:f.sessionId}).catch(()=>{});});
await c.send('Page.startScreencast',{format:'jpeg',quality:80,everyNthFrame:1});
await p.evaluate(()=>{globalThis.L=[];const t0=performance.now();const f=()=>{const r=document.querySelector('.genreroom');L.push([Math.round(performance.now()-t0),r?r.className:'-',globalThis.G?+G.t.toFixed(3):-1,!!document.querySelector('.genreroom__home')]);requestAnimationFrame(f)};f();});
const t0=Date.now()/1000;await link.tap();await p.waitForTimeout(+(process.env.MS??9000));await c.send('Page.stopScreencast');
fs.writeFileSync(dir+'/log.json',JSON.stringify(log.map(([i,t])=>[i,+(t-t0).toFixed(3)])));
let last='';for(const l of await p.evaluate(()=>L)){const k=l[1]+l[3]+(l[2]>0);if(k!==last)console.log(l.join(' ')),last=k;}
await done();
