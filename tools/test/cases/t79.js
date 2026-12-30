// MIWA の通電金具のテンプレート（製品に出る・拘束がそろう・図面の数字は紙に出て、測った値は出ない）
const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1300,height:900}});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});
await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const r=await p.evaluate(()=>TSUDEN_DATA.map(t=>{closeNewDialog();doc=newDoc();buildTemplate(t);const ok=solveAll();reanalyze();const a=[ok,analysis.dof,!!analysis.redundant];
  doc=newDoc();insertTemplate(t.id,true);reanalyze();return{id:t.id,a,dof:analysis.dof,cls:tplClsOf(t),mk:tplMakerOf(t),mark:tplMark(t)};}));
A.equal(r.length,7);for(const x of r){A.deepEqual(x.a,[true,0,false],JSON.stringify(x));A.equal(x.dof,2,x.id);A.equal(x.cls+x.mk+x.mark,'prodMIWA目安あり');}
// 紙に出る寸法
const nums=(id)=>p.evaluate(id=>{closeNewDialog();doc=newDoc();insertTemplate(id,true);const s=buildPrintSVG(printLayout(),{});return[...s.matchAll(/>\(?(\d+(?:\.\d+)?)\)?</g)].map(m=>m[1]);},id);
const k=await nums('miwaTEK9CC');for(const n of ['160','25','42','20','118'])A(k.includes(n),'TEK '+n);for(const n of ['84','73','43'])A(!k.includes(n),'TEK 灰色 '+n);
const w=await nums('miwaTEWL9CC');for(const n of ['160','140','10','25','21','3','118'])A(w.includes(n),'TEWL '+n);
const d=await nums('miwaTED8CC');A.deepEqual([...new Set(d)].sort(),['114','134']);
// 「TEK-9」で探せる
await p.evaluate(()=>{closeNewDialog();tplCls='prod';tplMaker='';templateDialog();});await p.fill('#new-dlg [name=q]','TEK-9CC');await p.waitForTimeout(200);
A.equal(await p.locator('#new-dlg input[name=t]').count(),1);
console.log('ok');await b.close()})().catch(e=>{console.log(e.message,e.stack.split('\n').find(l=>/t79/.test(l)));process.exit(1)})
