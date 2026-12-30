const { chromium } = require('playwright');
const B='http://localhost:8123';
(async()=>{
 const br=await chromium.launch(); const out=(k,v)=>console.log(k,'=>',JSON.stringify(v));
 const open=async(ctx,u='/cad/')=>{const p=await ctx.newPage(); p.on('pageerror',e=>console.log('PAGEERROR',e.message)); await p.goto(B+u); await p.waitForTimeout(500); return p;};
 // 1 ルートSWと3D版
 { const c=await br.newContext(); const p=await c.newPage(); await p.goto(B+'/'); await p.waitForTimeout(500); await p.evaluate(()=>navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready)); await p.waitForTimeout(1500);
   const q=await c.newPage(); await q.goto(B+'/cad3d/'); await q.waitForTimeout(1500); out('1 cad3d title (現場ピンの後)',await q.title());
   const r=await c.newPage(); await r.goto(B+'/'); out('1b その後の現場ピン title',await r.title());
   const s=await c.newPage(); await s.goto(B+'/preview/cad3d/').catch(()=>{}); out('1c preview/cad3d title',await s.title()); await c.close(); }
 const c=await br.newContext({viewport:{width:1300,height:850}});
 let p=await open(c);
 // 2 ありえない寸法
 out('2 toast on impossible dim',await p.evaluate(()=>{ doc=newDoc(); const a=addPt(0,0),b=addPt(10,0),d=addPt(5,5); const l1=addLine(a,b),l2=addLine(b,d),l3=addLine(d,a);
   addCon({type:'dist',p:a,q:b,v:10}); addCon({type:'dist',p:b,q:d,v:G.dist(PT(b),PT(d))}); const k=addCon({type:'dist',p:d,q:a,v:G.dist(PT(d),PT(a))}); solveAll(); reanalyze(); document.getElementById('toast').textContent=''; const r=setDimValue(k,500); return {r,toast:document.getElementById('toast').textContent,v:doc.cons[k].v}; }));
 // 3 移動ツールで注記だけ動かす
 out('3 move note only',await p.evaluate(()=>{ insertTemplate(TEMPLATES[0].id,true); const e=Object.values(doc.ents).find(e=>e.type==='text'); const x0=PT(e.p).x; sel=new Set(['e:'+e.id]); setTool('move'); const o=settings.osnap; const s=toS({x:-300,y:-300}),t=toS({x:-250,y:-300});
   tool.down({button:0},s.x,s.y); tool.down({button:0},t.x,t.y); return {moved:PT(e.p).x-x0}; }));
 // 4 原点から切り離して動かす→注記
 out('4 detach origin, note follow',await p.evaluate(()=>{ insertTemplate(TEMPLATES[0].id,true); const e=Object.values(doc.ents).find(e=>e.type==='text'); detachPoint('O'); return {follow:PT(e.p).follow}; }));
 // 5 コピペの注記
 out('5 copied note follow',await p.evaluate(()=>{ insertTemplate(TEMPLATES[0].id,true); selectAll(); const cl=extract([...sel].map(k=>k.slice(2))); const ids=insertClip(cl,200,0); const e=ids.map(i=>doc.ents[i]).find(e=>e.type==='text'); return {follow:PT(e.p).follow||null}; }));
 // 6 保存容量
 await p.evaluate(()=>{ localStorage.clear(); }); await p.reload(); await p.waitForTimeout(400);
 out('6 quota',await p.evaluate(()=>{ doc=newDoc(); addLine(addPt(0,0),addPt(1,1)); reanalyze(); autosave(); document.getElementById('toast').textContent='';
   commit(()=>{ for(let i=0;i<21000;i++) addText(addPt(i,0,{anno:true}),'abcdefghij',3); }); const t=tabs[tabIdx]; return {docMB:(snapshot().length/1e6).toFixed(2),savedTab:(localStorage.getItem(tabDocKey(t))||'').length, savedDoc:(localStorage.getItem(DOC_KEY)||'').length, toast:document.getElementById('toast').textContent}; }));
 await p.reload(); await p.waitForTimeout(800); out('6b after reload ents',await p.evaluate(()=>Object.keys(doc.ents).length));
 await p.evaluate(()=>localStorage.clear()); await c.close();
 // 7 二つの窓
 { const c=await br.newContext({viewport:{width:1300,height:850}}); const a=await open(c), b=await open(c);
  const add=(pg,n)=>pg.evaluate(n=>{ newTab(n); commit(()=>{addLine(addPt(0,0),addPt(9,9));}); },n);
  await add(a,'A図'); await add(b,'B図'); await a.close(); await b.close(); const d=await open(c); out('7 二つの窓で作ったタブ→開き直し',await d.evaluate(()=>tabs.map(t=>t.name))); await c.close(); }
 // 8 DXF のブロック
 { const c=await br.newContext(); const p=await open(c); out('8 INSERT/ELLIPSE',await p.evaluate(()=>{ const t=['0','SECTION','2','BLOCKS','0','BLOCK','2','B1','10','0','20','0','0','LINE','8','0','10','0','20','0','11','10','21','0','0','ENDBLK','0','ENDSEC','0','SECTION','2','ENTITIES','0','LINE','8','0','10','0','20','0','11','5','21','5','0','INSERT','8','0','2','B1','10','100','20','0','0','ELLIPSE','8','0','10','0','20','0','11','10','21','0','40','0.5','41','0','42','6.283','0','ENDSEC','0','EOF'].join('\n'); return importDXF(t).length; }));
 // 9 タッチの中断
 out('9 pointercancel mid drag',await p.evaluate(()=>{ doc=newDoc(); const a=addPt(0,0),b=addPt(50,0); const l=addLine(a,b); reanalyze(); setTool('select'); undoStack.length=0; const s=toS({x:25,y:0}); const ev=(t,x,y,b)=>{const r=cv.getBoundingClientRect(); cv.dispatchEvent(new PointerEvent(t,{pointerId:7,pointerType:'touch',clientX:r.left+x,clientY:r.top+y,buttons:b,button:0,bubbles:true}));};
   ev('pointerdown',s.x,s.y,1); ev('pointermove',s.x+10,s.y+10,1); ev('pointermove',s.x+40,s.y+40,1); const mid=PT(a).x; ev('pointercancel',s.x+40,s.y+40,0); return {mid,afterCancel:PT(a).x,undo:undoStack.length}; })); await c.close(); }
 await br.close();
})();
