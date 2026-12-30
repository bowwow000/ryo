// 0.60.0: ART の制御盤・コントローラー・リーダーのテンプレート（製品に出る・拘束がそろう・置くと動かせる・紙に出る寸法）
const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1300,height:900}});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});
await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const r=await p.evaluate(()=>TEMPLATES.filter(t=>t.dev&&t.id.startsWith('art')).map(t=>{doc=newDoc();buildTemplate(t);const ok=solveAll();reanalyze();const ds=Object.values(doc.cons).filter(c=>c.noPrint).length;
  return{id:t.id,ok,dof:analysis.dof,red:analysis.redundant,cls:tplClsOf(t),mk:tplMakerOf(t),gray:ds};}));
A.equal(r.length,21);for(const x of r)A(x.ok&&x.dof===0&&!x.red&&x.cls==='prod'&&x.mk==='ART',JSON.stringify(x));
// 今の図面に置く（まとめて動かせる = 自由度 2）。外の大きさは図面の数字どおり
const q=await p.evaluate(()=>['artBANFs01','artT3830SA'].map(id=>{closeNewDialog();doc=newDoc();insertTemplate(id,true);reanalyze();const t=TEMPLATES.find(x=>x.id===id),xs=Object.values(doc.ents).filter(e=>e.type==='line').flatMap(e=>[doc.pts[e.a],doc.pts[e.b]]);
  const y=xs.map(v=>v.y);return[analysis.dof,Math.round(Math.max(...y)-Math.min(...y)),t.dev.H];}));
for(const x of q){A.equal(x[0],2);A.equal(x[1],x[2]);}
// 測った値の寸法（灰色）は紙に出ない
const d=await p.evaluate(()=>{closeNewDialog();doc=newDoc();insertTemplate('artR2810',true);const m=Object.values(doc.cons).filter(c=>c.noPrint).length,all=buildPrintSVG(printLayout(),{});return[m>0,/138\.3/.test(all),/>150</.test(all)];});
A.deepEqual(d,[true,false,true]);
// 選ぶ画面: 製品 → メーカー ART。スマホの幅でも横にはみ出さない
for(const w of [1300,390]){await p.setViewportSize({width:w,height:844});await p.evaluate(()=>{closeNewDialog();tplCls='prod';tplMaker='ART';templateDialog();});await p.waitForTimeout(300);
  A.equal(await p.locator('#new-dlg input[name=t]').count()>=21,true);A(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await p.screenshot({path:`shots/t76-${w}.png`});}
console.log('ok');await b.close()})().catch(e=>{console.log(e.message,e.stack.split('\n').find(l=>/t76/.test(l)));process.exit(1)})
