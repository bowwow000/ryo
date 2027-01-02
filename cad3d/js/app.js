// ============================================================
// LOCKSMITHCAD 3D: スケッチ → 押し出し → 履歴で直す、Fusion と同じ流れの 3D CAD
//   design = { v, name, seq, feats: [履歴], roll: 履歴の位置（null = 最後）, vis: { id: false で非表示 }, names: { ボディ id: 名前 }, colors: { ボディ id: '#rrggbb'、'' = 元の色 } }
// ============================================================
import * as K from '#kernel';
import { View } from '#view';
import { PIVOTS, pivotMode, setPivotMode } from '#pivot';
import { regionsOf, findRegion, inRegion, inPoly } from '#regions';
import { stlFile, mf3File, putExport } from '#export';
import { textReady, loadText, isTextProfile, missingChars } from '#text';
import { lessons3D } from '#lesson';
import { help3D } from '#help';
import { CASES, CASE_FIELDS, caseBy, caseFields, caseOptions, caseStart, caseBack, fileTitle, toB64, keepUndo } from '#cases';

const $ = (id) => document.getElementById(id), { V } = K;
const IS_PREVIEW = location.pathname.includes('/preview/');   // 試し版は本番と保存場所を分ける
const KEY = IS_PREVIEW ? 'sketchcad3d.preview.design' : 'sketchcad3d.design';
const TPL = [...ESC_DATA, ...STRIKE_DATA];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clone = (o) => JSON.parse(JSON.stringify(o)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
if (IS_PREVIEW) document.querySelector('.wm').insertAdjacentHTML('beforeend', '<span class="preview-badge">試し版</span>');

// ============================================================
// アイコン
// ============================================================
const IC = {
  sketch: '<path d="M4 20V6l8-3 8 3v14z" fill="#e3eefc"/><path d="M8 16l7-7 2 2-7 7H8z" fill="#fff"/>', extrude: '<path d="M3 13.5L12 9l9 4.5v5L12 23l-9-4.5z" fill="#dfe6ee"/><path d="M3 13.5l9 4.5 9-4.5M12 18v5"/><path d="M12 13.5V1.5M8.5 5L12 1.5 15.5 5"/>',
  revolve: '<path d="M12 2v20" stroke-dasharray="3 2"/><path d="M15 6h4v8h-4z" fill="#dfe6ee"/><path d="M5 9c-3 5 2 9 8 9M10.5 15.5L13 18l-2.5 2.5"/>', hole: '<path d="M3 9l9-5 9 5v7l-9 5-9-5z" fill="#dfe6ee"/><ellipse cx="12" cy="10" rx="4" ry="2.2" fill="#fff"/>',
  fillet: '<path d="M4 21V12a8 8 0 0 1 8-8h9v17z" fill="#dfe6ee"/>', chamfer: '<path d="M4 21V11l7-7h10v17z" fill="#dfe6ee"/>', shell: '<path d="M3 5v15h18V5h-3v12H6V5z" fill="#dfe6ee"/>',
  move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>', mirror: '<path d="M12 3v18" stroke-dasharray="3 2"/><path d="M9 6L3 18h6z" fill="#dfe6ee"/><path d="M15 6l6 12h-6z"/>',
  pattern: '<path d="M3 3h7v7H3z" fill="#dfe6ee"/><path d="M14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>', combine: '<circle cx="9" cy="12" r="6" fill="#dfe6ee"/><circle cx="15" cy="12" r="6"/>', plane: '<path d="M3 16l5-9h13l-5 9z" fill="#fde6c4"/>',
  measure: '<path d="M3 16L16 3l5 5L8 21z" fill="#fff"/><path d="M7 12l2 2M10 9l2 2M13 6l2 2"/>', section: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M12 4v16l8-4V8z" fill="#f3b7a4"/>', inter: '<path d="M3 3h12v12H3z"/><path d="M9 9h12v12H9z"/><path d="M9 9h6v6H9z" fill="#e0433f"/>',
  from2d: '<path d="M3 5h9v9H3z" fill="#fff"/><circle cx="7.5" cy="9.5" r="2"/><path d="M15 9l6 3v6l-5 3-6-3v-1"/><path d="M16 21v-6l5-3M16 15l-3-1.5"/>', dxf: '<path d="M6 2h8l4 4v16H6z" fill="#fff"/><path d="M12 9v8M9 14l3 3 3-3"/>', tpl: '<rect x="6" y="2" width="12" height="20" rx="1.5" fill="#dfe6ee"/><circle cx="12" cy="8" r="2.3" fill="#fff"/><circle cx="12" cy="15.5" r="3" fill="#fff"/>', lockset: '<path d="M4 2h13v20H4z" fill="#ecdcc5"/><path d="M9 7h8v11H9z" fill="#9db4d1"/><path d="M17 5h2v15h-2z" fill="#6f8db3"/>', fit: '<path d="M5 2h12v20H5z"/><path d="M8 12l3 3 7-8"/>',
  export: '<path d="M12 3v11M8 7l4-4 4 4M4 13v7h16v-7"/>', color: '<path d="M12 3a9 9 0 1 0 0 18c2 0 2-1.5 1.5-2.5-.6-1.4.3-2.5 1.8-2.5H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z" fill="#fff"/><circle cx="7.5" cy="11" r="1.6" fill="#e03131"/><circle cx="11" cy="7" r="1.6" fill="#f5c400"/><circle cx="16" cy="8.5" r="1.6" fill="#1c4fd0"/>', remove: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', eye: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.7"/>', eyeoff: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" opacity=".35"/><path d="M4 20L20 4"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${IC[k] || ''}</svg>`;

// ============================================================
// コマンドの中身（入力欄の並び）
//   sel = 選ぶ欄（want: 拾う物）/ num / seg = 択一 / chk。show(f) が false の欄は隠す
// ============================================================
const OPS = [['new', '新規ボディ'], ['join', '結合'], ['cut', '切り取り'], ['int', '交差']];
const COLORS = [['#e03131', '赤'], ['#f07018', 'オレンジ'], ['#f5c400', '黄'], ['#2f9e44', '緑'], ['#35b8d6', '水色'], ['#1c4fd0', '青'], ['#7b3fc4', '紫'], ['#e8629a', 'ピンク'], ['#8a5a34', '茶'], ['#ffffff', '白'], ['#868e96', 'グレー'], ['#2b2f34', '黒']];
const AX = [['X', 'X'], ['Y', 'Y'], ['Z', 'Z']];
const PROFILE = { sel: 'profiles', label: 'プロファイル', want: ['region', 'face', 'flat'], multi: true };
const BODIES = { sel: 'bodies', label: 'ボディ', want: ['body'], multi: true };
// ビスの呼び → [呼び, 通し穴（JIS B 1001 の 2 級）, ねじを切る前の下穴（並目）, 皿の頭の径]
const SCREWS = [['M3', 3.4, 2.5, 6], ['M4', 4.5, 3.3, 8], ['M5', 5.5, 4.2, 10], ['M6', 6.6, 5, 12]];
const screwHole = (f, s) => (f.kind === 'csk' ? { d: s[1], d2: s[3] } : { d: s[f.use === 'tap' ? 2 : 1] }), isScrew = (f, s) => Object.entries(screwHole(f, s)).every(([k, v]) => Math.abs(f[k] - v) < 1e-9);
const CMD = {
  sketch: { title: 'スケッチを作成', hint: 'スケッチを描く平面か、平らな面をクリック', def: () => ({ plane: null }), fields: [{ sel: 'plane', label: '平面', want: ['plane', 'face', 'flat'] }] },
  extrude: { title: '押し出し', hint: '囲まれた所か平らな面を選び、矢印を引くか数字を入れる', def: () => ({ profiles: [], mode: 'one', all: false, dist: 10, dist2: 10, half: true, op: 'new' }), main: 'dist', fields: [PROFILE,
    { seg: 'mode', label: '方向', opts: [['one', '片側'], ['two', '両側'], ['sym', '対称']] }, { seg: 'all', label: '範囲', opts: [[false, '距離'], [true, 'すべて']], show: (f) => f.mode !== 'two' },
    { seg: 'half', label: '計測', opts: [[true, '片側の長さ'], [false, '全体の長さ']], show: (f) => f.mode === 'sym' && !f.all },   // half がない（0.46.0 まで）= 全体の長さ
    { num: 'dist', label: '距離', show: (f) => !f.all }, { num: 'dist2', label: '反対側の距離', show: (f) => f.mode === 'two' }, { act: 'flip', label: '向きを反対に', show: (f) => f.mode === 'one' }, { pop: 'op', label: '操作', opts: OPS }] },
  revolve: { title: '回転', hint: '囲まれた所を選び、軸にする線を選ぶ', def: () => ({ profiles: [], axis: null, ang: 360, op: 'new' }), main: 'ang', fields: [PROFILE, { sel: 'axis', label: '軸', want: ['curve', 'edge'], axes: true }, { num: 'ang', label: '角度', unit: '°' }, { pop: 'op', label: '操作', opts: OPS }] },
  hole: { title: '穴', hint: '白い丸をクリック。角や辺のまん中に開けるときは、先に開ける面をクリック', def: () => ({ pos: [], kind: 'plain', use: 'thru', d: 4, d2: 8, ang2: 90, h2: 3, all: false, depth: 10, own: true }), main: 'd', fields: [{ sel: 'pos', label: '位置', want: ['point', 'face'], multi: true }, { face: true }, { pos: true },
    { seg: 'kind', label: '種類', opts: (f) => [['plain', '単純'], ['scr', 'ビス穴'], ['csk', '皿（座繰り）'], ...(f.kind === 'cbore' ? [['cbore', 'ザグリ']] : [])] },   // ザグリ（平らに沈める穴）は、前の版で作った穴を直すときだけ出す
    { seg: 'use', label: '用途', opts: [['thru', '通し穴'], ['tap', 'ねじの下穴']], show: (f) => f.kind === 'scr' }, { screw: true, show: (f) => ['scr', 'csk'].includes(f.kind) }, { num: 'd', label: '直径 φ' }, { num: 'd2', label: (f) => (f.kind === 'csk' ? '皿' : 'ザグリ') + 'の直径 φ', show: (f) => ['csk', 'cbore'].includes(f.kind) }, { num: 'ang2', label: '皿の角度', unit: '°', show: (f) => f.kind === 'csk' }, { num: 'h2', label: 'ザグリの深さ', show: (f) => f.kind === 'cbore' },
    { seg: 'all', label: '深さ', opts: [[false, '距離'], [true, '貫通']] }, { num: 'depth', label: '深さ', show: (f) => !f.all }, { seg: 'own', label: '相手', opts: [[true, 'そのボディ'], [false, '通る所すべて']] }] },
  fillet: { title: 'フィレット', hint: '丸める角を選び、矢印を引くか数字を入れる（面を選ぶとまわりの角すべて）', def: () => ({ edges: [], r: 2 }), main: 'r', fields: [{ sel: 'edges', label: '角・面', want: ['edge', 'face'], multi: true }, { num: 'r', label: '半径' }] },
  chamfer: { title: '面取り', hint: '面取りする角を選び、矢印を引くか数字を入れる（面を選ぶとまわりの角すべて）', def: () => ({ edges: [], r: 1 }), main: 'r', fields: [{ sel: 'edges', label: '角・面', want: ['edge', 'face'], multi: true }, { num: 'r', label: '距離' }] },
  shell: { title: 'シェル', hint: '開ける面を選ぶ', def: () => ({ faces: [], t: 2 }), main: 't', fields: [{ sel: 'faces', label: '開ける面', want: ['face'], multi: true }, { num: 't', label: '内側の厚み' }] },
  move: { title: '移動・コピー', hint: 'ボディを選び、X・Y・Z の矢印を引くか数字を入れる', def: () => ({ bodies: [], d: [0, 0, 0], rot: [0, 0, 0], copy: false }), fields: [BODIES, ...['X', 'Y', 'Z'].map((a, i) => ({ num: 'd.' + i, label: a + ' 移動' })), ...['X', 'Y', 'Z'].map((a, i) => ({ num: 'rot.' + i, label: a + ' 軸の回転', unit: '°' })), { chk: 'copy', label: 'コピーを作る' }] },
  mirror: { title: 'ミラー', hint: 'ボディを選び、対称面を選ぶ', def: () => ({ bodies: [], plane: null, op: 'new' }), fields: [BODIES, { sel: 'plane', label: '対称面', want: ['plane', 'face', 'flat'] }, { pop: 'op', label: '操作', opts: OPS.slice(0, 2) }] },
  pattern: { title: '矩形状パターン', hint: '並べるボディを選ぶ', def: () => ({ bodies: [], axis: 'X', n: 3, step: 20, axis2: 'Y', n2: 1, step2: 20 }), main: 'step', fields: [BODIES, { seg: 'axis', label: '方向 1', opts: AX }, { num: 'n', label: '個数', unit: '個' }, { num: 'step', label: '間隔' }, { seg: 'axis2', label: '方向 2', opts: AX }, { num: 'n2', label: '個数', unit: '個' }, { num: 'step2', label: '間隔', show: (f) => f.n2 > 1 }] },
  combine: { title: '結合', hint: 'ターゲット、ツールの順にボディを選ぶ', def: () => ({ target: [], tools: [], op: 'join', keep: false }), fields: [{ sel: 'target', label: 'ターゲット', want: ['body'] }, { sel: 'tools', label: 'ツール', want: ['body'], multi: true }, { pop: 'op', label: '操作', opts: OPS.slice(1) }, { chk: 'keep', label: 'ツールを残す' }] },
  plane: { title: 'オフセット平面', hint: '元の平面か平らな面を選ぶ', def: () => ({ plane: null, d: 10 }), main: 'd', fields: [{ sel: 'plane', label: '平面', want: ['plane', 'face', 'flat'] }, { num: 'd', label: '距離' }] },
  lockset: { title: '扉・錠を置く', hint: '外側は手前（前）。ハンドルの中心が高さ 0、扉の先端が X = 0', def: () => { const c = CASES[0]; return { cid: c.id, rev: 1, door: true, T: 40, bs: c.bs[0], side: 'R', dims: { ...c.dims }, prov: [...c.provisional] }; },
    fields: [{ lock: true }, { num: 'T', label: '扉の厚み' }, { seg: 'bs', label: 'バックセット', opts: (f) => caseBy(f.cid).bs.map((v) => [v, String(v)]) }, { num: 'bs', label: 'バックセット（数値）' }, { seg: 'side', label: '先端（外から見て）', opts: [['R', '右'], ['L', '左']] }, { chk: 'door', label: '扉も作る' }, { note: (f) => `${caseBy(f.cid).bodies ? '扉の面に付く本体は作りません。<br>' : ''}${caseBy(f.cid).name} の寸法${f.prov.length ? '。<span class="prov">仮</span> は図面で確かめていない値です' : ''}` }, ...CASE_FIELDS.map(([k]) => ({ num: 'dims.' + k, label: (f) => caseFields(caseBy(f.cid)).find((q) => q[0] === k)?.[1], prov: k, show: (f) => caseFields(caseBy(f.cid)).some((q) => q[0] === k) }))] },
};
const RIB = [
  ['作成', [['sketch', 'スケッチ', 'S'], ['extrude', '押し出し', 'E'], ['revolve', '回転'], ['hole', '穴', 'H'], ['mirror', 'ミラー'], ['pattern', 'パターン']]],
  ['修正', [['fillet', 'フィレット', 'F'], ['chamfer', '面取り'], ['shell', 'シェル'], ['combine', '結合'], ['move', '移動', 'M'], ['color', '色', 'A']]],
  ['構築', [['plane', '平面']]], ['検査', [['measure', '測る', 'I'], ['section', '断面'], ['inter', '干渉']]], ['挿入', [...(EDITION ? [] : [['from2d', '2Dから']]), ['dxf', 'DXF']]],
  ['鍵屋', [['lockset', '扉・錠を置く'], ['tpl', '板を作る'], ['fit', '合うか調べる']]], ['出力', [['export', '3D プリント']]],
];
const NAMES = { sketch: 'スケッチ', extrude: '押し出し', revolve: '回転', hole: '穴', fillet: 'フィレット', chamfer: '面取り', shell: 'シェル', move: '移動', mirror: 'ミラー', pattern: 'パターン', combine: '結合', plane: '平面', lockset: '扉・錠', remove: '削除' };

// ============================================================
// デザイン（データ）と元に戻す
// ============================================================
const blank = () => ({ v: 2, uid: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), name: '名称未設定', seq: 1, feats: [], roll: null, vis: {}, names: {}, colors: {} });
const load = (s) => { try { const d = JSON.parse(s); if (d?.v !== 2 || !Array.isArray(d.feats)) return null; delete d.thumb; return { ...blank(), ...d }; } catch { return null; } };
// タブ: 1 枚に 1 つのデザイン。中身はタブごとに保存する（最初のタブは、タブがなかった頃と同じ場所 KEY）
const TABS3_KEY = KEY + '.tabs', TAB_NOW = KEY + '.tab', docKey = (id) => (id ? KEY + '.t.' + id : KEY), hasDoc = (id) => localStorage.getItem(docKey(id)) !== null;
const readTabs = () => { try { return JSON.parse(localStorage.getItem(TABS3_KEY)); } catch { return null; } };
const nameIn = (id) => load(localStorage.getItem(docKey(id)))?.name || '名称未設定';
let tabs = (readTabs()?.tabs || []).filter((t) => hasDoc(t.id)), tabId = '';
{ // 一覧にないのに中身が残っているデザインも、タブに出す（なくさないため）
  const ids = Object.keys(localStorage).filter((k) => k.startsWith(KEY + '.t.')).map((k) => k.slice(KEY.length + 3)); if (hasDoc('')) ids.unshift('');
  for (const id of ids) if (!tabs.some((t) => t.id === id)) tabs[id ? 'push' : 'unshift']({ id, name: nameIn(id) });
  if (!tabs.length) tabs = [{ id: '', name: '名称未設定' }];
  const w = sessionStorage.getItem(TAB_NOW) ?? readTabs()?.now; tabId = tabs.some((t) => t.id === w) ? w : tabs[0].id;
}
// 開けなかったデザインは、上書きする前に元のデータを別の場所に取っておく（「ファイル」メニューからファイルにできる）
const BROKEN = KEY + '.broken'; let broken = null;
function keepBroken(raw) { if (!raw) return; broken = raw; try { localStorage.setItem(BROKEN, raw); } catch { /* 容量がなくても、この窓の間は broken に残る */ } }
function readDoc(id) { const raw = localStorage.getItem(docKey(id)), d = load(raw); if (!d && raw) keepBroken(raw); return d || blank(); }
// 描きかけのスケッチ（「スケッチを終了」の前に閉じたり読み込み直したりしても、なくさないため）
const draftKey = (id) => KEY + '.draft.' + id;
let D = readDoc(tabId), saved = JSON.stringify(D); const undoS = [], redoS = [];
store();   // uid（取付確認が「同じデザインか」を見る印）のない古いデザインにも付ける
keepUndo(KEY + '.undo', () => saved, undoS, redoS);   // 2D・取付確認に行って戻っても「戻る」「進む」が使えるように
let hist = [], cmd = null, sel = [], hover = null, view, SK = null, sketching = null, lastBodies = [], tool = null, showOrigin = false, folded = {};
const end = () => (D.roll === null ? D.feats.length : Math.min(D.roll, D.feats.length));
const stateAt = (n) => (n > 0 ? hist[n - 1].state : K.emptyState());
const feat = (id) => D.feats.find((f) => f.id === id);
function store() { try { localStorage.setItem(docKey(tabId), saved); saveTabs(); return true; } catch { toast('ブラウザの保存容量がいっぱいです。「ファイル」→「保存」でファイルに残すか、使わないタブを閉じてください'); return false; } }
function saveTabs() {   // 別の窓で足したタブは残す
  const t = tabs.find((x) => x.id === tabId); if (t) t.name = D.name;
  for (const x of readTabs()?.tabs || []) if (!tabs.some((y) => y.id === x.id) && hasDoc(x.id)) tabs.push(x);
  localStorage.setItem(TABS3_KEY, JSON.stringify({ now: tabId, tabs })); sessionStorage.setItem(TAB_NOW, tabId);
}
// 描きかけ・途中のコマンドを片づけて、今のタブをしまう。しまえなければ false（切り替えない）
function leaveTab() {
  if (sketching) { if (!document.body.classList.contains('sketching')) return false; finishSketch(); }
  if (cmd) endCmd(false, true); if (!store()) return false;
  const t = tabs.find((x) => x.id === tabId); if (t) undoOf.set(tabId, [undoS.slice(), redoS.slice()]); return true;
}
const undoOf = new Map();   // タブごとの「戻る」「進む」
function showTab(id, d) {
  tabId = id; D = d || readDoc(id); saved = JSON.stringify(D); const [u, r] = undoOf.get(id) || [[], []]; undoS.splice(0, Infinity, ...u); redoS.splice(0, Infinity, ...r);
  sel = []; hover = null; sect = null; $('hint').textContent = ''; const ok = store(); rebuildSafe(); view.home(); return ok;
}
function switchTab(id) { if (id === tabId || !tabs.some((t) => t.id === id) || !leaveTab()) return; showTab(id); }
function newTab(d) {
  if (!leaveTab()) return false; d ||= blank(); if (d.name === '名称未設定') { let n = 1; const nm = () => '名称未設定' + (n > 1 ? n : ''); while (tabs.some((t) => t.name === nm())) n++; d.name = nm(); }
  const back = tabId, id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); tabs.push({ id, name: d.name });
  if (!showTab(id, d)) { tabs = tabs.filter((t) => t.id !== id); showTab(back); return false; } return true;   // 保存できないタブは作らない
}
function closeTab(id) {
  if (id === tabId && sketching) { toast('先にスケッチを終了してください'); return; }
  const i = tabs.findIndex((t) => t.id === id), d = id === tabId ? D : load(localStorage.getItem(docKey(id))); if (i < 0) return;
  if (d?.feats.length && !confirm(`「${d.name}」を閉じますか？\n（ファイルに保存していない内容は消えます）`)) return;
  if (id === tabId && cmd) endCmd(false, true);
  localStorage.removeItem(docKey(id)); localStorage.removeItem(draftKey(id)); undoOf.delete(id); bindFile(null, id); tabs.splice(i, 1);
  if (id !== tabId) { saveTabs(); tabBar(); return; }
  if (!tabs.length) tabs.push({ id: '', name: '名称未設定' });
  const n = tabs[Math.min(i, tabs.length - 1)].id; showTab(n);
}
function renameTab(id) { if (id !== tabId) switchTab(id); if (id !== tabId) return; const v = prompt('タブ（デザイン）の名前', D.name)?.trim(); if (v) { D.name = v; commit(); } }
function copyTab(id) { if (id !== tabId) switchTab(id); if (id === tabId) newTab({ ...clone(D), uid: blank().uid, name: D.name + ' のコピー' }); }
function tabBar() {
  const el = $('tabs3'), x = el.scrollLeft;
  el.innerHTML = tabs.map((t) => { const n = esc(t.id === tabId ? D.name : t.name), on = t.id === tabId; return `<div class="tab${on ? ' on' : ''}" data-id="${esc(t.id)}"><button type="button" class="tab-n" ${on ? 'aria-current="true"' : ''} title="${n}（ダブルクリックで名前を変更、右クリックで複製など）">${n}</button><button type="button" class="tab-x" title="閉じる" aria-label="${n} を閉じる">×</button></div>`; }).join('') + '<button type="button" class="tab-add" title="新しいタブで、別のデザインを始める" aria-label="新しいタブ">＋</button>';
  el.scrollLeft = x; const o = el.querySelector('.on'); if (o && (o.offsetLeft < el.scrollLeft || o.offsetLeft + o.offsetWidth > el.scrollLeft + el.clientWidth)) el.scrollLeft = o.offsetLeft - 20;
}
{ const el = $('tabs3'), idOf = (e) => e.target.closest('.tab')?.dataset.id; let last = [null, 0];
  el.addEventListener('click', (e) => {
    if (!view) return; const id = idOf(e); if (e.target.closest('.tab-add')) { newTab(); return; } if (id === undefined) return; if (e.target.closest('.tab-x')) { closeTab(id); return; }
    const twice = last[0] === id && e.timeStamp - last[1] < 400; last = [id, e.timeStamp]; if (twice) { last = [null, 0]; renameTab(id); } else switchTab(id);   // 押すたびに作り直すので、2 回押しは自分で数える
  });
  el.addEventListener('auxclick', (e) => { const id = idOf(e); if (view && e.button === 1 && id !== undefined) { e.preventDefault(); closeTab(id); } });
  el.addEventListener('contextmenu', (e) => { const id = idOf(e); if (!view || id === undefined) return; e.preventDefault(); menu(e.clientX, e.clientY, [['名前を変更', () => renameTab(id)], ['複製', () => copyTab(id)], null, ['閉じる', () => closeTab(id)]]); });
}
addEventListener('storage', (e) => {
  if (e.key === docKey(tabId) && e.newValue && e.newValue !== saved) toast('このデザインは別の窓でも変更されています。両方で直すと片方の変更が消えるので、どちらかを閉じてください');
  if (e.key === TABS3_KEY && view) { for (const x of readTabs()?.tabs || []) if (!tabs.some((y) => y.id === x.id) && hasDoc(x.id)) tabs.push(x); tabs = tabs.filter((t) => t.id === tabId || hasDoc(t.id)); tabBar(); }
});

