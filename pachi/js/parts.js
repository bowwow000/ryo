// 部品の見た目（形と色）
import * as TH from '#three';
import { DEF, S } from '#core';

export const COLORS = {
  red: ['あか', '#e3262e'], orange: ['オレンジ', '#ff7a1a'], yellow: ['きいろ', '#ffd400'], lime: ['きみどり', '#8fd32a'], green: ['みどり', '#0f9b4a'],
  sky: ['みずいろ', '#4fc0f0'], blue: ['あお', '#1450c8'], purple: ['むらさき', '#7a3fb8'], pink: ['ピンク', '#ff86b5'], brown: ['ちゃいろ', '#8a4b24'], white: ['しろ', '#f6f6f2'], gray: ['はいいろ', '#8f979f'], black: ['くろ', '#24262b'],
  cred: ['とうめい あか', '#ff3040', 1], cblue: ['とうめい あお', '#2a7bff', 1], clear: ['とうめい', '#dff2fa', 1],
};
export const NAMES = { 1: '四角', 2: '三角', 3: 'まっすぐ', 4: '幅広まっすぐ', 5: 'ゆるい角 120°', 6: '直角 90°', 7: '三つまた' };

const NOTCH = 0.75;   // 切り欠きの深さ
const geo = {}, mat = {};
export function geometry(type) {
  if (geo[type]) return geo[type];
  const d = DEF[type], list = [];
  if (d.plate) {   // 辺の中ほどに、つなぎ部品の舌が入る切り欠き
    const sh = new TH.Shape(), n = d.slots.length, b = 0.35, at = (s, t, o) => [s.p.x + s.t.x * t + s.o.x * (o - b), s.p.y + s.t.y * t + s.o.y * (o - b)];
    const e = S / 2 - (n === 3 ? 1.1 : 0.9), k = n === 3 ? 1.9 : 2.4, cut = -NOTCH;
    d.slots.forEach((s, i) => {
      const nx = d.slots[(i + 1) % n], c = s.p.clone().addScaledVector(s.t, S / 2 - 0.4).addScaledVector(s.o, -b);
      if (!i) sh.moveTo(...at(s, -e, 0));
      for (const [t, o] of [[-k, 0], [-k, cut], [k, cut], [k, 0], [e, 0]]) sh.lineTo(...at(s, t, o));
      sh.quadraticCurveTo(c.x, c.y, ...at(nx, -e, 0));
    });
    const g = new TH.ExtrudeGeometry(sh, { depth: 1.1, bevelEnabled: true, bevelThickness: 0.3, bevelSize: b, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, -0.55); list.push(g);
    const r = n === 4 ? 2.5 : 1.45;
    for (const s of [1, -1]) { const c = new TH.CylinderGeometry(r * 0.86, r, 0.3, 40); c.rotateX((s * Math.PI) / 2); c.translate(0, 0, s * 0.95); list.push(c); }
  } else {
    d.deg.forEach((a) => {
      for (const [len, w, h, x] of [[d.len, 7.8, 1.1, 0], [1.25, 3.2, 0.95, d.len - 0.25]]) {
        const g = new TH.RoundedBoxGeometry(len, h, w, 2, 0.3); g.translate(x + len / 2, 0, 0); g.rotateZ((a * Math.PI) / 180); list.push(g);
      }
    });
    if (type !== 4) { const c = new TH.CylinderGeometry(0.8, 0.8, 8, 28); c.rotateX(Math.PI / 2); list.push(c); }
  }
  return (geo[type] = TH.mergeGeometries(list.map((g) => { const f = g.index ? g.toNonIndexed() : g; f.deleteAttribute('uv'); return f; })));
}
export function material(color) {
  if (mat[color]) return mat[color];
  const [, hex, clear] = COLORS[color] || COLORS.gray;
  return (mat[color] = new TH.MeshPhysicalMaterial({ color: hex, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2, ...(clear ? { transparent: true, opacity: 0.5, roughness: 0.1 } : {}) }));
}
