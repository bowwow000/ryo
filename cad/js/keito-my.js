'use strict';
// ============================================================
// 系統図: 自分で作る記号（下地の四角 + 斜線・塗りなどの部品 + 文字）
//   形は、記号の k に文字で全部書く: 'my:下地:部品,部品:文字の位置'（例 'my:s:sl,q4:o'）
//   図面の中だけで形が決まるので、この記号を登録していないパソコンで開いても、同じ形に見える
//   登録した一覧はブラウザに保存する [{ id, k, t(文字), n(名前) }]
// ============================================================
const KM_BASE = { q: ['小さい正方形', 5, 5, '通電金具と同じ。線の途中にも入る'], s: ['正方形', 10, 10, '電気錠・リーダーと同じ'], w: ['長方形', 20, 10, '制御盤と同じ'], u: ['細い長方形', 20, 7, 'HUB と同じ'] };
// 部品。座標は中心から -1〜1（下地の半分の大きさに掛ける）。l = 線、f = 塗る三角形、c = 丸の半径（短い方の半分に掛ける）
const KM_Q = [[-1, 0, 0, 1], [0, 0, 1, 1], [-1, -1, 0, 0], [0, -1, 1, 0]], KM_QN = ['左上', '右上', '左下', '右下'];
const kmBox = ([a, b, c, d]) => [[a, b, c, b, c, d], [a, b, c, d, a, d]];
const KM_PARTS = {
  sl: ['／', { l: [[-1, -1, 1, 1]] }], bs: ['＼', { l: [[-1, 1, 1, -1]] }], up: ['山形', { l: [[-1, -1, 0, 1], [0, 1, 1, -1]] }], dn: ['V 形', { l: [[-1, 1, 0, -1], [0, -1, 1, 1]] }],
  hz: ['横線', { l: [[-1, 0, 1, 0]] }], vt: ['縦線', { l: [[0, -1, 0, 1]] }], rh: ['ひし形', { l: [[-1, 0, 0, 1], [0, 1, 1, 0], [1, 0, 0, -1], [0, -1, -1, 0]] }], ib: ['二重の枠', { l: [[-0.8, -0.8, 0.8, -0.8], [0.8, -0.8, 0.8, 0.8], [0.8, 0.8, -0.8, 0.8], [-0.8, 0.8, -0.8, -0.8]] }], ci: ['丸', { c: 0.6 }],
  ...Object.fromEntries(KM_Q.map(([a, b, c, d], i) => ['l' + (i + 1), [`${KM_QN[i]}の四角`, { l: [[a, b, c, b], [c, b, c, d], [c, d, a, d], [a, d, a, b]].filter(([x, y, u, v]) => (x === 0 && u === 0) || (y === 0 && v === 0)) }]])),
  fa: ['全部', { f: kmBox([-1, -1, 1, 1]) }], fl: ['左半分', { f: kmBox([-1, -1, 0, 1]) }], fr: ['右半分', { f: kmBox([0, -1, 1, 1]) }], fu: ['上半分', { f: kmBox([-1, 0, 1, 1]) }], fd: ['下半分', { f: kmBox([-1, -1, 1, 0]) }],
  t1: ['左上の三角', { f: [[-1, -1, -1, 1, 1, 1]] }], t2: ['右上の三角', { f: [[-1, 1, 1, 1, 1, -1]] }], t3: ['左下の三角', { f: [[-1, 1, -1, -1, 1, -1]] }], t4: ['右下の三角', { f: [[-1, -1, 1, -1, 1, 1]] }], fm: ['山形の中', { f: [[-1, -1, 0, 1, 1, -1]] }],
  ...Object.fromEntries(KM_Q.map((q, i) => ['q' + (i + 1), [`${KM_QN[i]}の四角`, { f: kmBox(q) }]])), dt: ['黒い丸', { c: 0.4, on: true }],
};
const KM_FILL = (p) => !!(KM_PARTS[p][1].f || KM_PARTS[p][1].on), KM_POS = { c: 'まん中', r: '中の右下', o: '外の右下' };
const kmIs = (k) => typeof k === 'string' && k.startsWith('my:');
function kmParse(k) { const [, b, p, t] = String(k).split(':'); return { b: KM_BASE[b] ? b : 's', p: [...new Set((p || '').split(','))].filter((x) => Object.hasOwn(KM_PARTS, x)), t: Object.hasOwn(KM_POS, t || '') ? t : 'c' }; }
const kmKey = ({ b, p, t }) => `my:${b}:${Object.keys(KM_PARTS).filter((x) => p.includes(x)).join(',')}:${t}`;
const _km = new Map();
function kmShape(k) {   // KT_SHAPES と同じ形にする
  if (_km.has(k)) return _km.get(k);
  const { b, p, t } = kmParse(k), [, w, h] = KM_BASE[b], X = w / 2, Y = h / 2, m = Math.min(X, Y), th = b === 'q' ? 1.8 : 2.6, S = { label: '自分の記号', w, h, my: true, in: b === 'q', ln: [], fi: [], dt: [], num: { c: null, r: [X - 0.7, 0.7 - Y, 'r', th], o: [X + 0.7, -Y, 'l', th] }[t] };
  for (const id of p) {
    const g = KM_PARTS[id][1]; for (const [a, c, d, e] of g.l || []) S.ln.push([a * X, c * Y, d * X, e * Y]);
    for (const f of g.f || []) S.fi.push([[f[0] * X, f[1] * Y], [f[2] * X, f[3] * Y], [f[4] * X, f[5] * Y]]);
    if (g.c && g.on) S.dt.push([0, 0, g.c * m]); else if (g.c) for (let i = 0, n = 32, r = g.c * m; i < n; i++) { const q = (j) => [r * Math.cos(j / n * TAU), r * Math.sin(j / n * TAU)]; S.ln.push([...q(i), ...q(i + 1)]); }
  }
  _km.set(k, S); return S;
}

