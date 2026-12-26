'use strict';
// ============================================================
// 拘束ソルバー
//   変数 = 固定されていない点の x,y と 円の半径
//   各拘束を「0 になるべき式（残差）」に変換し、
//   最小ノルムの Levenberg–Marquardt 法で解く（動かす量が最小になる）
// ============================================================
const SOLVE_TOL = 1e-7;

function buildSystem(lock) {
  lock = lock || new Set();
  const idx = Object.create(null);
  const X = [];
  // まとまり（bk・row）の点は 1 つずつ動かさず、組ごとの「ずれ」（はじめは 0）を変数にする
  const bi = Object.create(null), stop = new Set(), vb = new Map();
  for (const id in doc.pts) { const p = doc.pts[id]; if (p.bk && (p.fixed || lock.has(id))) { stop.add('x' + p.bk); stop.add('y' + p.row); } }
  const bv = (k) => { if (stop.has(k)) return -1; if (!vb.has(k)) { vb.set(k, X.length); X.push(0); } return vb.get(k); };
  for (const id in doc.pts) {
    const p = doc.pts[id];
    if (p.bk && !p.anno) { bi[id] = [bv('x' + p.bk), bv('y' + p.row)]; continue; }
    if (p.fixed || p.anno || lock.has(id)) continue;   // anno = 文字の基準点（拘束の対象外）
    idx[id] = X.length; X.push(p.x, p.y);
  }
  for (const id in doc.ents) {
    const e = doc.ents[id];
    if (e.type !== 'circle' || lock.has(id + '.r') || doc.pts[e.c].grp) continue;   // グループの中の円は大きさも変えない
    idx[id + '.r'] = X.length; X.push(e.r);
  }
  const off = (i) => (i < 0 ? 0 : X[i]);
  const x = (id) => { const g = bi[id]; if (g) return doc.pts[id].x + off(g[0]); const i = idx[id]; return i === undefined ? doc.pts[id].x : X[i]; };
  const y = (id) => { const g = bi[id]; if (g) return doc.pts[id].y + off(g[1]); const i = idx[id]; return i === undefined ? doc.pts[id].y : X[i + 1]; };
  const P = (id) => ({ x: x(id), y: y(id) });
  const R = (eid) => {
    const e = doc.ents[eid];
    if (e.type === 'circle') { const i = idx[eid + '.r']; return i === undefined ? e.r : X[i]; }
    return Math.hypot(x(e.a) - x(e.c), y(e.a) - y(e.c));
  };
  const D = (eid) => { const e = doc.ents[eid]; return { x: x(e.b) - x(e.a), y: y(e.b) - y(e.a) }; };
  const L = (eid) => { const d = D(eid); return Math.hypot(d.x, d.y) || 1e-12; };
  // 点 p と直線 e の符号付き距離
  const lineDist = (pid, eid) => {
    const e = doc.ents[eid]; const a = P(e.a), d = D(eid), p = P(pid);
    return G.cross(d, G.sub(p, a)) / (Math.hypot(d.x, d.y) || 1e-12);
  };
  const lineDistPt = (p, eid) => {
    const e = doc.ents[eid]; const a = P(e.a), d = D(eid);
    return G.cross(d, G.sub(p, a)) / (Math.hypot(d.x, d.y) || 1e-12);
  };

  const depsOf = (ptIds, entIds) => {
    const s = new Set();
    const addP = (id) => { const g = bi[id]; if (g) { for (const i of g) if (i >= 0) s.add(i); return; } const i = idx[id]; if (i !== undefined) { s.add(i); s.add(i + 1); } };
    for (const id of ptIds) addP(id);
    for (const eid of entIds) {
      const e = doc.ents[eid];
      for (const pid of entPts(e)) addP(pid);
      if (e.type === 'circle') { const i = idx[eid + '.r']; if (i !== undefined) s.add(i); }
    }
    return [...s];
  };

  const eqs = [];      // 変数を含む式
  const consts = [];   // 変数を含まない式（満たされているか確認だけする）
  // 1 つの組（グループ・まとまり）の中だけの拘束は、形ごと動く間は変わらないので確かめるだけにする（inner = その数）
  let inner = 0; const inn = new Map();
  const isInner = (cid) => {
    if (inn.has(cid)) return inn.get(cid);
    const c = doc.cons[cid]; let v = false;
    if (c) { const es = conEnts(c).map((x) => doc.ents[x]), ps = [...conPts(c), ...es.flatMap(entPts)]; v = !!sameBlock(ps) && (!!doc.pts[ps[0]].grp || !es.some((e) => e.type === 'circle')); }
    inn.set(cid, v); return v;
  };
  const push = (cid, deps, f) => { const i = isInner(cid); if (i) inner++; (deps.length && !i ? eqs : consts).push({ cid, vars: deps, f }); };

  const rim = (c) => (c.g ? c.gk * R(c.g) : 0) - (c.f ? c.fk * R(c.f) : 0);   // 円のふちまでの寸法: 中心どうしの寸法との差
  for (const cid in doc.cons) {
    const c = doc.cons[cid];
    if (c.ref) continue;   // 参照寸法は形を決めない（測って表示するだけ）
    const deps = depsOf(conPts(c), conEnts(c));
    const E = c.e && doc.ents[c.e], F = c.f && doc.ents[c.f];
    switch (c.type) {
      case 'hor':
        if (c.e) push(cid, deps, () => y(E.a) - y(E.b)); else push(cid, deps, () => y(c.p) - y(c.q));
        break;
      case 'ver':
        if (c.e) push(cid, deps, () => x(E.a) - x(E.b)); else push(cid, deps, () => x(c.p) - x(c.q));
        break;
      case 'on':
        if (E.type === 'line') push(cid, deps, () => lineDist(c.p, c.e));
        else push(cid, deps, () => Math.hypot(x(c.p) - x(E.c), y(c.p) - y(E.c)) - R(c.e));
        break;
      case 'mid':
        push(cid, deps, () => x(c.p) - (x(E.a) + x(E.b)) / 2);
        push(cid, deps, () => y(c.p) - (y(E.a) + y(E.b)) / 2);
        break;
      case 'par':
        push(cid, deps, () => G.cross(D(c.e), D(c.f)) / Math.sqrt(L(c.e) * L(c.f)));
        break;
      case 'perp':
        push(cid, deps, () => G.dot(D(c.e), D(c.f)) / Math.sqrt(L(c.e) * L(c.f)));
        break;
      case 'coll':
        push(cid, deps, () => lineDist(F.a, c.e));
        push(cid, deps, () => lineDist(F.b, c.e));
        break;
      case 'equal':
        if (E.type === 'line') push(cid, deps, () => L(c.e) - L(c.f));
        else push(cid, deps, () => R(c.e) - R(c.f));
        break;
      case 'conc':
        push(cid, deps, () => x(E.c) - x(F.c));
        push(cid, deps, () => y(E.c) - y(F.c));
        break;
      case 'tan': {
        const s = c.s || 1;
        // 端点を共有しているときは「半径と線（または2つの半径）が一直線／直角」で表す
        // （距離の式はその点で極値になり、解析・収束が悪くなるため）
        const ends = (en) => (en.type === 'circle' ? [] : [en.a, en.b]);
        const shared = ends(E).find((p) => ends(F).includes(p));
        if (shared && (E.type === 'line' || F.type === 'line')) {
          const [ln, cr] = E.type === 'line' ? [c.e, F] : [c.f, E];
          push(cid, deps, () => { const d = D(ln); return G.dot(d, G.sub(P(shared), P(cr.c))) / (Math.hypot(d.x, d.y) || 1e-12); });
        } else if (shared) {
          push(cid, deps, () => {
            const u = G.sub(P(shared), P(E.c)), v = G.sub(P(shared), P(F.c));
            return G.cross(u, v) / Math.sqrt((Math.hypot(u.x, u.y) * Math.hypot(v.x, v.y)) || 1e-12);
          });
        } else if (E.type === 'line') push(cid, deps, () => s * lineDist(F.c, c.e) - R(c.f));
        else if (F.type === 'line') push(cid, deps, () => s * lineDist(E.c, c.f) - R(c.e));
        else if (c.mode === 'in') push(cid, deps, () => Math.hypot(x(E.c) - x(F.c), y(E.c) - y(F.c)) - Math.abs(R(c.e) - R(c.f)));
        else push(cid, deps, () => Math.hypot(x(E.c) - x(F.c), y(E.c) - y(F.c)) - (R(c.e) + R(c.f)));
        break;
      }
      case 'sym': {
        const G3 = doc.ents[c.g];
        push(cid, deps, () => lineDistPt({ x: (x(c.p) + x(c.q)) / 2, y: (y(c.p) + y(c.q)) / 2 }, c.g));
        // half: 円弧の端点など、残りの1式が円弧の条件で決まる場合は中点の条件だけ
        if (!c.half) push(cid, deps, () => { const d = D(c.g); return ((x(c.q) - x(c.p)) * d.x + (y(c.q) - y(c.p)) * d.y) / (Math.hypot(d.x, d.y) || 1e-12); });
        void G3;
        break;
      }
      // ---- 寸法 ----
      case 'dist':
        push(cid, deps, () => (c.s || 1) * (Math.hypot(x(c.p) - x(c.q), y(c.p) - y(c.q)) + rim(c)) - c.v);
        break;
      case 'hdist':
        push(cid, deps, () => (c.s || 1) * (x(c.q) - x(c.p) + rim(c)) - c.v);
        break;
      case 'vdist':
        push(cid, deps, () => (c.s || 1) * (y(c.q) - y(c.p) + rim(c)) - c.v);
        break;
      case 'pldist':
        push(cid, deps, () => (c.s || 1) * (lineDist(c.p, c.e) - rim(c)) - c.v);
        break;
      case 'rad':
        push(cid, deps, () => R(c.e) - c.v);
        break;
      case 'dia':
        push(cid, deps, () => 2 * R(c.e) - c.v);
        break;
      case 'ang':
        push(cid, deps, () => {
          const d1 = G.mul(D(c.e), c.f1 || 1), d2 = G.mul(D(c.f), c.f2 || 1);
          const a = Math.atan2(G.cross(d1, d2), G.dot(d1, d2));
          return G.wrapPi(a - (c.s || 1) * c.v * Math.PI / 180) * Math.sqrt(L(c.e) * L(c.f));
        });
        break;
    }
  }
  // 円弧: 始点と終点は中心から等距離
  for (const id in doc.ents) {
    const e = doc.ents[id];
    if (e.type !== 'arc' || (doc.pts[e.c].bk && sameBlock([e.c, e.a, e.b]))) continue;
    push('arc:' + id, depsOf([e.c, e.a, e.b], []), () => Math.hypot(x(e.b) - x(e.c), y(e.b) - y(e.c)) - Math.hypot(x(e.a) - x(e.c), y(e.a) - y(e.c)));
  }

  const writeBack = () => {
    for (const k in idx) {
      const i = idx[k];
      if (k.endsWith('.r')) doc.ents[k.slice(0, -2)].r = X[i];
      else { doc.pts[k].x = X[i]; doc.pts[k].y = X[i + 1]; }
    }
    for (const k in bi) { doc.pts[k].x += off(bi[k][0]); doc.pts[k].y += off(bi[k][1]); }
  };
  return { X, idx, bi, eqs, consts, inner, writeBack };
}

