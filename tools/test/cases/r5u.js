// 練習: 系統図 1・2 を、案内のとおりに触るだけで終えられるか
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch(),er=[];
const run=async(o,pre)=>{const p=await(await b.newContext({viewport:{width:1366,height:768},...o})).newPage();p.on('pageerror',e=>er.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(300);const E=(f,a)=>p.evaluate(f,a);
await p.click('.tab-how');if(pre==='a')await p.screenshot({path:D+'r5u0.png'});await p.locator('.hp-les button').nth(3).click();
let last='',same=0,shot=0;const go=async()=>{for(let k=0;k<90;k++){await p.waitForTimeout(o.hasTouch?380:330);const s=await E(()=>{lessonTick();const st=lesson.l.steps;if(lesson.i>=st.length)return{end:1};const g=lessonGuide(),r=cv.getBoundingClientRect(),q=lsScr;return{i:lesson.i,say:g.say,icon:g.icon,el:!!g.el,ms:g.marks&&g.marks.map(c=>({k:c.k,p:q(c).map(v=>[v.x+r.left,v.y+r.top]),dbl:c.dbl})),cur:g.marks&&g.marks.indexOf(g.cur)}});
 if(s.end)return;const key=JSON.stringify([s.i,s.say]);same=key===last?same+1:0;if(!same)console.log(pre,s.i,s.say);last=key;if(same>4){await p.screenshot({path:D+'r5ux.png'});throw Error('進まない '+key)}
 if(!same){await p.screenshot({path:D+`r5u_${pre}${String(shot++).padStart(2,'0')}.png`})}
 const say=s.say||'';if(s.icon){const g=p.locator('.ls-glow');await g.first().click();continue}
 if(s.el){const g=p.locator('.ls-glow').first();const t=say.match(/に (\S+) と入れる|^(\S+) と入れる|を (\d+) にする/);if(t)await g.fill(t[1]||t[2]||t[3]);else await g.click();continue}
 const m=s.ms[s.cur];if(/ドラッグ/.test(say)){const[a,c]=s.ms.map(x=>x.p[0]);await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(...c,{steps:6});await p.mouse.up();continue}
 const c=m.p[1]?[(m.p[0][0]+m.p[1][0])/2,(m.p[0][1]+m.p[1][1])/2]:m.p[0];const top=await E(([x,y])=>document.elementFromPoint(x,y)?.id||document.elementFromPoint(x,y)?.closest('[id]')?.id,c);if(top!==await E(()=>cv.id)){await p.screenshot({path:D+'r5ux.png'});throw Error('押す所が隠れている '+top+' '+key)}
 if(m.dbl)await p.mouse.dblclick(...c);else if(o.hasTouch)await p.touchscreen.tap(...c);else{await p.mouse.move(c[0]-3,c[1]);await p.mouse.click(...c)}}throw Error('終わらない')};
await go();await p.waitForTimeout(400);await p.screenshot({path:D+`r5u_${pre}e1.png`});A.match(await p.innerText('#lesson'),/できました/);await p.click('#lesson [data-l=next]');last='';await go();await p.waitForTimeout(400);await E(()=>fitView());await p.screenshot({path:D+`r5u_${pre}e2.png`});
A.deepEqual(await E(()=>lsRooms().map(r=>r.n)),['1F','2F','3F','4F']);A.deepEqual(await E(()=>JSON.parse(localStorage.getItem(lsKey()))),['k1','k2']);await p.close()};
await Promise.all([run({},'a'),run({viewport:{width:1900,height:950}},'b')]);A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e.message);process.exit(1)});
