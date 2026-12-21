// ============================================================
// 文字の輪郭（押し出し用）。書体は M PLUS 1p Bold（vendor/mplus1p-bold.ttf、約 1.7MB）。文字を使う時だけ読み込む
//   スケッチ画面（cad/js/embed.js）も同じ書体で表示するので、見たままの形で立体になる
// ============================================================
import * as R from '#replicad';
import { piecePts, inPoly, area } from '#regions';

let font = null, wait = null;
export const textReady = () => !!font;
export function loadText() {
  wait ??= fetch(new URL('../vendor/mplus1p-bold.ttf?v=1', import.meta.url)).then((r) => { if (!r.ok) throw new Error('font ' + r.status); return r.arrayBuffer(); }).then((b) => R.loadFont(b, 'text', true)).then((f) => { font = f; }).catch((e) => { wait = null; throw e; });
  return wait;
}
// 立体にする文字か（テンプレートの注記のように、図形に付いて動く文字は除く）
export const isTextProfile = (d, e) => e.type === 'text' && !e.cons && !!String(e.str).trim() && !!d.pts[e.p] && !d.pts[e.p].follow;
export const missingChars = (d) => (font ? [...new Set(Object.values(d.ents).filter((e) => isTextProfile(d, e)).flatMap((e) => [...String(e.str)]).filter((c) => /\S/.test(c) && !font.charToGlyphIndex(c)))] : []);

const rev = (g) => ({ ...g, a: g.b, b: g.a });
// 文字 → [{ outer, holes, poly, holePolys }]（ひとつながりの部分ごと。outer は反時計回り）
export function textShapes(d, e) {
  const o = d.pts[e.p], t = ((e.ang || 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t), W = (x, y) => ({ x: o.x + x * c + y * s, y: o.y + x * s - y * c }), out = [];   // 書体側は y が下向き
  String(e.str).split('\n').forEach((line, i) => {
    for (const p of font.getPaths([...line].map((ch) => (font.charToGlyphIndex(ch) ? ch : ' ')).join(''), 0, i * 1.5 * e.h, e.h)) {
      const loops = []; let l = null, a = null, a0 = null;
      const add = (g) => { if (Math.hypot(g.a.x - g.b.x, g.a.y - g.b.y) > 1e-6) l.push(g); }, close = () => { if (l) { add({ a, b: a0 }); if (l.length > 1) loops.push(l); } l = null; };
      for (const k of p.commands) {
        if (k.type === 'Z') { close(); continue; } const b = W(k.x, k.y); if (k.type === 'M') { close(); l = []; a0 = b; } else add({ a, b, ...(k.type === 'Q' ? { q: [W(k.x1, k.y1)] } : k.type === 'C' ? { q: [W(k.x1, k.y1), W(k.x2, k.y2)] } : {}) }); a = b;
      }
      close();
      const L = loops.map((g) => { const poly = g.flatMap((x) => piecePts(x)); return { g, poly, a: area(poly) }; }).filter((x) => Math.abs(x.a) > 1e-9); if (!L.length) continue;
      const big = L.reduce((x, y) => (Math.abs(y.a) > Math.abs(x.a) ? y : x)), sg = Math.sign(big.a);   // いちばん大きい輪郭と同じ向きが外側、逆が穴
      const outs = L.filter((x) => Math.sign(x.a) === sg).map((x) => ({ outer: x.g, poly: x.poly, a: Math.abs(x.a), holes: [], holePolys: [] }));
      for (const h of L) if (Math.sign(h.a) !== sg) { const f = outs.filter((x) => x.a > Math.abs(h.a) && inPoly(...h.poly[0], x.poly)).sort((x, y) => x.a - y.a)[0]; if (f) { f.holes.push(h.g); f.holePolys.push(h.poly); f.a -= Math.abs(h.a); } }
      if (sg < 0) for (const f of outs) { const r = (g) => g.map((x) => (x.q ? { ...rev(x), q: [...x.q].reverse() } : rev(x))).reverse(); f.outer = r(f.outer); f.poly = f.outer.flatMap((x) => piecePts(x)); f.holes = f.holes.map(r); f.holePolys = f.holes.map((h) => h.flatMap((x) => piecePts(x))); }
      out.push(...outs);
    }
  });
  return out;
}