// 式を「変数を共有するグループ」に分ける
function components(eqs, nVars) {
  const parent = new Int32Array(nVars).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (const q of eqs) for (let k = 1; k < q.vars.length; k++) {
    const a = find(q.vars[0]), b = find(q.vars[k]); if (a !== b) parent[a] = b;
  }
  const groups = new Map();
  for (const q of eqs) {
    const r = find(q.vars[0]);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(q);
  }
  return [...groups.values()];
}

function jacobian(eqs, X) {
  return eqs.map((q) => q.vars.map((i) => {
    const old = X[i];
    const h = 1e-6 * Math.max(1, Math.abs(old));
    X[i] = old + h; const fp = q.f();
    X[i] = old - h; const fm = q.f();
    X[i] = old;
    return (fp - fm) / (2 * h);
  }));
}

function cholSolve(A, b, n) {
  const Lm = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i * n + j];
      for (let k = 0; k < j; k++) s -= Lm[i * n + k] * Lm[j * n + k];
      if (i === j) { if (s <= 0) return null; Lm[i * n + i] = Math.sqrt(s); }
      else Lm[i * n + j] = s / Lm[j * n + j];
    }
  }
  const yv = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= Lm[i * n + k] * yv[k]; yv[i] = s / Lm[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let s = yv[i]; for (let k = i + 1; k < n; k++) s -= Lm[k * n + i] * yv[k]; yv[i] = s / Lm[i * n + i]; }
  return yv;
}