function commit() { const now = JSON.stringify(D); if (now !== saved) { undoS.push(saved); if (undoS.length > 100) undoS.shift(); redoS.length = 0; saved = now; store(); } rebuild(); }
function travel(from, to) { if (sketching) return; if (cmd) { const c = cmd.type === 'color'; endCmd(false); if (!c) return; } if (!from.length) { toast('これ以上ありません'); return; } to.push(saved); saved = from.pop(); D = JSON.parse(saved); store(); sel = []; rebuild(); }
const inSketch = (k) => { const w = $('sk').contentWindow; if (sketching) { w[k](); w.focus(); } return !!sketching; };   // スケッチ中は、スケッチの中で戻す・進める
const undo = () => { if (!inSketch('undo')) travel(undoS, redoS); }, redo = () => { if (!inSketch('redo')) travel(redoS, undoS); };
// 文字の書体は、文字のあるデザインを開いた時・スケッチを始めた時に読み込む。そろったら作り直す
const hasText = (d = D) => d.feats.some((f) => f.doc && Object.values(f.doc.ents).some((e) => isTextProfile(f.doc, e)));
const needText = () => loadText().catch((e) => { console.error(e); toast('文字の書体を読み込めませんでした。通信を確かめて、ページを読み込み直してください'); throw e; });
function rebuildSafe() {   // 保存してあったデザインを開く時用。開けなければ元のデータを取っておいて、新しく始める
  try { rebuild(); } catch (e) { console.error(e); keepBroken(saved); D = blank(); rebuild(); }
  if (broken) brokenDialog();
}
function brokenDialog() {
  const raw = broken; broken = null; let name = ''; try { name = JSON.parse(raw)?.name || ''; } catch { /* */ }
  dlg.innerHTML = `<h3>前回のデザインを開けませんでした</h3><p class="note">新しいデザインで始めます。開けなかったデザインの元のデータは残してあるので、ファイルに保存しておけます（あとからでも「ファイル」→「開けなかったデザインを保存」で保存できます）。</p><div class="btns"><button class="keep">元のデータをファイルに保存</button><button class="cancel">閉じる</button></div>`;
  dlg.querySelector('.keep').addEventListener('click', () => { saveBroken(raw, name); dlg.close(); }); dlg.showModal();
}
function saveBroken(raw = localStorage.getItem(BROKEN), name = '') { if (!raw) return; if (!name) try { name = JSON.parse(raw)?.name || ''; } catch { /* */ } save(raw, `${name || 'デザイン'}（開けなかったデータ）.lsc3`, 'application/octet-stream'); toast('元のデータをファイルに保存しました'); }
// 前のデザインの穴・面のスケッチも、板と一緒に動くようにする（形は変わらない）
function anchor() { const now = JSON.stringify(D) === saved; if (K.anchorFeats(D.feats, hist) && now) { saved = JSON.stringify(D); store(); } }
function rebuild() { if (!textReady() && hasText()) needText().then(() => { K.forget(); rebuild(); }, () => {}); hist = K.runHistory(D.feats); anchor(); if (cmd) { const m = cmd; m.base = stateAt(m.at); } show(); panels(); }
function panels() { tabBar(); browser(); timeline(); $('dname').value = D.name; $('b-undo').disabled = !sketching && !undoS.length; $('b-redo').disabled = !sketching && !redoS.length; }
const LOCK_BODY = { door: '扉', case: 'ケース', front: 'フロント', upper: '上のケース', upfront: '上のフロント' };   // 切って分けたら「扉 (2)」
const bodyName = (id) => D.names[id] || (() => { const m = /^b(\d+)(?:_(.+))?$/.exec(id), f = m && feat(+m[1]); if (f?.type === 'lockset') { const [k, n] = m[2].split('_'), b = `b${m[1]}_${k}`; return n ? `${bodyName(b)} (${n})` : LOCK_BODY[k] || id; } const l = [...stateAt(end()).bodies.keys()].filter((b) => !D.names[b] && feat(+/^b(\d+)/.exec(b)[1])?.type !== 'lockset'); const i = l.indexOf(id); return 'ボディ' + (i < 0 ? m?.[1] : i + 1); })();
const visible = (id) => D.vis[id] !== false;

// ============================================================
// 表示
// ============================================================
// ボディの色。コピー・切り分けたボディは、自分の色がなければ元のボディの色になる
function colorOf(id, n = 0) {
  if (id in D.colors) return D.colors[id]; const m = /^b(\d+)(?:_(.+))?$/.exec(id), f = m && feat(+m[1]); if (!f || n > 50) return '';
  const k = +(m[2] || 1), src = f.type === 'pattern' ? f.bodies[Math.floor((k - 1) / Math.max(1, Math.round(f.n) * Math.round(f.n2 || 1) - 1))] : ['move', 'mirror'].includes(f.type) ? f.bodies[k - 1] : null;
  if (src) return colorOf(src, n + 1); return /_\d+$/.test(id) ? colorOf(id.replace(/_\d+$/, ''), n + 1) : '';
}
const lookOf = (id) => { const c = colorOf(id), o = /_door(_\d+)?$/.test(id) ? { color: '#c79b69', opacity: 0.4 } : /_(case|front|upper|upfront)(_\d+)?$/.test(id) ? { color: '#7d99bd' } : {}; return c ? { ...o, color: c } : o; };
let sect = null;   // 断面表示 { axis, pos, flip }
function show() {
  let base, disp, frames, toolShape = null, op = null;
  if (cmd?.type && CMD[cmd.type] && cmd.feat) {
    base = cmd.base; const ctx = K.context(D.feats); const r = cmd.type === 'sketch' ? { state: base } : K.applyFeature(base, cmd.feat, ctx); cmd.error = r.error; disp = r.state; frames = r.error ? base.frames : r.state.frames; toolShape = r.tool; op = cmd.feat.op || 'cut';
    if (cmd.type === 'sketch') cmd.error = cmd.feat.plane ? null : '平面を選んでください';
  } else { base = disp = stateAt(end()); frames = disp.frames; }
  const vis = (s) => [...s.bodies].filter(([id]) => visible(id)).map(([id, shape]) => ({ id, shape, ...lookOf(id) }));
  let list = vis(disp); const picks = vis(base);
  if (sketching) list = vis(sketching.base).map((b) => ({ ...b, opacity: Math.min(b.opacity ?? 1, 0.55) }));
  if (sect && !sketching) list = list.map((b) => { let s = null; try { s = K.cutShape(b.shape, sect.axis, sect.pos, sect.flip); } catch (e) { console.warn(e); s = b.shape; } return s && { ...b, shape: s }; }).filter(Boolean);
  lastBodies = list; view.setBodies(list, cmd?.feat ? picks : list);
  view.setTool(cmd?.feat && !cmd.error && ['cut', 'int'].includes(op) ? toolShape : null, op);
  const used = new Set((cmd?.feat?.profiles || []).map((p) => p.sk)); if (cmd?.feat?.axis?.sk) used.add(cmd.feat.axis.sk);
  view.setSketches(sketching ? [] : D.feats.slice(0, cmd?.feat ? cmd.at : end()).filter((f) => f.type === 'sketch' && !f.off && frames.has(f.id) && (visible(f.id) || used.has(f.id))).map((f) => ({ id: f.id, frame: frames.get(f.id), doc: f.doc })));
  const wantPlane = cmd && CMD[cmd.type]?.fields.some((q) => q.want?.includes('plane') && q.sel === cmd.field), pl = [];
  const size = Math.max(30, Math.min(150, view.half * 0.35));
  const osize = picks.length ? size : Math.min(size, 70 * view.mmPerPx);   // 原点の平面は画面で 140px ほど。ボディがある時は、埋もれて選べなくならないように大きいまま
  if (wantPlane || showOrigin) for (const [p, color] of [['XY', '#3a6fd8'], ['XZ', '#3f9e57'], ['YZ', '#d84b4b']]) pl.push({ ref: { kind: 'origin', p }, frame: K.ORIGIN[p], color, size: osize });
  for (const f of D.feats.slice(0, cmd?.feat ? cmd.at : end())) if (f.type === 'plane' && !f.off && frames.has(f.id) && (visible(f.id) || wantPlane)) pl.push({ ref: { kind: 'plane', id: f.id }, frame: frames.get(f.id), color: '#d9822b', size });
  if (cmd?.type === 'plane' && !cmd.error && cmd.feat.plane) pl.push({ ref: { kind: 'new' }, frame: frames.get(cmd.feat.id), color: '#d9822b', size });
  if (cmd?.type === 'hole') view.setSpots(sketchSpots(frames), holeFace()); else view.setSpots(null);
  view.setPlanes(sketching ? [] : pl); view.g.grid.visible = !sketching;
  arrow(); paint();
}
// 穴を開けられるスケッチの点: 見えているスケッチの点・線の端・円の中心。押し出して隠れたスケッチは、描いた点だけ
function sketchSpots(frames) {
  return D.feats.slice(0, cmd.at).filter((f) => f.type === 'sketch' && !f.off && frames.has(f.id)).flatMap((f) => {
    const { pts, ents, layers } = f.doc, l = new Map(), held = new Set(), fr = frames.get(f.id);
    for (const e of Object.values(ents)) { for (const k of ['a', 'b', 'c', 'p']) if (e[k]) held.add(e[k]); const y = layers?.find((q) => q.id === e.layer); if (!visible(f.id) || e.layer === 'LP' || y?.visible === false) continue; if (e.type !== 'text') for (const k of ['a', 'b']) if (e[k]) l.set(e[k], 'スケッチの角'); if (e.c) l.set(e.c, 'スケッチの円の中心'); }
    for (const k in pts) if (pts[k].user && k !== 'O' && !held.has(k)) l.set(k, 'スケッチの点');
    return [...l].filter(([k]) => pts[k]).map(([k, label]) => ({ sk: f.id, pt: k, p: K.toWorld(fr, pts[k].x, pts[k].y), label }));
  });
}
// 穴を開ける面: 角や辺の中点は面が 2 枚以上付いていて向きが決まらないので、面を選んだとき（cmd.face）だけ、その面の点として使う。向きが 1 つに決まる点は、選ばなくても使える
function holeFace() {
  const F = cmd.face, had = cmd.feat.pos.flatMap((h) => { try { return h.sk ? [] : K.holePoints(cmd.base, { ...cmd.feat, pos: [h] }, K.context(D.feats)); } catch { return []; } });
  return (b, s) => {
    const on = F?.b === b && s.faces.find((g) => g.i === F.i); if (on) return { f: on, on: true };
    const h = had.find((q) => q.b === b && V.dist(q.p, s.p) < 1e-3), f = h && s.faces.find((g) => V.dot(g.n, h.z) > 0.999); if (f) return { f };   // もう選んである点（もう一度押すと外せるように）
    return s.faces.every((g) => V.dot(g.n, s.faces[0].n) > 0.999) ? { f: s.faces[0] } : null;
  };
}
// 今選んでいる物を青く
function paint() { let l = cmd?.done ? [] : sel; if (cmd?.feat) l = CMD[cmd.type].fields.filter((q) => q.sel).flatMap((q) => picksOf(q.sel)); if (cmd?.face) l = [{ k: 'face', ...cmd.face }, ...l]; view.highlight(l.filter(Boolean), hover); }
function arrow() {
  const f = cmd?.feat, box = $('dimbox'); let a = null;
  if (f && f.type === 'extrude' && f.profiles.length && !f.all) try { const q = K.profileAnchor(cmd.base, K.context(D.feats), f.profiles), half = f.mode === 'sym' && !f.half ? 2 : 1; a = { ...q, dir: q.z, d: f.dist / half, on: (d) => setNum('dist', d * half) }; } catch { /* */ }
  if (f && f.type === 'plane' && f.plane) try { const q = K.planeFrame(cmd.base, f.plane); a = { p: q.o, dir: q.z, d: f.d, on: (d) => setNum('d', d) }; } catch { /* */ }
  if (f && ['fillet', 'chamfer'].includes(f.type) && f.edges.length) try { const q = cmd.anchor = (drag && cmd.anchor) || K.edgeAnchor(cmd.base, f.edges, view.toEye(), f.type); /* 引いている間は場所を変えない */ if (q) a = { ...q, d: f.r * q.k, on: (d) => setNum('r', Math.max(0.1, +(d / q.k).toFixed(3))) }; } catch (e) { console.warn(e); }
  if (f?.type === 'move' && f.bodies.length) try {   // X・Y・Z の矢印。根元は、動かした後のボディの真ん中
    const c = K.moveCenter(cmd.base, f), o = V.add(c, f.d);
    view.setArrow(['X', 'Y', 'Z'].map((n, i) => { const dir = K.AXES[n]; return { p: V.sub(o, V.mul(dir, f.d[i])), dir, d: f.d[i], free: true, color: ['#e03131', '#2f9e44', '#1d6ad6'][i], on: (d) => setNum('d.' + i, d), tip: (d) => `${n} ${fmtNum(d)} mm` }; })); box.hidden = true; return;
  } catch { /* */ }
  view.setArrow(a); box.hidden = !a; if (a && !box.contains(document.activeElement)) box.innerHTML = `<input type="text" inputmode="decimal" aria-label="${f.type === 'fillet' ? '半径' : '距離'}" value="${fmtNum(K2(f, CMD[f.type].main))}">`;
}
const K2 = (o, p) => p.split('.').reduce((x, k) => x?.[k], o);
const put = (o, p, v) => { const k = p.split('.'), l = k.pop(); k.reduce((x, y) => x[y], o)[l] = v; };

