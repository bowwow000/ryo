'use strict';
// ============================================================
// テンプレートの分け方（部材・製品・カスタム）と、カスタムテンプレート（描いた図形を登録して使い回す）
//   カスタムはブラウザに保存する [{ id, name, W, H, clip }]。clip = コピーと同じ中身（左下が 0,0。レイヤーつき）
// ============================================================
const TPL_CLS = [['', 'すべて'], ['part', '部材'], ['prod', '製品'], ['my', 'カスタム']];
const tplClsOf = (t) => (t.my ? 'my' : t.kind === '錠ケース' ? 'prod' : 'part');
let tplCls = '';   // 今の分け方（画面を開いている間おぼえる）
const MY_KEY = location.pathname.includes('/preview/') ? 'sketchcad.preview.mytpl' : 'sketchcad.mytpl';
const myLoad = () => { const v = safeJSON(localStorage.getItem(MY_KEY)); return Array.isArray(v) ? v.filter((x) => x && x.id && x.clip?.ents && x.clip.pts) : []; };
// 毎回読み直してから書く（別のタブで登録したものを消さないように）。fn: 一覧 → 新しい一覧
function mySave(fn) { try { localStorage.setItem(MY_KEY, JSON.stringify(fn(myLoad()))); return true; } catch { toast('ブラウザの保存容量がいっぱいで、保存できませんでした。使わないカスタムテンプレートか、使い終わったタブを消してください', 6000); return false; } }
const myTpls = () => myLoad().map((m) => ({ id: m.id, my: true, kind: 'カスタム', name: m.name, code: '', screws: false, features: [], outline: { type: 'rect', W: m.W, H: m.H }, clip: m.clip }));
const allTpls = () => [...myTpls(), ...TEMPLATES];

// 選んだ図形（寸法・拘束・レイヤーつき）を、左下を 0,0 にして取り出す
function myClip() {
  const ids = [...sel].filter((k) => k[0] === 'e' && ENT(k.slice(2))).map((k) => k.slice(2)); if (!ids.length) return null;
  const own = userPtLayers(), in1 = new Set(ids.map((id) => entLayer(ENT(id)).id)), all = new Set(ids), used = new Set(Object.values(doc.ents).flatMap(entPts));
  // 仮想の角など、図形には使っていないが、選んだ図形の寸法・拘束の相手になっている点も入れる
  const loose = new Set([...sel].filter((k) => k[0] === 'p' && k !== 'p:O' && PT(k.slice(2))?.user).map((k) => k.slice(2))), have = new Set([...ids.flatMap((id) => entPts(ENT(id))), ...loose]);
  for (let n = -1; n !== have.size;) { n = have.size; for (const c of Object.values(doc.cons)) { const ps = conPts(c), es = conEnts(c); if (!es.every((e) => all.has(e)) || !(es.length || ps.some((p) => have.has(p)))) continue; for (const p of ps) if (!have.has(p) && (p !== 'O' || PT(p).corner) && !used.has(p)) { have.add(p); loose.add(p); } } }
  const clip = extract(ids, loose), es = Object.values(clip.ents); if (!es.length) return null;
  const body = es.filter((e) => e.type !== 'text' && !e.cons), ps = (body.length ? body : es).flatMap((e) => entSamples(ENT(e.id), 64)), x = ps.map((p) => p.x), y = ps.map((p) => p.y), x0 = Math.min(...x), y0 = Math.min(...y), n = (v) => Math.round(v * 10) / 10;
  for (const id in clip.pts) { const p = clip.pts[id]; p.x -= x0; p.y -= y0; if (p.user && !p.layer) p.layer = own.get(id); }
  clip.layers = doc.layers.filter((l) => in1.has(l.id)).map((l) => ({ id: l.id, name: l.name, aci: l.aci, dash: l.dash, of: l.of }));
  return { clip, W: n(Math.max(...x) - x0), H: n(Math.max(...y) - y0), n: es.length };
}
// 図面に描く（buildTemplate から）。レイヤーが 1 つなら、レイヤーの名前はテンプレートの名前に（錠ケースは「おすすめ配置」などで見分けるので元のまま）
function buildMy(t, at) {
  const clip = JSON.parse(JSON.stringify(t.clip)), l = clip.layers;
  if (l.length === 1 && !CASE_TPL.some((c) => l[0].name.startsWith(c.layer))) l[0].name = t.name;
  return insertClip(clip, at?.x || 0, at?.y || 0);
}
function myAddDialog() {
  const q = myClip(); if (!q) { setTool('select'); toast('先に、登録したい図形を選んでください（左上から右下へ囲むと、まとめて選べます）'); return; }
  const one = q.clip.layers.length === 1 && !/^(0|レイヤー ?\d*)$/.test(q.clip.layers[0].name) ? q.clip.layers[0].name : '';
  ktForm(`<h3>テンプレートに登録</h3><div class="grid"><label>名前</label><input name="n" value="${escHtml(one)}" maxlength="60" placeholder="例: 〇〇ビル用エスカ"></div>
    <p class="note">選んだ ${q.n} 個の図形（${fmtNum(q.W)}×${fmtNum(q.H)} mm）を、寸法・拘束・レイヤーごと登録します。「テンプレ」の「カスタム」から、何度でも使えます。<br>このブラウザに保存します（ほかのパソコンやスマホには出ません）。</p>`, (f) => {
    const name = f.n.value.trim(), old = myLoad().find((x) => x.name === name); if (!name) { toast('名前を入れてください'); f.n.focus(); return false; }
    if (old && !confirm(`「${name}」はもうあります。今選んだ図形に置き換えますか？`)) return false;
    const it = { id: 'my:' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), name, W: q.W, H: q.H, clip: q.clip };
    if (!mySave((l) => (l.some((x) => x.name === name) ? l.map((x) => (x.name === name ? it : x)) : [...l, it]))) return false;
    tplCls = 'my'; toast(`「${name}」を登録しました。「テンプレ」の「カスタム」にあります`); return true;
  });
}

