// ============================================================
// 3D 版（cad3d/）との受け渡し。3D 版は ?embed=1 で開いた iframe の SKETCH を直接呼ぶ
// ============================================================
if (EMBED) {
  document.documentElement.classList.add('embed'); if (innerWidth <= 760 || innerHeight <= 420) document.getElementById('palette').classList.add('collapsed');
  const draw0 = render;
  // 描くたびに見ている位置を知らせる（3D 側がカメラを合わせる）
  // グリッドは 3D 側が、立体の下に描く（立体と重なる所には出さない）。ここでは線の位置だけ決める（正面向きの画面の px。正面なら px にそろえてくっきり見せる）
  let grid = null;
  drawGrid = function () {
    const { step, major } = gridStep(), b = seenBox(), tl = toW(b.x0, b.y0), br = toW(b.x1, b.y1), q = (v) => (TILT ? v : Math.round(v) + 0.5), sets = [];
    for (const [st, color] of [[step, COL.grid1], [major, COL.grid2]]) {
      if (st * view.s < 6) continue; const l = [];
      for (let x = Math.ceil(tl.x / st) * st; x <= br.x; x += st) { const sx = q(toS({ x, y: 0 }).x); l.push([sx, b.y0, sx, b.y1]); }
      for (let y = Math.ceil(br.y / st) * st; y <= tl.y; y += st) { const sy = q(toS({ x: 0, y }).y); l.push([b.x0, sy, b.x1, sy]); }
      sets.push({ color, l });
    }
    grid = { key: [view.cx, view.cy, view.s, W, H, TILT ? [b.x0, b.y0, b.x1, b.y1] : ''].join(), sets };
  };
  render = function () { grid = null; draw0(); if (window.SKETCH?.onview) { const r = stage.getBoundingClientRect(); window.SKETCH.onview({ cx: view.cx, cy: view.cy, s: view.s, px: r.left + W / 2, py: r.top + H / 2, w: W, h: H, grid, tilt: TILT && { ...TILT } }); } };
  // 文字は、立体にする時と同じ書体で見せる
  new FontFace('LSCAD Text', 'url(../cad3d/vendor/mplus1p-bold.ttf?v=1)').load().then((f) => { document.fonts.add(f); TEXT_FONT = '"LSCAD Text", ' + TEXT_FONT; _measureCtx = null; redraw(); }).catch((e) => console.error(e));
  // 線の色: レイヤーが 1 枚のうちは 青 = まだ動く・黒 = 決まった（Fusion と同じ）。2 枚以上ならレイヤーの色。パレットで選んだら、その方を覚える（2D 版の設定とは別）
  const COLOR_KEY = 'sketchcad.embed.layerColor', colorBox = document.querySelector('[data-setting="layerColor"]');
  const skColor = () => { let v = null; try { v = localStorage.getItem(COLOR_KEY); } catch { /* */ } colorBox.checked = settings.layerColor = v ? v === '1' : doc.layers.filter((l) => !l.frame).length > 1; };
  colorBox.addEventListener('change', () => { try { localStorage.setItem(COLOR_KEY, colorBox.checked ? '1' : '0'); } catch { /* */ } });
  // まだ動く線のふちどりは、スケッチでは最初からオン（2D 版は、取り込んだ図面が青くなるので最初はオフ。設定も別）
  const MARK_KEY = 'sketchcad.embed.freeMark', markBox = document.querySelector('[data-setting="freeMark"]'); settings.freeMark = true; try { settings.freeMark = localStorage.getItem(MARK_KEY) !== '0'; } catch { /* */ } markBox.checked = settings.freeMark;
  markBox.addEventListener('change', () => { try { localStorage.setItem(MARK_KEY, markBox.checked ? '1' : '0'); } catch { /* */ } });
  const lay0 = renderLayers; renderLayers = function () { lay0(); const was = settings.layerColor; skColor(); if (was !== settings.layerColor) redraw(); };
  window.SKETCH = {
    onview: null,
    onhelp: null, help: () => helpDialog(),   // 使い方: 3D の画面を開く／スケッチの道具の方を開く
    onturn: null,   // Shift+ドラッグ: ('start', 画面の x, y)・('move', 動いた dx, dy)
    setTilt(t) { TILT = t; redraw(); },   // 斜めから見る見せ方（app.js の TILT。null = 正面）
    // 正面に戻し終えた: ずらした分は、見ている位置に直す
    front() { if (!TILT) return; view.cx -= TILT.x / view.s; view.cy += TILT.y / view.s; TILT = null; redraw(); },
    center() { const p = Object.values(doc.pts), x = p.map((q) => q.x), y = p.map((q) => q.y); return [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2]; },   // 描いた物のまん中
    start(d, v) {
      TILT = null;
      closeMenu(); tabs.length = 0; tabs.push(newTabRec('スケッチ', d)); tabIdx = 0; doc = d; fileName = 'スケッチ';
      ensureLayers(); undoStack.length = redoStack.length = 0; sel.clear(); hoverKey = null; settings.construction = false; skColor();
      resize(); if (v) Object.assign(view, v);
      try { solveAll(); } catch (e) { console.error(e); }
      setTool('select'); reanalyze(); renderLayers(); updateRibbon(); redraw(); cv.focus();
    },
    get() { if (textDraft) closeTextEditor(true); setTool('select'); return JSON.parse(snapshot()); },
    peek: () => snapshot(),   // 描きかけの中身を見るだけ（3D 版が、読み込み直しに備えて残す）
    size: () => ({ w: stage.clientWidth, h: stage.clientHeight }),
    fit: fitView,
    // スケッチ → DXF（投影した面の輪郭は出さない）
    dxf(d) { const keep = doc; try { doc = d; ensureLayers(); return exportDXF({ dims: false, textH: 2.5 }); } finally { doc = keep; } },
    // 2D 版の図面 → スケッチ。見えている線・円・円弧・文字を、寸法・拘束ごと写す（ids = 図形を絞るとき）。形がなければ null
    // info.shift = まん中を原点に置くために動かした量
    take(d, ids, info = {}) {
      info.shift = { x: 0, y: 0 };
      const keep = doc, want = ids && new Set(ids);
      try {
        doc = d; ensureLayers();
        const hid = (id) => { const l = doc.layers.find((x) => x.id === id); return !!l && (l.frame || l.visible === false); };
        for (const id in doc.ents) { const e = doc.ents[id]; if (!['line', 'circle', 'arc', 'text'].includes(e.type) || !entVisible(e) || entLayer(e).frame || (want && !want.has(id))) delete doc.ents[id]; }
        for (const id in doc.pts) if (id !== 'O' && doc.pts[id].user && hid(doc.pts[id].layer) && !Object.values(doc.ents).some((e) => entPts(e).includes(id))) delete doc.pts[id];
        cleanup(); const l = Object.values(doc.ents); if (!l.some((e) => !e.cons)) return null;
        // 図形に付かない点は、残した図形と寸法・拘束でつながるものだけ残す
        const use = new Set(l.flatMap(entPts)); for (let n = -1; n !== use.size;) { n = use.size; for (const id in doc.cons) { const c = doc.cons[id], q = conPts(c); if (conEnts(c).length || q.some((p) => p !== 'O' && use.has(p))) q.forEach((p) => use.add(p)); } }
        for (const id in doc.pts) if (id !== 'O' && !use.has(id)) delete doc.pts[id]; cleanup();
        // 原点から決めた図面は位置もそのまま。決めていない図面は、まん中を原点に置く
        if (!use.has('O')) {
          const b = [Infinity, Infinity, -Infinity, -Infinity], add = (p, r = 0) => { b[0] = Math.min(b[0], p.x - r); b[1] = Math.min(b[1], p.y - r); b[2] = Math.max(b[2], p.x + r); b[3] = Math.max(b[3], p.y + r); }, sh = l.filter((e) => e.type !== 'text');
          for (const e of sh.length ? sh : l) if (e.type === 'circle') add(PT(e.c), e.r); else if (e.type === 'text') add(PT(e.p)); else { add(PT(e.a)); add(PT(e.b)); }
          const x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2; info.shift = { x, y }; for (const id in doc.pts) if (id !== 'O') { doc.pts[id].x -= x; doc.pts[id].y -= y; }
        }
        doc = { ...newDoc(), nid: doc.nid, pts: doc.pts, ents: doc.ents, cons: doc.cons };   // レイヤーは 1 枚にまとめる
        for (const e of l) e.layer = doc.curLayer; for (const id in doc.pts) if (doc.pts[id].layer) doc.pts[id].layer = doc.curLayer;
        return JSON.parse(snapshot());
      } finally { doc = keep; }
    },
    // 図面データ（take の戻り値）を、描いているスケッチに貼り付ける。置く場所はクリックで決める（Enter なら at だけずらす = 図面の全部を入れたときと同じ位置）
    paste(d, at) {
      const keep = doc; try { doc = d; ensureLayers(); const ids = Object.keys(doc.ents); clipboard = extract(ids, linkedPts(ids, [], true)); } finally { doc = keep; } delete clipboard.layers; clipboard.at = at;
      const p = Object.values(clipboard.pts), r = Object.values(clipboard.ents).reduce((m, e) => Math.max(m, e.type === 'circle' ? e.r : 0), 0), xs = p.map((q) => q.x), ys = p.map((q) => q.y);
      const s = Math.min((W - 80) / (Math.max(...xs) - Math.min(...xs) + 2 * r + 1), (H - 80) / (Math.max(...ys) - Math.min(...ys) + 2 * r + 1)) * 0.8; if (s < view.s) view.s = Math.max(0.05, s);   // 貼り付ける図面が画面に収まるように
      pasteClip(); redraw(); cv.focus();
      toast('貼り付ける場所をクリックしてください。Enter なら 2D の図面と同じ位置');
    },
    onpasted: null, onpastekey: null,   // 貼り付けた・何もコピーしていないのに Ctrl+V を押した
    // 3D の練習（cad3d/js/lesson.js）: 描いている物（d があればその図面）の大きさと文字・見本の板・次に触る所の案内（fn = 手順の sk。null で消す）
    lessonModel(d) { const keep = doc; try { if (d) { doc = d; ensureLayers(); } return { ...lessonModel(), text: Object.values(doc.ents).filter((e) => e.type === 'text').map((e) => ({ str: e.str, h: e.h })) }; } finally { doc = keep; } },
    lessonDoc({ W: w, H: h, holes, inW }) { const keep = doc; try { doc = newDoc(); buildTemplate({ id: 'lesson', name: '練習', outline: { type: 'rect', W: w, H: h }, cornerR: 0, features: holes.map(([x, y, d]) => ({ type: 'circle', d, x, y })), screws: false });
      for (const c of Object.values(doc.cons)) if (c.type === 'hdist' || c.type === 'vdist') { if (c.ref) { delete c.ref; if (inW && c.type === 'hdist') c.pos = { t: 0, h: -inW }; } else if (c.p !== 'O') delete doc.cons[c.id]; }   // 右と上の残りの寸法の代わりに、全体の幅・高さを直せるようにする。inW = 幅の寸法を板の中に書く（スマホで上の欄に隠れないように）
      for (const k in doc.ents) if (ENT(k).type === 'text') delete doc.ents[k]; cleanup(); solveAll(); return JSON.parse(snapshot()); } finally { doc = keep; } },
    lessonFace(d) { const keep = doc; try { if (d) { doc = d; ensureLayers(); } return lsFace(); } finally { doc = keep; } },   // 面に描いたスケッチの、面の輪郭と描いた物
    lessonOn(v) { if (lesson3d !== v) { lesson3d = v; redraw(); } },   // 練習の間だけ、寸法などを見えるようにする
    lessonGuide(fn) {
      if (!fn) { if (lesson) { lesson = null; lessonGlow(null); redraw(); } return null; }
      lesson ||= { l: { id: '3d', steps: [{}] }, tab: null, i: 0 };
      const kit = { lsTop, lsLeft, lsZ, lsP, lsPut, lsCorner, lsDimAt, face: lsFace,
        con: (type, m) => ({ b: 'con', icon: tool.name === 'con' && tool.arg === type ? null : 'con-' + type, m }),   // 拘束のアイコン
        had: (ids) => { const c = Object.values(doc.cons).find((q) => isDim(q) && !q.ref && ids.every((i) => [q.p, q.q, q.e, q.f].includes(i))); return c && { w: dimLabel(c), n: dimText(c) }; }, at: (x, y) => { const p = Object.values(doc.pts).filter((q) => q.layer === 'LP' || Object.values(doc.ents).some((e) => e.layer === 'LP' && entPts(e).includes(q.id))); return { x: Math.min(...p.map((q) => q.x)) + x, y: Math.min(...p.map((q) => q.y)) + y }; },
        edit: () => { const b = $('#text-edit'); return b && { ta: b.querySelector('textarea'), text: b.querySelector('textarea').value, hi: b.querySelector('[data-k=h]'), h: evalExpr(b.querySelector('[data-k=h]').value), ok: b.querySelector('.ok') }; } };
      lesson.l.steps[0].g = (m) => fn(m, kit); const q = lessonGuide(); lessonGlow(q.icon, q.el); redraw(); const s = q.cur && lsScr(q.cur).map(toV), e = s && (s[1] || s[0]), r = cv.getBoundingClientRect(); return { say: q.say, at: s && { x: (s[0].x + e.x) / 2 + r.left, y: (s[0].y + e.y) / 2 + r.top } };
    },
    // テンプレートを寸法・拘束つきの図面データにする
    template(id, part) {
      const keep = doc; let out;
      try { doc = newDoc(); buildTemplate(templateById(id), { part }); solveAll(); out = JSON.parse(snapshot()); } finally { doc = keep; }
      return out;
    },
  };
}