// ============================================================
// コマンド
// ============================================================
function startCmd(type, edit) {
  if (sketching) return; if (cmd) endCmd(false, true);
  if (SPECIAL[type] && !edit) { SPECIAL[type](); return; }
  if (type === 'lockset') tplHideLoad();
  const c = CMD[type], at = edit ? D.feats.indexOf(edit) : end(), f = edit ? clone(edit) : { id: D.seq, type, name: `${NAMES[type]}${D.feats.filter((x) => x.type === type).length + 1}`, ...c.def() };
  if (type === 'extrude') f.half ??= f.mode !== 'sym';
  cmd = { type, feat: f, at, isNew: !edit, base: stateAt(at), field: c.fields.find((q) => q.sel)?.sel, autoOp: !edit && 'op' in f && ['extrude', 'revolve'].includes(type) };
  if (!edit) f.skip = [...cmd.base.bodies.keys()].filter((b) => !visible(b));
  if (type === 'hole' && f.own === undefined) f.own = false;   // 前の版で作った穴は、通る所すべてに開ける（形を変えない）
  const pre = sel; sel = []; hover = null;
  if (type === 'hole' && !edit) { const p = pre.find((q) => q.k === 'face' && faceOf(q).n); if (p) cmd.face = { b: p.b, i: p.i }; }   // 先に選んであった面に開ける
  else if (!edit) for (const p of pre) for (const q of c.fields) if (q.sel && accepts(q, p)) { addPick(q, p, true); break; }
  if (!edit && type === 'sketch' && f.plane) { okCmd(); return; }
  if (type === 'extrude' && !edit && !f.profiles.length) {   // 選べる領域が 1 つだけなら最初から選ぶ
    show(); if (view.regions.length === 1) addPick(PROFILE, { k: 'region', sk: view.regions[0].sk, r: view.regions[0].r }, true);
  }
  nextField(); autoOp(); show(); cmdPanel(); timeline(); $('hint').textContent = c.hint;
  if (!edit) { const l = c.fields.filter((q) => q.sel).flatMap((q) => picksOf(q.sel)); cmd.auto = l.length === 1 ? pickKey(l[0]) : null; }   // 最初から選ばれている物
  if (type === 'lockset' && !edit && !cmd.base.bodies.size) { const k = view.pickList; view.pickList = lastBodies; view.home(); view.pickList = k; }   // 扉は大きいので、全体が見える所まで引く
}
function endCmd(ok, quiet) {
  if (!cmd) return; const m = cmd;
  if (ok && m.feat) {
    if (m.error) { toast(m.error); return; }
    if (m.isNew) { D.seq++; D.feats.splice(m.at, 0, m.feat); if (D.roll !== null) D.roll++; for (const p of m.feat.profiles || []) if (p.sk) D.vis[p.sk] = false; } else D.feats[m.at] = m.feat;
  }
  if (m.type === 'section' && !ok) sect = null;
  cmd = null; hover = null; mpts = []; view.marks([]); $('cmd').hidden = true; $('hint').textContent = ''; $('tip').hidden = true; ribbonState();
  if (ok && m.feat) { commit(); const bad = hist.findIndex((h, i) => h.error && i > m.at); if (bad >= 0) toast(`「${D.feats[bad].name}」が作り直せなくなりました。履歴の赤い印をダブルクリックして直してください`); if (m.isNew && m.at === 0) view.home(); } else if (!quiet) { show(); panels(); }
}
function okCmd() {
  if (cmd?.feat && !numsOk()) return;
  if (cmd?.type !== 'sketch') { endCmd(true); return; }
  const f = cmd.feat, m = cmd; if (!f.plane) { toast('平面を選んでください'); return; }
  if (!m.isNew) { endCmd(true); return; }   // 平面の付け替え
  if (m.give) { cmd = null; $('cmd').hidden = true; $('hint').textContent = ''; insert2d(m.give.d, m.give.name, f.plane, m.give.src); return; }   // 2D の図面を、選んだ面に
  try { f.doc = sketchDoc(m.base, f.plane); } catch (e) { toast(e.message); return; }
  cmd = null; $('cmd').hidden = true; $('hint').textContent = ''; D.seq++; openSketch(f, m.at, true);
}
const accepts = (q, p) => q.want.includes(p.k) && !(q.want.includes('flat') && p.k === 'face' && !faceOf(p).n);
const shapeOf = (b) => (cmd?.feat ? cmd.base : stateAt(end())).bodies.get(b);
const faceOf = (p) => K.faceInfo(shapeOf(p.b), p.i);
// 拾った物 → 覚えておく形（参照）
function toRef(key, p) {
  const s = cmd.base;
  if (key === 'profiles') return p.k === 'region' ? { sk: p.sk, ents: p.r.ents, pt: p.r.pt } : { ref: K.makeRef(s, p.b, 'face', p.i) };
  if (key === 'plane') return p.k === 'plane' ? p.ref : { kind: 'face', ref: K.makeRef(s, p.b, 'face', p.i), by: K.poseOf(s, p.b) };
  if (key === 'axis') return p.k === 'curve' ? { sk: p.sk, ent: p.ent } : { ref: K.makeRef(s, p.b, 'edge', p.i) };
  if (p.k === 'body') return p.b;
  if (key === 'pos') { if (p.sk) return { sk: p.sk, pt: p.pt }; const i = faceOf(p), fr = K.frameFrom(i.n, i.c), l = K.toLocal(fr, p.p); return { ref: K.makeRef(s, p.b, 'face', p.i), by: K.poseOf(s, p.b), pin: true, u: +l[0].toFixed(4), v: +l[1].toFixed(4) }; }
  return K.makeRef(s, p.b, p.k, p.i);
}
// 参照 → 画面で光らせる物
function picksOf(key) {
  const v = cmd.feat[key], l = v == null ? [] : Array.isArray(v) ? v : [v], s = cmd.base;
  return l.map((x) => {
    if (typeof x === 'string') return { k: 'body', b: x };
    if (x.pt && x.ents) { const sk = feat(x.sk), r = sk && findRegion(sk.doc, x); return r ? { k: 'region', sk: x.sk, r, f: s.frames.get(x.sk) } : null; }
    if (key === 'pos') { try { return { k: 'point', p: K.holePoints(s, { ...cmd.feat, pos: [x] }, K.context(D.feats))[0].p }; } catch { return null; } }
    if (x.kind === 'origin' || x.kind === 'plane') return { k: 'plane', ref: x }; if (x.o) return null;
    if (x.sk) { const c = view.curves.find((q) => q.sk === x.sk && q.ent === x.ent); return c ? { k: 'curve', ...c } : null; }
    const ref = x.ref || x, r = K.resolveRef(s, ref); return r ? { k: ref.k, b: r.b, i: r.i } : null;
  });
}
const pickKey = (p) => p && (p.k === 'region' ? `r${p.sk}:${p.r.pt.x},${p.r.pt.y}` : p.k === 'plane' ? JSON.stringify(p.ref) : p.k === 'curve' ? `c${p.sk}:${p.ent}` : p.k === 'point' ? 'p' + p.p.map((x) => x.toFixed(3)) : `${p.k}${p.b}:${p.i ?? ''}`);
function addPick(q, p, keep) {
  const f = cmd.feat, ref = toRef(q.sel, p), list = Array.isArray(f[q.sel]), auto = cmd.auto; cmd.auto = null;
  if (auto && !keep && q.multi && auto === pickKey(p) && f[q.sel].length === 1) return;   // 最初から選ばれている物を、選ぶつもりで押したときは外さない
  if (!q.multi) { f[q.sel] = list ? [ref] : ref; if (!keep) nextField(); return; }
  const i = picksOf(q.sel).findIndex((x) => (q.sel === 'pos' ? x && V.dist(x.p, p.p) < 1e-3 : pickKey(x) === pickKey(p)));
  if (i >= 0 && q.sel === 'pos' && cmd.face && p.on && V.dot(K.holePoints(cmd.base, { ...f, pos: [f.pos[i]] }, K.context(D.feats))[0].z, p.n) < 0.999) { f.pos[i] = ref; return; }   // 面を選び直して同じ点を押したら、向きだけ替える
  if (i >= 0) f[q.sel].splice(i, 1); else f[q.sel].push(ref);
}
const filled = (v) => (Array.isArray(v) ? v.length > 0 : v != null);
function nextField() { const c = CMD[cmd.type], cur = c.fields.find((q) => q.sel === cmd.field); if (cur && !filled(cmd.feat[cur.sel])) return; const n = c.fields.find((q) => q.sel && !filled(cmd.feat[q.sel])); if (n) cmd.field = n.sel; }
// 操作（新規・結合・切り取り）を形から自動で決める。自分で選んだあとは変えない
function autoOp() {
  const m = cmd, f = m?.feat; if (!m?.autoOp) return;
  if (!m.base.bodies.size) { f.op = 'new'; return; }
  try {
    const q = K.profileAnchor(m.base, K.context(D.feats), f.profiles), s = (f.dist ?? 1) < 0 ? -1 : 1, ins = (p) => inside(p);
    if (f.type === 'revolve') { f.op = ins(q.p) ? 'join' : 'new'; return; }
    const ahead = ins(V.add(q.p, V.mul(q.z, 0.02 * s))), behind = ins(V.add(q.p, V.mul(q.z, -0.02 * s))); f.op = ahead ? 'cut' : behind ? 'join' : 'new';
  } catch { f.op = 'new'; }
}
function inside(p) {   // 点がどれかのボディの中か（斜めの線が面を横切る回数で）
  const d = V.norm([0.5377, 0.2713, 0.7981]);
  for (const [id, s] of cmd.base.bodies) {
    if (!visible(id)) continue; const m = K.meshOf(s), g = (i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]; let n = 0;
    for (let t = 0; t < m.tri.length; t += 3) { const a = g(m.tri[t]), e1 = V.sub(g(m.tri[t + 1]), a), e2 = V.sub(g(m.tri[t + 2]), a), h = V.cross(d, e2), k = V.dot(e1, h); if (Math.abs(k) < 1e-12) continue; const w = V.sub(p, a), u = V.dot(w, h) / k; if (u < 0 || u > 1) continue; const q = V.cross(w, e1), v = V.dot(d, q) / k; if (v < 0 || u + v > 1) continue; if (V.dot(e2, q) / k > 0) n++; }
    if (n % 2) return true;
  }
  return false;
}
let numT = 0;
function setNum(path, v, now) {   // 数を変えて表示し直す（引っぱっている間は 1 コマに 1 回）
  put(cmd.feat, path, v); if (path.startsWith('dims.')) cmd.feat.prov = cmd.feat.prov.filter((x) => x !== path.slice(5));
  autoOp(); const go = () => { numT = 0; if (cmd?.feat) { show(); cmdPanel(); } }; if (now) go(); else if (!numT) numT = requestAnimationFrame(go);
}
const parse = (t) => { t = String(t).trim().replace(/^[ー－−]/, '-'); return evalExpr(t.startsWith('-') ? '0' + t : t); };
function readNum(inp, path) { const v = parse(inp.value); if (!isFinite(v)) { toast(BAD_NUM); return false; } if (Math.abs(v - K2(cmd.feat, path)) > 1e-9) setNum(path, v, true); return true; }
// 打っている途中の数を形に入れる。パネルは作り直さない（作り直すと、打っている欄や、押しかけの OK ボタンが消える）
let live = null, liveT = 0;
function liveNum(inp, path) { live = { inp, path, cmd }; clearTimeout(liveT); liveT = setTimeout(flushNum, 150); }
function flushNum() {
  clearTimeout(liveT); const q = live; live = null; if (!q || !cmd?.feat || q.cmd !== cmd) return;
  const f = cmd.feat, v = parse(q.inp.value); if (!isFinite(v) || Math.abs(v - K2(f, q.path)) < 1e-9) return;
  put(f, q.path, v); if (q.path === 'bs') { caseBack(f.cid, f.dims, v); f.rev = 1; } if (q.path.startsWith('dims.')) { f.prov = f.prov.filter((x) => x !== q.path.slice(5)); q.inp.closest('label')?.querySelector('.prov')?.remove(); }
  autoOp(); show();
  const el = $('cmd'); for (const i of el.querySelectorAll('[data-num]')) if (i !== q.inp) i.value = fmtNum(K2(f, i.dataset.num));
  for (const b of el.querySelectorAll('[data-seg]')) b.classList.toggle('on', same(K2(f, b.dataset.seg), JSON.parse(b.dataset.v)));
  for (const b of el.querySelectorAll('[data-screw]')) b.classList.toggle('on', isScrew(f, SCREWS[+b.dataset.screw]));
  for (const i of el.querySelectorAll('[data-pop]')) i.value = f[i.dataset.pop];
  el.querySelector('.err')?.remove(); if (cmd.error) { const p = document.createElement('p'); p.className = 'err'; p.textContent = cmd.error; el.querySelector('.body').appendChild(p); }
  el.querySelector('[data-c=ok]').disabled = !!cmd.error;
}
const BAD_NUM = '数字か式（例: 1200/2）を入れてください';
function leaveNum(inp, path) { if (!isFinite(parse(inp.value))) { toast(BAD_NUM); return; } live = { inp, path, cmd }; flushNum(); }
function numsOk() {   // OK の前に、打ちかけの数を入れる。読めない数があれば止める
  flushNum(); const bad = [...$('cmd').querySelectorAll('[data-num]'), ...($('dimbox').hidden ? [] : $('dimbox').querySelectorAll('input'))].find((i) => !isFinite(parse(i.value)));
  if (bad) { toast(BAD_NUM); bad.focus(); bad.select(); } return !bad;
}

function cmdPanel() {
  ribbonState();
  const el = $('cmd'), m = cmd; if (!m) { el.hidden = true; return; }
  const foc = el.contains(document.activeElement) ? document.activeElement.dataset.num : null, top = el.querySelector('.body')?.scrollTop || 0;
  if (m.html) { el.innerHTML = `<header>${icon(m.type)}${m.title}</header><div class="body">${m.html()}</div><footer>${m.type === 'section' ? '<button data-c="cancel">断面をやめる</button><button class="primary" data-c="keep">このまま閉じる</button>' : '<button data-c="cancel">閉じる</button>'}</footer>`; el.hidden = false; return; }
  const c = CMD[m.type], f = m.feat;
  const row = (q) => {
    if (q.show && !q.show(f)) return '';
    if (q.sel) { const n = Array.isArray(f[q.sel]) ? f[q.sel].length : f[q.sel] ? 1 : 0, ax = f[q.sel]?.o; return `<div class="row"><span>${q.label}</span><button class="selbox ${m.field === q.sel ? 'on' : ''}" data-field="${q.sel}">${ax ? ax + ' 軸' : n ? `${n} 個 選択` : m.field === q.sel ? 'クリックで選択' : '選択'}</button>${n ? `<button data-clear="${q.sel}" title="選択を外す" aria-label="選択を外す">×</button>` : ''}</div>${q.axes ? `<div class="row"><span></span>${AX.map(([a]) => `<button data-axis="${a}" class="${ax === a ? 'on' : ''}">${a}</button>`).join('')}</div>` : ''}`; }
    if (q.lock) return `<label class="row lock"><span>錠ケース</span><select data-lock aria-label="錠ケース">${caseOptions(f.cid, tplHide)}</select></label>`;
    if (q.num) return `<label class="row"><span>${typeof q.label === 'function' ? q.label(f) : q.label}${q.prov && f.prov.includes(q.prov) ? ' <span class="prov">仮</span>' : ''}</span><input type="text" inputmode="decimal" data-num="${q.num}" value="${fmtNum(K2(f, q.num))}"><span class="unit">${q.unit || 'mm'}</span></label>`;
    if (q.seg) return `<div class="row${q.seg === 'bs' ? ' bs' : q.seg === 'kind' ? ' one' : ''}"><span>${q.label}</span>${(typeof q.opts === 'function' ? q.opts(f) : q.opts).map(([v, l]) => `<button data-seg="${q.seg}" data-v='${JSON.stringify(v)}' class="${same(K2(f, q.seg), v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    if (q.pop) return `<label class="row"><span>${q.label}</span><select data-pop="${q.pop}">${q.opts.map(([v, l]) => `<option value="${v}" ${f[q.pop] === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;
    if (q.chk) return `<label class="row"><span>${q.label}</span><input type="checkbox" data-chk="${q.chk}" ${f[q.chk] ? 'checked' : ''}></label>`;
    if (q.act) return `<div class="row"><span></span><button data-act="${q.act}">⇅ ${q.label}</button></div>`;
    if (q.note) return `<p class="note">${q.note(f)}</p>`;
    if (q.screw) return `<div class="row"><span>ビス</span>${SCREWS.map((s, i) => `<button data-screw="${i}" class="${isScrew(f, s) ? 'on' : ''}">${s[0]}</button>`).join('')}</div>`;
    if (q.face) return `<div class="row"><span>開ける面</span><span class="selbox face${m.face ? ' on' : ''}">${m.face ? '選択中' : '角・辺に開けるとき選ぶ'}</span>${m.face ? '<button data-c="noface" title="面の選択を外す" aria-label="面の選択を外す">×</button>' : ''}</div>`;
    if (q.pos) return f.pos.map((h, i) => (h.sk || h.pin ? '' : `<div class="row"><span>${i + 1} の位置</span><input type="text" inputmode="decimal" data-num="pos.${i}.u" value="${fmtNum(h.u)}" style="width:62px" aria-label="横"><input type="text" inputmode="decimal" data-num="pos.${i}.v" value="${fmtNum(h.v)}" style="width:62px" aria-label="縦"></div>`)).join('');
    return '';
  };
  const empty = c.fields.some((q) => q.sel && !filled(f[q.sel]));
  el.innerHTML = `<header>${icon(m.type)}${m.isNew ? c.title : `${esc(f.name)} を編集`}</header><div class="body">${c.fields.map(row).join('')}${m.error && !empty ? `<p class="err">${esc(m.error)}</p>` : ''}</div><footer><button data-c="cancel">キャンセル</button><button class="primary" data-c="ok" ${m.error ? 'disabled' : ''}>OK</button></footer>`;
  el.hidden = false; el.querySelector('.body').scrollTop = top; if (foc) { const i = el.querySelector(`[data-num="${foc}"]`); if (i) { i.focus(); i.select(); } }
}
$('cmd').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || !cmd) return; const d = b.dataset, f = cmd.feat;
  if (d.c === 'ok') okCmd(); else if (d.c === 'cancel') endCmd(false); else if (d.c === 'keep') { cmd = null; $('cmd').hidden = true; show(); ribbonState(); }
  else if (d.c === 'noface') { cmd.face = null; show(); cmdPanel(); }
  else if (d.field) { cmd.field = d.field; show(); cmdPanel(); }
  else if (d.clear) { f[d.clear] = Array.isArray(f[d.clear]) ? [] : null; cmd.field = d.clear; autoOp(); show(); cmdPanel(); }
  else if (d.axis) { f.axis = { o: d.axis }; nextField(); autoOp(); show(); cmdPanel(); }
  else if (d.screw) { Object.assign(f, screwHole(f, SCREWS[+d.screw])); show(); cmdPanel(); }
  else if (d.seg) {
    const size = f.type === 'hole' && SCREWS.find((s) => isScrew(f, s)); put(f, d.seg, JSON.parse(d.v));   // 通し穴 ⇔ 下穴・皿 を替えても、選んだ呼びのまま
    if (f.type === 'hole' && ((d.seg === 'kind' && f.kind === 'scr') || (size && ['kind', 'use'].includes(d.seg) && f.kind !== 'plain'))) { f.use ??= 'thru'; Object.assign(f, screwHole(f, size || SCREWS[1])); }
    if (d.seg === 'bs') { caseBack(f.cid, f.dims, f.bs); f.rev = 1; } autoOp(); show(); cmdPanel(); }
  else if (d.act === 'flip') { f.dist = -f.dist; autoOp(); show(); cmdPanel(); }
  else cmd.click?.(d);
});
$('cmd').addEventListener('change', (e) => {
  const t = e.target, d = t.dataset; if (!cmd) return; if (cmd.change) { cmd.change(t); return; }
  if (d.lock !== undefined) { const f = cmd.feat, old = f.bs; Object.assign(f, { cid: t.value, rev: 1 }, caseStart(t.value, old)); show(); cmdPanel(); if (f.bs !== old) toast(`バックセットは ${f.bs} にしました（この錠に ${fmtNum(old)} はありません）`); return; }
  if (d.num) leaveNum(t, d.num); else if (d.pop) { cmd.feat[d.pop] = t.value; cmd.autoOp = false; show(); cmdPanel(); } else if (d.chk) { cmd.feat[d.chk] = t.checked; show(); cmdPanel(); }
});
$('cmd').addEventListener('input', (e) => { const t = e.target; if (cmd?.feat && t.dataset.num) liveNum(t, t.dataset.num); else cmd?.input?.(t); });
function enterKey(inp, path) { if (readNum(inp, path) && !cmd.error) okCmd(); }
$('cmd').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.num && cmd?.feat) { e.preventDefault(); enterKey(e.target, e.target.dataset.num); } });
$('dimbox').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); enterKey(e.target, CMD[cmd.type].main); } });
$('dimbox').addEventListener('change', (e) => { if (cmd?.feat) leaveNum(e.target, CMD[cmd.type].main); });
$('dimbox').addEventListener('input', (e) => { if (cmd?.feat) liveNum(e.target, CMD[cmd.type].main); });

