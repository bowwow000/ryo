const { chromium } = require('playwright'); const S=((process.env.LSC_WORK||'/tmp/lsc-test')+'/eal/'),fs=require('fs');
(async()=>{ const br=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']}); const q=await (await br.newContext({viewport:{width:1200,height:900}})).newPage(); q.on('pageerror',e=>console.log('ERR',e.message)); q.on('console',m=>m.type()==='error'&&console.log('C',m.text()));
 const U='http://localhost:8123/cad3d/fit.html', up=()=>q.waitForFunction(()=>window.cad3d);
 await q.goto(U); await up();
 const add=async()=>{await q.click('[data-act=tpl]'); await q.click('[data-t=eal19]'); await q.waitForTimeout(500);};
 const info=()=>q.evaluate(()=>cad3d.bodies.filter(b=>b.key[0]=='p').map(b=>{const x=b.solid.boundingBox();return [b.name.slice(0,12),b.prisms.length,+b.solid.volume().toFixed(1),b.solid.decompose().length,x.min[2],x.max[2]]}));
 await q.evaluate(()=>{const s=cad3d.st; s.plates=[]; cad3d.st=s;}); await add(); await q.click('text=斜め'); await q.waitForTimeout(500); console.log('外',JSON.stringify(await info())); await q.screenshot({path:S+'fit.png'});
 const ex=await q.evaluate(()=>['stl','3mf','step'].map(k=>['flat','as'].map(l=>{const r=cad3d.exportData(k,'plates',l).data; return [k,l,r.length||r.byteLength];}))); console.log(JSON.stringify(ex));
 fs.writeFileSync(S+'rim.step',await q.evaluate(()=>cad3d.exportData('step','plates','flat').data));
 // 縁の高さの欄・内側・重ね
 const h=q.locator('[data-num="plates.0.rim.h"]'); await h.fill('8'); await h.press('Tab'); await q.waitForTimeout(400); console.log('h8',JSON.stringify(await info()));
 await h.fill('0'); await h.press('Tab'); await q.waitForTimeout(400); console.log('h0',JSON.stringify(await info())); await h.fill('5'); await h.press('Tab'); await q.waitForTimeout(300);
 await add(); await q.evaluate(()=>{const s=cad3d.st; s.plates.push({...structuredClone(s.plates[0]),id:s.seq++,face:'in'},{...structuredClone(s.plates[0]),id:s.seq++,face:'free'}); cad3d.st=s;}); await q.waitForTimeout(400); console.log('重ね・内・単品',JSON.stringify(await info())); await q.reload(); await up(); console.log('再読込',JSON.stringify(await info()));
 // 前の版のデータ
 await q.evaluate(()=>{const s=cad3d.st,p=s.plates[0]; delete p.rim; p.profile=[{...p.profile[0],holes:p.profile[0].holes.slice(0,1)}]; p.hole=0; p.align='cyl'; s.plates=[p]; cad3d.st=s;}); await q.reload(); await up(); console.log('旧データ',JSON.stringify(await info()),await q.evaluate(()=>[cad3d.st.plates[0].align,cad3d.st.plates[0].hole]));
 await q.evaluate(()=>{const s=cad3d.st; s.door.side='L'; s.section.on=true; cad3d.st=s;}); await q.waitForTimeout(500); await q.screenshot({path:S+'fitsec.png'});
 await br.close(); })().catch(e=>{console.log('FAIL',e.message);process.exit(1)});
