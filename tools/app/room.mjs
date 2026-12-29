// room.mjs GENRE OUTPREFIX rest,drag,near,tap,swipe,back,pick: the room as somebody uses it, in real time
const {open,done,errors}=await import('./phone.mjs');
const [genre='fantasy',out='tmp/r',steps='rest,drag,near,tap,swipe,back,pick']=process.argv.slice(2);
const W=+(process.env.W??384),H=+(process.env.H??832);
const {p,c}=await open({w:W,h:H,look:process.env.LOOK??'karoo',scheme:process.env.SCHEME??'dark',dpr:+(process.env.DPR??1),motion:process.env.MOTION??'no-preference'});
await p.evaluate(()=>{globalThis.genreStage=s=>{globalThis.G=s;};});
const go=async u=>{await p.evaluate(u=>{history.pushState({path:u,depth:1},'');dispatchEvent(new PopStateEvent('popstate',{state:{path:u,depth:1}}))},u);};
p.setDefaultTimeout(90000);await go('/genres');await p.waitForTimeout(2500);
const cdp=await c.newCDPSession(p);
const touch=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
const drag=async(a,b,n=8)=>{await touch('touchStart',[a]);for(let i=1;i<=n;i++){await touch('touchMove',[[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n]]);await p.waitForTimeout(16);}await touch('touchEnd',[]);};
const tap=async(x,y)=>{await touch('touchStart',[[x,y]]);await touch('touchEnd',[]);};
const shot=async n=>{await p.screenshot({path:`${out}-${n}.jpg`,type:'jpeg',quality:88});console.log(n,await p.evaluate(()=>JSON.stringify([globalThis.G?.gaze,globalThis.G?.t,globalThis.G?.ratio,document.querySelector('.genreroom__held h2')?.textContent])));};
const t0=Date.now();await go('/genre/'+genre);
await p.waitForSelector('.genreroom.is-here',{timeout:40000}).catch(e=>console.log('no room'));console.log('here after',Date.now()-t0);
if(process.env.DBG)await p.evaluate(()=>{for(const t of ['pointerdown','pointerup','pointercancel'])addEventListener(t,e=>console.log('EV',t,e.target.tagName,e.target.className,Math.round(e.timeStamp),e.offsetX,e.offsetY),true);});p.on('console',m=>m.text().startsWith('EV')&&console.log(m.text()));
const S={
 eval:async()=>{console.log(await p.evaluate(process.env.EV));await p.waitForTimeout(3000);await shot('eval');},
 rest:async()=>{await p.waitForTimeout(2500);await shot('rest');},
 drag:async()=>{await drag([300,300],[60,320]);await p.waitForTimeout(1800);await shot('right');await drag([60,300],[370,320]);await drag([60,300],[370,320]);await p.waitForTimeout(1800);await shot('left');await drag([220,300],[80,300]);await p.waitForTimeout(1500);},
 near:async()=>{await tap(190,330);await tap(192,331);await p.waitForTimeout(4000);await shot('near');await tap(190,330);await tap(192,331);await p.waitForTimeout(1500);},
 tap:async()=>{await tap(+(process.env.X??190),+(process.env.Y??330));await p.waitForTimeout(3500);await shot('hand');},
 swipe:async()=>{await drag([280,300],[120,310]);await p.waitForTimeout(2500);await shot('next');},
 back:async()=>{await p.getByRole('button',{name:'Put it back'}).tap();await p.waitForTimeout(1500);await shot('back');},
 pick:async()=>{await p.getByRole('button',{name:'Pick one for me'}).tap();await p.waitForTimeout(6000);await shot('picked');},
 book:async()=>{await p.getByRole('link',{name:'Open the book'}).tap();await p.waitForTimeout(2500);await shot('book');await p.goBack();await p.waitForTimeout(120);await shot('again0');await p.waitForTimeout(4000);await shot('again');},
 wall:async()=>{await p.getByRole('link',{name:'All books'}).tap();await p.waitForTimeout(1500);await shot('wall');await p.goBack();await p.waitForTimeout(3000);await shot('fromwall');},
 leave:async()=>{await p.getByRole('button',{name:'Back'}).tap();await p.waitForTimeout(1500);await shot('left_');const t=Date.now();await go('/genre/'+genre);await p.waitForTimeout(300);await shot('second0');await p.waitForSelector('.genreroom.is-here');console.log('second time',Date.now()-t);await p.waitForTimeout(1500);await shot('second');},
};
S.fingers=async()=>{const z=()=>p.evaluate(()=>[+G.goal.zoom.toFixed(2),+G.goal.lon.toFixed(1),G.hand?.n??null]);
 const pin=async(a,b)=>{const at=d=>[[190-d,300],[190+d,300]];await touch('touchStart',at(a));for(let i=1;i<=8;i++){await touch('touchMove',at(a+(b-a)*i/8));await p.waitForTimeout(16);}await touch('touchEnd',[]);await p.waitForTimeout(2500);};
 console.log('start',await z());await pin(40,85);console.log('pinched open',await z());await pin(85,30);console.log('pinched shut',await z());
 await tap(62,388);await p.waitForTimeout(3000);console.log('tap on a far row',await z());await tap(200,180);await p.waitForTimeout(3000);console.log('tap beside',await z());
 await pin(40,90);await p.goBack();await p.waitForTimeout(2000);console.log('pinched, then back',await z(),await p.evaluate(()=>!!document.querySelector('.genreroom')));
 await p.locator('.genreroom canvas:not(.genreroom__was)').focus();await p.keyboard.press('ArrowRight');await p.waitForTimeout(1200);console.log('arrow',await z());await p.keyboard.press('+');await p.waitForTimeout(1200);console.log('plus',await z());
 await p.locator('.genreroom__list a').nth(5).focus();await p.waitForTimeout(2500);console.log('list link focused',await z(),await p.evaluate(()=>G.cast[G.pointed]?.title+' / '+document.activeElement.textContent));await shot('focus');};S.shelf=async()=>{await tap(+(process.env.X??62),+(process.env.Y??388));await p.waitForTimeout(3500);await shot('shelf');await tap(200,385);await p.waitForTimeout(3500);await shot('hand');await p.goBack();await p.waitForTimeout(2000);await shot('back1');await p.goBack();await p.waitForTimeout(2000);await shot('back2');await tap(160,560);await p.waitForTimeout(3500);await shot('close');await p.goBack();await p.waitForTimeout(1500);};S.far=async()=>{await p.evaluate(()=>{G.nearer(.3)});await p.waitForTimeout(1500);};S.two=async()=>{await touch('touchStart',[[190,330]]);await touch('touchEnd',[]);await touch('touchStart',[[191,330]]);await touch('touchEnd',[]);await p.waitForTimeout(3500);};S.near2=async()=>{await p.evaluate(()=>{G.nearer(2.3,190,330)});await p.waitForTimeout(6000);await shot('near');};
for(const s of steps.split(','))await S[s]().catch(e=>console.log(s,e.message.slice(0,200)));
await done();