// ============================================================
// 検査・挿入など（履歴に残らないコマンド）
// ============================================================
let mpts = [];
// 色の見本をボディ（立体か左の一覧）へドラッグ＆ドロップ。マウスと指の両方で使えるように pointer で処理する
$('cmd').addEventListener('pointerdown', (e) => {
  const src = e.target.closest('.sw [data-color], input[type=color]'); if (cmd?.type !== 'color' || !src || e.button || !e.isPrimary) return;
  const c = src.dataset.color ?? src.value, id = e.pointerId, x0 = e.clientX, y0 = e.clientY, touch = e.pointerType === 'touch'; let g = null, at = null;
  const under = (x, y) => { const el = document.elementFromPoint(x, y), i = el?.closest?.('.bi[data-k=body]'); if (i) return visible(i.dataset.id) ? i.dataset.id : null; if (el !== cv) return null; const q = cv.getBoundingClientRect(); return view.pick(x - q.left, y - q.top, new Set(['body']), touch)?.b || null; };
  const mark = (b) => { at = b; view.highlight([], b ? { k: 'body', b } : null, c, 0.9); for (const i of $('browser').querySelectorAll('.bi')) i.classList.toggle('drop', !!b && i.dataset.id === b); g.classList.toggle('ok', !!b); };
  const move = (q) => {
    if (q.pointerId !== id) return; if (!g) { if (Math.hypot(q.clientX - x0, q.clientY - y0) < 6) return; g = document.createElement('div'); g.className = 'chip'; g.style.background = c; document.body.append(g); mark(null); }
    q.preventDefault(); g.style.left = q.clientX + 'px'; g.style.top = q.clientY + 'px'; const b = under(q.clientX, q.clientY); if (b !== at) mark(b);
  };
  const stop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', stop); removeEventListener('keydown', key, true); if (!g) return; g.remove(); for (const i of $('browser').querySelectorAll('.drop')) i.classList.remove('drop'); paint(); const no = (q) => { q.preventDefault(); q.stopPropagation(); }; addEventListener('click', no, { capture: true, once: true }); setTimeout(() => removeEventListener('click', no, true), 0); };   // 離した時のクリックは数えない
  const up = (q) => { if (q.pointerId !== id) return; const b = g && under(q.clientX, q.clientY); stop(); if (b && cmd?.type === 'color') cmd.drop(b, c); }, key = (q) => { if (g && q.key === 'Escape') { q.preventDefault(); q.stopPropagation(); stop(); } };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', stop); addEventListener('keydown', key, true);
});
$('cmd').addEventListener('dragstart', (e) => e.preventDefault());
const SPECIAL = {
  measure() { mpts = []; cmd = { type: 'measure', title: '測る', html: () => { if (mpts.length < 2) return `<p class="note">${mpts.length ? `1 点目: ${mpts[0].label}。2 点目をクリック` : '1 点目をクリック。端点・中点・円の中心にくっつきます'}</p>`; const d = V.sub(mpts[1].p, mpts[0].p).map(Math.abs); return `<div class="res">距離 <b>${fmtNum(V.len(d))}</b> mm<br>X ${fmtNum(d[0])}　Y ${fmtNum(d[1])}　Z ${fmtNum(d[2])}</div><p class="note">${mpts[0].label} → ${mpts[1].label}</p>`; } }; cmdPanel(); $('hint').textContent = '2 点をクリックして距離を測る'; },
  section() {
    const all = [...stateAt(end()).bodies.values()]; if (!all.length) { toast('ボディがありません'); return; }
    const range = () => { const i = 'XYZ'.indexOf(sect.axis); return [Math.min(...all.map((s) => K.shapeInfo(s).bb[0][i])), Math.max(...all.map((s) => K.shapeInfo(s).bb[1][i]))]; }, mid = () => { const r = range(); sect.pos = Math.round((r[0] + r[1]) * 5) / 10; sect.flip = view.cam.position.clone().sub(view.ctl.target).toArray()['XYZ'.indexOf(sect.axis)] > 0; };   // 切り口がこちらを向く側を残す
    if (!sect) { sect = { axis: 'X', pos: 0, flip: false }; mid(); }
    let t = 0; const upd = () => { if (!t) t = requestAnimationFrame(() => { t = 0; show(); }); };
    cmd = { type: 'section', title: '断面で見る', html: () => { const r = range(); return `<div class="row"><span>切る向き</span>${AX.map(([a]) => `<button data-ax="${a}" class="${sect.axis === a ? 'on' : ''}">${a}</button>`).join('')}</div><div class="row"><input type="range" style="flex:1" min="${r[0]}" max="${r[1]}" step="0.1" value="${sect.pos}" aria-label="位置"><input type="text" inputmode="decimal" data-pos value="${fmtNum(sect.pos)}"></div><div class="row"><button data-flip="1">残す側を反対に</button></div>`; },
      click: (d) => { if (d.ax) { sect.axis = d.ax; mid(); } if (d.flip) sect.flip = !sect.flip; show(); cmdPanel(); }, input: (t2) => { if (t2.type === 'range') { sect.pos = +t2.value; $('cmd').querySelector('[data-pos]').value = fmtNum(sect.pos); upd(); } }, change: (t2) => { const v = parse(t2.value); if (isFinite(v)) sect.pos = v; show(); cmdPanel(); } };
    show(); cmdPanel();
  },
  inter() {
    const l = [...stateAt(end()).bodies].filter(([id]) => visible(id)), out = []; if (l.length < 2) { toast('表示中のボディが 2 つ以上必要です'); return; }
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const r = K.interference(l[i][1], l[j][1]); if (r) out.push({ t: `${bodyName(l[i][0])} と ${bodyName(l[j][0])}`, ...r }); }
    cmd = { type: 'inter', title: '干渉', html: () => (out.length ? `<p>重なっている所: ${out.length} か所</p>${out.map((o, i) => `<div class="row"><span>${esc(o.t)}<br><small>${fmtNum(o.vol, 2)} mm³</small></span><button data-n="${i}">見る</button></div>`).join('')}` : '<p>ボディどうしの重なりはありません。</p><p class="note">面がぴったり接しているだけの所は、重なりに数えません。</p>'), click: (d) => { if (d.n !== undefined) { view.setTool(out[+d.n].shape, 'cut'); view.setBodies(lastBodies.map((b) => ({ ...b, opacity: 0.25 }))); } } };
    cmdPanel(); if (out.length) cmd.click({ n: 0 });
  },
  from2d() { from2dDialog(); },
  dxf() { pickFile('.dxf', async (f) => { const sh = importDXF(decodeDXF(await f.arrayBuffer())); const keep = doc; let d, n; try { doc = newDoc(); n = addShapes(sh); d = clone(doc); } finally { doc = keep; } if (!n) { toast('図形が見つかりませんでした'); return; } insert({ type: 'sketch', name: f.name.replace(/\.dxf$/i, ''), plane: { kind: 'origin', p: 'XY' }, doc: d }); commit(); view.home(); toast('DXF をスケッチとして入れました。「押し出し」で立体にできます' + skippedNote(sh)); }); },
  color() {   // ボディを選んで色を押す
    const bs = stateAt(end()).bodies; if (!bs.size) { toast('ボディがありません'); return; }
    let ids = [...new Set(sel.filter((s) => s.b && bs.has(s.b)).map((s) => s.b))]; const shown = [...bs.keys()].filter(visible); if (!ids.length && shown.length === 1) ids = shown;
    sel = ids.map((b) => ({ k: 'body', b }));
    const set = (c) => { if (!sel.length) { toast('先に色を付けるボディをクリックしてください'); return; } for (const s of sel) D.colors[s.b] = c; cmd.done = true; hover = null; commit(); cmdPanel(); };
    cmd = { type: 'color', title: '色', done: false,
      html: () => { const cs = [...new Set(sel.map((s) => colorOf(s.b)))], now = cs.length === 1 ? cs[0] : null; return `<div class="row"><span>ボディ</span><b class="cname">${sel.length === 1 ? esc(bodyName(sel[0].b)) : sel.length ? `${sel.length} 個 選択` : 'クリックで選択'}</b></div><div class="sw">${COLORS.map(([c, n]) => `<button data-color="${c}" style="background:${c}" title="${n}" aria-label="${n}" class="${now === c ? 'on' : ''}"></button>`).join('')}</div><label class="row"><span>ほかの色</span><input type="color" value="${now || '#b4bcc6'}"></label><div class="row"><span></span><button data-color="">元の色に戻す</button></div>`; },
      click: (d) => { if (d.color !== undefined) set(d.color); }, change: (t) => { if (t.type === 'color') set(t.value); },
      drop: (b, c) => { sel = [{ k: 'body', b }]; set(c); },
      pick: (b, add) => { const i = sel.findIndex((s) => s.b === b), p = { k: 'body', b }; if (add) i >= 0 ? sel.splice(i, 1) : sel.push(p); else sel = [p]; cmd.done = false; paint(); browser(); cmdPanel(); } };
    show(); browser(); cmdPanel(); $('hint').textContent = 'ボディをクリックして色を選ぶか、色をボディまで引っぱって落とす';
  },
  tpl: tplDialog, export: exportDialog, fit: () => openFit(),
};
function insert(f) { const x = { id: D.seq++, ...f }; D.feats.splice(end(), 0, x); if (D.roll !== null) D.roll++; return x; }
function pickFile(accept, fn) { const i = $('file'); i.accept = accept; i.value = ''; i.onchange = async () => { const f = i.files[0]; if (!f) return; try { await fn(f); } catch (e) { console.error(e); toast('ファイルを読み込めませんでした'); } }; i.click(); }