// W: 変数ごとの動きやすさ（なければ全部 1）。小さい変数ほど、今の位置から動かさずに解く
function lmSolve(eqs, X, maxIt, W) {
  const m = eqs.length;
  const vars = [...new Set(eqs.flatMap((q) => q.vars))];
  const resid = () => { const r = new Float64Array(m); for (let i = 0; i < m; i++) r[i] = eqs[i].f(); return r; };
  const maxAbs = (r) => { let v = 0; for (const a of r) { if (!(Math.abs(a) <= v)) v = Math.abs(a); } return v; };
  const sumsq = (r) => { let v = 0; for (const a of r) v += a * a; return v; };
  let r = resid(), err = sumsq(r);
  if (maxAbs(r) < SOLVE_TOL) return true;
  if (!isFinite(err)) return false;
  let lam = 1e-6;
  for (let it = 0; it < maxIt; it++) {
    const J = jacobian(eqs, X);
    const A = new Float64Array(m * m);
    const byVar = new Map();
    for (let i = 0; i < m; i++) {
      const vs = eqs[i].vars, g = J[i];
      for (let k = 0; k < vs.length; k++) {
        if (!g[k]) continue;
        let l = byVar.get(vs[k]); if (!l) byVar.set(vs[k], l = []);
        l.push(i, g[k]);
      }
    }
    for (const [v, l] of byVar) {
      const w = W ? W[v] : 1;
      for (let a = 0; a < l.length; a += 2) for (let b = 0; b < l.length; b += 2) A[l[a] * m + l[b]] += w * l[a + 1] * l[b + 1];
    }
    let dmax = 0; for (let i = 0; i < m; i++) dmax = Math.max(dmax, A[i * m + i]);
    const saved = vars.map((i) => X[i]);
    let improved = false;
    for (let tries = 0; tries < 14; tries++) {
      const M = A.slice();
      for (let i = 0; i < m; i++) M[i * m + i] += lam * (A[i * m + i] + 1e-9) + 1e-12 * (dmax || 1);
      const yv = cholSolve(M, r, m);
      if (!yv) { lam *= 10; continue; }
      // dx = -J^T y
      for (let i = 0; i < m; i++) {
        const vs = eqs[i].vars, g = J[i];
        for (let k = 0; k < vs.length; k++) X[vs[k]] -= (W ? W[vs[k]] : 1) * g[k] * yv[i];
      }
      const r2 = resid(), e2 = sumsq(r2);
      if (e2 < err) { r = r2; err = e2; lam = Math.max(lam / 10, 1e-12); improved = true; break; }
      vars.forEach((i, k) => { X[i] = saved[k]; });
      lam *= 10;
    }
    if (maxAbs(r) < SOLVE_TOL) return true;
    if (!improved) return false;
  }
  return maxAbs(r) < SOLVE_TOL;
}

