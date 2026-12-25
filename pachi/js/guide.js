// 図解の「遊び方」。絵は、実際に部品を組んで描くので、部品の形を変えても合う
import { Vector3, Quaternion, PerspectiveCamera } from '#three';
import { Model, slotW } from '#core';
import { SAMPLES } from '#samples';

const flat = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2), VIEW = new Vector3(0.85, 0.75, 1.1);
const start = () => { const m = new Model(); return [m, m.add(1, 'red', new Vector3(), flat)]; };
// a の slot 番の辺に、つなぎ部品 joint をはさんで type の板を付ける
function put(m, a, slot, type, joint, color, up = true) {
  const o = m.options(a.id, slot, type, joint).map((c) => ({ c, y: c.parts[c.parts.length - 1].p.y })).sort((u, v) => (up ? v.y - u.y : u.y - v.y))[0].c;
  return m.place(a.id, slot, o, color).map((x) => { if (x.type > 2) x.color = 'yellow'; return x; });
}
const pair = (joint, up) => { const [m, a] = start(), [j, b] = put(m, a, 1, 1, joint, 'blue', up); return { m, a, j, b }; };

export function guide(picture) {
  // 押す所の印は、picture() と同じカメラの計算で置く
  const shot = (m, cap, tap) => {
    const list = [...m.parts.values()], c = new Vector3(); let r = 0; for (const x of list) c.add(x.p); c.multiplyScalar(1 / list.length); for (const x of list) r = Math.max(r, x.p.distanceTo(c) + (x.type < 3 ? 7 : 5));
    let mark = '';
    if (tap) { const k = new PerspectiveCamera(20, 1, 1, 5000); k.position.copy(c).addScaledVector(VIEW.clone().normalize(), (r * 1.02) / Math.sin(Math.PI / 18)); k.lookAt(c); k.updateMatrixWorld(); const v = tap.clone().project(k); mark = `<i class="tap" style="left:${((v.x + 1) * 50).toFixed(1)}%;top:${((1 - v.y) * 50).toFixed(1)}%"></i>`; }
    return `<figure><div class="pic"><img src="${picture(list, 300, VIEW)}" alt="">${mark}</div><figcaption>${cap}</figcaption></figure>`;
  };
  const arrow = '<svg viewBox="0 0 24 24" fill="none" stroke="#17264a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 5l7 7-7 7"/></svg>';
  const step = (title, text, ...figs) => `<section class="step"><h3>${title}</h3><div class="flow">${figs.join(arrow)}</div><p>${text}</p></section>`;
  const edge = (x, i) => slotW(x, i).p;

  const [one, a] = start(), f6 = pair(6, true), f3 = pair(3), d6 = pair(6, false);
  const spin = [0, 1, 2].map((n) => { const p = pair(7); p.j.color = 'yellow'; for (let i = 0; i < n * 2; i++) p.m.swap(p.j.id, 7); return p; });
  const box = (n) => { const [m, b] = start(); for (let i = 0; i < n; i++) put(m, b, i, 1, 6, ['blue', 'green', 'sky', 'orange'][i], true); return m; };
  const join = (gap) => {   // 右の辺につなぎ部品が付いた板と、離れた三角
    const [m, x] = start(), j = m.place(x.id, 1, m.options(x.id, 1, 3)[0], 'yellow')[0], w = m.freeSlots([j.id])[0], o = m.options(j.id, w.i, 2)[0].parts[0];
    return { m, q: m.add(2, 'green', o.p.clone().addScaledVector(w.w.o, gap), o.q) };
  };
  const apart = join(8), joined = join(0);
  const house = SAMPLES.find((s) => s.name === 'おうち'), roof = house.make(), open = house.make();   // 屋根の間のつなぎ部品だけを抜いた形
  for (const x of [...open.parts.values()]) if (x.type === 5 && x.links.every((l) => open.get(l.id).type === 2)) open.remove(x.id);
  const gap = open.freeSlots(open.parts.keys(), true).sort((u, v) => v.w.p.x + v.w.p.z - u.w.p.x - u.w.p.z)[0].w.p;
  const off = pair(6, true); off.m.remove(off.b.id);

  const mouse = (b) => `<svg viewBox="0 0 48 72" aria-hidden="true"><rect x="5" y="5" width="38" height="62" rx="19" fill="#fff" stroke="#17264a" stroke-width="4"/>${{ l: '<path d="M22 7v22H7v-5A17 17 0 0 1 22 7z" fill="#1d5fe0"/>', r: '<path d="M26 7v22h15v-5A17 17 0 0 0 26 7z" fill="#1d5fe0"/>', w: '<rect x="19" y="14" width="10" height="20" rx="5" fill="#1d5fe0"/>' }[b]}</svg>`;
  const hand = (n) => `<svg viewBox="0 0 96 72" aria-hidden="true" fill="none" stroke="#17264a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${n === 1 ? '<circle cx="48" cy="36" r="11" fill="#1d5fe0" stroke="none"/><path d="M28 36H8m7-8-8 8 8 8M68 36h20m-7-8 8 8-8 8"/>' : '<g fill="#1d5fe0" stroke="none"><circle cx="34" cy="46" r="10"/><circle cx="62" cy="26" r="10"/></g><path d="M22 54 8 64m1-11-1 11h11M74 18 88 8M77 8h11v11"/>'}</svg>`;
  return step('つなぐ', '板（1番・2番）と角度（3〜7番）を選んで、板のふちを押します。', shot(one, 'ふちを押す', edge(a, 1)), shot(f6.m, 'パチッとつながる'))
    + step('角度をえらぶ', '左のつなぎ部品で、次に付ける板の角度が決まります。', shot(f3.m, '3番 まっすぐ'), shot(pair(5, true).m, '5番 120°'), shot(f6.m, '6番 90°')).replaceAll(arrow, '')
    + step('前と後ろを入れかえる', '付いている 5番・6番を押すと、反対側に向きます。もう一度押すと戻ります。', shot(f6.m, 'つなぎ部品を押す', f6.j.p), shot(d6.m, '反対側に向く'))
    + step('三つまたを回す', '7番を選んで、付いている 7番を押します。押すたびに、板と枝の向きが順に変わります。', shot(spin[0].m, '押す', spin[0].j.p), shot(spin[1].m, '押す', spin[1].j.p), shot(spin[2].m, '順に変わる'))
    + step('箱をつくる', '6番を選び、Shift を押しながらふちを押すと、空いているふち全部に一度で付きます。', shot(one, 'Shift + 押す', edge(a, 1)), shot(box(4), '4 枚いっぺんに'))
    + step('屋根をとじる', '壁の上に 5番で三角を付けると、内側に倒れます。三角のふちに 5番を付けると、板が自分で動いてつながります。', shot(open, '三角のふちを押す', gap), shot(roof, '動いてとじる'))
    + step('合体する', '「動かす」でつかんで近づけると、つながります。片方に、つなぎ部品を付けておきます。つかんでいる間は矢印キーで回せます。', shot(apart.m, 'つかんで近づける', apart.q.p), shot(joined.m, '放すと合体'))
    + step('はずす', '右クリックするか、「はずす」を選んで押します。', shot(f6.m, '部品を押す', f6.b.p), shot(off.m, 'はずれる'))
    + `<section class="step"><h3>見る向きを変える</h3><div class="ctl"><div>${mouse('l')}左ドラッグで回す</div><div>${mouse('w')}ホイールで拡大</div><div>${mouse('r')}右ドラッグでずらす</div><div>${hand(1)}指 1 本で回す</div><div>${hand(2)}指 2 本で拡大・ずらす</div></div></section>`;
}