// ============================================================
// 2D 版の図面をスケッチとして入れる（2D 版の「3Dへ」と、ここの「2Dから」）
// ============================================================
function insert2d(d, name, plane = { kind: 'origin', p: 'XY' }, src) {
  insert({ type: 'sketch', name, plane, doc: d, ...(src ? { src } : {}) }); commit(); view.home();
  const go = () => {
    const n = regionsOf(d).length; if (!n) { toast(`「${name}」を入れました。囲まれた所がないので、立体にするには、スケッチを開いて線をつないでください`); return; }
    startCmd('extrude'); toast(n > 1 ? `「${name}」を入れました。厚みを付ける所をクリックしてください` : `「${name}」を入れました。厚みを入れて「OK」を押してください`);
  };
  if (Object.values(d.ents).some((e) => isTextProfile(d, e)) && !textReady()) needText().then(go, go); else go();
}
// 2D 版から移ってきたとき（1 回だけ）: 「3Dへ」なら渡された図形、「3D」への切り替えなら開いていた図面を、どこに置くか聞く
function take2d() {
  if (EDITION) return;
  let q = null; try { q = JSON.parse(sessionStorage.getItem(TO3D_KEY)); sessionStorage.removeItem(TO3D_KEY); } catch { /* */ } if (!q) return;
  if (q.ask) { if (!ask2d()) return; const l = list2d(), a = l[0]; if (a?.now && !D.feats.some((f) => f.src === a.src || f.pasted?.includes(a.src))) from2dDialog({ l, auto: true }); return; }   // もう入れた図面のままなら聞かない
  if (!q.doc?.pts || !q.doc.ents || !q.doc.cons) return;
  const d = SK.take(q.doc, q.ids); if (d) from2dDialog({ l: [{ name: q.name || '2D の図面', d }] }); else toast('立体にできる線・円・文字がありませんでした');
}
const ASK2D_KEY = 'sketchcad3d.ask2d', ask2d = () => localStorage.getItem(ASK2D_KEY) !== '0';   // 切り替えたときに聞くか
const svg2d = (d) => {
  const P = (id) => d.pts[id], b = [Infinity, Infinity, -Infinity, -Infinity], out = [], add = (x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], -y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], -y); };
  for (const e of Object.values(d.ents)) {
    if (e.cons) continue;
    if (e.type === 'circle') { const c = P(e.c); add(c.x - e.r, c.y - e.r); add(c.x + e.r, c.y + e.r); out.push(`M${c.x - e.r} ${-c.y}a${e.r} ${e.r} 0 1 0 ${2 * e.r} 0a${e.r} ${e.r} 0 1 0 ${-2 * e.r} 0`); }
    else if (e.type === 'line') { const p = P(e.a), q = P(e.b); add(p.x, p.y); add(q.x, q.y); out.push(`M${p.x} ${-p.y}L${q.x} ${-q.y}`); }
    else if (e.type === 'arc') { const c = P(e.c), p = P(e.a), q = P(e.b), r = G.dist(c, p), w = G.wrap2pi(G.ang(G.sub(q, c)) - G.ang(G.sub(p, c))); add(p.x, p.y); add(q.x, q.y); out.push(`M${p.x} ${-p.y}A${r} ${r} 0 ${w > Math.PI ? 1 : 0} 0 ${q.x} ${-q.y}`); }
  }
  if (!out.length) return '<svg viewBox="0 0 24 24"><text x="12" y="17" font-size="15" text-anchor="middle">あ</text></svg>';
  const m = Math.max(b[2] - b[0], b[3] - b[1], 1) * 0.05; return `<svg viewBox="${b[0] - m} ${b[1] - m} ${b[2] - b[0] + 2 * m} ${b[3] - b[1] + 2 * m}"><path d="${out.join('')}" fill="none" stroke="#1d4f91" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>`;
};
// 2D 版で開いている図面（いま見ていたタブを先頭に）と、そのレイヤーごと
function list2d() {
  const js = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, ix = js(TABS2D_KEY), l = [], now = ix?.tabs?.[ix.active | 0], pk = js(TABS2D_KEY + '.sel'), hash = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
  for (const t of [...(ix?.tabs || [])].sort((a, b) => (b === now) - (a === now))) {
    const d = js(TABS2D_KEY + '.' + t.id); if (!d?.pts || !d.ents || !d.cons) continue; const name = t.name || '図面', at0 = {}, all = SK.take(clone(d), null, at0); if (!all) continue; const part = (ids) => { const q = {}, r = SK.take(clone(d), ids, q); return r && { d: r, at: { x: q.shift.x - at0.shift.x, y: q.shift.y - at0.shift.y } }; }; const src = `${t.id}:${hash(JSON.stringify([d.pts, d.ents, d.cons]))}`; const g = { tab: t.id, tname: name, src }; l.push({ ...g, name, part: '全部', d: all, now: t === now });
    const ids = pk?.tab === t.id ? pk.ids.filter((i) => d.ents[i]) : [], some = ids.length && part(ids); if (some) l.push({ ...g, name: `${name} の一部`, part: '2D で選択中だけ', ...some });
    const by = (d.layers || []).filter((y) => y.visible !== false && !y.frame).map((y) => [y, part(Object.values(d.ents).filter((e) => (e.layer || d.layers[0].id) === y.id).map((e) => e.id))]).filter((x) => x[1]);
    if (by.length > 1) for (const [y, q] of by) l.push({ ...g, name: `${name} / ${y.name}`, part: `レイヤー: ${y.name}`, ...q });
  }
  return l;
}
// 置く平面の絵: 立方体のどの面か
const PLANES2D = [['XY', '水平', '床に寝かせる（上から見た図）', '12,3 21,7.5 12,12 3,7.5'], ['XZ', '正面', '立てる（前から見た図）', '3,7.5 12,12 12,21 3,16.5'], ['YZ', '側面', '横向きに立てる（右から見た図）', '21,7.5 12,12 12,21 21,16.5']];
let plane2d = 'XY';   // 前に選んだ平面
// どの図面を、どの平面に置くか。o.l = 候補（なければ全部のタブ）、o.auto = 切り替えたときに自動で出した
function from2dDialog(o = {}) {
  if (EDITION) return;   // 3D だけの一式
  if (!SK) { toast('準備中です。少し待ってからもう一度押してください'); return; }
  const l = o.l || list2d(), one = l.length === 1, live = !!sketching, tabs = [...new Map(l.filter((x) => x.tab).map((x) => [x.tab, x.tname]))]; let cur = 0;
  // 貼り付けられるスケッチ（新しいものを先に）。2D に移る前に描いていたスケッチがあれば、それを最初に選んでおく
  const sks = live ? [] : D.feats.slice(0, end()).filter((f) => f.type === 'sketch').reverse(), was = +sessionStorage.getItem(KEY + '.sk'); sessionStorage.removeItem(KEY + '.sk');
  let dest = live || sks.some((f) => f.id === was) ? 'sketch' : plane2d;
  const cube = (pt) => `<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="${pt}" fill="#8db8f2"/><path d="M12 3l9 4.5v9L12 21l-9-4.5v-9zM3 7.5l9 4.5 9-4.5M12 12v9" fill="none" stroke="#1B2A4A" stroke-width="1.3" stroke-linejoin="round"/></svg>`;
  dlg.innerHTML = `<h3>${live ? '2D の図面をこのスケッチに貼り付ける' : o.auto ? '2D の図面を使いますか？' : '2D の図面を入れる'}</h3><p class="note">${live ? `${one ? '' : '図面のタブと、使う範囲（全部・選択中だけ・レイヤー）を選んでください。'}次に、スケッチの中で場所をクリックします。` : `${one ? '' : '図面のタブと使う範囲、'}入れる所を選んでください。寸法ごと入ります。`}2D の図面は変わりません。</p>
    ${l.length ? `${tabs.length > 1 ? `<div class="tab2d" role="group" aria-label="2D のタブ">${tabs.map(([id, n]) => `<button type="button" data-tab="${esc(id)}">${esc(n)}</button>`).join('')}</div>` : ''}<div class="grid g2d">${l.map((x, i) => `<button type="button" data-i="${i}">${svg2d(x.d)}<span>${esc(x.part || x.name)}</span></button>`).join('')}</div>${live ? '' : `${sks.length ? `<h4>今あるスケッチに貼り付ける</h4><div class="sk2d"><button type="button" data-p="sketch">${cube('')}<b>貼り付け先</b></button><select aria-label="貼り付け先のスケッチ">${sks.map((f) => `<option value="${f.id}" ${f.id === was ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>` : ''}<h4>新しいスケッチにする（置く向き）</h4><div class="pl2d">${PLANES2D.map(([p, n, t, pt]) => `<button type="button" data-p="${p}">${cube(pt)}<b>${n}</b><small>${t}</small></button>`).join('')}<button type="button" data-p="pick">${cube('')}<b>画面で選ぶ</b><small>立体の面や、作った平面に置く</small></button></div>`}` : '<p class="note">使える図面がありません。2D 版で形を描いてから、もう一度開いてください。</p>'}
    ${live ? '' : `<label class="ask2d"><input type="checkbox"${ask2d() ? ' checked' : ''}> 「3D」に切り替えたときに、この画面を出す</label>`}
    <div class="btns"><button type="button" class="cancel">${o.auto ? '使わずに 3D を開く' : '閉じる'}</button>${l.length ? `<button type="button" class="primary put">${live ? '貼り付ける' : 'この図面を入れる'}</button>` : ''}</div>`;
  const on = () => { dlg.querySelectorAll('[data-i]').forEach((b) => { b.setAttribute('aria-pressed', +b.dataset.i === cur); b.hidden = l[+b.dataset.i].tab !== l[cur].tab; }); dlg.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === l[cur].tab)); dlg.querySelectorAll('[data-p]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.p === dest)); }; on();
  dlg.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { cur = +b.dataset.i; on(); }));
  dlg.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { dest = b.dataset.p; if (dest !== 'sketch') plane2d = dest; on(); }));
  dlg.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { cur = l.findIndex((x) => x.tab === b.dataset.tab); on(); }));
  const pick = dlg.querySelector('.sk2d select'); if (pick) for (const k of ['change', 'pointerdown']) pick.addEventListener(k, () => { dest = 'sketch'; on(); });
  dlg.querySelector('.ask2d input')?.addEventListener('change', (e) => { try { localStorage.setItem(ASK2D_KEY, e.target.checked ? '1' : '0'); } catch { /* */ } });
  dlg.querySelector('.put')?.addEventListener('click', () => {
    const x = l[cur]; dlg.close();
    if (live) { pasteSketch(x); return; }
    if (dest === 'sketch') { const i = D.feats.findIndex((f) => f.id === +pick.value); openSketch(D.feats[i], i, false); if (sketching) sketching.paste = x; return; }
    if (plane2d !== 'pick') { insert2d(x.d, x.name, { kind: 'origin', p: plane2d }, x.src); return; }
    sel = []; startCmd('sketch'); if (cmd) { cmd.give = x; $('hint').textContent = `「${x.name}」を置く平面か、立体の平らな面をクリックしてください（Esc でやめる）`; }
  });
  dlg.showModal(); dlg.querySelector('.put')?.focus();
}

// ============================================================
// スケッチ（2D 版の画面を立体の上に重ねて使う）
// ============================================================
function sketchDoc(base, plane) {   // 面に描くときは、面の輪郭を「投影」レイヤー（動かない作図線）に入れておく
  const d = newDoc(); if (plane.kind !== 'face') return d;
  const r = K.resolveRef(base, plane.ref), s = base.bodies.get(r.b), fr = K.planeFrame(base, plane), q = K.shapeInfo(s), hs = new Set(q.faces[r.i].edges.map((e) => e.hashCode)), keep = doc;
  try {
    doc = d; d.layers.push({ id: 'LP', name: '投影', aci: 6, visible: true, locked: true }); const cur = d.curLayer; d.curLayer = 'LP'; const pts = new Map();
    const P = (w) => { const l = K.toLocal(fr, w), k = l.slice(0, 2).map((x) => x.toFixed(4)).join(); if (!pts.has(k)) pts.set(k, addPt(+l[0].toFixed(9), +l[1].toFixed(9))); return pts.get(k); };
    q.edges.forEach((e, i) => { if (!hs.has(e.hashCode)) return; const n = K.edgeInfo(s, i); if (n.t === 'LINE') addLine(P(n.a), P(n.b), true); else if (n.t === 'CIRCLE') { if (n.closed) addCircle(P(n.c), n.r, true); else { const ccw = V.dot(n.d, fr.z) > 0; addArc(P(n.c), P(ccw ? n.a : n.b), P(ccw ? n.b : n.a), true); } } });
    d.curLayer = cur;
  } finally { doc = keep; }
  return d;
}
function openSketch(f, at, isNew) {
  if (!SK) { toast('スケッチ画面を準備しています。少し待ってからもう一度押してください'); if (isNew) { D.seq--; show(); panels(); } return; }
  const base = stateAt(at); let fr; try { fr = K.planeFrame(base, f.plane); } catch (e) { toast(e.message + '（履歴の右クリックで平面を選び直せます）'); return; }
  needText().catch(() => {}); sel = []; hover = null; const back = { dir: view.cam.position.clone().sub(view.ctl.target).toArray(), zoom: view.cam.zoom, target: view.ctl.target.toArray() };
  sketching = { f, at, isNew, base, fr, back }; $('b-finish').hidden = false; $('b-paste2d').hidden = !!EDITION; $('hint').textContent = ''; show(); panels();
  // 描く範囲（スケッチの図形・面）が収まる倍率で正面を向く
  const p = Object.values(f.doc.pts), rs = Object.values(f.doc.ents).filter((e) => e.type === 'circle'), xs = p.map((q) => q.x), ys = p.map((q) => q.y); for (const e of rs) { const c = f.doc.pts[e.c]; xs.push(c.x - e.r, c.x + e.r); ys.push(c.y - e.r, c.y + e.r); }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), S = SK.size(), s = Math.min(12, (S.w - 140) / Math.max(x1 - x0, xs.length > 1 ? 40 : 160), (S.h - 140) / Math.max(y1 - y0, xs.length > 1 ? 40 : 120)), v = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: Math.max(0.05, s) };
  view.look(fr.z, { up: fr.y, fit: false, target: K.toWorld(fr, v.cx, v.cy), zoom: 2 * view.k * v.s, after: () => {
    if (!sketching) return; document.body.classList.add('sketching');
    let q0 = null; view.onsize = () => { if (sketching && q0) SK.onview(q0); };   // スマホの向きを変えたときなど、3D の画面の大きさが後から変わっても合わせ直す
    SK.onview = (q) => { if (!sketching) return; q0 = q; const a = $('sk').getBoundingClientRect(), b = $('cv').getBoundingClientRect(); const v = { ...q, px: q.px + a.left - b.left, py: q.py + a.top - b.top }; view.syncSketch(fr, v); view.sketchGrid(fr, v, f.plane.kind === 'face'); $('b-front').hidden = !q.tilt; };
    // Shift+ドラッグで回して見る。スケッチは斜めのまま続けて描ける
    SK.onturn = (k, x, y) => {
      if (!sketching || !q0) return; const a = $('sk').getBoundingClientRect(), b = $('cv').getBoundingClientRect(); cancelAnimationFrame(fronting); fronting = 0;
      if (k === 'start') view.turnStart(x + a.left - b.left, y + a.top - b.top, K.toWorld(fr, ...SK.center())); else tiltTo(view.turned(x, y));
    };
    SK.onpastekey = () => from2dDialog(); SK.onhelp = () => openHelp(); SK.start(clone(f.doc), v); try { sketching.snap = SK.peek?.(); } catch { /* */ } $('sk').contentWindow.focus(); if (sketching.paste) pasteSketch(sketching.paste);
  } });
}
let fronting = 0;
const tiltTo = (q) => SK.setTilt(view.turnSketch(sketching.fr, q));
function frontSketch() {   // 正面に戻す
  if (!sketching || fronting || $('b-front').hidden) return; const s = sketching, { x, y, z } = s.fr, q0 = view.cam.quaternion.clone(), q1 = view.facing(x, y, z), t0 = performance.now();
  const step = (now) => { if (sketching !== s) { fronting = 0; return; } const u = Math.max(0, Math.min(1, (now - t0) / 260)); tiltTo(q0.clone().slerp(q1, u * u * (3 - 2 * u))); if (u < 1) fronting = requestAnimationFrame(step); else { fronting = 0; SK.front(); } };
  fronting = requestAnimationFrame(step); $('sk').contentWindow.focus();
}
// 描いているスケッチに、2D の図面を貼り付ける（場所はクリックで決める）
function pasteSketch(x) { if (!sketching) return; SK.onpasted = () => { if (sketching && x.src) (sketching.pasted ||= []).push(x.src); SK.onpasted = null; }; SK.paste(clone(x.d), x.at); $('sk').contentWindow.focus(); }
// 描きかけを 1.5 秒ごと（変わったときだけ）と、画面を離れるときにブラウザへ残す
function saveDraft() {
  if (!sketching || !document.body.classList.contains('sketching') || !SK?.peek) return; let s; try { s = SK.peek(); } catch { return; }
  if (s === sketching.snap) return; sketching.snap = s;
  const { f, at, isNew, pasted } = sketching;
  try { localStorage.setItem(draftKey(tabId), JSON.stringify({ uid: D.uid, id: f.id, at, isNew, f: isNew ? { ...f, doc: undefined } : null, pasted, doc: s })); } catch { /* 容量がいっぱいのときは残せない */ }
}
setInterval(saveDraft, 1500); addEventListener('pagehide', saveDraft); document.addEventListener('visibilitychange', () => { if (document.hidden) saveDraft(); });
// 読み込み直したあと、描きかけが残っていたら開き直す
function takeDraft() {
  const k = draftKey(tabId), drop = () => { localStorage.removeItem(k); return false; }; let x = null, d = null;
  try { x = JSON.parse(localStorage.getItem(k)); d = JSON.parse(x.doc); } catch { /* */ }
  if (!x) return false; if (x.uid !== D.uid || !d?.pts || !d.ents) return drop();
  let i = -1;
  if (x.isNew) { if (!x.f?.plane || feat(x.f.id)) return drop(); D.seq = Math.max(D.seq, x.f.id + 1); openSketch({ ...x.f, doc: d }, Math.min(x.at, end()), true); }
  else { i = D.feats.findIndex((f) => f.id === x.id && f.type === 'sketch'); if (i < 0) return drop(); openSketch({ ...D.feats[i], doc: d }, i, false); }
  if (!sketching) {   // 平面がなくなっていて開けないとき: 前からあるスケッチなら、中身だけ戻す
    drop(); if (i < 0) return false; D.feats[i] = { ...D.feats[i], doc: d }; commit(); toast('描きかけのスケッチを元に戻しました'); return true;
  }
  if (x.pasted) sketching.pasted = x.pasted; toast('描きかけのスケッチを開き直しました。続きを描いて「スケッチを終了」を押してください'); return true;
}
function finishSketch() {
  if (!sketching || !document.body.classList.contains('sketching')) return; localStorage.removeItem(draftKey(tabId)); const { f: f0, at, isNew, back, pasted } = sketching, f = pasted ? { ...f0, pasted: [...new Set([...(f0.pasted || []), ...pasted])] } : f0, d = SK.get(); SK.onview = SK.onturn = SK.onpasted = null; view.sketchGrid(null, null); $('b-front').hidden = true; document.body.classList.remove('sketching'); $('b-finish').hidden = $('b-paste2d').hidden = true; sketching = null; ribbonState();
  const empty = !Object.values(d.ents).some((e) => e.layer !== 'LP') && !Object.values(d.pts).some((p) => p.user && p.id !== 'O');
  if (isNew && empty) { toast('何も描かれていないので、スケッチは作りませんでした'); show(); panels(); }
  else { if (isNew) { D.feats.splice(at, 0, { ...f, doc: d }); if (D.roll !== null) D.roll++; } else D.feats[at] = { ...f, doc: d }; commit(); }
  view.cam.up.set(0, 0, 1); isNew ? view.home() : view.look(back.dir, { fit: false, target: back.target, zoom: back.zoom }); $('cv').focus();
  if (!(isNew && empty)) { const wait = !textReady() && hasText(), n = wait || regionsOf(d).length, miss = missingChars(d); if (miss.length) toast(`「${miss.join('')}」は書体にない文字なので、立体になりません`); const dots = Object.values(d.ents).every((e) => e.layer === 'LP'); $('hint').textContent = n ? '' : dots ? '描いた点に「穴」を開けられます' : '囲まれた所がないスケッチです。押し出すには線をつないで閉じてください'; }
}

// ============================================================
// マウス・タッチ・キーボード
// ============================================================
const cv = $('cv'); let down = null, drag = null, lastTouch = false;
const evp = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const want = () => { if (cmd?.feat) { const q = CMD[cmd.type].fields.find((x) => x.sel === cmd.field); return new Set(q?.want || []); } if (cmd?.type === 'color') return new Set(['body']); return cmd ? new Set() : new Set(['region', 'edge', 'face', 'plane']); };
function listen() {
  cv.addEventListener('pointerdown', (e) => {
    lastTouch = e.pointerType === 'touch'; closeMenu(); const [x, y] = evp(e); const hit = e.button === 0 && cmd?.feat ? view.arrowHit(x, y, lastTouch) : -1; if (hit >= 0) { const s = view.alongArrow(x, y, view.arrows[hit]); if (s !== null) { drag = { i: hit, s, v: view.arrows[hit].d / (view.arrows[hit].k || 1) }; view.ctl.enabled = false; cv.setPointerCapture(e.pointerId); e.stopImmediatePropagation(); return; } }
    down = e.isPrimary && e.button === 0 ? [x, y] : null;
  }, true);
  cv.addEventListener('pointermove', (e) => {
    const [x, y] = evp(e), touch = e.pointerType === 'touch';
    if (drag) { const a = view.arrows[drag.i], s = a ? view.alongArrow(x, y, a) : null; if (s !== null) { const st = 10 ** Math.floor(Math.log10(Math.max(1e-3, view.mmPerPx * 8))), k = a.k || 1, d = Math.round((drag.v + (s - drag.s) / (a.g || k)) / st) * st * k; if (a.free || Math.abs(d) > 1e-9) a.on(+d.toFixed(8)); if (a.tip) { $('tip').hidden = false; $('tip').textContent = a.tip(+d.toFixed(8)); $('tip').style.left = x + 'px'; $('tip').style.top = y + 'px'; } } return; }
    if (e.buttons || touch || sketching) return;
    if (cmd?.type === 'measure' || cmd?.type === 'hole') { const q = cmd.type === 'hole' ? view.pick(x, y, want()) : view.snap(x, y); $('tip').hidden = !q; if (q) { $('tip').textContent = q.k === 'face' ? (faceOf(q).n ? 'この面に開ける' : '平らな面だけに開けられます') : q.label; $('tip').style.left = x + 'px'; $('tip').style.top = y + 'px'; } if (cmd.type === 'measure') return; }
    cv.style.cursor = cmd?.feat && view.arrowHit(x, y) >= 0 ? 'grab' : ''; const h = view.pick(x, y, want()); if (pickKey(h) !== pickKey(hover)) { hover = h; paint(); }
  });
  const up = (e) => {
    if (drag) { drag = null; view.ctl.enabled = true; $('tip').hidden = true; return; }
    if (!down || sketching) return; const [x, y] = evp(e), d = Math.hypot(x - down[0], y - down[1]); down = null; if (d > (lastTouch ? 9 : 4)) return; click(x, y, e);
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => { drag = null; $('tip').hidden = true; down = null; view.ctl.enabled = !sketching; }); cv.addEventListener('pointerleave', () => { $('tip').hidden = true; if (hover) { hover = null; paint(); } });
  cv.addEventListener('dblclick', (e) => { if (cmd || sketching) return; const h = view.pick(...evp(e), new Set(['region', 'curve', 'body'])); if (h?.sk) editFeat(feat(h.sk)); else if (h?.k === 'body') { sel = [h]; paint(); info(); } });
  let rx = null; cv.addEventListener('pointerdown', (e) => { rx = e.button === 2 ? [e.clientX, e.clientY] : null; });
  cv.addEventListener('contextmenu', (e) => { e.preventDefault(); if (sketching || (rx && Math.hypot(e.clientX - rx[0], e.clientY - rx[1]) > 5)) return; if (cmd) { menu(e.clientX, e.clientY, [['OK', okCmd, 'Enter'], ['キャンセル', () => endCmd(false), 'Esc']]); return; } const h = view.pick(...evp(e), want(), lastTouch); if (h && !sel.some((s) => pickKey(s) === pickKey(h))) { sel = [h]; paint(); info(); } ctxMenu(e.clientX, e.clientY, h); });
}
function click(x, y, e) {
  if (cmd?.type === 'measure') { const q = view.snap(x, y, lastTouch); if (!q) return; if (mpts.length === 2) mpts = []; mpts.push(q); view.marks(mpts.map((m) => m.p), mpts.length === 2 ? mpts.map((m) => m.p) : null); cmdPanel(); return; }
  if (cmd?.type === 'color') { const h = view.pick(x, y, want(), lastTouch); if (h) cmd.pick(h.b, e.shiftKey || e.ctrlKey || e.metaKey || lastTouch); return; }
  if (cmd && !cmd.feat) return;
  const h = view.pick(x, y, want(), lastTouch);
  if (cmd?.feat) {
    if (!h && cmd.type === 'hole') toast('そこには開けられません。白い丸を押してください。ほかの所に開けるときは、先に「スケッチ」で点を描きます');
    if (h?.k === 'face' && cmd.type === 'hole') {   // 開ける面を選ぶ・選び直す
      if (!faceOf(h).n) { toast('穴は平らな面にだけ開けられます'); return; }
      const first = !cmd.face; cmd.face = { b: h.b, i: h.i }; show(); cmdPanel(); if (first) toast('この面に開けます。面の角や辺のまん中にも白い丸が出ました。ほかの所に開けるときは、先に「スケッチ」で点を描きます'); return;
    }
    if (!h) return; const q = CMD[cmd.type].fields.find((f) => f.sel === cmd.field); if (h.k === 'face' && q.want.includes('flat') && !faceOf(h).n) { toast('平らな面を選んでください'); return; }
    addPick(q, h); if (cmd.type === 'sketch') { okCmd(); return; }
    nextField(); autoOp(); show(); cmdPanel(); if (!lastTouch && !$('dimbox').hidden) { const i = $('dimbox').firstElementChild; i.focus(); i.select(); } return;
  }
  const add = e.shiftKey || e.ctrlKey || e.metaKey, i = sel.findIndex((s) => pickKey(s) === pickKey(h));
  if (!h) { if (!add) sel = []; } else if (add || lastTouch && sel.length && sel[0].k === h.k) { if (i >= 0) sel.splice(i, 1); else sel.push(h); } else sel = [h];
  paint(); info(); browser();
}
function info() {   // 選んだ物の大きさを下に出す
  const n = (v) => fmtNum(v, 3); let t = '';
  if (sel.length === 1) {
    const h = sel[0], s = h.b && shapeOf(h.b);
    if (h.k === 'edge') { const e = K.edgeInfo(s, h.i); t = e.t === 'CIRCLE' ? `${e.closed ? '円' : '円弧'}: 直径 ${n(e.r * 2)}（半径 ${n(e.r)}）・長さ ${n(e.len)} mm` : `長さ ${n(e.len)} mm`; }
    if (h.k === 'face') { const f = K.faceInfo(s, h.i), c = f.t === 'CYLINDRE' && K.shapeInfo(s).faces[h.i].edges.map((e) => K.shapeInfo(s).edges.findIndex((q) => q.hashCode === e.hashCode)).map((i) => K.edgeInfo(s, i)).find((e) => e.t === 'CIRCLE'); t = `${c ? `円筒面: 直径 ${n(c.r * 2)} mm・` : ''}面積 ${n(f.area)} mm²`; }
    if (h.k === 'body') { const q = K.shapeInfo(s); t = `${bodyName(h.b)}: ${q.size.map((v) => n(v)).join(' × ')} mm・体積 ${n(K.volumeOf(s) / 1000)} cm³`; }
    if (h.k === 'region') t = `${feat(h.sk).name} の${h.r.text ? '文字' : '領域'}: 面積 ${n(h.r.area)} mm²`;
  } else if (sel.length === 2 && sel.every((h) => h.b)) try { t = `最短距離 ${n(K.measureDist(...sel.flatMap((h) => [shapeOf(h.b), h.k, h.i])))} mm`; } catch { /* */ }
  $('hint').textContent = t;
}
const KEYS = { s: 'sketch', e: 'extrude', h: 'hole', f: 'fillet', m: 'move', i: 'measure', a: 'color', q: 'extrude' };
addEventListener('keydown', (e) => {
  if ($('dlg').open || sketching) return; const inp = e.target.matches?.('input[type=text], #dname, select'), k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (e.key === 'Escape') { if (!$('menu').hidden) closeMenu(); else if (cmd) endCmd(false); else { sel = []; paint(); info(); browser(); } return; }
  if (mod && k === 's') { e.preventDefault(); if (e.repeat) return; if (inp) e.target.blur(); if (e.shiftKey) saveFileAs(); else saveFile(); return; } if (inp) return;
  if (mod) { if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (k === 'y') { e.preventDefault(); redo(); } else if (k === 'o') { e.preventDefault(); openFile(); } return; }
  if (e.key === 'Enter' && cmd?.feat && !e.target.closest?.('button')) { okCmd(); return; }
  if (e.key === 'F6' || e.key === 'Home') { e.preventDefault(); view.home(); return; }
  if (cmd?.feat && /^[0-9.\-]$/.test(e.key) && CMD[cmd.type].main) { const i = $('dimbox').hidden ? $('cmd').querySelector(`[data-num="${CMD[cmd.type].main}"]`) : $('dimbox').firstElementChild; if (i) { e.preventDefault(); i.focus(); i.value = e.key; liveNum(i, CMD[cmd.type].main); } return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { delSel(); return; }
  if (!e.altKey && KEYS[k]) { e.preventDefault(); startCmd(KEYS[k]); }
});

// ============================================================
// メニュー
// ============================================================
function menu(x, y, items) {
  const m = $('menu'); m.innerHTML = ''; for (const it of items) { if (!it) { m.appendChild(document.createElement('hr')); continue; } const b = document.createElement('button'); b.disabled = !!it[3]; b.innerHTML = `<span>${esc(it[0])}</span>${it[2] ? `<kbd${it[2] === '✓' ? ' class="on"' : ''}>${it[2]}</kbd>` : ''}`; b.addEventListener('click', () => { closeMenu(); it[1](); }); m.appendChild(b); }
  m.hidden = false; const r = m.getBoundingClientRect(); m.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 6)) + 'px'; m.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 6)) + 'px';
}
const closeMenu = () => { $('menu').hidden = true; };
addEventListener('pointerdown', (e) => { if (!e.target.closest('#menu')) closeMenu(); }, true);
// ---------- 指の長押し = 右クリックと同じメニュー ----------
// 動かす・2 本目の指・矢印を引いている・スケッチ中は出さない。スケッチの中は 2D 版の長押し（cad/js/ctx-menu.js）
const HOLD_MS = 500, HOLD_MOVE = 8, HOLD_ON = '#cv, #viewcube, #browser .bi, #tl [data-i], #tabs3 .tab';
{
  const fingers = new Set(); let p = null, held = false, freeAt = -1e9;   // p = 長押しを待っている指
  const cancel = () => { clearTimeout(p?.timer); p = null; }, cam = () => ({ p: view.cam.position.clone(), t: view.ctl.target.clone(), z: view.cam.zoom });
  const fire = () => {
    const { t, x, y, c } = p; p = null; if (drag || sketching || $('dlg').open || !t.isConnected) return;
    // 待つ間に指が少し揺れて回った分は戻す
    if (t === cv) { view.cam.position.copy(c.p); view.ctl.target.copy(c.t); view.cam.zoom = c.z; view.cam.updateProjectionMatrix(); view.ctl.update(); view.draw(); }
    t.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y })); if ($('menu').hidden) return;
    held = true; $('menu').classList.add('held');   // 押したままの指を離したとき、下に出た項目が押されないように
    t.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: p0, pointerType: 'touch', isPrimary: true }));   // 回転や選択は、ここで終わり
  };
  let p0 = 0;
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return; if (e.isPrimary) fingers.clear(); fingers.add(e.pointerId); cancel(); const t = e.target;
    if (!view || fingers.size > 1 || sketching || !t.closest?.(HOLD_ON)) return;
    p0 = e.pointerId; p = { t, x: e.clientX, y: e.clientY, c: t === cv ? cam() : null, timer: setTimeout(fire, HOLD_MS) };
  }, true);
  addEventListener('pointermove', (e) => { if (p && e.pointerId === p0 && Math.hypot(e.clientX - p.x, e.clientY - p.y) > HOLD_MOVE) cancel(); }, true);
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, (e) => {
    if (!e.isTrusted || e.pointerType !== 'touch') return; fingers.delete(e.pointerId); cancel();
    if (held && !fingers.size) { held = false; freeAt = performance.now(); setTimeout(() => $('menu').classList.remove('held'), 60); }
  }, true);
  // 離したあとに来るクリック（選び直し・タブの切り替えなど）は使わない
  addEventListener('click', (e) => { if (e.isTrusted && performance.now() - freeAt < 350 && !e.target.closest('#menu')) { e.stopPropagation(); e.preventDefault(); } }, true);
  // Android・Windows は、指の長押しでもブラウザから右クリックが来る。上で受け持つので使わない
  addEventListener('contextmenu', (e) => { if (e.isTrusted && (fingers.size || e.pointerType === 'touch') && e.target.closest?.(HOLD_ON + ', #menu')) { e.preventDefault(); e.stopPropagation(); } }, true);
}
// 回すときの支点（何もない所か、キューブの右クリック）
const pivotMenu = () => PIVOTS.map(([v, t]) => ['回転の支点：' + t, () => { setPivotMode(v); toast(v === 'origin' ? '回転の支点を原点にしました' : '回転の支点を、掴んだ所にしました'); }, pivotMode() === v ? '✓' : '']);
$('viewcube').addEventListener('contextmenu', (e) => { e.preventDefault(); if (!sketching) menu(e.clientX, e.clientY, pivotMenu()); });
function ctxMenu(x, y, h) {
  const c = (t, l, k) => [l, () => startCmd(t), k], l = [];
  if (h?.k === 'region') l.push(c('extrude', '押し出し', 'E'), c('revolve', '回転'), ['スケッチを編集', () => editFeat(feat(h.sk))]);
  if (h?.k === 'face') l.push(...(faceOf(h).n ? [c('sketch', 'この面にスケッチ', 'S'), c('extrude', '押し出し（プッシュ・プル）', 'E'), c('hole', '穴', 'H')] : []), c('fillet', 'まわりの角をフィレット', 'F'), c('shell', 'この面を開けてシェル'));
  if (h?.k === 'edge') l.push(c('fillet', 'フィレット', 'F'), c('chamfer', '面取り'));
  if (h?.b) l.push(null, ...bodyMenu(h.b)); if (!h) l.push(c('sketch', 'スケッチを作成', 'S'), c('extrude', '押し出し', 'E'), c('measure', '測る', 'I'), null, ['元に戻す', undo, 'Ctrl+Z'], ['やり直し', redo, 'Ctrl+Y'], ['全体を表示', () => view.home(), 'F6'], null, ...pivotMenu());
  if (sect) l.push(['断面をやめる', () => { sect = null; show(); }]); menu(x, y, l);
}
// 右クリックから移動・コピー（いくつか選んだボディの上で押したら、選んだ全部が対象）
function moveBody(b, copy) {
  const l = sel.some((p) => p.k === 'body' && p.b === b) ? [...new Set(sel.filter((p) => p.k === 'body').map((p) => p.b))] : [b]; sel = l.map((q) => ({ k: 'body', b: q })); startCmd('move');
  if (copy && cmd?.type === 'move') { const bb = l.map((q) => K.shapeInfo(cmd.base.bodies.get(q)).bb); cmd.feat.copy = true; cmd.feat.name = cmd.feat.name.replace('移動', 'コピー'); cmd.feat.d[0] = Math.ceil(Math.max(...bb.map((q) => q[1][0])) - Math.min(...bb.map((q) => q[0][0]))) + 10; show(); cmdPanel(); }   // 元と重なって見えなくならないように、横に並べて始める
  $('cmd').querySelector('[data-num="d.0"]')?.select();
}
const bodyMenu = (b) => [['移動', () => moveBody(b, false), 'M'], ['コピー', () => moveBody(b, true)], null, ['色を変える…', () => { sel = [{ k: 'body', b }]; startCmd('color'); }, 'A'], ['ボディの名前を変更', () => rename(b)], [visible(b) ? 'ボディを隠す' : 'ボディを表示', () => toggle(b)], ['ほかのボディを隠す', () => { for (const k of stateAt(end()).bodies.keys()) D.vis[k] = k === b; commit(); }], ...(feat(+/^b(\d+)/.exec(b)?.[1])?.type === 'lockset' ? [] : [['「合うか調べる」で扉に付ける', () => openFit(b)]]), ['ボディを書き出す…', () => exportDialog([b])], ['ボディを削除', () => { insert({ type: 'remove', name: '削除', bodies: [b] }); sel = []; commit(); }]];
function rename(b) { const n = prompt('ボディの名前', bodyName(b)); if (n?.trim()) { D.names[b] = n.trim(); commit(); } }
function toggle(id) { if (visible(id)) D.vis[id] = false; else delete D.vis[id]; sel = []; commit(); }
function delSel() { if (tlSel) { delFeat(tlSel); return; } const b = [...new Set(sel.filter((s) => s.k === 'body').map((s) => s.b))]; if (b.length) { insert({ type: 'remove', name: '削除', bodies: b }); sel = []; commit(); } else if (sel.length) toast('面や角は消せません。ボディごと消すには、ダブルクリックで選んでから Delete'); }

// ============================================================
// ブラウザ（左）と履歴（下）
// ============================================================
let tlSel = null;
function browser() {
  const s = stateAt(end()), fs = D.feats.slice(0, end()), eye = (id, on) => `<button data-eye="${id}" title="${on ? '隠す' : '表示する'}" aria-label="${on ? '隠す' : '表示する'}">${icon(on ? 'eye' : 'eyeoff')}</button>`;
  const item = (id, name, on, k, hi) => `<div class="bi ${on ? '' : 'dim'} ${hi ? 'sel' : ''}" data-k="${k}" data-id="${id}">${eye(id, on)}<span title="${esc(name)}">${esc(name)}</span></div>`;
  const sec = (k, t, l) => `<h4 data-fold="${k}" class="${folded[k] ? '' : 'open'}" title="${folded[k] ? '展開する' : 'まとめる'}" aria-expanded="${!folded[k]}"><svg class="tri" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 1.5l6 4.5-6 4.5z"/></svg>${t}${l.length ? ` <small>${l.length}</small>` : ''}</h4>${folded[k] ? '' : l.join('')}`;
  const b = [...s.bodies.keys()].map((id) => item(id, bodyName(id), visible(id), 'body', sel.some((q) => q.b === id && q.k === 'body'))), k = fs.filter((f) => f.type === 'sketch').map((f) => item(f.id, f.name, visible(f.id), 'feat')), p = fs.filter((f) => f.type === 'plane').map((f) => item(f.id, f.name, visible(f.id), 'feat'));
  $('browser').innerHTML = `${item('origin', '原点の平面', showOrigin, 'origin')}${sec('b', 'ボディ', b)}${sec('s', 'スケッチ', k)}${p.length ? sec('p', '構築', p) : ''}`;
}
$('browser').addEventListener('click', (e) => {
  const h = e.target.closest('[data-fold]'); if (h) { folded[h.dataset.fold] = !folded[h.dataset.fold]; browser(); return; }
  const i = e.target.closest('.bi'), y = e.target.closest('[data-eye]'); if (!i) return; const id = i.dataset.id;
  if (y || id === 'origin') { if (id === 'origin') { showOrigin = !showOrigin; show(); browser(); } else if (cmd) toast('コマンドを終えてから切り替えてください'); else toggle(id); return; }
  if (i.dataset.k === 'body') { const p = { k: 'body', b: id }; if (cmd?.type === 'color') { cmd.pick(id, e.shiftKey || e.ctrlKey || e.metaKey || e.pointerType === 'touch'); return; } if (cmd?.feat) { const q = CMD[cmd.type].fields.find((x) => x.sel === cmd.field); if (q?.want.includes('body') && cmd.base.bodies.has(id)) { addPick(q, p); nextField(); show(); cmdPanel(); } return; } sel = e.shiftKey || e.ctrlKey ? [...sel, p] : [p]; paint(); info(); browser(); }
});
$('browser').addEventListener('dblclick', (e) => { const i = e.target.closest('.bi'); if (!i || cmd) return; if (i.dataset.k === 'body') rename(i.dataset.id); else if (i.dataset.k === 'feat') editFeat(feat(+i.dataset.id)); });
$('browser').addEventListener('contextmenu', (e) => { e.preventDefault(); const i = e.target.closest('.bi'); if (!i || cmd) return; if (i.dataset.k === 'body') menu(e.clientX, e.clientY, bodyMenu(i.dataset.id)); else if (i.dataset.k === 'feat') menu(e.clientX, e.clientY, featMenu(feat(+i.dataset.id))); });
function timeline() {
  const el = $('tl'), x = el.scrollLeft, n = end(), busy = cmd?.feat || sketching;
  const mark = '<div class="mark" title="履歴の位置（左右に引っぱって前の状態に戻れます）"></div>';
  el.innerHTML = `<button class="nav" data-r="0" title="最初へ" aria-label="最初へ">⏮</button><button class="nav" data-r="-1" title="1 つ前へ" aria-label="1 つ前へ">◀</button><button class="nav" data-r="1" title="1 つ次へ" aria-label="1 つ次へ">▶</button><button class="nav" data-r="end" title="最後へ" aria-label="最後へ">⏭</button><div class="sep"></div>${D.feats.map((f, i) => `${i === n ? mark : ''}<button class="ti ${hist[i]?.error ? 'err' : ''} ${f.off ? 'off' : ''} ${i >= n ? 'later' : ''} ${tlSel === f ? 'sel' : ''} ${busy && (cmd && !cmd.isNew && cmd.at === i || sketching && !sketching.isNew && sketching.at === i) ? 'edit' : ''}" data-i="${i}" title="${esc(f.name)}${f.off ? '（抑制中）' : ''}${hist[i]?.error ? '\n' + esc(hist[i].error) : ''}\nダブルクリックで編集">${icon(f.type)}</button>`).join('')}${n === D.feats.length && n ? mark : ''}${D.feats.length ? '' : '<span class="empty">ここに作業の履歴が並びます。まず「スケッチ」で形を描いてください</span>'}`;
  el.scrollLeft = x || (n === D.feats.length ? 1e6 : 0);
}
function roll(n) { if (cmd) endCmd(false, true); D.roll = n >= D.feats.length ? null : Math.max(0, n); sel = []; commit(); }
$('tl').addEventListener('click', (e) => {
  const r = e.target.closest('[data-r]'), i = e.target.closest('[data-i]'); if (sketching) return; if (r) { const v = r.dataset.r; roll(v === '0' ? 0 : v === 'end' ? D.feats.length : end() + +v); return; }
  if (!i || cmd) return; const f = D.feats[+i.dataset.i]; tlSel = f; for (const b of $('tl').querySelectorAll('.ti')) b.classList.toggle('sel', b === i); $('hint').textContent = f.name + (hist[+i.dataset.i].error ? ': ' + hist[+i.dataset.i].error : ''); if (e.pointerType === 'touch') menu(e.clientX, e.clientY, featMenu(f));
});
$('tl').addEventListener('dblclick', (e) => { const i = e.target.closest('[data-i]'); if (i && !sketching) editFeat(D.feats[+i.dataset.i]); });
$('tl').addEventListener('contextmenu', (e) => { e.preventDefault(); const i = e.target.closest('[data-i]'); if (i && !cmd && !sketching) menu(e.clientX, e.clientY, featMenu(D.feats[+i.dataset.i])); });
$('tl').addEventListener('pointerdown', (e) => { if (!e.target.closest('[data-i]')) tlSel = null; if (!e.target.closest('.mark') || cmd || sketching) return; e.preventDefault(); const at = (x) => [...$('tl').querySelectorAll('.ti')].filter((b) => { const r = b.getBoundingClientRect(); return (r.left + r.right) / 2 < x; }).length; const mv = (q) => { const n = at(q.clientX); if (n !== end()) { D.roll = n >= D.feats.length ? null : n; show(); timeline(); browser(); } }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); commit(); }; addEventListener('pointermove', mv); addEventListener('pointerup', up); });
function editFeat(f) {
  if (!f || sketching) return; if (cmd) endCmd(false, true); const i = D.feats.indexOf(f); tlSel = null;
  if (f.type === 'sketch') { openSketch(f, i, false); return; } if (CMD[f.type]) startCmd(f.type, f);
}
const featMenu = (f) => { const i = D.feats.indexOf(f); return [...(f.type === 'remove' ? [] : [['編集', () => editFeat(f), 'ダブルクリック']]), ...(f.type === 'sketch' ? [['スケッチ平面を選び直す', () => startCmd('sketch', f)], [visible(f.id) ? '隠す' : '表示する', () => toggle(f.id)], ['DXF に書き出す', () => sketchDxf(f)]] : []), ['名前を変更', () => { const n = prompt('名前', f.name); if (n?.trim()) { f.name = n.trim(); commit(); } }], [f.off ? '抑制を解除' : '抑制（なかったことにする）', () => { f.off = !f.off; commit(); }], ['ここまで履歴を戻す', () => roll(i + 1)], null, ['削除', () => delFeat(f), 'Delete']]; };
function delFeat(f) { const i = D.feats.indexOf(f); if (i < 0) return; D.feats.splice(i, 1); if (D.roll !== null && D.roll > i) D.roll--; tlSel = null; sel = []; commit(); const bad = hist.filter((h) => h.error).length; toast(bad ? `「${f.name}」を消しました。これを使っていた ${bad} 個が赤くなっています（「元に戻す」で戻せます）` : `「${f.name}」を消しました`); }
function sketchDxf(f) { if (!SK) { toast('準備中です。少し待ってからもう一度押してください'); return; } save(SK.dxf(clone(f.doc)), f.name + '.dxf', 'application/dxf'); }

