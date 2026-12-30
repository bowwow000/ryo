const { chromium } = require('playwright'); (async()=>{ const br=await chromium.launch(); const p=await br.newPage(); p.on('pageerror',e=>console.log('E',e.message)); await p.goto('http://localhost:8123/cad/'); await p.waitForTimeout(300);
 console.log(await p.evaluate(()=>CASE_TPL.map(t=>{ insertTemplate(t.id,true); const q=t.lock,k=q.strike;
  const ls=Object.values(doc.ents).filter(e=>e.type==='line'&&!e.cons).map(e=>[PT(e.a),PT(e.b)]).sort((a,b)=>Math.min(a[0].x,a[1].x)-Math.min(b[0].x,b[1].x));
  const g=[]; let R=-1e9; for(const l of ls){const a=Math.min(l[0].x,l[1].x),b=Math.max(l[0].x,l[1].x); if(a>R+5)g.push([]); g[g.length-1].push(...l); R=Math.max(R,b);} // 左から ストライク・フロント・ケース
  const y=g.slice(0,2).map(v=>[Math.min(...v.map(p=>p.y)),Math.max(...v.map(p=>p.y))]), down=y[1][1]-y[0][1],H=y[0][1]-y[0][0], ok=Math.abs(down-k.down)+Math.abs(H-k.H)+Math.abs(y[1][1]-y[1][0]-q.front.H)<.01;
  return [t.id,ok?'OK':'NG',down.toFixed(2),H.toFixed(2),t.notes.find(n=>n.includes('すき間'))?.split('\n')[1]].join(' ');}).join('\n')));
 await br.close(); })().catch(e=>{console.log('FAIL',e.message.slice(0,400));process.exit(1)});
