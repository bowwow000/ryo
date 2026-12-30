'use strict';
// ============================================================
// テンプレートの分け方（部材・製品・カスタム）と、カスタムテンプレート（描いた図形を登録して使い回す）
//   カスタムはブラウザに保存する [{ id, name, W, H, clip }]。clip = コピーと同じ中身（左下が 0,0。レイヤーつき）
// ============================================================
const TPL_CLS = [['', 'すべて'], ['part', '部材'], ['prod', '製品'], ['my', 'カスタム']];
const tplClsOf = (t) => (t.my ? 'my' : t.kind === '錠ケース' || t.dev ? 'prod' : 'part');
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
  clip.layers = doc.layers.filter((l) => in1.has(l.id)).map((l) => ({ id: l.id, name: l.name, aci: l.aci, dash: l.dash, of: l.of, lk: l.lk }));
  return { clip, W: n(Math.max(...x) - x0), H: n(Math.max(...y) - y0), n: es.length };
}
// 図面に描く（buildTemplate から）。レイヤーが 1 つなら、レイヤーの名前はテンプレートの名前に（錠ケースは「おすすめ配置」などで見分けるので元のまま）
function buildMy(t, at) {
  const clip = JSON.parse(JSON.stringify(t.clip)), l = clip.layers;
  if (l.length === 1 && !l[0].lk && !CASE_TPL.some((c) => l[0].name.startsWith(c.layer))) l[0].name = t.name;
  return insertClip(clip, at?.x || 0, at?.y || 0);
}
// 錠ケースとして登録: 図形を「MIWA LA ケース (自作)」のような 1 つのレイヤーにまとめる（おすすめ配置などは、この名前で錠ケースを見分ける）
function caseClip(clip, t) {
  const L = { id: 'Lcase', name: t.layer + ' (自作)', aci: clip.layers[0]?.aci ?? 7 };
  for (const e of Object.values(clip.ents)) e.layer = L.id;
  for (const p of Object.values(clip.pts)) if (p.layer) p.layer = L.id;
  clip.layers = [L];
}
function myAddDialog() {
  const q = myClip(); if (!q) { setTool('select'); toast('先に、登録したい図形を選んでください（左上から右下へ囲むと、まとめて選べます）'); return; }
  const one = q.clip.layers.length === 1 && !/^(0|レイヤー ?\d*)$/.test(q.clip.layers[0].name) ? q.clip.layers[0].name : '';
  // 錠ケースらしければ（ハンドル・シリンダーの穴が合う）、おすすめ配置・おすすめエスカで使える形で登録できるようにする
  // もう錠ケースのレイヤーになっている図形は、そのまま使えるので聞かない（外装のレイヤーも分かれたまま残す）
  const done = q.clip.layers.some((l) => l.lk || CASE_TPL.some((c) => l.name === c.layer || l.name.startsWith(c.layer + ' (')));
  const guess = !done && typeof caseGuess === 'function' ? caseGuess([...sel].filter((k) => k[0] === 'e').map((k) => ENT(k.slice(2))).filter((e) => e && !e.cons)) : [];
  const sure = guess[0]?.best.n >= 2 || guess[0]?.best.fit >= 5;   // 穴 1 つだけ（シリンダーの丸だけなど）なら、エスカかもしれないので最初は選ばない
  const caseHtml = guess.length ? `<div class="grid"><label>錠ケース</label><select name="c">${guess.slice(0, 8).map((h, i) => `<option value="${i}">${escHtml(h.t.lock.name)}（${h.best.fit >= 5 ? '外形と' : ''}穴 ${h.best.n}/${h.of} が合う）</option>`).join('')}<option value="" ${sure ? '' : 'selected'}>錠ケースにしない</option></select></div>
    <p class="note">穴の大きさと位置から、錠ケースの種類を当てました。錠ケースとして登録すると、図面に入れたあと「おすすめ配置」「おすすめエスカ」で、ほかの錠ケースと同じように使えます（図形は 1 つのレイヤーにまとめます）。${guess.filter((h) => h.best.n === h.of && h.best.n === guess[0].best.n && h.best.fit === guess[0].best.fit).length > 1 ? '穴の並びが同じ錠ケースが複数あるので、品番を見て選んでください。' : ''}</p>` : '';
  ktForm(`<h3>テンプレートに登録</h3><div class="grid"><label>名前</label><input name="n" value="${escHtml(sure ? guess[0].t.layer : one)}" maxlength="60" placeholder="例: 〇〇ビル用エスカ"></div>${caseHtml}
    <p class="note">選んだ ${q.n} 個の図形（${fmtNum(q.W)}×${fmtNum(q.H)} mm）を、寸法・拘束・レイヤーごと登録します。「テンプレ」の「カスタム」から、何度でも使えます。<br>このブラウザに保存します。ほかのパソコンで使うときや、控えを取るときは、「テンプレ」の「カスタム」の「ファイルに書き出す」を使います。</p>`, (f) => {
    const name = f.n.value.trim(), old = myLoad().find((x) => x.name === name); if (!name) { toast('名前を入れてください'); f.n.focus(); return false; }
    if (old && !confirm(`「${name}」はもうあります。今選んだ図形に置き換えますか？`)) return false;
    const g = guess.length && f.c.value !== '' ? guess[+f.c.value] : null;
    if (g) caseClip(q.clip, g.t);
    const it = { id: 'my:' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36), name, W: q.W, H: q.H, clip: q.clip, ...(g ? { lockOf: g.t.id } : {}) };
    if (!mySave((l) => (l.some((x) => x.name === name) ? l.map((x) => (x.name === name ? it : x)) : [...l, it]))) return false;
    tplCls = 'my'; toast(`「${name}」を${g ? `${g.t.layer}として` : ''}登録しました。「テンプレ」の「カスタム」にあります`, g ? 6000 : 3000); return true;
  });
}

