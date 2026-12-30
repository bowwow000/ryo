// 撮影の共通の部品。アプリをその場で動かし（サーバーも中で立てる）、3D の画面を開く
const REPO=process.env.LSC_REPO||require('path').resolve(__dirname,'../../..');
const {chromium}=require('playwright'),fs=require('fs'),http=require('http'),path=require('path');
const mt={js:'text/javascript',wasm:'application/wasm',html:'text/html',css:'text/css',svg:'image/svg+xml'};
const serve=exports.serve=()=>http.createServer((q,r)=>{const f=path.join(REPO,decodeURIComponent(q.url.split('?')[0]).replace(/\/$/,'/index.html'));if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':mt[f.split('.').pop()]||'application/octet-stream'});r.end(fs.readFileSync(f))}).listen(0);
const start=exports.start=async(opt={})=>{const srv=serve();
const port=srv.address().port,b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});const cx=await b.newContext({viewport:{width:1280,height:800},...opt});const p=await cx.newPage();
p.on('console',m=>{if(m.type()=='error'||(m.type()=='warning'&&!/GL Driver|GPU stall/.test(m.text())))console.log(m.type(),m.text().slice(0,400))});p.on('pageerror',e=>console.log('PE',e.message,(e.stack||'').split('\n')[1]));p.on('response',r=>{if(r.status()>=400)console.log(r.status(),r.url())});
const t=Date.now();await p.goto(`http://localhost:${port}/cad3d/`);await p.waitForFunction(()=>window.cad3d?.SK,null,{timeout:40000}).catch(()=>console.log('no start'));console.log('起動',Date.now()-t,'ms');
p.setDefaultTimeout(6000);const w=(ms=350)=>p.waitForTimeout(ms);
// 世界座標 → 画面
const at=async(q)=>p.evaluate((q)=>{const r=document.getElementById('cv').getBoundingClientRect(),s=cad3d.view.screen(q);return[s[0]+r.left,s[1]+r.top]},q);
const clk=async(q,o)=>{const a=await at(q);await p.mouse.move(...a);await p.mouse.click(...a,o);await w(120)};
const vols=()=>p.evaluate(()=>[...cad3d.stateAt(cad3d.end()).bodies].map(([k,s])=>[k,+cad3d.K.volumeOf(s).toFixed(3)]));
const errs=()=>p.evaluate(()=>cad3d.hist.map((h,i)=>h.error&&[cad3d.D.feats[i].name,h.error]).filter(Boolean));
return{srv,b,cx,p,w,at,clk,vols,errs,port,done:async()=>{await b.close();srv.close()}}};
// 図の撮影用（cap2.js・cap3.js）。o.sk/o.c2 = スケッチの座標で押す
exports.go=async(name,fn,opt={})=>{const o=await start({deviceScaleFactor:2,acceptDownloads:true,...opt});const {p,w}=o;
o.shot=(n,clip)=>p.screenshot({path:`fail-${name}-${n}.png`,...(clip?{clip}:{})});
o.fr=()=>p.frames().find(x=>x.url().includes('embed'));
o.sk=async(x,y)=>{const r=await o.fr().evaluate(([x,y])=>{const s=toS({x,y}),b=cv.getBoundingClientRect();return[s.x+b.left,s.y+b.top]},[x,y]);const i=await p.evaluate(()=>{const r=document.getElementById('sk').getBoundingClientRect();return[r.left,r.top]});return[r[0]+i[0],r[1]+i[1]]};
o.c2=async(x,y)=>{const a=await o.sk(x,y);await p.mouse.move(...a,{steps:3});await p.mouse.click(...a);await w(80)};
o.type=async(s)=>{await p.keyboard.type(String(s));};
o.hint=()=>p.evaluate(()=>['hint','tip','toast','cmd'].map(i=>{const e=document.getElementById(i);return e&&!e.hidden&&e.innerText.trim()?i+': '+e.innerText.replace(/\s+/g,' ').slice(0,260):''}).filter(Boolean).join(' | '));
o.st=async(t)=>console.log('■',t,'→',await o.hint());
try{await fn(o)}catch(e){console.log('FAIL',e.message.split('\n').slice(0,4).join(' '));await o.shot('fail')}await o.done()};