// ============================================================
// 鍵屋向け: テンプレートの板
// ============================================================
const dlg = $('dlg'); dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('.cancel')) dlg.close(); });
const tplSize = (o) => (o.type === 'circle' ? `φ${o.D}` : `${o.W}×${o.H}`), tplT = (t) => { const m = /t\s*(\d+(?:\.\d+)?)/.exec(t.material || ''); return m ? +m[1] : 1.5; };
// シリンダー・サムターン: 側面の半分を回し、耳とつまみを押し出してつける
// dz = 本体を軸の向きにずらす量（つばは扉か板の面に当たり、本体はケースに対して決まった位置。扉厚 40 で 0）
function putCylinder(t, plane, dz = 0) {
  const c = { ...t.cyl, proud: +(t.cyl.proud + dz).toFixed(4) }, h = cylinderHalf(c), nm = t.name.replace(/（.*/, '');
  const sk = (part, turn) => { const s = insert({ type: 'sketch', name: `${nm} ${{ rev: '側面', lug: '耳', knob: 'つまみ' }[part]}`, plane: turn ? { ...plane, turn } : plane, doc: cylDoc(t, part, c) }); D.vis[s.id] = false; return s; };
  const pro = (s) => regionsOf(s.doc).map((r) => ({ sk: s.id, ents: r.ents, pt: r.pt })), s1 = sk('rev', 'x'), ax = Object.entries(s1.doc.ents).find(([, e]) => e.type === 'line' && [e.a, e.b].every((p) => Math.abs(s1.doc.pts[p].x) < 1e-6))[0];
  const rv = insert({ type: 'revolve', name: nm, profiles: pro(s1), axis: { sk: s1.id, ent: ax }, ang: 360, op: 'new', tpl: t.id, ...(dz && { dz }) }), id = 'b' + rv.id; D.names[id] = nm;
  const skip = [...K.runHistory(D.feats)[D.feats.indexOf(rv)].state.bodies.keys()].filter((b) => b !== id), add = (name, s, q) => insert({ type: 'extrude', name, profiles: pro(s), all: false, dist2: 0, op: 'join', skip, ...q });
  add('耳 ' + nm, sk('lug'), { mode: 'two', dist: h.bot + c.lug.h, dist2: -h.bot });
  if (c.knob) add('つまみ ' + nm, sk('knob', 'y'), { mode: 'sym', dist: c.knob.w });
  return tplMemo(t);
}
function cylDoc(t, part, c) { const q = $('sk').contentWindow.templateById(t.id), c0 = q.cyl; try { q.cyl = c; return SK.template(t.id, part); } finally { q.cyl = c0; } }
const cylShift = (T, lift = 0) => +(20 - T / 2 - lift).toFixed(4);   // fit.js の buildBodies と同じ
function tplSvg(t) {
  if (t.cyl) return cylSvg(t.cyl);
  const o = t.outline, c = o.type === 'circle', W = c ? o.D : o.W, H = c ? o.D : o.H, k = c ? W / 2 : 0, y = (v) => H - v - k;
  const big = (g) => (G.wrap2pi(G.ang(G.sub(g.b, g.c)) - G.ang(G.sub(g.a, g.c))) > Math.PI ? 1 : 0), circ = (q, a = '') => `<circle cx="${q.x + k}" cy="${y(q.y)}" r="${q.r}"${a}/>`;
  const path = (l, a = '') => `<path d="M${l[0].a.x + k} ${y(l[0].a.y)}${l.map((g) => `${g.c ? `A${g.r} ${g.r} 0 ${big(g)} 0 ` : 'L'}${g.b.x + k} ${y(g.b.y)}`).join('')}z"${a}/>`;
  const f = (t.features || []).map((q) => { const l = featureLoops(q); return l ? l.map((e) => (e.circle ? circ(e.circle) : path(e.chain))).join('') : q.w ? `<rect x="${q.x + k - q.w / 2}" y="${y(q.y) - q.h / 2}" width="${q.w}" height="${q.h}"${q.type === 'slot' ? ` rx="${Math.min(q.w, q.h) / 2}"` : ''}/>` : ''; }).join('');
  const bg = ' fill="#dfe6ee"', no = ' fill="none"', d = (W - (o.Wt || W)) / 2;
  const base = c ? circ({ x: 0, y: 0, r: k }, bg) + (o.rim ? circ({ x: 0, y: 0, r: k - o.rim.w }, no) : '') : OUTLINE_CHAINS[o.type] ? path(OUTLINE_CHAINS[o.type](o), bg) + (o.rim ? path(curvedPlate(o).inner, no) : '') : `<path d="M0 ${H}L${d} 0H${W - d}L${W} ${H}z"${bg}/>`;
  return `<svg viewBox="${-W * 0.05} ${-H * 0.03} ${W * 1.1} ${H * 1.06}" stroke="#1d4f91" stroke-width="1.2" fill="#fff"><g vector-effect="non-scaling-stroke">${base}${f}</g></svg>`;
}
function tplDialog() {
  if (!SK) { toast('準備中です。少し待ってからもう一度押してください'); return; }
  const lock = [...D.feats.slice(0, end())].reverse().find((f) => f.type === 'lockset' && !f.off); let where = lock ? 'out' : 'flat';
  dlg.innerHTML = `<h3>テンプレートから板を作る</h3>${tplMakerSelect(TPL)}<input type="text" class="wide" placeholder="絞り込み（例: AU、LA、90×250、φ38）" aria-label="絞り込み"><div class="row"><span>置く所</span>${[['flat', '寝かせる（XY）'], ...(lock ? [['out', '扉の外側'], ['in', '扉の内側']] : [])].map(([v, l]) => `<button data-w="${v}" class="${v === where ? 'on' : ''}">${l}</button>`).join('')}</div><div class="grid"></div><p class="note">寸法つきのスケッチと押し出しが履歴に入るので、あとから寸法も厚みも変えられます。${lock ? '扉に置くと、板の穴がハンドルかシリンダーの中心に合います。' : '「扉・錠を置く」を先に使うと、扉に合わせて置けます。'}</p><p class="note">テンプレートは参考です。加工の前に、実際の図面や実物と照らし合わせてください。<i class="est">目安あり</i>は一部の寸法がはっきりしない品、<i class="est need">要実測</i>は穴の位置や外形まで推定の品です。</p><div class="btns"><button class="cancel">閉じる</button></div>`;
  const g = dlg.querySelector('.grid'), hay = (t) => `${t.kind} ${t.name} ${t.code || ''} ${tplSize(t.outline)} ${(t.features || []).map((f) => (f.d ? 'φ' + f.d : '')).join(' ')}`.toLowerCase().replace(/x/g, '×');
  const relabel = tplFoldInit(g, dlg.querySelector('.tpl-fold'), () => !!dlg.querySelector('input').value.trim());
  const list = (q) => { const w = q.toLowerCase().replace(/[x*]/g, '×').split(/\s+/).filter(Boolean); g.innerHTML = tplGroups(TPL.filter((t) => tplMakerHit(t) && w.every((x) => hay(t).includes(x))), (t) => `<button data-t="${t.id}">${tplSvg(t)}<span>${esc(t.name)}<br>${tplSize(t.outline)}</span>${tplBadge(t)}</button>`, w.length > 0, 'display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;padding:8px 0') || '<p class="note">見つかりません</p>'; relabel(); };
  dlg.querySelector('input').addEventListener('input', (e) => list(e.target.value)); list(''); dlg.querySelector('.tpl-maker').addEventListener('change', (e) => { tplMaker = e.target.value; list(dlg.querySelector('input').value); });
  for (const b of dlg.querySelectorAll('[data-w]')) b.addEventListener('click', () => { where = b.dataset.w; for (const c of dlg.querySelectorAll('[data-w]')) c.classList.toggle('on', c === b); });
  g.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { dlg.close(); addTemplate(TPL.find((t) => t.id === b.dataset.t), where, lock); } }); dlg.showModal();
}
// 板の穴のうち、ハンドルかシリンダーの中心に合わせるもの（2D の間隔が合う組 → 一番大きい穴）
function tplAnchor(t, pitch) {
  const hs = (t.features || []).filter((f) => ['circle', 'lever', 'cross', 'diamond'].includes(f.type)); let b = null;
  for (const u of hs) for (const l of hs) if (Math.abs(u.x - l.x) < 0.5 && Math.abs(u.y - l.y - pitch) < 0.5 && (!b || l.d > b.d)) b = l; if (b) return [b, 'lev'];
  if (hs.length) { b = hs.reduce((m, h) => (h.d > m.d ? h : m)); return [b, t.at || (t.outline.type !== 'circle' && b.y < t.outline.H / 2 ? 'lev' : 'cyl')]; } return [t.outline.type === 'circle' ? { x: 0, y: 0 } : { x: t.outline.W / 2, y: t.outline.H / 2 }, 'cyl'];
}
// o2 = 「合うか調べる」から来たとき: { T 厚み, rimH 縁の高さ, plane 置く所 }
function addTemplate(t, where, lock) { const m = putTemplate(t, where, lock); commit(); view.home(); toast(m); }
function putTemplate(t, where, lock, o2 = {}) {
  const d = SK.template(t.id), T = o2.T || tplT(t); let plane = { kind: 'origin', p: 'XY' }; if (where !== 'flat') { const [h, w] = tplAnchor(t, lock.dims.pitch); plane = { kind: 'plane', id: `${lock.id}_${where}_${w}`, at: [-h.x, -h.y] }; }
  if (o2.plane) plane = o2.plane; if (t.cyl) return putCylinder(t, plane, o2.dz ?? (where === 'flat' ? 0 : cylShift(lock.T)));
  const o = o2.rimH && t.outline.rim ? { ...t.outline, rim: { ...t.outline.rim, h: o2.rimH } } : t.outline, sd = t.screwD || 4, sc = t.screwCsk || 6, scr = o.type === 'circle' || t.screws === false ? [] : t.screwPos || [[10, o.H - 10], [o.W - 10, o.H - 10], [10, 10], [o.W - 10, 10]];
  const rs = regionsOf(d).filter((r) => !r.text), rim = o.rim && rs.find((q) => (o.type === 'circle' ? inRegion(q, 0, o.D / 2 - o.rim.w / 2) : inRegion(q, o.W / 2, o.rim.w / 2))), hole = (t.features || []).filter((f) => !['quad', 'pair', 'mark'].includes(f.type)), pick = [rs.filter((r) => !hole.some((f) => inRegion(r, f.x, f.y)) && r !== rim).reduce((a, b) => (b.area > a.area ? b : a)), ...scr.map(([x, y]) => rs.find((r) => inRegion(r, x + (sd + sc) / 4, y))).filter(Boolean)];
  const sk = insert({ type: 'sketch', name: t.name, plane, doc: d }); D.vis[sk.id] = false;
  const ex = insert({ type: 'extrude', name: '板 ' + sk.name, profiles: [...new Set(pick)].map((r) => ({ sk: sk.id, ents: r.ents, pt: r.pt })), mode: 'one', all: false, dist: T, dist2: 0, op: 'new', tpl: t.id }); D.names['b' + ex.id] = sk.name;
  if (o.rim) {   // 縁: 外周と内側の線の間を、扉から離れる向きに高くする（ほかのボディにはくっつけない）
    const r = rim; if (o.rim.h > T) D.feats.find((f) => f.id === ex.id).profiles.push({ sk: sk.id, ents: r.ents, pt: r.pt });   // 縁が低い品は、中央だけを高くする
    const skip = [...K.runHistory(D.feats)[D.feats.indexOf(ex)].state.bodies.keys()].filter((b) => b !== 'b' + ex.id);
    insert({ type: 'extrude', name: '縁 ' + sk.name, profiles: [{ sk: sk.id, ents: r.ents, pt: r.pt }], mode: 'one', all: false, dist: o.rim.h, dist2: 0, op: 'join', skip });
  }
  cskHoles(sk, ex, T, scr.map(([x, y]) => ({ x, y, d: sd, D: sc })));
  const memo = [t.material ? '' : '板厚は図面になく仮の 1.5', tplMemo(t)].filter(Boolean).join('。'); return memo ? memo : `${sk.name}（t${T}）を入れました`;
}
// 皿 = 下穴の表側の角の面取り（90°）。l = [{ x, y, d 下穴, D 皿 }]
function cskHoles(sk, ex, T, l) {
  for (const c of new Set(l.map((q) => +((q.D - q.d) / 2).toFixed(4)))) {
    if (!(c > 0) || c >= T) continue; hist = K.runHistory(D.feats); const s = hist[D.feats.indexOf(ex)].state, b = s.bodies.get('b' + ex.id), fr = s.frames.get(sk.id), e = []; if (!b) return;
    const at = l.filter((q) => Math.abs((q.D - q.d) / 2 - c) < 1e-3);
    for (let i = 0, n = K.shapeInfo(b).edges.length; i < n; i++) { const q = K.edgeInfo(b, i); if (q.t !== 'CIRCLE' || !q.closed) continue; const p = K.toLocal(fr, q.c); if (Math.abs(p[2] - T) < 1e-6 && at.some((h) => Math.abs(q.r - h.d / 2) < 1e-6 && Math.hypot(p[0] - h.x, p[1] - h.y) < 1e-4)) e.push(K.makeRef(s, 'b' + ex.id, 'edge', i)); }
    if (e.length) insert({ type: 'chamfer', name: '皿 ' + sk.name, edges: e, r: c });
  }
}
// 2D の図面・DXF から付けた板（「合うか調べる」から来たとき）。輪郭をスケッチにして押し出す
function putShape(q, plane) {
  const keep = doc; let d; try { doc = newDoc(); addShapes(q.shapes); d = clone(doc); } finally { doc = keep; }
  const pick = regionsOf(d).filter((r) => q.rings.some((g) => inPoly(r.pt.x, r.pt.y, g.outer) && !g.holes.some((h) => inPoly(r.pt.x, r.pt.y, h)))); if (!pick.length) return false;
  const sk = insert({ type: 'sketch', name: q.name, plane, doc: d }); D.vis[sk.id] = false;
  const ex = insert({ type: 'extrude', name: '板 ' + q.name, profiles: pick.map((r) => ({ sk: sk.id, ents: r.ents, pt: r.pt })), mode: 'one', all: false, dist: q.t, dist2: 0, op: 'new' }); D.names['b' + ex.id] = q.name;
  cskHoles(sk, ex, q.t, q.csk); return true;
}