// ---------- 登録した一覧 ----------
const KM_KEY = location.pathname.includes('/preview/') ? 'sketchcad.preview.ktmy' : 'sketchcad.ktmy', KM_EXT = '.lscs';
const kmClean = (x) => (x && kmIs(x.k) && typeof x.n === 'string' && x.n.trim() ? { id: String(x.id || ''), k: kmKey(kmParse(x.k)), t: String(x.t || '').slice(0, 12), n: x.n.trim().slice(0, 40) } : null);
const kmLoad = () => { const v = safeJSON(localStorage.getItem(KM_KEY)); return Array.isArray(v) ? v.map(kmClean).filter(Boolean) : []; };
function kmSave(fn) { try { localStorage.setItem(KM_KEY, JSON.stringify(fn(kmLoad()))); return true; } catch { toast('ブラウザの保存容量がいっぱいで、記号を保存できませんでした。使わないカスタムテンプレートか、使い終わったタブを消してください', 6000); return false; } }
const kmId = () => 'km' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36);
const kmSyms = () => kmLoad().map((x) => ({ k: x.k, t: x.t, n: x.n, m: '', id: x.id }));
const kmSame = (a, b) => a.k === b.k && (a.t || '') === (b.t || '') && (a.n || '') === (b.n || '');
const kmFind = (s) => (s && kmIs(s.k) ? kmLoad().find((x) => kmSame(x, s)) : null);

