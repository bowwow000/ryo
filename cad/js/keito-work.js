'use strict';
// ============================================================
// 系統図の操作: 施工区分（建築・電気・システムなど）の色分けと、表の行の画面（データと描き方は keito.js）
// ============================================================
let ktKbNow = 'k2';   // 最後に選んだ区分（'' = 区分なし）
const ktKbOk = (e) => !!e && (e.type === 'sym' || e.type === 'wire' || e.type === 'text') && entEditable(e);
function ktSetKb(ids, kb) { for (const id of ids) { const e = ENT(id); if (!ktKbOk(e)) continue; if (kb) { ktToLayer(e, kb); entLayer(e).visible = true; } else { if (entLayer(e).kb) e.layer = ktPlain(); delete e.kb; } } }
// 施工区分ごとに、同じ名前・同じ色のレイヤーを使う（layer.kb = 区分の id）。色とレイヤーが、いつもそろうように
const ktPlain = () => { if (!layerById(doc.curLayer).kb) return doc.curLayer; const l = doc.layers.find((x) => !x.kb && !x.frame); if (l) return l.id; const n = { id: nid('L'), name: '0', aci: 7, visible: true, locked: false }; doc.layers.push(n); return n.id; };   // 区分のない物のレイヤー
function ktToLayer(e, kb) {
  e.kb = kb; if (entLayer(e).kb === kb) return; const k = ktKind(kb); let l = doc.layers.find((x) => x.kb === kb);
  if (!l) {
    l = doc.layers.find((x) => x.name === k.n && !x.kb && !x.frame && x.aci === k.aci);   // 前から同じ名前・同じ色のレイヤーがあれば、それを使う
    if (!l) { let n = k.n; for (let i = 2; doc.layers.some((x) => x.name === n); i++) n = `${k.n} (${i})`; l = { id: nid('L'), name: n, aci: k.aci, visible: true, locked: false }; doc.layers.push(l); } l.kb = kb;
  }
  e.layer = l.id;
}
// 図形の区分とレイヤーをそろえる（変更のたび・図面を開いたとき）。区分のレイヤーに入れた図形は、その区分になる
function ktKbSync() {
  for (const l of [...doc.layers]) if (l.kb && !ktKind(l.kb)) { delete l.kb; if (l.id !== doc.curLayer && !Object.values(doc.ents).some((e) => e.layer === l.id)) doc.layers = doc.layers.filter((x) => x !== l); }
  for (const id in doc.ents) {
    const e = doc.ents[id]; if (!['sym', 'wire', 'text'].includes(e.type)) continue; const l = entLayer(e);
    if (l.kb) e.kb = l.kb; else if (ktKind(e.kb)) ktToLayer(e, e.kb);
  }
}
// レイヤーの名前・色を変えたら、区分も同じに。逆も
function ktLayerEdited(l, was) {
  const k = l.kb && ktKind(l.kb); if (!k) return; doc.ktk = ktKinds().map((x) => (x.id !== k.id ? { ...x } : { ...x, aci: l.aci, n: was && was === x.n ? l.name : x.n })); for (const x of doc.layers) if (x.kb === l.kb) x.aci = l.aci;
}
function ktKindsEdited(old) { for (const l of doc.layers) { const k = l.kb && ktKind(l.kb); if (!k) continue; l.aci = k.aci; const o = old.find((x) => x.id === k.id); if (o && l.name === o.n && !doc.layers.some((x) => x.name === k.n)) l.name = k.n; } }
// 同じ記号・同じ配線種（電源は電源どうし）。文字は 1 つずつ
const ktSameKey = (e) => (e.type === 'sym' ? 's' + ktKey(e) : e.type === 'wire' ? `w${e.w || ''}|${/^AC/i.test(e.to || '')}` : 'e' + e.id);
function ktAlike(ids) { const ks = new Set(ids.map((id) => ktSameKey(ENT(id)))); return Object.values(doc.ents).filter((e) => ktKbOk(e) && ks.has(ktSameKey(e))).map((e) => e.id); }
let ktKbAll = true;
TOOLS.ktkb = () => {
  const paintIn = (q) => { const l = ktKbAll ? ktInAlike(q) : [q]; if (l.every((v) => (ktKind(ktIns(ENT(v.id))[v.i].kb)?.id || '') === ktKbNow)) return; if (commit(() => ktInPaint(l, ktKbNow))) bar(); };
  let overIn = null;   // 線の途中の記号
  let own = [...sel].filter((k) => k[0] === 'e' && ktKbOk(ENT(k.slice(2)))).map((k) => k.slice(2)), over = null;
  const paint = (ids) => { const l = ktKbAll ? ktAlike(ids) : ids; if (l.every((id) => (ktKind(ENT(id).kb)?.id || '') === ktKbNow)) return; if (commit(() => ktSetKb(l, ktKbNow))) bar(); };
  const bar = () => {
    if (ktKbNow && !ktKind(ktKbNow)) ktKbNow = ktKinds()[0]?.id || '';
    const l = Object.values(doc.ents).filter((e) => entVisible(e)), none = (t) => l.filter((e) => e.type === t && !ktKind(e.kb)).length, s = none('sym') + ktInAll().filter(({ e, x }) => entVisible(e) && !ktKind(x.kb)).length, w = none('wire');
    const d = ktBar(`<h4>施工区分を選ぶ</h4>${own.length ? `<p class="kt-own">選んだ ${own.length} 個に付ける区分を押してください</p>` : ''}<div class="kt-l kt-k">${[...ktKinds(), { id: '', n: '区分なし' }].map((k) => `<button type="button" data-k="${escHtml(k.id)}" aria-pressed="${!own.length && k.id === ktKbNow}"><i style="background:${k.id ? aciHex(k.aci) : 'none'}"></i><span>${escHtml(k.n)}</span></button>`).join('')}</div>
      <label class="ck"><input type="checkbox"${ktKbAll ? ' checked' : ''}> 同じ記号・同じ配線種もまとめて</label>${s + w ? `<p class="kt-own">区分なし: ${[s && `記号 ${s} 個`, w && `配線 ${w} 本`].filter(Boolean).join('・')}</p>` : ''}<button type="button" class="kt-ed">施工区分を足す・直す…</button>`);
    d.querySelector('input').addEventListener('change', (ev) => { ktKbAll = ev.target.checked; });
    d.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return; if (b.className === 'kt-ed') { ktKindDialog(); return; }
      ktKbNow = b.dataset.k; const ids = own; own = []; sel.clear(); if (ids.length) paint(ids); bar(); setHint(T.hint); redraw(); cv.focus();
    });
  };
  const hit = (sx, sy) => pick(sx, sy, { pts: false, glyphs: false, dims: false, entFilter: ktKbOk })?.slice(2) || null;
  const T = {
    get hint() { return own.length ? '左の欄で区分を選ぶと、選んだ図形に色が付きます／Esc で終わり' : '左の欄で区分を選び、記号・配線・文字をクリックすると、その区分のレイヤーに移り、色が付きます／Esc で終わり'; },
    start: bar, stop: ktBarOff, reset() { own = own.filter((id) => ENT(id)); bar(); },
    move(sx, sy) { overIn = ktInHit(sx, sy); over = overIn ? null : hit(sx, sy); hoverKey = over ? 'e:' + over : null; redraw(); },
    down(ev, sx, sy) { if (ev.button !== 0) return; const q = ktInHit(sx, sy); if (q) { own = []; sel.clear(); paintIn(q); bar(); setHint(T.hint); redraw(); return; } const id = hit(sx, sy); if (!id) return; own = []; sel.clear(); paint([id]); bar(); setHint(T.hint); redraw(); },
    draw() { if (overIn && mouse.inside) ktInRing(overIn, true); },
  };
  return T;
};