// スケッチ全体を解く。成功すれば doc に反映して true
function solveDoc(opts = {}) {
  const sys = buildSystem(opts.lock);
  for (const q of sys.consts) if (!(Math.abs(q.f()) < 1e-6)) return false;
  let ok = true, W = null;
  // hold: ドラッグでつかんでいる点。できるだけ今の位置（マウスの所）に残す
  if (opts.hold) { W = new Float64Array(sys.X.length).fill(1); for (const id of opts.hold) { for (const i of sys.bi[id] || []) if (i >= 0) W[i] = 1e-4; const i = sys.idx[id]; if (i !== undefined) W[i] = W[i + 1] = 1e-4; } }
  for (const grp of components(sys.eqs, sys.X.length)) {
    if (!lmSolve(grp, sys.X, opts.maxIt || 60, W)) { ok = false; break; }
  }
  if (ok) sys.writeBack();
  return ok;
}

// ============================================================
// 拘束状態の解析（自由度・冗長・どの点がまだ動けるか）
// ============================================================
function analyzeDoc() {
  const sys = buildSystem();
  const freeVars = new Set(); // まだ動ける変数のインデックス
  const used = new Set();
  let rankTotal = 0, redundant = 0;
  for (const grp of components(sys.eqs, sys.X.length)) {
    const vars = [...new Set(grp.flatMap((q) => q.vars))];
    vars.forEach((v) => used.add(v));
    const col = new Map(vars.map((v, i) => [v, i]));
    const m = grp.length, n = vars.length;
    const J = jacobian(grp, sys.X);
    const M = grp.map((q, i) => { const row = new Float64Array(n); q.vars.forEach((v, k) => { row[col.get(v)] = J[i][k]; }); return row; });
    // 行の大きさを揃える
    for (const row of M) { let s = 0; for (const a of row) s = Math.max(s, Math.abs(a)); if (s > 0) for (let k = 0; k < n; k++) row[k] /= s; }
    // Gauss–Jordan（簡約行階段形）
    const pivotRowOfCol = new Int32Array(n).fill(-1);
    let rank = 0;
    for (let cIdx = 0; cIdx < n && rank < m; cIdx++) {
      let best = rank, bv = Math.abs(M[rank][cIdx]);
      for (let r = rank + 1; r < m; r++) { const v = Math.abs(M[r][cIdx]); if (v > bv) { bv = v; best = r; } }
      if (bv < 1e-8) continue;
      [M[rank], M[best]] = [M[best], M[rank]];
      const pr = M[rank], pv = pr[cIdx];
      for (let k = 0; k < n; k++) pr[k] /= pv;
      for (let r = 0; r < m; r++) {
        if (r === rank) continue;
        const f = M[r][cIdx]; if (!f) continue;
        const row = M[r];
        for (let k = 0; k < n; k++) row[k] -= f * pr[k];
      }
      pivotRowOfCol[cIdx] = rank; rank++;
    }
    rankTotal += rank; redundant += m - rank;
    const freeCols = [];
    for (let cIdx = 0; cIdx < n; cIdx++) if (pivotRowOfCol[cIdx] < 0) freeCols.push(cIdx);
    for (let cIdx = 0; cIdx < n; cIdx++) {
      const pr = pivotRowOfCol[cIdx];
      if (pr < 0) { freeVars.add(vars[cIdx]); continue; }
      for (const fc of freeCols) if (Math.abs(M[pr][fc]) > 1e-6) { freeVars.add(vars[cIdx]); break; }
    }
  }
  for (let i = 0; i < sys.X.length; i++) if (!used.has(i)) freeVars.add(i);
  const freePts = new Set(), freeR = new Set();
  for (const k in sys.idx) {
    const i = sys.idx[k];
    if (k.endsWith('.r')) { if (freeVars.has(i)) freeR.add(k.slice(0, -2)); }
    else if (freeVars.has(i) || freeVars.has(i + 1)) freePts.add(k);
  }
  for (const k in sys.bi) if (sys.bi[k].some((i) => freeVars.has(i))) freePts.add(k);
  // inner は、解除すると効く拘束。余分としては数えるが（新しい寸法は参照寸法になる）、画面の「冗長」には出さない
  redundant += sys.inner;
  return { dof: sys.X.length - rankTotal, redundant, inner: sys.inner, freePts, freeR };
}