// ---------- 作る・直す画面 ----------
const kmSvg = (k, t, pad = 2) => { const S = kmShape(k), o = ktSymParts({ k, t }, { x: 0, y: 0 }, 1), w = S.w + pad * 2 + 6, h = S.h + pad * 2; return ktSvg(o, -w / 2, -h / 2, w, h); };
// s = 直す記号（なければ新しく作る）。done(登録した記号)
function kmDialog(s, done) {
  const old = s && kmFind(s), d = s ? kmParse(s.k) : { b: 's', p: ['sl'], t: 'c' }, hits = s ? kmUses(s) : 0;
  const btn = (id) => `<button type="button" data-p="${id}" title="${KM_PARTS[id][0]}" aria-label="${KM_PARTS[id][0]}"></button>`, ids = Object.keys(KM_PARTS);
  ktForm(`<h3>${old ? '自分の記号を直す' : '記号を作る'}</h3><div class="km"><div class="km-v" aria-label="できあがり"></div><div>
    <b>下地</b><div class="km-b">${Object.entries(KM_BASE).map(([b, v]) => `<button type="button" data-b="${b}" title="${v[3]}"><span></span>${v[0]}<small>${v[1]}×${v[2]}</small></button>`).join('')}</div>
    <b>線</b><div class="km-p">${ids.filter((x) => !KM_FILL(x)).map(btn).join('')}</div><b>黒く塗る</b><div class="km-p">${ids.filter(KM_FILL).map(btn).join('')}</div></div></div>
    <div class="grid"><label>文字</label><span class="km-t"><input name="t" value="${escHtml(s?.t || '')}" maxlength="12" placeholder="なくてもよい（例: E）"><select name="pos" aria-label="文字の位置">${Object.entries(KM_POS).map(([v, l]) => `<option value="${v}"${v === d.t ? ' selected' : ''}>${l}</option>`).join('')}</select></span>
    <label>名前</label><input name="n" value="${escHtml(s?.n || '')}" maxlength="40" placeholder="凡例に出ます（例: 自動扉用アダプター）"></div>
    ${hits ? `<label class="ck"><input type="checkbox" name="all" checked> この図面で使っている ${hits} 個も直す</label>` : ''}
    <p class="note">押すたびに、足す・外すが切り替わります。いくつでも重ねられます。<br>「記号」の欄の「自分の記号」に入り、ほかの図面でも使えます。このブラウザに保存します。</p>`, (f) => {
    const v = { k: kmKey(d), t: f.t.value.trim(), n: f.n.value.trim() }; if (!v.n) { toast('名前を入れてください（凡例に出ます）'); f.n.focus(); return false; }
    if (kmLoad().some((x) => x.id !== old?.id && x.n === v.n) && !confirm(`「${v.n}」という名前の記号は、もうあります。同じ名前で登録しますか？`)) return false;
    const it = { id: old?.id || kmId(), ...v }; if (!kmSave((l) => (l.some((x) => x.id === it.id) ? l.map((x) => (x.id === it.id ? it : x)) : [...l, it]))) return false;
    if (f.all?.checked && !kmSame(s, v)) commit(() => kmReplace(s, v)); done?.({ ...v, m: '' }); toast(`「${v.n}」を「自分の記号」に入れました。続けて、図の中を押すと置けます`, 4000); return true;
  }, (f) => {
    const show = () => {
      const k = kmKey(d); f.querySelector('.km-v').innerHTML = kmSvg(k, f.t.value.trim());
      for (const b of f.querySelectorAll('[data-b]')) { b.setAttribute('aria-pressed', b.dataset.b === d.b); b.firstElementChild.innerHTML = ktSvg(ktSymParts({ k: `my:${b.dataset.b}::c`, t: '' }, { x: 0, y: 0 }, 1), -11, -6, 22, 12); }
      for (const b of f.querySelectorAll('[data-p]')) { b.setAttribute('aria-pressed', d.p.includes(b.dataset.p)); const q = `my:${d.b}:${b.dataset.p}:c`, S = kmShape(q); b.innerHTML = ktSvg(ktSymParts({ k: q, t: '' }, { x: 0, y: 0 }, 1), -S.w / 2 - 1, -S.h / 2 - 1, S.w + 2, S.h + 2); }
    };
    f.addEventListener('click', (ev) => { const b = ev.target.closest('[data-b],[data-p]'); if (!b) return; if (b.dataset.b) d.b = b.dataset.b; else d.p = d.p.includes(b.dataset.p) ? d.p.filter((x) => x !== b.dataset.p) : [...d.p, b.dataset.p]; show(); });
    f.t.addEventListener('input', show); f.pos.addEventListener('change', () => { d.t = f.pos.value; show(); }); show();
  }, 'ktm');
}
// 今の図面で使っている同じ記号
const kmHits = (s) => Object.values(doc.ents).filter((e) => e.type === 'sym' && kmSame(e, s) && entEditable(e));
const kmInHits = (s) => ktInAll().filter(({ e, x }) => entEditable(e) && kmSame(x, s));
const kmUses = (s) => kmHits(s).length + kmInHits(s).length;
function kmReplace(s, v) {
  for (const e of kmHits(s)) Object.assign(ENT(e.id), v); const lost = !kmShape(v.k).in;
  for (const id of new Set(kmInHits(s).map(({ e }) => e.id))) { const l = ktIns(ENT(id)); ktInSet(id, l.flatMap((x) => (!kmSame(x, s) ? [x] : lost ? [] : [{ ...x, ...v }]))); }   // 線の途中には、小さい正方形だけ
}
function kmDelete(s) { const x = kmFind(s); return !!x && confirm(`「${x.n}」を「自分の記号」から消しますか？\n（図面に置いたものは残ります）`) && kmSave((l) => l.filter((y) => y.id !== x.id)); }