// ---------- 区分の名前と色 ----------
function ktKindDialog() {
  const used = new Set(Object.values(doc.ents).flatMap((e) => [e.kb, ...ktIns(e).map((x) => x.kb), ...(e.type === 'work' ? (e.rows || []).flatMap((r) => r.k || []) : [])]).filter(Boolean));
  const row = (k) => `<div class="kt-c kd" data-id="${escHtml(k.id)}"><i></i><input data-f="n" value="${escHtml(k.n)}" placeholder="例: 鍵工事" aria-label="名前" maxlength="12"><select data-f="aci" aria-label="色">${(LAYER_COLORS.some((c) => c.aci === k.aci) ? LAYER_COLORS : [...LAYER_COLORS, { aci: k.aci, name: `色 ${k.aci}` }]).map((c) => `<option value="${c.aci}"${c.aci === k.aci ? ' selected' : ''}>${c.name}</option>`).join('')}</select><button type="button" class="x" title="${used.has(k.id) ? '図で使っているので消せません' : 'この区分を消す'}"${used.has(k.id) ? ' disabled' : ''}>×</button></div>`;
  const read = (d) => ({ id: d.dataset.id, n: d.querySelector('[data-f=n]').value.trim(), aci: +d.querySelector('[data-f=aci]').value });
  ktForm(`<h3>施工区分</h3><div class="kt-cl">${ktKinds().map(row).join('')}</div><button type="button" class="kt-add">＋ 施工区分を足す</button><p class="note">上から順に、表の左から並びます。名前と色は、レイヤーにも使います。この図面に保存されます。</p>`, (f) => {
    const l = [...f.querySelectorAll('.kt-c')].map((d) => ({ d, v: read(d) })), bad = l.find((x) => !x.v.n && used.has(x.v.id)); if (bad) { toast('施工区分の名前を入れてください'); bad.d.querySelector('input').focus(); return false; }
    const ks = l.filter((x) => x.v.n).map((x) => ({ ...x.v, id: x.v.id || nid('c') })); if (!ks.length) { toast('施工区分を 1 つ以上入れてください'); return false; }
    const ok = commit(() => { const old = ktKinds(); doc.ktk = ks; ktKindsEdited(old); }); if (ok && tool?.name === 'ktkb') tool.reset(); return ok;
  }, (f) => {
    const show = (d) => { d.querySelector('i').style.background = aciHex(read(d).aci); }; f.querySelectorAll('.kt-c').forEach(show); f.addEventListener('input', (ev) => { const d = ev.target.closest('.kt-c'); if (d) show(d); });
    f.addEventListener('click', (ev) => {
      if (ev.target.closest('.x')) ev.target.closest('.kt-c').remove();
      else if (ev.target.closest('.kt-add')) { const l = f.querySelector('.kt-cl'), on = [...l.children].map((d) => read(d).aci); l.insertAdjacentHTML('beforeend', row({ id: '', n: '', aci: [1, 6, 4, 2, 5, 3, 30, 7].find((a) => !on.includes(a)) || 7 })); show(l.lastElementChild); l.lastElementChild.querySelector('input').focus(); }
    });
  });
}

