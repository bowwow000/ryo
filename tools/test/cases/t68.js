// 3D の穴: スケッチの点の穴は材料のある側へ開く／「そのボディだけ」は扉・ケース・反対側の板に開けない／前の版の穴は形が変わらない
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad3d/'); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.reload();
  await p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 60000 });
  const r = await p.evaluate(async () => {
    const C = window.cad3d, K = C.K, out = {};
    const mkd = (fn) => { const keep = doc; let d; try { doc = newDoc(); fn(); d = JSON.parse(JSON.stringify(doc)); } finally { doc = keep; } return d; };
    let pid; const d = mkd(() => { const a = addPt(0, 0), b2 = addPt(40, 0), c = addPt(40, 30), e = addPt(0, 30); addLine(a, b2); addLine(b2, c); addLine(c, e); addLine(e, a); pid = addPt(10, 10, { user: true }); });
    const g = C.regionsOf(d)[0], sk = { id: 1, type: 'sketch', name: 'S', plane: { kind: 'origin', p: 'XY' }, doc: d }, ex = (id, dist, extra = {}) => ({ id, type: 'extrude', name: 'E' + id, profiles: [{ sk: 1, ents: g.ents, pt: g.pt }], mode: 'one', all: false, dist, dist2: 0, op: 'new', ...extra });
    const hole = (id, extra = {}) => ({ id, type: 'hole', name: 'H', pos: [{ sk: 1, pt: pid }], kind: 'plain', d: 5, d2: 8, ang2: 90, h2: 3, all: true, depth: 10, skip: [], ...extra });
    const run = (feats) => { const D = C.blank(); D.feats = feats; D.seq = 9; C.reset(D); const st = C.stateAt(C.end()); return { err: C.hist.map((h) => h.error).filter(Boolean), vol: Object.fromEntries([...st.bodies].map(([k, s]) => [k, +K.volumeOf(s).toFixed(2)])) }; };
    // 1) 板を上へ・下へ押し出し、スケッチの点に貫通の穴
    out.up = run([sk, ex(2, 10), hole(3)]); out.down = run([sk, ex(2, -10), hole(3)]);
    // 2) 皿穴も、上へ押し出した板で入口が点の側に来る（点の高さ z=0 で大きい径）
    out.csk = run([sk, ex(2, 10), hole(3, { kind: 'csk', d2: 9 })]);
    // 3) 板が 3 枚重なっている（z 0〜2、5〜7、10〜12）。点は 1 枚目の下の面
    const ofs = (id, z) => ({ id, type: 'move', name: 'M', bodies: ['b' + (id - 1)], d: [0, 0, z], rot: [0, 0, 0], copy: false });
    const three = [sk, ex(2, 2), ex(3, 2), ofs(4, 5), ex(5, 2), ofs(6, 10)];
    out.all = run([...three, hole(7)]); out.own = run([...three, hole(7, { own: true })]);
    // 4) 画面から作る穴は、最初から「そのボディだけ」。前の版の穴を開き直すと「通る所すべて」
    C.reset(Object.assign(C.blank(), { feats: [sk, ex(2, 10)], seq: 3 })); C.startCmd('hole'); out.newOwn = C.cmd.feat.own; out.seg = [...document.querySelectorAll('#cmd [data-seg=own]')].map((x) => x.textContent + (x.classList.contains('on') ? '*' : '')); C.endCmd(false);
    C.reset(Object.assign(C.blank(), { feats: [sk, ex(2, 10), hole(3)], seq: 4 })); C.startCmd('hole', C.D.feats[2]); out.oldOwn = C.cmd.feat.own; C.endCmd(false);
    return out; });
  console.log(JSON.stringify(r));
  const full = +(Math.PI * 6.25 * 10).toFixed(2), plate = 40 * 30 * 2, one = Math.PI * 6.25 * 2, near = (a, b2, e = 0.05) => Math.abs(a - b2) < e, bad = [];
  if (r.up.err.length || !near(12000 - r.up.vol.b2, full)) bad.push('上へ押し出した板の穴');
  if (r.down.err.length || !near(12000 - r.down.vol.b2, full)) bad.push('下へ押し出した板の穴');
  if (r.csk.err.length || !(12000 - r.csk.vol.b2 > full + 20)) bad.push('皿穴');
  if (!['b2', 'b3', 'b5'].every((k) => near(plate - r.all.vol[k], one))) bad.push('前の版の穴（通る所すべて）');
  if (!near(plate - r.own.vol.b2, one) || !near(r.own.vol.b3, plate) || !near(r.own.vol.b5, plate)) bad.push('そのボディだけ');
  if (r.newOwn !== true || r.oldOwn !== false || r.seg.join() !== 'そのボディ*,通る所すべて') bad.push('画面の選び方');
  await b.close(); if (bad.length) { console.log('NG ' + bad.join(' / ')); process.exit(1); } console.log('ok'); })();