// ---------- 選ぶ画面に付けるもの ----------
const tplTabsHtml = () => `<div class="tpl-tabs" role="group" aria-label="種類">${TPL_CLS.map(([v, l]) => `<button type="button" data-cls="${v}">${l}</button>`).join('')}</div>`;
const myBarHtml = () => '<div class="my-bar"><button type="button" class="my-add">＋ 選んだ図形を登録…</button><span></span></div>';
const myRowHtml = (t, i, n, sort) => `<span class="my-b">${sort ? `<button type="button" data-mv="-1" aria-label="${escHtml(t.name)}を上へ" ${i ? '' : 'disabled'}>▲</button><button type="button" data-mv="1" aria-label="${escHtml(t.name)}を下へ" ${i < n - 1 ? '' : 'disabled'}>▼</button>` : ''}<button type="button" data-mv="name">名前</button><button type="button" data-mv="del" aria-label="${escHtml(t.name)}を削除" title="削除">×</button></span>`;
// 行のボタン。一覧が変わったら true
function myRowAct(id, mv) {
  const l = myLoad(), i = l.findIndex((x) => x.id === id); if (i < 0) return true;
  if (mv === 'del') return confirm(`カスタムテンプレート「${l[i].name}」を削除しますか？\n（図面に入れたものは残ります。削除は元に戻せません）`) && mySave((a) => a.filter((x) => x.id !== id));
  if (mv === 'name') {
    const v = prompt('テンプレートの名前', l[i].name)?.trim(); if (!v || v === l[i].name) return false;
    if (l.some((x) => x.name === v)) { toast(`「${v}」はもうあります。別の名前にしてください`); return false; }
    return mySave((a) => a.map((x) => (x.id === id ? { ...x, name: v } : x)));
  }
  return mySave((a) => { const k = a.findIndex((x) => x.id === id), m = k + +mv; if (k >= 0 && a[m]) [a[k], a[m]] = [a[m], a[k]]; return a; });
}