// ---------- 表の行 ----------
const KT_JOBS = ['扉・付属金物・錠前　手配・取付・調整', '電気錠・通電金具　手配・取付・扉内結線・調整', '通電金具　枠側結線', '電源（AC100V）及びコンセント　手配・設置', '各種配管・配線工事', 'スイッチボックス　手配・開口・設置', '火災報知器　手配・取付・結線・調整', '試運転・調整'];
function ktWorkDialog(id) {
  const e = ENT(id), kinds = ktKinds();
  const row = (r) => `<div class="kt-c kw${r.off ? ' off' : ''}"${r.auto ? ` data-src="${escHtml(r.src)}" data-def="${escHtml(r.def)}"` : ''}><input data-f="s" value="${escHtml(r.s)}" list="kt-jobs" placeholder="施工内容" aria-label="施工内容">${kinds.map((k) => `<label${r.auto ? ` title="押すと、図の同じ物もまとめて「${escHtml(k.n)}」になります"` : ''}><input type="checkbox" value="${escHtml(k.id)}"${r.k.has(k.id) ? ' checked' : ''} aria-label="${escHtml(k.n)}"></label>`).join('')}<button type="button" class="up" title="上へ">↑</button><button type="button" class="x" title="${r.auto ? '表に出す・出さない' : 'この行を消す'}">${r.auto && r.off ? '戻す' : '×'}</button></div>`;
  ktForm(`<h3>施工区分の表</h3><datalist id="kt-jobs">${KT_JOBS.map((s) => `<option value="${escHtml(s)}">`).join('')}</datalist><div class="kt-c kw hd"><b>施工内容</b>${kinds.map((k) => `<b style="color:${aciHex(k.aci)}">${escHtml(k.n)}</b>`).join('')}<i></i><i></i></div><div class="kt-cl">${ktWorkRows(e).map(row).join('')}</div><button type="button" class="kt-add">＋ 行を足す</button>
    <div class="grid kt-wd"><label>幅（紙の mm）</label><input name="wd" inputmode="decimal" value="${fmtNum(e.wd || KT_WORK_W, 1)}"></div><p class="note">担当を変えるには、印を押します。図から自動で作った行は、図の同じ物の色も一緒に変わります。1 つだけ変えるときは、図の記号を右クリック →「施工区分」。担当の名前や色は、「施工区分」の左の欄の「足す・直す」で変えられます。</p>`, (f) => {
    const wd = evalExpr(f.wd.value); if (!(wd >= 60)) { toast('幅は 60 以上の数字を入れてください'); return false; }
    const rows = [...f.querySelectorAll('.kt-cl .kt-c')].map((d) => {
      const s = d.querySelector('[data-f=s]').value.trim(), src = d.dataset.src; if (src === undefined) return s ? { s, k: [...d.querySelectorAll('[type=checkbox]:checked')].map((x) => x.value) } : null;
      return { src, ...(s && s !== d.dataset.def ? { s } : {}), ...(d.classList.contains('off') ? { off: true } : {}) };
    }).filter(Boolean);
    const paint = [...f.querySelectorAll('.kt-cl .kt-c[data-kb]')].map((d) => [ktWorkAuto().get(d.dataset.src), d.dataset.kb]).filter(([a, kb]) => a && !(a.k.size === 1 && a.k.has(kb)));
    const live = new Set(rows.map((r) => r.src).filter((x) => x !== undefined)), rest = (e.rows || []).filter((r) => r.src !== undefined && !live.has(r.src));   // 今は図にない行の直しも、おぼえておく
    return commit(() => { Object.assign(ENT(id), { wd, rows: [...rows, ...rest] }); for (const [a, kb] of paint) { ktSetKb(a.ids, kb); ktInPaint(a.qs, kb); } });
  }, (f) => {
    f.style.setProperty('--kn', kinds.length);
    f.addEventListener('change', (ev) => {   // 図から作った行の担当は 1 つ
      const d = ev.target.type === 'checkbox' && ev.target.closest('.kt-c[data-src]'); if (!d) return; for (const x of d.querySelectorAll('[type=checkbox]')) x.checked = x === ev.target; d.dataset.kb = ev.target.value;
    });
    f.addEventListener('click', (ev) => {
      const d = ev.target.closest('.kt-cl .kt-c');
      if (ev.target.closest('.x')) { if (d.dataset.src === undefined) d.remove(); else ev.target.textContent = d.classList.toggle('off') ? '戻す' : '×'; } else if (ev.target.closest('.up')) { if (d.previousElementSibling) d.previousElementSibling.before(d); }
      else if (ev.target.closest('.kt-add')) { const l = f.querySelector('.kt-cl'); l.insertAdjacentHTML('beforeend', row({ s: '', k: new Set() })); l.lastElementChild.querySelector('input').focus(); }
    });
  }, 'ktw');
}