// ---------- 選ぶ画面に付けるもの ----------
const tplTabsHtml = () => `<div class="tpl-tabs" role="group" aria-label="種類">${TPL_CLS.map(([v, l]) => `<button type="button" data-cls="${v}">${l}</button>`).join('')}</div>`;
const myBarHtml = () => '<div class="my-bar"><button type="button" class="my-add">＋ 選んだ図形を登録…</button><span></span><i class="my-io"><button type="button" class="my-exp" title="カスタムテンプレートを全部、1 つのファイルにまとめて保存します（控え・別のパソコンへの持ち運びに）">ファイルに書き出す</button><button type="button" class="my-imp" title="書き出したファイルから、カスタムテンプレートを読み込みます">ファイルから読み込む…</button></i></div>';
// ---------- 書き出し・読み込み（控えと、別のパソコンへの持ち運び）----------
//   ファイルの中身: { app: 'LOCKSMITHCAD 2D', kind: 'mytpl', ver: 1, items: [{ id, name, W, H, clip, lockOf? }] }
const MY_EXT = '.lsct';
function myExport() {
  const l = myLoad(); if (!l.length) { toast('書き出すカスタムテンプレートが、まだありません'); return false; }
  const d = new Date(), ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  download(`カスタムテンプレート_${ymd}${MY_EXT}`, JSON.stringify({ app: 'LOCKSMITHCAD 2D', kind: 'mytpl', ver: 1, items: l }), 'application/json');
  toast(`カスタムテンプレート ${l.length} 個を、ファイルに書き出しました。別のパソコンでは「テンプレ」の「カスタム」の「ファイルから読み込む」で入ります`, 6000);
  return true;
}
const myFileItems = (d) => (d && d.kind === 'mytpl' && Array.isArray(d.items) ? d.items.filter((x) => x && typeof x.name === 'string' && x.name.trim() && x.clip && x.clip.ents && x.clip.pts && Array.isArray(x.clip.layers) && isFinite(x.W) && isFinite(x.H)) : null);
// 読み込む。同じ名前のものがあれば、置き換えるかを聞く（置き換えないときは、今あるものを残す）。入った数を返す（やめたら -1）
function myImportData(d) {
  const items = myFileItems(d);
  if (!items) { toast('カスタムテンプレートのファイルではありません（「ファイルに書き出す」で作ったファイルを選んでください）', 6000); return -1; }
  if (!items.length) { toast('このファイルには、読み込めるカスタムテンプレートがありません'); return -1; }
  const names = new Set(myLoad().map((x) => x.name)), dup = items.filter((x) => names.has(x.name.trim()));
  const rep = dup.length ? confirm(`同じ名前のカスタムテンプレートが ${dup.length} 個あります（${dup.slice(0, 5).map((x) => '「' + x.name.trim() + '」').join('')}${dup.length > 5 ? ' ほか' : ''}）。\nファイルの方に置き換えますか？\n\nOK = 置き換える\nキャンセル = 今あるものを残す（名前が違うものだけ読み込む）`) : false;
  let n = 0;
  const ok = mySave((l) => {
    n = 0;
    for (const x of items) {
      const name = x.name.trim().slice(0, 60), i = l.findIndex((y) => y.name === name);
      if (i >= 0 && !rep) continue;
      const it = { id: 'my:' + Date.now().toString(36) + Math.floor(Math.random() * 46656).toString(36) + n, name, W: +x.W, H: +x.H, clip: x.clip, ...(typeof x.lockOf === 'string' ? { lockOf: x.lockOf } : {}) };
      if (i >= 0) { it.id = l[i].id; l[i] = it; } else l.push(it);
      n++;
    }
    return l;
  });
  if (!ok) return -1;
  tplCls = 'my';
  toast(n ? `カスタムテンプレートを ${n} 個読み込みました${items.length - n ? `（同じ名前の ${items.length - n} 個は、今あるものを残しました）` : ''}。「テンプレ」の「カスタム」にあります` : '同じ名前のものばかりだったので、何も変えていません', 5000);
  return n;
}
// ファイルを選んで読み込む。done: 入ったあとに呼ぶ
function myImportPick(done) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = MY_EXT + ',.json,application/json';
  inp.addEventListener('change', async () => {
    const f = inp.files[0]; if (!f) return;
    let d = null; try { d = safeJSON(await f.text()); } catch { /* 読めない */ }
    if (myImportData(d) > 0 && done) done();
  });
  inp.click();
}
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
