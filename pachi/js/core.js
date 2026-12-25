// ============================================================
// 部品のつながりと位置の計算（画面には触らない）
//   部品はどれも「差し込み口」を持つ。板の口と、つなぎ部品の口だけがつながる
//   口の向き: p = 位置, o = 外向き, n = 面の向き, t = 辺の向き（n×o）
// ============================================================
import { Vector3, Quaternion, Matrix4 } from '#three';

export const S = 10;                 // 板の一辺（実物の寸法ではなく、見た目を決めるための単位）
export const G = 3;                  // 3番のすき間。4番はこの √3 倍（三角の並びと四角の並びの幅がそろう）
const H = S / 2, W = 4;              // 口の位置合わせに使う 4 点（辺の両端と、面の表裏）
const Z = new Vector3(0, 0, 1);

const plate = (n) => {
  const r = S / 2 / Math.tan(Math.PI / n), slots = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n, o = new Vector3(Math.cos(a), Math.sin(a), 0);
    slots.push({ p: o.clone().multiplyScalar(r), o, n: Z.clone(), t: Z.clone().cross(o) });
  }
  return { plate: true, slots, poly: slots.map((s) => s.p.clone().addScaledVector(s.t, H)) };
};
const joint = (len, ...deg) => ({
  plate: false, len, deg,
  slots: deg.map((d, i) => {
    const a = (d * Math.PI) / 180, o = new Vector3(Math.cos(a), Math.sin(a), 0), k = i ? -1 : 1;   // 2 本目からは表裏をそろえるため逆向き
    const n = new Vector3(-Math.sin(a) * k, Math.cos(a) * k, 0);
    return { p: o.clone().multiplyScalar(len), o, n, t: n.clone().cross(o) };
  }),
});
export const DEF = {
  1: plate(4), 2: plate(3),
  3: joint(G / 2, 0, 180), 4: joint((G * Math.sqrt(3)) / 2, 0, 180),
  5: joint(G / 2, 0, 120), 6: joint(G / 2, 0, 90), 7: joint(G / 2, 0, 180, 90),
};
export const isPlate = (t) => DEF[t].plate;

const basis = (o, n, t) => new Matrix4().makeBasis(o, n, t);
export function slotW(part, i) {
  const s = DEF[part.type].slots[i], f = (v) => v.clone().applyQuaternion(part.q);
  return { p: f(s.p).add(part.p), o: f(s.o), n: f(s.n), t: f(s.t) };
}
// 相手の口 w に、type の i 番の口をはめたときの位置と向き
export function mate(w, type, i, flip) {
  const s = DEF[type].slots[i], o = w.o.clone().negate(), n = flip ? w.n.clone().negate() : w.n.clone(), t = n.clone().cross(o);
  const q = new Quaternion().setFromRotationMatrix(basis(o, n, t).multiply(basis(s.o, s.n, s.t).transpose()));
  return { p: w.p.clone().sub(s.p.clone().applyQuaternion(q)), q };
}
// 同じことを、辺を軸に b（ラジアン）だけ曲げて行う。回す軸はいつも板の辺
export const BEND = 0.27;
const TOUCH = 0.15;   // これより深い食い込みを「重なり」とする
function seatPose(w, type, i, f, b = 0) {
  const m = mate(w, type, i, f); if (!b) return m;
  const plateSide = DEF[type].plate, ax = plateSide ? DEF[type].slots[i].t.clone().applyQuaternion(m.q) : w.t, dq = new Quaternion().setFromAxisAngle(ax, plateSide ? b : -b);
  return { p: m.p.sub(w.p).applyQuaternion(dq).add(w.p), q: dq.multiply(m.q) };
}
export const bendPose = seatPose;
// ---------- 重なり ----------
// 部品を角柱（板は角を落とした多角形、つなぎ部品は軸の芯）とみなし、食い込みの深さを求める（分離軸）
const solids = {};
function solid(type) {
  if (solids[type]) return solids[type];
  const d = DEF[type]; let ring, h, r;
  if (d.plate) { const e = S / 2 - (d.slots.length === 3 ? 1.1 : 0.9); ring = d.slots.flatMap((s) => [s.p.clone().addScaledVector(s.t, -e), s.p.clone().addScaledVector(s.t, e)]); h = 0.85; r = 8; }
  else { ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([x, y]) => new Vector3(x * 0.7, y * 0.7, 0)); h = 4; r = 4.2; }
  const edges = ring.map((v, i) => ring[(i + 1) % ring.length].clone().sub(v).normalize());
  return (solids[type] = { pts: ring.flatMap((v) => [v.clone().setZ(h), v.clone().setZ(-h)]), edges: [...edges.filter((e, i) => !edges.slice(0, i).some((u) => Math.abs(u.dot(e)) > 0.999)), Z.clone()], faces: [...edges.map((e) => e.clone().cross(Z)), Z.clone()], r });
}
export function depth(a, b) {
  const A = solid(a.type), C = solid(b.type); if (a.p.distanceTo(b.p) > A.r + C.r) return 0;
  const go = (l, x) => l.map((v) => v.clone().applyQuaternion(x.q)), pa = go(A.pts, a), pb = go(C.pts, b), ea = go(A.edges, a), eb = go(C.edges, b), gap = b.p.clone().sub(a.p);
  const axes = [...go(A.faces, a), ...go(C.faces, b)]; for (const u of ea) for (const v of eb) { const c = u.clone().cross(v); if (c.lengthSq() > 1e-4) axes.push(c.normalize()); }
  let min = Infinity;
  for (const n of axes) {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const v of pa) { const k = v.dot(n); if (k < a0) a0 = k; if (k > a1) a1 = k; }
    const g = gap.dot(n); for (const v of pb) { const k = v.dot(n) + g; if (k < b0) b0 = k; if (k > b1) b1 = k; }
    const o = Math.min(a1 - b0, b1 - a0); if (o <= 0) return 0; if (o < min) min = o;
  }
  return min;
}