// ============================================================
// ファイル・書き出し
// ============================================================
function save(data, name, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = name.replace(/[\\/:*?"<>|]+/g, '_'); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
// 「開く」の画面に出す小さい絵。h = 計算済みの履歴（なければ計算する）。作れなければ null
function thumbOf(d, h) {
  const keep = [D, hist]; try {
    D = d; hist = h || K.runApart(d.feats); const st = stateAt(end());
    return view.thumb([...st.bodies].filter(([id]) => visible(id)).map(([id, shape]) => ({ shape, ...lookOf(id) })), D.feats.slice(0, end()).filter((f) => f.type === 'sketch' && !f.off && st.frames.has(f.id) && visible(f.id)).map((f) => ({ frame: st.frames.get(f.id), doc: f.doc })), OL_W, OL_H);
  } catch (e) { console.warn('絵を作れませんでした', e); return null; } finally { [D, hist] = keep; }
}
async function thumbOfFile(f) {   // 前に保存したファイル（絵が入っていない）は、形を計算して作る
  const s = await f.text(); let t = null; try { t = JSON.parse(s).thumb; } catch { return null; } if (olPicOk(t)) return t;
  const d = load(s); if (!d) return null; if (!textReady() && hasText(d)) await loadText(); return thumbOf(d);
}
const noteDesign = (d, text, pic, name = d.name.replace(/[\\/:*?"<>|]+/g, '_') + '.lsc3') => olNote('3d', { name, pic, text, key: d.uid + '|' + d.name });   // 控えを「最近使ったもの」に
// ---------- 保存・名前を変えて保存（2D 版の cad/js/file-save.js と同じ動き）----------
//   Chrome・Edge: 場所と名前を選び、2 回目からは同じファイルに上書きする。保存先はタブごとにブラウザの中（IndexedDB）に覚え、デザインの名前が変わったら使わない
//   ほかのブラウザ: ダウンロード。名前が初期値のときは、先に名前を聞く
const EXT3 = '.lsc3', FILE_KIND = [{ description: 'LOCKSMITHCAD 3D のデザイン', accept: { 'application/octet-stream': [EXT3] } }], files = new Map();
const safeFile = (n) => n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+|[. ]+$/g, '').trim() || 'デザイン', stem = (n) => n.replace(/\.lsc3$/i, '');
function fileDb(mode, fn) {
  return new Promise((ok) => {
    let r; try { r = indexedDB.open(IS_PREVIEW ? 'locksmithcad3d-preview-files' : 'locksmithcad3d-files', 1); } catch { ok(null); return; }
    r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onerror = () => ok(null);
    r.onsuccess = () => { const db = r.result, done = (v) => { db.close(); ok(v); }; try { const t = db.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => done(q.result); t.onerror = t.onabort = () => done(null); } catch { done(null); } };
  });
}
function bindFile(h, id = tabId) { const v = h && { h, name: D.name, uid: D.uid }; files.set(id, v); fileDb('readwrite', (s) => (v ? s.put(v, id) : s.delete(id))); }
async function boundFile() { const id = tabId; if (!files.has(id)) files.set(id, (await fileDb('readonly', (s) => s.get(id))) || null); const v = files.get(id); return v && id === tabId && v.name === D.name && v.uid === D.uid ? v.h : null; }
const canWrite = async (h) => !h.queryPermission || await h.queryPermission({ mode: 'readwrite' }) === 'granted' || await h.requestPermission({ mode: 'readwrite' }) === 'granted';
async function writeFile(h, text) { const w = await h.createWritable(); await w.write(text); await w.close(); }
function fileText() { const thumb = thumbOf(D, hist); return [JSON.stringify(thumb ? { ...D, thumb } : D), thumb]; }
// 保存した名前をデザインの名前にする。「戻る」で形を戻しても名前（＝保存先）は戻らないように、控えの名前もそろえる
function nameDesign(n) { const set = (t) => t.replace(/"name":"(?:[^"\\]|\\.)*"/, () => '"name":' + JSON.stringify(n)); D.name = n; saved = JSON.stringify(D); for (const l of [undoS, redoS]) l.forEach((t, i) => { l[i] = set(t); }); store(); panels(); }
function downloadDesign() { const [s, thumb] = fileText(), name = safeFile(D.name) + EXT3; noteDesign(D, s, thumb); save(s, name, 'application/octet-stream'); toast(`保存しました（${name}）`); }
const NOT_SAVED = '保存していません（ファイルへの書き込みが許可されませんでした）';
async function saveFile() {
  if (!window.showSaveFilePicker) { if (/^名称未設定\d*$/.test(D.name)) saveFileAs(); else downloadDesign(); return; }
  const h = await boundFile(); if (!h) { await saveFileAs(); return; }
  try {
    if (!await canWrite(h)) { toast(NOT_SAVED); return; }
    const [s, pic] = fileText(); await writeFile(h, s); olNote('3d', { name: h.name, pic, h }); toast(`上書き保存しました（${h.name}）`);
  } catch (e) { console.warn(e); if (e.name === 'NotFoundError') toast('前に保存したファイルが見つかりません。保存する所を選んでください'); await saveFileAs(); }
}
let savePicking = false;
async function saveFileAs() {
  if (savePicking) return;
  if (!window.showSaveFilePicker) { const v = prompt('ファイルの名前', D.name)?.trim(); if (v) { nameDesign(safeFile(stem(v))); downloadDesign(); } return; }
  savePicking = true;
  try {
    const id = tabId, h = await window.showSaveFilePicker({ id: 'lsc3d', suggestedName: safeFile(D.name) + EXT3, types: FILE_KIND }); if (id !== tabId) return;
    if (!await canWrite(h)) { toast(NOT_SAVED); return; }
    const old = D.name; nameDesign(stem(h.name)); const [s, pic] = fileText(); try { await writeFile(h, s); } catch (e) { nameDesign(old); throw e; }
    bindFile(h); olNote('3d', { name: h.name, pic, h }); toast(`保存しました（${h.name}）。次からは「保存」で上書きします`);
  } catch (e) { if (e.name !== 'AbortError') { console.warn(e); downloadDesign(); } } finally { savePicking = false; }   // AbortError = やめた
}
const reset = (d) => { if (cmd) endCmd(false, true); sect = null; sel = []; D = d; commit(); view.home(); };
const openDesign = async (f, h) => { const s = await f.text(), d = load(s); if (!d) { let q = null; try { q = JSON.parse(s); } catch { /* */ } toast(q?.pts && q.ents ? 'これは 2D 版の図面（.lsc2）です。LOCKSMITHCAD（2D）で開いてください' + (EDITION ? '。DXF に書き出せば、ここでも読み込めます' : '') : 'LOCKSMITHCAD 3D のファイルではありません'); return; } if (D.feats.length) newTab({ ...d, uid: tabs.length && d.uid === D.uid ? blank().uid : d.uid }); else reset(d); if (D.feats !== d.feats) return;   // 開けたときだけ
  const own = h && /\.lsc3$/i.test(f.name), pic = thumbOf(D, hist); bindFile(own ? h : null); if (own) olNote('3d', { name: f.name, pic, h }); else noteDesign(D, s, pic, f.name); };
async function openLaunched(get, h) { try { const old = D; await openDesign(await get(), h); if (D !== old && old.feats.length) toast('新しいタブで開きました'); } catch (e) { console.error(e); toast('ファイルを開けませんでした'); } }
const openFile = () => olOpen({ app: '3d', exts: /\.lsc3$/i, pic: thumbOfFile, open: async (f, h) => { try { await openDesign(f, h); } catch (e) { console.error(e); toast('ファイルを読み込めませんでした'); } }, pick: pickOsFile, done: () => cv.focus() });   // 小さい絵で選ぶ画面（cad/js/open-list.js）
const pickInput = () => pickFile(/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? '' : '.lsc3', openDesign);
async function pickOsFile() {
  if (!window.showOpenFilePicker) { pickInput(); return; }
  try { const [h] = await window.showOpenFilePicker({ id: 'lsc3d', types: FILE_KIND }); await openDesign(await h.getFile(), h); }
  catch (e) { if (e.name !== 'AbortError') { console.warn(e); toast('ファイルを読み込めませんでした'); } }
}
$('b-file').addEventListener('click', (e) => { const r = e.target.getBoundingClientRect(); if (sketching) { toast('先にスケッチを終了してください'); return; } menu(r.left, r.bottom + 2, [['新しいデザイン', () => newTab()], ['開く…', openFile, 'Ctrl+O'], ['保存', saveFile, 'Ctrl+S'], ['名前を変えて保存…', saveFileAs, 'Ctrl+Shift+S'], ...(localStorage.getItem(BROKEN) ? [['開けなかったデザインを保存', () => saveBroken()]] : []), null, ['STL・3MF・STEP に書き出す…', () => exportDialog()], ...(EDITION ? [] : [['2D 版に切り替える', go2d]]), null, ['使い方・練習', () => openHelp()], ['操作方法', helpDialog], ['図解の説明書（PDF）', openManual, 'F1'], ['リリースノート', () => { window.open('notes.html', '_blank', 'noopener'); }]]); });
// 2D 版へ切り替える。デザインはブラウザに残る。描きかけのスケッチは、終了して残してから移る
function go2d() {
  if (EDITION) return;
  if (sketching && !document.body.classList.contains('sketching')) return;   // 正面を向いている途中
  if (cmd?.feat) { toast(`「${cmd.title || NAMES[cmd.type]}」の途中です。「OK」か「キャンセル」を押してから切り替えてください`); return; }
  const now = sketching?.f.id; if (sketching) finishSketch(); if (now && feat(now)) sessionStorage.setItem(KEY + '.sk', now); else sessionStorage.removeItem(KEY + '.sk'); location.href = '../cad/';
}
$('b-2d').addEventListener('click', (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); go2d(); });
function openManual() { window.open('manual.pdf', '_blank', 'noopener'); }
window.addEventListener('keydown', (e) => { if (e.key !== 'F1') return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) openManual(); }, true);
const expNames = new Map();   // 書き出しで付けた名前（選んだボディごとに、画面を開いている間おぼえる）
const autoName = (ids) => (ids.length === 1 && (D.name === '名称未設定' || D.names[ids[0]]) ? bodyName(ids[0]) : D.name);
function exportFile(kind, ids, title) {
  const st = stateAt(end()), l = ids.map((id) => ({ name: bodyName(id), shape: st.bodies.get(id), color: lookOf(id).color || '#b4bcc6', own: colorOf(id) })).filter((x) => x.shape); if (!l.length) return null;
  title = fileTitle(title) || autoName(l.length === 1 ? ids : []); if (l.length === 1) l[0].name = title;   // 1 個だけなら、開いたソフトに出る部品の名前も同じにする
  const data = kind === 'step' ? K.stepBlob(l) : (kind === 'stl' ? stlFile : mf3File)(l.map((x) => ({ name: x.name, color: x.own, ...K.printMesh(x.shape) }))); return { data, name: `${title}.${kind}` };
}
function exportDialog(pre) {
  const ids = [...stateAt(end()).bodies.keys()]; if (!ids.length) { toast('書き出すボディがありません'); return; } const on = Array.isArray(pre) ? pre : ids.filter((b) => visible(b) && !/_door(_\d+)?$/.test(b));
  dlg.innerHTML = `<h3>書き出し</h3>${ids.map((b) => `<label class="row"><input type="checkbox" value="${b}" ${on.includes(b) ? 'checked' : ''}><span>${esc(bodyName(b))}</span></label>`).join('')}<label class="row xname"><span>ファイル名</span><input type="text" id="xname" autocomplete="off"></label><p class="note">STL・3MF は 3D プリント用（mm、曲面の誤差 0.01mm）。STEP は Fusion などで続きを編集する用です。向きは画面のままなので、印刷の向きはスライサーで変えてください。${window.showSaveFilePicker ? '<br>下の形式を押すと、保存する場所と名前を選べます。' : ''}</p><div class="btns"><button class="cancel">閉じる</button><button data-x="step">STEP</button><button data-x="stl">STL</button><button class="primary" data-x="3mf">3MF</button></div>`;
  const inp = $('xname'), picks = () => [...dlg.querySelectorAll('input:checked')].map((i) => i.value), key = () => D.uid + '|' + picks().join(); let typed = false;
  const fill = () => { if (!typed) inp.value = expNames.get(key()) || autoName(picks()); }; fill(); inp.addEventListener('input', () => { typed = true; }); for (const c of dlg.querySelectorAll('input[type=checkbox]')) c.addEventListener('change', fill);
  for (const b of dlg.querySelectorAll('[data-x]')) b.addEventListener('click', async () => { const kind = b.dataset.x, l = picks(), k = key(); if (!l.length) { toast('ボディを選んでください'); return; }
    const r = await putExport(kind, fileTitle(inp.value) || autoName(l), (t) => exportFile(kind, l, t).data); if (!r) return;   // やめたときは、この画面に残る
    lessonEnv.exported = kind; if (typed || r.title !== autoName(l)) expNames.set(k, r.title); toast(`${r.name} を書き出しました${r.picked ? '' : '（ダウンロードに入ります）'}`); dlg.close(); }); dlg.showModal(); inp.focus(); inp.select();
}
function helpDialog() {
  const r = [['中ボタンのドラッグ', '画面を動かす'], ['Shift+中ドラッグ・左ドラッグ', '回す（右上のキューブでも）。支点は下で選べる'], ['スケッチ中の Shift+ドラッグ', '立体を回して見る。斜めのまま続けて描ける。上の「正面に戻す」で元の向き'], ['ホイール', '拡大・縮小'], ['タッチパッド', '二本指でなぞると移動、つまむ・広げるで拡大・縮小、Shift+二本指で回す'], ['Space を押しながら動かす', '画面を動かす'], ['スマホ', '指 1 本で回す、2 本で移動・拡大、タップで選択、長押しで右クリックのメニュー'], ['Shift+クリック', '続けて選ぶ'], ['右クリック', 'その場で使えるコマンド'], ['S / E / H / F / M / I / A', 'スケッチ / 押し出し / 穴 / フィレット / 移動 / 測る / 色'], ['Q', 'プッシュ・プル（面を選んで押し出し）'], ['数字キー', 'コマンド中に距離・半径を入れる。Enter で OK'], ['色の見本をドラッグ', 'ボディの上で離すとその色になる（左の一覧の名前の上でも）'], ['Esc', 'キャンセル'], ['Ctrl+Z / Ctrl+Y', '元に戻す / やり直し'], ['Ctrl+S / Ctrl+Shift+S', '保存（同じファイルに上書き） / 名前を変えて保存'], ['履歴（下）をダブルクリック', 'その操作の数字や選んだ物を直す'], ['F6', '全体を表示'], ['F1', '図解の説明書（PDF）を開く']];
  dlg.innerHTML = `<h3>操作方法</h3><p class="note">「スケッチ」で平面か面を選んで形を描き、「スケッチを終了」→「押し出し」で立体にします。${EDITION ? 'スケッチ中の道具の使い方は、右の「パレット」の「操作方法」にあります。' : 'スケッチ中の操作は 2D 版と同じです。'}</p><table>${r.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table><p class="row"><span>回転の支点</span><select id="pv" aria-label="回転の支点">${PIVOTS.map(([v, t]) => `<option value="${v}"${pivotMode() === v ? ' selected' : ''}>${t}</option>`).join('')}</select></p><p class="note">「原点」は、赤・緑・青の線が交わる所です。何もない所の右クリックでも変えられます。「合うか調べる」にも効きます。</p><p class="row"><span>ホイール・二本指の動き</span>${wheelSelect()}</p><p class="note">自動でうまく見分けられないとき（なぞると拡大する、ホイールで動いてしまうなど）に変えてください。${EDITION ? '' : '2D・'}「合うか調べる」にも効きます。</p><div class="btns"><button class="cancel">閉じる</button></div>`; $('pv').addEventListener('change', (e) => setPivotMode(e.target.value)); dlg.showModal();
}

// ---------- 使い方・練習（help.js・lesson.js）。上の「使い方・練習」と「ファイル」から ----------
const lessonEnv = {
  K, regionsOf, feat, stateAt, end, blank, reset, newTab, switchTab, leaveTab, finishSketch, AU: CASES[0].id, exported: null, visible, hasTab: (id) => tabs.some((t) => t.id === id),
  get D() { return D; }, get cmd() { return cmd; }, get view() { return view; }, get SK() { return SK; }, get hist() { return hist; }, get sel() { return sel; }, get sect() { return sect; }, get mpts() { return mpts; }, get sketching() { return sketching; }, get tabId() { return tabId; },
};
const lessons = lessons3D(lessonEnv, { dlg, toast });
const openHelp = help3D({ dlg, toast, edition: EDITION, icon, lessons, busy: () => !!sketching, keys: helpDialog, sketchHelp: () => SK.help(), use: (id) => startCmd(id),
  rib: () => RIB.map(([g, l]) => [g, l.map(([id, label, key]) => ({ id, label, key, tip: RIB_TIP[id] || CMD[id]?.hint }))]) });
$('b-lesson').addEventListener('click', () => openHelp());

// ============================================================
// 起動
// ============================================================
let toastT = 0; function toast(s) { const t = $('toast'); t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 4200); }
// 上のメニューは 2D 版と同じ部品（cad/js/ribbon.js）。その部品が使う名前をここで渡す
const RIB_TIP = { measure: '2 点をクリックして距離を測る', section: '切った断面を見る（形は変わりません）', inter: 'ボディどうしの重なりを探す', dxf: 'DXF をスケッチとして読み込む', from2d: '2D 版の図面（全部・選択中だけ・レイヤー）を、新しいスケッチか、今あるスケッチに入れる', color: 'ボディに色を付ける', tpl: 'テンプレートから、エスカッションなどの板を作る。寸法も厚みも、あとから直せる', lockset: '板を作るときの下敷きに、扉と錠ケースの立体を置く', fit: '別の画面で、錠ケースとエスカッションの組み合わせを替えながら、穴やはみ出しを調べる', export: 'STL・3MF・STEP で書き出す' };
Object.assign(globalThis, {
  $: (q, el = document) => el.querySelector(q), EMBED: false, SETTINGS_KEY: KEY.replace(/design$/, 'settings'), icon, toast, closeMenu, escHtml: esc,
  safeJSON: (t) => { try { return JSON.parse(t); } catch { return null; } },
  popMenu: (at, l) => { const r = at.getBoundingClientRect(); menu(r.left, r.bottom, l.map((q) => [q.label || q.note, q.act || null, '', q.disabled || !q.act])); },
  RIBBON: RIB.map(([group, l]) => ({ group, items: l.map(([id, label, key]) => ({ id, label, icon: id, key, tip: RIB_TIP[id] || CMD[id]?.hint, act: () => startCmd(id), keepFocus: true })) })),
});
function ribbonState() { for (const b of document.querySelectorAll('.rbtn')) b.classList.toggle('active', !!cmd && cmd.type === b.dataset.id); ribbonActive(); }
// 「合うか調べる」（取付確認の画面）を開く。今のボディ（扉・錠は除く）の形を渡し、add があればそのボディを板として足す。
// 扉・錠があれば、その設定と、扉に付いている板・シリンダーも渡す（fit.js の applyLink が同じ所に付ける）
const FIT_KEY = KEY + '.fit', FROM_FIT = KEY + '.fromfit';
const lockNow = () => [...D.feats.slice(0, end())].reverse().find((f) => f.type === 'lockset' && !f.off);
const bodyFeat = (id) => feat(+/^b(\d+)/.exec(id)?.[1]);
const tplOf = (id) => { const f = bodyFeat(id), sk = f?.profiles && feat(f.profiles[0]?.sk); return f?.tpl || (f && ['extrude', 'revolve'].includes(f.type) && TPL.find((t) => (t.cyl ? f.type === 'revolve' && f.name === t.name.replace(/（.*/, '') : sk?.name === t.name))?.id) || null; };   // もとにしたテンプレート（印のない古いデザインは名前で見る）
function openFit(add) {
  if (cmd) endCmd(false);
  const parts = [], bad = [], cyls = [], L = lockNow(), st = stateAt(end()), on = [];
  for (const [id, s] of st.bodies) {
    const bf = bodyFeat(id); if (bf?.type === 'lockset') continue;
    const tpl = tplOf(id), t = tpl && TPL.find((x) => x.id === tpl), pl = bf?.profiles && feat(bf.profiles[0]?.sk)?.plane;
    if (t?.cyl && L && pl?.kind === 'plane' && String(pl.id).startsWith(L.id + '_')) { if (visible(id)) cyls.push({ id, tpl, face: String(pl.id).split('_')[1], lift: +(Math.abs(K.poseOf(st, id).o[1]) - L.T / 2).toFixed(4), dz: bf.dz || 0 }); continue; }
    try {
      const { mesh, ...p } = K.platePart(s); parts.push({ id, name: bodyName(id), color: colorOf(id), ...(tpl && { tpl }), ...p, ...(mesh && { mesh: { pos: toB64(mesh.pos), tri: toB64(mesh.tri) } }) });
      if (L && visible(id) && Math.abs(p.dir[1]) > 0.99999) { const bb = K.shapeInfo(s).bb, g = L.side === 'L' ? -1 : 1, x = [bb[0][0] * g, bb[1][0] * g].sort((a, b) => a - b); if (x[0] < 0 && x[1] > -(L.bs + L.dims.back + 65) && bb[0][2] < L.dims.frontTop + 60 && bb[1][2] > -L.dims.frontBottom - 60) on.push({ p: parts.at(-1), y: [bb[0][1], bb[1][1]] }); }
    } catch (e) { console.warn('渡せない形', id, e); bad.push(bodyName(id)); }
  }
  if (L) for (const [face, y0, a, b] of [['out', -L.T / 2, 1, 0], ['in', L.T / 2, 0, 1]]) { const lv = [y0]; for (let more = true; more;) { more = false; for (const q of on) if (!q.p.on && lv.some((v) => Math.abs(v - q.y[a]) < 0.02)) { q.p.on = face; q.p.lift = Math.abs(q.y[a] - y0); lv.push(q.y[b]); more = true; } } }   // 扉の面か、扉に付いた板の上に載っている
  const lock = L && { cid: caseBy(L.cid).id, door: L.door !== false, T: L.T, bs: L.bs, side: L.side, dims: L.dims, prov: L.prov || [] };
  try { sessionStorage.setItem(FIT_KEY, JSON.stringify({ uid: D.uid, name: D.name, parts, bad, cyls, lock })); }
  catch { sessionStorage.removeItem(FIT_KEY); if (add) { toast('形が細かすぎて、「合うか調べる」に渡せませんでした'); return; } }
  if (add && !parts.some((p) => p.id === add)) { toast('このボディの形は、「合うか調べる」に渡せませんでした'); return; }
  location.href = 'fit.html' + (add ? '#add=' + encodeURIComponent(add) : '');
}
// 「合うか調べる」の「この組み合わせを 3D で編集」で来たとき（1 回だけ）。同じデザインなら変わった所だけ直し、違えば新しいタブに作る。「戻る」1 回で元に戻る
//   q = { uid, door, case, items: [{ k: 'keep' そのまま | 'tpl' テンプレート | 'shape' 輪郭, face, o: [横, 高さ] 板の原点, ... }], gone: [外した板のボディ], miss: [送れなかった板] }
function takeFit() {
  let q = null; try { q = JSON.parse(sessionStorage.getItem(FROM_FIT)); sessionStorage.removeItem(FROM_FIT); } catch { /* */ } if (!q?.case) return false;
  let L = q.uid === D.uid ? lockNow() : null; const mine = !!L, miss = [...q.miss]; if (!mine && D.feats.length && !newTab()) return true;
  const before = JSON.stringify(D), names = D.names, bbOf = (st, b) => { const s = st.bodies.get(b); return s && K.shapeInfo(s).bb; }, old = mine ? stateAt(end()) : K.emptyState(), T0 = L?.T;
  const set = { cid: q.case.id, door: q.door.on, T: q.door.T, bs: q.door.bs, side: q.door.side, dims: q.case.dims, prov: q.case.prov || [] };
  if (L) { if (L.cid !== set.cid || L.bs !== set.bs) L.rev = 1; Object.assign(L, clone(set)); } else { L = insert({ type: 'lockset', name: '扉・錠1', rev: 1, ...clone(set) }); D.name = `${caseBy(L.cid).name} の取付`; }
  const g = L.side === 'L' ? -1 : 1, planeAt = (it) => { const w = it.w, s = it.face === 'in' ? -1 : 1; return { kind: 'plane', id: `${L.id}_${it.face}_${w}`, at: [+(s * (it.o[0] + L.bs * g)).toFixed(4), +(it.o[1] - (w === 'cyl' ? L.dims.pitch : 0)).toFixed(4)], ...(it.lift && { off: it.lift }) }; };   // lift = 下の板の厚み
  // そのままの板: 錠を替えると、合わせた穴と一緒に動くことがある。最後の位置との差だけ動かす
  const run = K.runHistory(D.feats), now = run[Math.max(0, end() - 1)]?.state;
  for (const it of q.items.filter((x) => x.k === 'keep')) {
    if (!it.on) { D.vis[it.id] = false; continue; } const a = bbOf(old, it.id), b = now && bbOf(now, it.id); if (!a || !b) { miss.push(names[it.id] || it.id); continue; }
    const dT = (L.T - T0) / 2 * (it.face === 'out' ? -1 : 1), d = [a[0][0] + it.o[0] - b[0][0], a[0][1] + dT + (it.dl || 0) * (it.face === 'out' ? -1 : 1) - b[0][1], a[0][2] + it.o[1] - b[0][2]].map((v) => +v.toFixed(4)); if (it.cyl) d[1] = 0;
    if (d.some((v) => Math.abs(v) > 1e-3)) insert({ type: 'move', name: '移動 ' + bodyName(it.id), bodies: [it.id], d, rot: [0, 0, 0], copy: false });
  }
  const gone = q.gone.filter((b) => old.bodies.has(b)); if (gone.length) insert({ type: 'remove', name: '取り外し', bodies: gone });
  let n = 0;
  for (const it of q.items) {
    if (it.k === 'tpl') { const t = TPL.find((x) => x.id === it.tpl); if (t) { putTemplate(t, it.face, L, { T: it.t, rimH: it.rimH, plane: planeAt(it), dz: cylShift(L.T, it.lift) }); n++; } else miss.push(it.name); }
    if (it.k === 'shape') { if (putShape(it, planeAt(it))) n++; else miss.push(it.name); }
  }
  if (JSON.stringify(D) === before) { toast('3D の画面と同じ組み合わせなので、変わった所はありません'); return true; }
  commit(); view.home(); toast(`${mine ? '今のデザインに' : 'デザインに'}「${caseBy(L.cid).name}」${n ? `と板 ${n} 個` : ''}を入れました${gone.length ? `（前の板 ${gone.length} 個は外しました）` : ''}${miss.length ? `。「${miss.join('」「')}」は送れませんでした` : ''}`);
  return true;
}
// このアプリについて（左上のロゴをクリック。2D 版と同じ）
function aboutDialog() {
  dlg.innerHTML = `<div class="about"><div class="about-head"><img src="../cad/logo.svg" alt=""><div><b>LOCKSMITHCAD 3D</b><span>${esc($('ver').textContent)}${IS_PREVIEW ? '（試し版）' : ''}</span></div></div>
    <p>錠前・エスカッションなどの部品を立体で作り、扉への取付を確かめて、3D プリント用に書き出す CAD です。</p>
    <h4>作成</h4><p>${esc(APP_OWNER)}</p>
    <h4>データの扱い</h4><p>作ったデザインは、お使いのブラウザの中だけに保存されます。作成者やほかの場所には送られません。ブラウザのデータを消すとデザインも消えるので、残したいものは「ファイル」→「保存」（.lsc3）でファイルにしてください。</p>
    <h4>ご注意</h4><p>テンプレートや錠前ケースの寸法は参考です。図面から読み取った値や推定の値（「仮」「目安あり」「要実測」の印）も含まれます。加工や印刷の前に、必ず実際の図面・実物と照らし合わせてください。このアプリや、作ったデータを使ったことによる損害について、作成者は責任を負いません。</p>
    <p class="note">MIWA・NLS・JL などの名前は、各社の商品名・商標です。このアプリは各社の公式のものではありません。</p>
    <p class="copy">© ${new Date().getFullYear()} ${esc(APP_OWNER)}</p>${EDITION ? '<p class="note"><a href="../LICENSES.txt" target="_blank" rel="noopener">使っている部品とライセンス</a></p>' : ''}</div><div class="btns"><button class="cancel primary">閉じる</button></div>`;
  dlg.showModal();
}
{ const t = document.querySelector('.app-title'); t.style.cursor = 'pointer'; t.title = 'このアプリについて'; t.addEventListener('click', () => { if (!sketching) aboutDialog(); }); }
$('b-undo').addEventListener('click', undo); $('b-redo').addEventListener('click', redo); $('b-finish').addEventListener('click', finishSketch); $('b-front').addEventListener('click', frontSketch); $('b-paste2d').addEventListener('click', () => { if (document.body.classList.contains('sketching')) from2dDialog(); });
$('dname').addEventListener('change', (e) => { D.name = e.target.value.trim() || '名称未設定'; commit(); });
const ver = /v=(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(document.querySelector('script[type=module]').src);
if (ver) $('ver').textContent = verText('cad3d', ver.slice(1));
buildRibbon(); for (const b of document.querySelectorAll('.rbtn')) b.dataset.t = b.dataset.id; watchRibbon();
if (innerWidth <= 760) folded = { b: true, s: true };
try {
  await K.initKernel(new URL('../vendor/opencascade.wasm?v=1.2.1', import.meta.url).href);
  view = new View(cv, $('viewcube')); view.onturn = () => { if (cmd?.feat?.edges && !drag) arrow(); }; view.onframe = () => { const a = view.arrow, b = $('dimbox'); if (!a || b.hidden) return; const s = view.screen(V.add(a.p, V.mul(a.dir, a.d + (a.d < 0 ? -1 : 1) * 40 * view.mmPerPx * view.stretch()))); const o = view.screen(V.add(a.p, V.mul(a.dir, a.d))); b.classList.toggle('left', s[0] < o[0] - 4); b.style.left = s[0] + 'px'; b.style.top = s[1] + 'px'; };
  listen(); rebuildSafe();
  view.home(0); $('busy').hidden = true;
  const fr = $('sk'), src = `../cad/?embed=1&v=${ver?.[1] ? ver[0].slice(2) : ''}`; let tries = 0; fr.hidden = false; fr.addEventListener('load', () => { SK = fr.contentWindow.SKETCH || null; if (SK && !sketching && !cmd && !takeDraft() && !takeFit()) take2d(); if (SK) lessons.resume(); if (!sketching && document.activeElement === fr) cv.focus(); if (!SK) { if (tries++ < 3) setTimeout(() => { fr.src = src + '&r=' + tries; }, 800 * tries); else toast('スケッチ画面を読み込めませんでした。ページを読み込み直してください'); } }); fr.src = src;
  window.cad3d = { K, get D() { return D; }, get view() { return view; }, get cmd() { return cmd; }, get SK() { return SK; }, get hist() { return hist; }, get sel() { return sel; }, stateAt, end, startCmd, okCmd, endCmd, exportFile, reset, blank, load, TPL, addTemplate, regionsOf, lessons, lessonEnv };   // 動作確認用
  // アプリとしてインストール（PWA）・ネットがなくても開けるように。形の計算部品を読み終えてから始める（二重に取りに行かない）。
  // スケッチ画面は 2D 版なので、2D 版の分も入れておく
  if ('serviceWorker' in navigator) for (const u of ['./sw.js', '../cad/sw.js']) navigator.serviceWorker.register(u).catch((e) => console.warn('SW登録失敗', u, e));
  // インストールしたアプリ: .lsc3 のファイルをダブルクリックで開いたとき
  if ('launchQueue' in window) window.launchQueue.setConsumer(async (q) => {
    try { if (await launchPass(q, '../cad/', go2d)) return; } catch (e) { console.error(e); toast('ファイルを開けませんでした'); return; }   // 2D のアイコン・.lsc2 が押された
    const h = q.files?.[0]; if (!h) return; if (sketching) { toast('先にスケッチを終了してから、ファイルを開き直してください'); return; }
    await openLaunched(() => h.getFile(), h);
  });
  if ('launchQueue' in window) launchTake().then((l) => { if (l[0]) return openLaunched(() => l[0].file, l[0].h); }).catch((e) => console.error(e));   // 2D の画面・「合うか調べる」から渡されたファイル
} catch (e) { console.error(e); $('busy').innerHTML = '<p>3D を表示できませんでした。</p><p class="s">通信を確かめて読み込み直すか、別のブラウザで開いてください。</p>'; }
