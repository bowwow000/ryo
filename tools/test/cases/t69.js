// 3D: 扉に付けた板の面をクリックして開けた貫通の穴は、「そのボディだけ」ならその板だけに開く
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad3d/'); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.reload();
  await p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 60000 });
  const r = await p.evaluate(async () => {
    const C = window.cad3d, K = C.K, out = {}; const M = await import('#cases');
    const D = C.blank(); const s0 = M.caseStart('caseLA', 64); D.feats = [{ id: 1, type: 'lockset', name: 'L', cid: 'caseLA', door: true, T: 40, bs: 64, side: 'R', dims: s0.dims, prov: [] }]; D.seq = 2; C.reset(D);
    const lock = C.D.feats[0], t = C.TPL.find((x) => x.id === 'esc31'); C.addTemplate(t, 'out', lock); C.addTemplate(t, 'in', lock);
    const base = JSON.stringify(C.D), st = C.stateAt(C.end()), vols = () => Object.fromEntries([...C.stateAt(C.end()).bodies].map(([k, s]) => [k, +K.volumeOf(s).toFixed(1)])), v0 = vols();
    const outId = [...st.bodies.keys()].find((k) => C.D.names[k] && K.shapeInfo(st.bodies.get(k)).bb[0][1] < -20);
    const s = st.bodies.get(outId), fi = K.shapeInfo(s).faces.map((_, i) => K.faceInfo(s, i)), top = fi.reduce((m, f, i) => (f.n && f.n[1] < -0.9 && (m < 0 || f.area > fi[m].area) ? i : m), -1);
    const fr = K.frameFrom(fi[top].n, fi[top].c), l = K.toLocal(fr, [-64, fi[top].c[1], 30]), ref = K.makeRef(st, outId, 'face', top);
    for (const own of [true, undefined]) {
      const d = JSON.parse(base); d.feats.push({ id: d.seq++, type: 'hole', name: 'H', pos: [{ ref, u: l[0], v: l[1] }], kind: 'plain', d: 5, d2: 8, ang2: 90, h2: 3, all: true, depth: 10, skip: [], ...(own ? { own } : {}) });
      C.reset(d); const v = vols(); out[own ? 'own' : 'all'] = { err: C.hist.map((h) => h.error).filter(Boolean), cut: Object.keys(v0).filter((k) => Math.abs(v[k] - v0[k]) > 0.5).map((k) => (k === outId ? 'plate' : k)) };
    }
    return out; });
  console.log(JSON.stringify(r)); await b.close();
  if (r.own.err.length || r.own.cut.join() !== 'plate' || r.all.cut.length !== 4) { console.log('NG'); process.exit(1); } console.log('ok'); })();
