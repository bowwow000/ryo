// ============================================================
// 3D 版（cad3d/）との受け渡し。3D 版は ?embed=1 で開いた iframe の SKETCH を直接呼ぶ
// ============================================================
if (EMBED) {
  document.documentElement.classList.add('embed'); if (innerWidth <= 760) document.getElementById('palette').classList.add('collapsed');
  const draw0 = render;
  // 描くたびに見ている位置を知らせる（3D 側がカメラを合わせる）
  render = function () { draw0(); if (window.SKETCH?.onview) { const r = stage.getBoundingClientRect(); window.SKETCH.onview({ cx: view.cx, cy: view.cy, s: view.s, px: r.left + W / 2, py: r.top + H / 2, w: W, h: H }); } };
  // 文字は、立体にする時と同じ書体で見せる
  new FontFace('LSCAD Text', 'url(../cad3d/vendor/mplus1p-bold.ttf?v=1)').load().then((f) => { document.fonts.add(f); TEXT_FONT = '"LSCAD Text", ' + TEXT_FONT; _measureCtx = null; redraw(); }).catch((e) => console.error(e));
  window.SKETCH = {
    onview: null,
    start(d, v) {
      closeMenu(); tabs.length = 0; tabs.push(newTabRec('スケッチ', d)); tabIdx = 0; doc = d; fileName = 'スケッチ';
      ensureLayers(); undoStack.length = redoStack.length = 0; sel.clear(); hoverKey = null; settings.construction = false; settings.layerColor = false;   // 青 = まだ動く・黒 = 決まった（Fusion と同じ色分け）
      resize(); if (v) Object.assign(view, v);
      try { solveAll(); } catch (e) { console.error(e); }
      setTool('select'); reanalyze(); renderLayers(); updateRibbon(); redraw(); cv.focus();
    },
    get() { if (textDraft) closeTextEditor(true); setTool('select'); return JSON.parse(snapshot()); },
    size: () => ({ w: stage.clientWidth, h: stage.clientHeight }),
    fit: fitView,
    // スケッチ → DXF（投影した面の輪郭は出さない）
    dxf(d) { const keep = doc; try { doc = d; ensureLayers(); return exportDXF({ dims: false, textH: 2.5 }); } finally { doc = keep; } },
    // テンプレートを寸法・拘束つきの図面データにする
    template(id, part) {
      const keep = doc; let out;
      try { doc = newDoc(); buildTemplate(templateById(id), { part }); solveAll(); out = JSON.parse(snapshot()); } finally { doc = keep; }
      return out;
    },
  };
}