// ---------- ファイルで渡す ----------
function kmExport() {
  const l = kmLoad(), d = new Date(), z = (v) => String(v).padStart(2, '0'); download(`系統図の記号_${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}${KM_EXT}`, JSON.stringify({ app: 'LOCKSMITHCAD 2D', kind: 'ktmy', ver: 1, items: l }), 'application/json');
  toast(`自分の記号 ${l.length} 個を、ファイルに書き出しました。別のパソコンでは「記号」の欄の「読み込む」で入ります`, 6000);
}
function kmImportData(d) {   // 入った数。違うファイルなら -1
  if (d?.kind !== 'ktmy' || !Array.isArray(d.items)) { toast('系統図の記号のファイルではありません（「記号」の欄の「書き出す」で作ったファイルを選んでください）', 6000); return -1; }
  const have = kmLoad(), add = []; for (const x of d.items.map(kmClean)) if (x && ![...have, ...add].some((y) => kmSame(x, y))) add.push({ ...x, id: kmId() + add.length });
  if (add.length && !kmSave((l) => [...l, ...add])) return -1; toast(add.length ? `記号を ${add.length} 個読み込みました` : '新しい記号はありませんでした（同じ記号が、もう入っています）'); return add.length;
}
function kmImport(done) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = KM_EXT + ',.json,application/json';
  i.addEventListener('change', async () => { const f = i.files[0]; if (!f) return; let d = null; try { d = safeJSON(await f.text()); } catch { /* 読めない */ } if (kmImportData(d) > 0) done?.(); }); i.click();
}
// 記号の欄の下に付けるボタン。pick = 今選んでいる記号
const kmBarHtml = (pick) => { const mine = kmFind(pick), my = pick && kmIs(pick.k); return `<div class="km-bar"><button type="button" data-km="new" class="kt-ed">＋ 記号を作る…</button>${my ? `<button type="button" data-km="edit">${mine ? '選んだ記号を直す…' : '自分の記号に入れる…'}</button>` : ''}${mine ? '<button type="button" data-km="del">消す</button>' : ''}<span>${kmLoad().length ? '<button type="button" data-km="exp" title="自分の記号を全部、1 つのファイルに保存します（控え・別のパソコンへの持ち運びに）">書き出す</button>' : ''}<button type="button" data-km="imp" title="書き出したファイルから、記号を読み込みます">読み込む…</button></span></div>`; };
