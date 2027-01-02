// 練習（2D）: 全部の練習を、案内のとおりに触るだけで終えられるか（中身は何も知らない）。引数で id を絞れる
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch(),er=[],only=process.argv[2];
const open=async(vp)=>{const p=await(await b.newContext(vp)).newPage();p.on('pageerror',e=>er.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(6000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(300);return p};
const run=async(id,vp={viewport:{width:1366,height:768}},tag='')=>{const p=await open(vp),E=(f,a)=>p.evaluate(f,a);await E(()=>{localStorage.setItem(KJ_KEY,JSON.stringify({...kjNew(),T:33,site:'ふだん'}))});
await E(id=>startLesson(LESSONS.findIndex(l=>l.id===id)),id);let last='',same=0,n=0,step=-1;
for(let k=0;;k++){if(k>140)throw Error(id+' 終わらない');await p.waitForTimeout(vp.hasTouch?380:130);
 const s=await E(()=>{lessonTick();lessonTick();if(lesson.i>=lesson.l.steps.length)return{end:1};const g=lessonGuide(),r=cv.getBoundingClientRect();lessonDraw();return{i:lesson.i,say:g.say||'',icon:g.icon,el:!!g.el,ms:g.marks&&g.marks.map(c=>({k:c.k,p:lsScr(c).map(v=>[v.x+r.left,v.y+r.top]),dbl:c.dbl,menu:c.menu,r:c.k==='c'&&!c.w?c.r*view.s:0})),cur:g.marks&&g.marks.indexOf(g.cur)}});
 if(s.end)break;const key=JSON.stringify([s.i,s.say,s.ms]);same=key===last?same+1:0;last=key;if(same>5){await p.screenshot({path:D+'u1x.png'});throw Error(id+tag+' 進まない '+key)}
 if(s.i!==step){step=s.i;if(process.argv[3])console.log(id,s.i,s.say);await p.screenshot({path:D+`u1_${id}${tag}${step}.png`})}
 if(s.icon||s.el){const g=p.locator('.ls-glow').first(),t=s.say.match(/に (\S+) と入れる|^(\S+) と入れる|を (\d+) にする/);if(t&&!s.icon&&await g.evaluate(e=>e.matches('input,textarea')))await g.fill(t[1]||t[2]||t[3]);else await g.click();continue}
 if(s.ms){const m=s.ms[s.cur];if(/ドラッグ/.test(s.say)){const[a,c]=s.ms.map(x=>x.p[0]);await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(...c,{steps:6});await p.mouse.up();continue}
  let c=m.p[1]?[m.p[0][0]*.45+m.p[1][0]*.55,m.p[0][1]*.45+m.p[1][1]*.55]:[m.p[0][0]-m.r,m.p[0][1]];const top=await E(([x,y])=>document.elementFromPoint(x,y)===cv,c);if(!top){await p.screenshot({path:D+'u1x.png'});throw Error(id+tag+' 押す所が隠れている '+key)}
  await p.mouse.move(c[0]-4,c[1]-3);await p.mouse.move(...c);if(m.menu)await p.mouse.click(...c,{button:'right'});else if(m.dbl){await p.mouse.dblclick(...c);await p.waitForTimeout(80);if(!await p.locator('#new-dlg').count())await p.keyboard.press('Control+a')}else if(vp.hasTouch)await p.touchscreen.tap(...c);else{await p.mouse.down();await p.mouse.up()}continue}
 if(/数字の/.test(s.say)){await p.mouse.move(...(await E(()=>{const r=cv.getBoundingClientRect();return[mouse.sx+r.left+6,mouse.sy+r.top+5]})));await p.keyboard.type(/の (\d+)/.exec(s.say)[1]);await p.keyboard.press('Enter')}
 else if(/Esc/.test(s.say))await p.keyboard.press('Escape');else if(/Enter を押す/.test(s.say))await p.keyboard.press('Enter');else throw Error(id+' 分からない '+key)}
await p.waitForTimeout(350);A.match(await p.innerText('#lesson'),/できました/);await p.screenshot({path:D+`u1_${id}${tag}e.png`});A(await E(id=>lessonDone(id),id));
if(id==='x'){A.deepEqual(await E(()=>{const k=JSON.parse(localStorage.getItem(KJ_KEY));return[k.T,k.site,kjBox]}),[33,'ふだん',null]);await E(()=>{kokanStart()});A.equal(await p.inputValue('#kokan [data-v=T]'),'33')}
if(id==='p'){await E(()=>lessonReset(3));await p.waitForTimeout(400);A.match(await p.innerText('#lesson header'),/4 \/ 5/)}
console.log(id+tag,'ok');await p.close()};
const ids=['d','p','x','c','k3'].filter(x=>!only||x===only);await Promise.all(ids.map(x=>run(x)));
if(!only){await run('x',{viewport:{width:390,height:780},isMobile:true,hasTouch:true},'s');
// 途中でやめても、ふだんの「錠の交換」の内容は変わらない
const p=await open({viewport:{width:1300,height:850}});await p.evaluate(()=>{localStorage.setItem(KJ_KEY,JSON.stringify({...kjNew(),T:33}));startLesson(LESSONS.findIndex(l=>l.id==='x'));kokanStart()});await p.waitForTimeout(700);await p.fill('#kokan [data-v=T]','50');await p.click('#lesson [data-l=stop]');A.equal(await p.locator('#kokan').count(),0);A.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem(KJ_KEY)).T),33);
// 一覧: どの練習も 1 回ずつ出る
await p.click('.tab-how');await p.screenshot({path:D+'u1_list.png'});A.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('[data-les]')].map(b=>+b.dataset.les)),await p.evaluate(()=>LESSONS.map((_,i)=>i)))}
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error('NG',e.message);process.exit(1)});