export class Model {
  constructor() { this.parts = new Map(); this.next = 1; }
  get(id) { return this.parts.get(id); }
  add(type, color, p, q) {
    const x = { id: this.next++, type, color, p: p.clone(), q: q.clone(), links: DEF[type].slots.map(() => null) };
    this.parts.set(x.id, x); return x;
  }
  link(a, i, b, j, f, b0 = 0) { a.links[i] = { id: b.id, slot: j, f, b: b0 }; b.links[j] = { id: a.id, slot: i, f, b: b0 }; }   // b0 = 輪に入る前から曲げておく角度
  unlink(a, i) { const l = a.links[i]; if (!l) return; this.get(l.id).links[l.slot] = null; a.links[i] = null; }
  remove(id) { const x = this.get(id), near = x.links.filter(Boolean).map((l) => l.id); this.isolate(id); this.parts.delete(id); return near; }
  isolate(id) { const x = this.get(id); x.links.forEach((_, i) => this.unlink(x, i)); }
  lump(id) {   // つながっている部品ぜんぶ
    const seen = new Set([id]);
    for (const k of seen) for (const l of this.get(k).links) if (l) seen.add(l.id);
    return seen;
  }
  // ---------- 保存 ----------
  dump() {
    const r = (v) => Math.round(v * 1e4) / 1e4;
    return [...this.parts.values()].map((x) => [x.id, x.type, x.color, x.p.toArray().map(r), x.q.toArray().map((v) => Math.round(v * 1e6) / 1e6), x.links.map((l) => (l ? (l.b ? [l.id, l.slot, l.f ? 1 : 0, Math.round(l.b * 1e4) / 1e4] : [l.id, l.slot, l.f ? 1 : 0]) : 0))]);
  }
  static load(data) {   // こわれたファイルは例外にする
    const m = new Model(), num = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
    if (!Array.isArray(data)) throw new Error('形式がちがいます');
    for (const [id, type, color, p, q, links] of data) {
      if (!Number.isInteger(id) || id < 1 || m.parts.has(id) || !Object.hasOwn(DEF, type) || typeof color !== 'string' || !num(p, 3) || !num(q, 4) || !Array.isArray(links)) throw new Error('形式がちがいます');
      m.parts.set(id, { id, type, color, p: new Vector3(...p), q: new Quaternion(...q).normalize(), links: DEF[type].slots.map((_, i) => (links[i] ? { id: links[i][0], slot: links[i][1], f: !!links[i][2], b: Math.abs(links[i][3]) <= 3.01 * BEND ? links[i][3] : 0 } : null)) });
      m.next = Math.max(m.next, id + 1);
    }
    for (const x of m.parts.values()) x.links.forEach((l, i) => {
      if (!l) return; const b = m.get(l.id)?.links[l.slot];
      if (!b || b.id !== x.id || b.slot !== i || isPlate(x.type) === isPlate(m.get(l.id).type)) throw new Error('つながりがこわれています');
    });
    return m;
  }
  // ---------- 口のずれ ----------
  gap(a, i) {   // つながった 2 つの口のずれ { 位置, 角度(度) }
    const l = a.links[i], u = slotW(a, i), v = slotW(this.get(l.id), l.slot), k = l.f ? -1 : 1;
    const ang = (c) => (Math.acos(Math.min(1, Math.max(-1, c))) * 180) / Math.PI;
    return { d: u.p.distanceTo(v.p), a: Math.max(ang(-u.o.dot(v.o)), ang(u.n.dot(v.n) * k)) };
  }
  strain(ids) { let d = 0, a = 0; for (const id of ids) { const x = this.get(id); x.links.forEach((l, i) => { if (l && l.id > id) { const g = this.gap(x, i); d = Math.max(d, g.d); if (!l.b) a = Math.max(a, g.a); } }); } return { d, a }; }
  // ---------- しなり ----------
  // 輪になった所は、ぴったりの角度では閉じないことが多い。ずれを全部の口に少しずつ分ける
  relax(ids) {
    const st = this.strain(ids); if (st.d < 1e-3 && st.a < 0.05) return st;   // わざと開いてある所（b）は、ずれに数えない
    const deg = new Map(), out = [], gone = new Set();
    for (const id of ids) deg.set(id, this.get(id).links.filter(Boolean).length);
    const q = [...ids].filter((id) => deg.get(id) <= 1);
    for (const id of q) {   // 輪に入っていない部品は先に外し、最後にはめ直す
      if (gone.has(id)) continue; gone.add(id);
      const i = this.get(id).links.findIndex((l) => l && !gone.has(l.id));
      out.push([id, i]);
      if (i >= 0) { const m = this.get(id).links[i].id; deg.set(m, deg.get(m) - 1); if (deg.get(m) <= 1) q.push(m); }
    }
    const core = [...ids].filter((id) => !gone.has(id)).map((id) => {
      const x = this.get(id), pts = [];
      x.links.forEach((l, i) => {
        if (!l || gone.has(l.id)) return;
        const a = DEF[x.type].slots[i], y = this.get(l.id), b = DEF[y.type].slots[l.slot], kt = l.f ? 1 : -1;
        for (const s of [1, -1]) {
          pts.push([a.p.clone().addScaledVector(a.t, H * s), y, b.p.clone().addScaledVector(b.t, H * s * kt)]);
          pts.push([a.p.clone().addScaledVector(a.n, W * s), y, b.p.clone().addScaledVector(b.n, -W * s * kt)]);
        }
      });
      const c = new Vector3(); for (const p of pts) c.add(p[0]); c.multiplyScalar(1 / pts.length); for (const p of pts) p[0].sub(c);
      return { x, pts, c };
    });
    const end = performance.now() + 150, v = new Vector3(), ct = new Vector3(), om = new Vector3(), r = new Vector3(), dq = new Quaternion(), old = new Vector3();
    for (let it = 0; core.length && it < 1500; it++) {
      let move = 0;
      for (const { x, pts, c } of core) {
        const tg = pts.map(([, y, l]) => l.clone().applyQuaternion(y.q).add(y.p));
        ct.set(0, 0, 0); for (const t of tg) ct.add(t); ct.multiplyScalar(1 / tg.length);
        for (let k = 0; k < 3; k++) {   // いちばん合う回転を少しずつ求める
          om.set(0, 0, 0); let w = 1e-9;
          pts.forEach(([l], i) => { r.copy(l).applyQuaternion(x.q); v.copy(tg[i]).sub(ct); w += r.dot(v); om.add(r.cross(v)); });
          om.multiplyScalar(1 / Math.abs(w)); const a = Math.min(om.length(), 0.6); if (a < 1e-7) break;
          x.q.premultiply(dq.setFromAxisAngle(om.normalize(), a)).normalize(); move = Math.max(move, a * 5);
        }
        old.copy(x.p); x.p.copy(ct).sub(v.copy(c).applyQuaternion(x.q)); move = Math.max(move, old.distanceTo(x.p));
      }
      if (move < 2e-4 || ((it & 15) === 15 && performance.now() > end)) break;
    }
    for (const { x } of core) for (const l of x.links) if (l && !gone.has(l.id)) l.b = 0;
    for (const [id, i] of out.reverse()) {
      if (i < 0) continue; const x = this.get(id), l = x.links[i];
      Object.assign(x, seatPose(slotW(this.get(l.id), l.slot), x.type, i, l.f, l.b));
    }
    return this.strain(ids);
  }
  freeSlots(ids, want) { const r = []; for (const id of ids) { const x = this.get(id); if (want !== undefined && isPlate(x.type) !== want) continue; x.links.forEach((l, i) => { if (!l) r.push({ x, i, w: slotW(x, i) }); }); } return r; }
  // 近くで向き合っている口をつなぐ。少しのずれは全体をしならせて閉じる（無理なら戻す）
  // 途中で一瞬重なっても、全部閉じれば消えることがある。まず最後まで閉じてみて、重なりが残ったら戻し、重ならない所だけを閉じる
  weld(ids, ms = 400, made = null) {
    const list = [...this.parts.values()].map((x) => [x, x.p.clone(), x.q.clone(), x.links.map((l) => l && { ...l })]), was = this.overlaps(); if (made) for (const k of [...was]) if (k.split('-').some((v) => made.has(+v))) was.delete(k);
    const n = this.weldBy(ids, ms, made, false); if (!n) return 0;
    const touched = new Set([...ids].flatMap((id) => [...this.lump(id)])); this.part(touched, was);
    if (![...this.overlaps(touched)].some((k) => !was.has(k))) return n;
    for (const [x, p, q, l] of list) { x.p.copy(p); x.q.copy(q); x.links = l; }
    return this.weldBy(ids, ms, made, true);
  }
  weldBy(ids, ms, made, strict) {
    const failed = new Set(), end = performance.now() + ms, late = () => tries > 24 || performance.now() > end; let n = 0, tries = 0;
    for (;;) {
      const mine = this.freeSlots([...ids].filter((id) => this.get(id))), all = this.freeSlots(this.parts.keys()), cand = [], wide = [];
      const home = new Map(); const lumpOf = (id) => { if (!home.has(id)) { const l = this.lump(id); for (const k of l) home.set(k, l); } return home.get(id); };
      for (const a of mine) for (const b of all) {
        if (isPlate(a.x.type) === isPlate(b.x.type) || a.w.p.distanceToSquared(b.w.p) > WIDE * WIDE) continue;
        const key = `${a.x.id}.${a.i}-${b.x.id}.${b.i}`; if (failed.has(key) || a.x.links.some((l) => l?.id === b.x.id)) continue;
        const d = near(a.w, b.w), same = lumpOf(a.x.id) === lumpOf(b.x.id);
        if (d <= 0.3) cand.push({ a, b, d, key }); else if (same && (d < Infinity || reach(a.w, b.w))) wide.push({ a, b, d: a.w.p.distanceTo(b.w.p), key, max: d < Infinity ? 17 : 10.5 });
      }
      cand.sort((x, y) => x.d - y.d); wide.sort((x, y) => x.d - y.d);
      const keep = new Map(), save = (c) => { for (const id of [...lumpOf(c.a.x.id), ...lumpOf(c.b.x.id)]) if (!keep.has(id)) { const x = this.get(id); keep.set(id, [x, x.p.clone(), x.q.clone(), x.links.map((l) => l?.b)]); } };
      const back = () => { for (const [x, p, q, bs] of keep.values()) { x.p.copy(p); x.q.copy(q); x.links.forEach((l, i) => { if (l) l.b = bs[i]; }); } };
      const attempt = (c, max) => {   // つないで全体をしならせてみる。だめなら元に戻して null
        save(c); const was = this.overlaps(new Set([...lumpOf(c.a.x.id), ...lumpOf(c.b.x.id)])); if (made) for (const k of [...was]) if (k.split('-').some((v) => made.has(+v))) was.delete(k); this.link(c.a.x, c.a.i, c.b.x, c.b.i, c.a.w.n.dot(c.b.w.n) < 0);
        const ids2 = this.lump(c.a.x.id), st = this.relax(ids2); tries++;
        if (st.d <= 1.6 && st.a <= max && (c.d <= 0.3 || !strict || this.part(ids2, was))) return st.a;
        this.unlink(c.a.x, c.a.i); back(); failed.add(c.key); return null;
      };
      if (cand.length) { if (attempt(cand[0], 17) !== null) n++; continue; }
      // 少し遠い口は、ためしに閉じてみて、いちばん無理のないものを選ぶ
      let best = null;
      for (const c of wide) {
        if (late()) break; const a = attempt(c, c.max); if (a === null) continue;
        this.unlink(c.a.x, c.a.i); back(); if (!best || a < best.a - 0.05) best = { c, a };
      }
      if (!best) return n;
      if (attempt(best.c, best.c.max) !== null) n++; else return n;
    }
  }
  // 重なっている部品の組。以前の作品にもとからある重なりと区別できるよう、組の名前で返す
  overlaps(ids = this.parts.keys()) {
    const out = new Set(), mine = [...ids].map((id) => this.get(id)).filter(Boolean);
    for (const a of mine) for (const b of this.parts.values()) {
      if (a === b || a.links.some((l) => l?.id === b.id)) continue;
      if (depth(a, b) > TOUCH) out.add([Math.min(a.id, b.id), Math.max(a.id, b.id)].join('-'));
    }
    return out;
  }
  // 全体が動いたせいで、まだ閉じていない板が重なったら、その板を開いてよける。よけきれなければ false
  part(ids, before, ms = 60) {
    const end = performance.now() + ms;
    const look = (only) => {   // 重なりの深さの合計と、いちばん深い組
      let sum = 0, top = 0, pair = null; const L = [...ids].map((id) => this.get(id));
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const a = L[i], b = L[j]; if (only && only.has(a.id) === only.has(b.id)) continue;
        if (a.links.some((l) => l?.id === b.id) || before.has([Math.min(a.id, b.id), Math.max(a.id, b.id)].join('-'))) continue;
        const d = depth(a, b); if (d > TOUCH) { sum += d; if (d > top) { top = d; pair = [a.id, b.id]; } }
      }
      return { sum, pair };
    };
    for (let turn = 0; turn < 10; turn++) {
      const now = look(); if (!now.pair) return true; if (performance.now() > end) return false;
      let best = null;
      for (const id of now.pair) for (const h of this.hinges(id)) {
        const base = this.limb(h), saved = [...base].map((k) => { const y = this.get(k); return [y, y.p.clone(), y.q.clone()]; }), was = look(base).sum;
        const { x, i } = h, l = x.links[i], from = this.get(l.id), old = { p: x.p.clone(), q: x.q.clone() };
        for (const k of [0, 0.33, -0.33, 0.66, -0.66, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5, 3, -3]) {
          if (performance.now() > end) break;
          const to = seatPose(slotW(from, l.slot), x.type, i, l.f, k * BEND), dq = to.q.clone().multiply(old.q.clone().invert());
          for (const [y, p, q] of saved) { y.p.copy(p).sub(old.p).applyQuaternion(dq).add(to.p); y.q.copy(dq).multiply(q); }
          const gain = was - look(base).sum - Math.abs(k) * 1e-3; if (gain > (best ? best.gain : 0.02)) best = { gain, h, b: k * BEND };
        }
        for (const [y, p, q] of saved) { y.p.copy(p); y.q.copy(q); }
      }
      if (!best) return false;
      const { x, i } = best.h, l = x.links[i], base = this.limb(best.h), old = { p: x.p.clone(), q: x.q.clone() }, to = seatPose(slotW(this.get(l.id), l.slot), x.type, i, l.f, best.b), dq = to.q.clone().multiply(old.q.clone().invert());
      for (const k of base) { const y = this.get(k); y.p.sub(old.p).applyQuaternion(dq).add(to.p); y.q.premultiply(dq).normalize(); }
      l.b = this.get(l.id).links[l.slot].b = best.b;
    }
    return !look().pair;
  }
  // 部品 id を動かせるつなぎ目（切ると 2 つに分かれる所。輪の中のつなぎ目は動かせない）を、近い順に 4 つまで
  hinges(id) {
    const half = this.lump(id).size / 2;
    const out = [], seen = new Set([id]), q = [id];
    for (const k of q) { const x = this.get(k); x.links.forEach((l, i) => {
      if (!l || seen.has(l.id) || out.length >= 4) return; seen.add(l.id); q.push(l.id);
      const h = { x, i }, L = this.limb(h); if (!L.has(l.id) && L.size <= half) out.push(h);
    }); }
    return out;
  }
  limb({ x, i }) { const s = new Set([x.id]); for (const k of s) this.get(k).links.forEach((l, j) => { if (l && !(k === x.id && j === i)) s.add(l.id); }); return s; }
  // 部品を外す（alone なら、外して残す）。残りは元の角度に戻るが、重なるなら今の角度のまま止める
  take(id, alone = false) {
    const was = this.overlaps(), near = this.get(id).links.filter(Boolean).map((l) => l.id); if (alone) this.isolate(id); else this.remove(id);
    const ids = new Set(near.flatMap((k) => [...this.lump(k)])), keep = [...ids].map((k) => { const x = this.get(k); return [x, x.p.clone(), x.q.clone()]; });
    this.settle(near); this.part(ids, was);
    if (![...this.overlaps(ids)].some((k) => !was.has(k))) return;
    for (const [x, p, q] of keep) { x.p.copy(p); x.q.copy(q); }
    for (const [x] of keep) if (isPlate(x.type)) x.links.forEach((l, i) => {
      if (!l) return; const j = this.get(l.id), w = slotW(j, l.slot), o = mate(w, x.type, i, l.f), s = DEF[x.type].slots[i], ax = s.t.clone().applyQuaternion(o.q), u = s.o.clone().applyQuaternion(o.q), v = s.o.clone().applyQuaternion(x.q);
      l.b = j.links[l.slot].b = Math.max(-3 * BEND, Math.min(3 * BEND, Math.atan2(u.clone().cross(v).dot(ax), u.dot(v))));
    });
  }
  // かたまり ids を、口 a が口 b にはまる位置へ動かした形。ぶつかるときは少し曲げてよける。だめなら null
  dock(ids, a, b, f) {
    const c = a.x.p.clone(), inv = a.x.q.clone().invert();
    for (const soft of [false, true]) for (const k of [0, 0.33, -0.33, 0.66, -0.66, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5, 3, -3]) {
      const to = seatPose(b.w, a.x.type, a.i, f, k * BEND), dq = to.q.clone().multiply(inv);
      const moved = [...ids].map((id) => { const y = this.get(id); return { type: y.type, y, p: y.p.clone().sub(c).applyQuaternion(dq).add(to.p), q: dq.clone().multiply(y.q) }; });
      if (!this.hits(moved, ids, soft)) return { moved, b: k * BEND };
    }
    return null;
  }
  settle(ids) { const done = new Set(); for (const id of ids) if (this.get(id) && !done.has(id)) { const l = this.lump(id); for (const k of l) done.add(k); this.relax(l); } }
  // soft = 板とつなぎ部品の当たりは見のがす（あとで動いて消えることがあるので、つないだ結果で判定する）
  hits(list, skip = new Set(), soft = false) {   // 置こうとしている部品が、もうある部品と重なるか
    for (const a of list) for (const b of this.parts.values()) {
      if (skip.has(b.id) || (soft && !(isPlate(a.type) && isPlate(b.type)))) continue;
      const d = a.p.distanceTo(b.p);
      if (d < 1.2 || depth(a, b) > TOUCH) return true;
    }
    return false;
  }
  // ---------- 口への付け方 ----------
  // 板の口に板を付けるときは、間に jointType を入れて 2 つまとめて付ける
  options(id, slot, type, jointType) {
    const x = this.get(id), w = slotW(x, slot), list = [], seen = new Set();
    const push = (parts) => {
      const key = parts.flatMap((p) => DEF[p.type].slots.map((_, i) => slotW(p, i).p.toArray().map((v) => Math.round(v * 20)).join())).sort().join('|');
      if (seen.has(key)) return; seen.add(key);
      let score = 0;   // ほかの口とちょうど向き合う付け方を先にすすめる
      const free = this.near(w.p, S * 3).filter((f) => !(f.x.id === id && f.i === slot));
      parts.forEach((p, k) => DEF[p.type].slots.forEach((_, i) => {
        if (i === p.by || parts.some((r) => r.on === k && r.at === i)) return;
        const u = slotW(p, i); let m = 0;
        for (const f of free) if (isPlate(f.x.type) !== isPlate(p.type)) m = Math.max(m, 1 - near(u, f.w) / LOOSE);
        score += m;
      }));
      list.push({ parts, bad: this.hits(parts) && !this.dodge(w, parts) && !this.dodge(w, parts, true) && this.jammed(parts), score });
    };
    const both = isPlate(type) && isPlate(x.type), first = both ? jointType : type;
    if (isPlate(first) === isPlate(x.type)) return list;
    for (const f of isPlate(first) ? [false] : [false, true]) DEF[first].slots.forEach((_, i) => {
      if (isPlate(first) && i) return;
      const a = { type: first, by: i, f, ...mate(w, first, i, f) };
      if (!both) return push([a]);
      DEF[first].slots.forEach((_, j) => { if (j !== i) push([a, { type, by: 0, f: false, on: 0, at: j, ...mate(slotW(a, j), type, 0, false) }]); });
    });
    // 形の内側へ曲げる付け方を先にする（平らなときは差がないので、もとの順のまま）
    const c = new Vector3(), ids = [...this.lump(id)].filter((k) => isPlate(this.get(k).type)); for (const k of ids) c.add(this.get(k).p); c.multiplyScalar(1 / Math.max(1, ids.length));
    const out = (o) => { const p = o.parts[o.parts.length - 1], d = DEF[p.type]; return Math.round((d.plate ? p.p : d.slots.reduce((v, _, i) => (i === p.by ? v : v.add(slotW(p, i).p)), new Vector3()).multiplyScalar(1 / (d.slots.length - 1))).distanceTo(c) * 10) / 10; };
    return ids.length > 1 ? list.map((o) => [out(o), o]).sort((u, v) => u[0] - v[0]).map((r) => r[1]) : list;
  }
  // ほかの板とぶつかるときは、つなぎ目を少し曲げてよける（屋根のように、あとで閉じると角度が合う所）
  // 同じ所にもう板があるなら、よけようがない。それ以外は、まわりの板が開けば置けるかもしれないので closing() で決める
  jammed(parts) { return parts.some((a) => [...this.parts.values()].some((b) => isPlate(a.type) === isPlate(b.type) && a.p.distanceTo(b.p) < (isPlate(a.type) ? 2 : 1))); }
  dodge(w, parts, soft) {
    if (!isPlate(parts[parts.length - 1].type)) return false;
    const two = parts.length === 2;
    for (const k of two ? [0.33, 0.66, 1] : [0.33, 0.66, 1, 1.5, 2, 2.5, 3]) for (const u of [1, -1]) for (const v of two ? [1, -1] : [0]) {
      const t = parts.map((p) => ({ ...p })); Object.assign(t[0], seatPose(w, t[0].type, t[0].by, t[0].f, k * u * BEND), { b: k * u * BEND });
      if (two) Object.assign(t[1], seatPose(slotW(t[0], t[1].at), t[1].type, t[1].by, t[1].f, k * v * BEND), { b: k * v * BEND });
      if (!this.hits(t, undefined, soft)) { t.forEach((p, i) => Object.assign(parts[i], p)); return true; }
    }
    return false;
  }
  near(p, r) { return this.freeSlots([...this.parts.values()].filter((x) => x.p.distanceTo(p) < r).map((x) => x.id)); }
  // 付け方を決める前に必ず通す: 重なりが残る付け方に bad を付ける。
  // どの付け方なら、ほかの口まで閉じるか。写しの上でためして、いちばん多くつながるものを返す（なければ -1）
  closing(id, slot, opts) {
    const data = this.dump(), was = this.overlaps(); let best = -1, top = 0;
    opts.forEach((o, i) => {
      if (o.bad) return; const m = Model.load(data), made = m.place(id, slot, o, 'red', 90); if ([...m.overlaps()].some((k) => !was.has(k))) { o.bad = true; return; }   // 閉じたあとで重なる付け方も NG
      const used = made.reduce((n, x) => n + x.links.filter(Boolean).length, 0) - (made.length === 2 ? 3 : 1);
      if (used <= 0) return; const v = used - m.strain(m.lump(id)).a / 100; if (v > top) { top = v; best = i; }
    });
    return best;
  }
  place(id, slot, opt, color, ms) {
    const made = [], was = this.overlaps();
    for (const o of opt.parts) { const x = this.add(o.type, color, o.p, o.q); made.push(x); if (o.on === undefined) this.link(this.get(id), slot, x, o.by, o.f, o.b); else this.link(made[o.on], o.at, x, o.by, o.f, o.b); }
    const n = new Set(made.map((x) => x.id)); this.weld(n, ms, n);
    this.part(this.lump(id), was);   // 閉じなかったつなぎ部品も、まわりに当たるなら少し開く
    return made;
  }
  // ---------- つなぎ部品の取りかえ・折り返し ----------
  // つながっている板のうち、いちばん大きいかたまりを動かさずに、つなぎ部品を付け直す。
  // 同じ番号なら次の向きへ（5・6番は反対側、7番は 90° ずつ回る）。無理な向きは飛ばす
  seats(id, type) {
    const x = this.get(id), L = x.links.filter(Boolean), arms = DEF[type].slots.map((_, i) => i), list = [], seen = new Set();
    if (isPlate(x.type) || isPlate(type) || !L.length || L.length > arms.length) return { list, now: -1 };
    const size = (l) => { const m = new Set([id, l.id]); for (const k of m) if (k !== id) for (const n of this.get(k).links) if (n) m.add(n.id); return m.size; };
    L.sort((u, v) => size(v) - size(u) || u.id - v.id);
    const A = this.get(L[0].id), w = slotW(A, L[0].slot), base = w.o.clone().negate();
    const ang = (o) => Math.round(((Math.atan2(w.t.dot(base.clone().cross(o)), base.dot(o)) * 180) / Math.PI + 360) % 360) % 360;   // 動かさない板の向きを 0° とした角度
    const old = x.links.map((l, i) => ({ l, a: ang(slotW(x, i).o) })), keyOf = (to, rest) => [...to, '/', ...rest.sort((u, v) => u - v)].join();
    const now = keyOf(L.slice(1).map((l) => old.find((r) => r.l === l).a), old.filter((r) => !r.l).map((r) => r.a));
    const orders = (n, from) => (n ? from.flatMap((v) => orders(n - 1, from.filter((u) => u !== v)).map((r) => [v, ...r])) : [[]]);
    for (const i of arms) for (const f of [false, true]) {
      const pose = { type, ...mate(w, type, i, f) }, a = arms.map((k) => ang(slotW(pose, k).o));
      for (const to of orders(L.length - 1, arms.filter((k) => k !== i))) {
        const key = keyOf(to.map((k) => a[k]), arms.filter((k) => k !== i && !to.includes(k)).map((k) => a[k])); if (seen.has(key)) continue; seen.add(key);
        const others = to.map((k) => a[k]);
        list.push({ key, i, f, to, others, miss: [90, 180, 270].find((d) => !a.includes(d)) });
      }
    }
    const was = L.slice(1).map((l) => old.find((r) => r.l === l).a), far = (c) => c.others.reduce((n, v, k) => { const d = Math.abs(v - was[k]); return n + Math.min(d, 360 - d); }, 0);
    if (type === x.type) list.sort((u, v) => (u.others[0] || 0) - (v.others[0] || 0) || (u.miss || 0) - (v.miss || 0) || (u.others[1] || 0) - (v.others[1] || 0)); else list.sort((u, v) => far(u) - far(v));
    return { list, L, now: type === x.type ? list.findIndex((c) => c.key === now) : -1 };
  }
  swap(id, type) {
    const { list, L, now } = this.seats(id, type), same = this.get(id).type === type, keep = this.dump(), was = this.overlaps();
    for (let n = 1; n <= list.length - (same ? 1 : 0); n++) {
      if (this.seat(id, type, L, list[(now + n) % list.length]) && ![...this.overlaps()].some((k) => !was.has(k))) return true;
      this.restore(keep);
    }
    return false;
  }
  seat(id, type, L, { i, f, to }) {
    const x = this.get(id), A = this.get(L[0].id), w = slotW(A, L[0].slot);
    this.isolate(id); x.type = type; x.links = DEF[type].slots.map(() => null);
    Object.assign(x, mate(w, type, i, f)); this.link(A, L[0].slot, x, i, f);
    const fixed = this.lump(id), moved = [], done = new Set(fixed);
    const plan = L.slice(1).map((l, k) => {   // 辺の向きは変えずに、辺を軸に回すだけにする
      const B = this.get(l.id), u = slotW(x, to[k]), t = slotW(B, l.slot).t;
      return { B, l, arm: to[k], u, g: u.t.dot(t) > 0 };
    });
    for (const { B, l, u, g } of plan) {
      if (done.has(B.id)) continue;
      const lump = this.lump(B.id), t = mate(u, B.type, l.slot, g), dq = t.q.clone().multiply(B.q.clone().invert()), c = B.p.clone();
      for (const k of lump) { const y = this.get(k); y.p.sub(c).applyQuaternion(dq).add(t.p); y.q.premultiply(dq).normalize(); done.add(k); }
      moved.push(lump);
    }
    for (const lump of moved) if (this.hits([...lump].map((k) => this.get(k)), lump)) return false;
    for (const { B, l, arm, g } of plan) this.link(x, arm, B, l.slot, g);
    const st = this.relax(this.lump(id)); if (st.d > 1.6 || st.a > 17) return false;
    this.weld(this.lump(id)); return true;
  }
  restore(data) { const m = Model.load(data); this.parts = m.parts; this.next = Math.max(this.next, m.next); }
}
const LOOSE = 5.5;   // これより離れた口は引き寄せない
const WIDE = 12;
const reach = (u, v) => u.o.dot(v.o) < 0.35 && Math.abs(u.t.dot(v.t)) > 0.5;
function near(u, v) {   // 2 つの口がどれだけ近いか（向き合っていなければ無限大）
  const d = u.p.distanceTo(v.p);
  return d <= LOOSE && u.o.dot(v.o) < -0.7 && Math.abs(u.t.dot(v.t)) > 0.87 ? d : Infinity;
}
