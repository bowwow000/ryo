// ============================================================
// STEP（AP214）の書き出し: 押し出し + 穴 + 皿 を、円筒・円すいのままの正確な面で書く
//   prisms: [{ name, profile, t, frame }]   1 つの輪郭 = 1 つのソリッド
// ============================================================
import { cross, FRAME0, cskOf } from '#solid';
import { circleLoop, reverseLoop } from '#profile';

const N = (v) => (Math.abs(v) < 1e-9 ? 0 : v).toFixed(9).replace(/0+$/, '');   // 「1.」のように小数点は残す
// 日本語は \X2\（UTF-16）で
const S = (s) => "'" + String(s).replace(/[^\x20-\x7e]+/g, (m) => '\\X2\\' + [...Array(m.length).keys()].map((i) => m.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join('') + '\\X0\\').replace(/'/g, "''") + "'";

export function stepFile(prisms, title = 'LOCKSMITHCAD 3D') {
  const L = []; let id = 0;
  const E = (s) => { L.push(`#${++id}=${s};`); return '#' + id; };
  const list = (a) => '(' + a.join(',') + ')';
  const solids = [];

  for (const { name, profile, t, frame = FRAME0 } of prisms) {
    const fz = cross(frame.x, frame.y);
    const W = (x, y, z) => [0, 1, 2].map((i) => frame.o[i] + frame.x[i] * x + frame.y[i] * y + fz[i] * z);
    const V = (x, y, z) => [0, 1, 2].map((i) => frame.x[i] * x + frame.y[i] * y + fz[i] * z);
    const pt = (x, y, z) => E(`CARTESIAN_POINT('',${list(W(x, y, z).map(N))})`);
    const dir = (x, y, z) => { const l = Math.hypot(x, y, z); return E(`DIRECTION('',${list(V(x / l, y / l, z / l).map(N))})`); };
    const ax = (p, z, x) => E(`AXIS2_PLACEMENT_3D('',${pt(...p)},${dir(...z)},${dir(...x)})`);
    const vert = (x, y, z) => ({ p: [x, y, z], v: E(`VERTEX_POINT('',${pt(x, y, z)})`) });
    const lineEdge = (a, b) => {
      const d = [0, 1, 2].map((i) => b.p[i] - a.p[i]);
      const ln = E(`LINE('',${pt(...a.p)},${E(`VECTOR('',${dir(...d)},1.)`)})`);
      return E(`EDGE_CURVE('',${a.v},${b.v},${ln},.T.)`);
    };
    const arcEdge = (a, b, c, z, s) => {
      const r = Math.hypot(a.p[0] - c.x, a.p[1] - c.y);
      const ci = E(`CIRCLE('',${ax([c.x, c.y, z], [0, 0, s > 0 ? 1 : -1], [a.p[0] - c.x, a.p[1] - c.y, 0])},${N(r)})`);
      return E(`EDGE_CURVE('',${a.v},${b.v},${ci},.T.)`);
    };
    const oe = (e, f) => E(`ORIENTED_EDGE('',*,*,${e},${f ? '.T.' : '.F.'})`);
    const loopOf = (a) => E(`EDGE_LOOP('',${list(a)})`);
    const face = (bounds, surf, same) => E(`ADVANCED_FACE('',${list(bounds)},${surf},${same ? '.T.' : '.F.'})`);

    profile.forEach((rg, ri) => {
      const faces = [], bottoms = [], tops = [];
      const wall = (levels) => {   // levels: [{ z, segs }] を下から順に積む
        const rings = levels.map(({ z, segs }) => {
          const vs = segs.map((g) => vert(g.a.x, g.a.y, z));
          const es = segs.map((g, i) => { const b = vs[(i + 1) % vs.length]; return g.c ? arcEdge(vs[i], b, g.c, z, g.s) : lineEdge(vs[i], b); });
          return { z, segs, vs, es };
        });
        for (let k = 0; k + 1 < rings.length; k++) {
          const lo = rings[k], hi = rings[k + 1], up = lo.vs.map((v, i) => lineEdge(v, hi.vs[i])), n = up.length;
          lo.segs.forEach((g, i) => {
            const b = E(`FACE_OUTER_BOUND('',${loopOf([oe(lo.es[i], 1), oe(up[(i + 1) % n], 1), oe(hi.es[i], 0), oe(up[i], 0)])},.T.)`);
            if (!g.c) {
              const d = [g.b.x - g.a.x, g.b.y - g.a.y];
              faces.push(face([b], E(`PLANE('',${ax([g.a.x, g.a.y, lo.z], [d[1], -d[0], 0], [d[0], d[1], 0])})`), true)); return;
            }
            const dr = hi.segs[i].r - g.r, a = ax([g.c.x, g.c.y, lo.z], [0, 0, 1], [1, 0, 0]);
            const sf = Math.abs(dr) < 1e-9 ? E(`CYLINDRICAL_SURFACE('',${a},${N(g.r)})`) : E(`CONICAL_SURFACE('',${a},${N(g.r)},${N(Math.atan2(dr, hi.z - lo.z))})`);
            faces.push(face([b], sf, g.s > 0));
          });
        }
        const lo = rings[0], hi = rings[rings.length - 1];
        bottoms.push(loopOf(lo.es.map((e) => oe(e, 0)).reverse()));
        tops.push(loopOf(hi.es.map((e) => oe(e, 1))));
      };
      wall([{ z: 0, segs: rg.outer.segs }, { z: t, segs: rg.outer.segs }]);
      for (const h of rg.holes) {
        const c = h.loop.circle;
        if (!h.csk) { wall([{ z: 0, segs: h.loop.segs }, { z: t, segs: h.loop.segs }]); continue; }
        const k = cskOf(c.r * 2, h.csk, t), at = (r) => reverseLoop(circleLoop(c.x, c.y, r)).segs;
        const lv = [{ z: 0, segs: at(k.r) }];
        if (k.zc > 1e-6) lv.push({ z: k.zc, segs: at(k.r) });
        lv.push({ z: t, segs: at(h.csk / 2) });
        wall(lv);
      }
      const cap = (loops, z, nz) => {
        const b = loops.map((l, i) => E(`${i ? 'FACE_BOUND' : 'FACE_OUTER_BOUND'}('',${l},.T.)`));
        faces.push(face(b, E(`PLANE('',${ax([0, 0, z], [0, 0, nz], [1, 0, 0])})`), true));
      };
      cap(bottoms, 0, -1); cap(tops, t, 1);
      solids.push(E(`MANIFOLD_SOLID_BREP(${S(profile.length > 1 ? `${name}-${ri + 1}` : name)},${E(`CLOSED_SHELL('',${list(faces)})`)})`));
    });
  }
  const org = E(`AXIS2_PLACEMENT_3D('',${E("CARTESIAN_POINT('',(0.,0.,0.))")},${E("DIRECTION('',(0.,0.,1.))")},${E("DIRECTION('',(1.,0.,0.))")})`);
  const mm = E('(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.))'), rad = E('(NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.))'), sr = E('(NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT())');
  const unc = E(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-06),${mm},'distance_accuracy_value','')`);
  const ctx = E(`(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((${unc})) GLOBAL_UNIT_ASSIGNED_CONTEXT((${mm},${rad},${sr})) REPRESENTATION_CONTEXT('',''))`);
  const rep = E(`ADVANCED_BREP_SHAPE_REPRESENTATION(${S(title)},${list([org, ...solids])},${ctx})`);
  const app = E("APPLICATION_CONTEXT('automotive design')");
  E(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2000,${app})`);
  const pc = E(`PRODUCT_CONTEXT('',${app},'mechanical')`), pd = E(`PRODUCT(${S(title)},${S(title)},'',(${pc}))`);
  E(`PRODUCT_RELATED_PRODUCT_CATEGORY('part',$,(${pd}))`);
  const form = E(`PRODUCT_DEFINITION_FORMATION('','',${pd})`), dc = E(`PRODUCT_DEFINITION_CONTEXT('part definition',${app},'design')`);
  const def = E(`PRODUCT_DEFINITION('design','',${form},${dc})`), shp = E(`PRODUCT_DEFINITION_SHAPE('','',${def})`);
  E(`SHAPE_DEFINITION_REPRESENTATION(${shp},${rep})`);
  return ['ISO-10303-21;', 'HEADER;', "FILE_DESCRIPTION(('LOCKSMITHCAD 3D'),'2;1');",
    `FILE_NAME(${S(title + '.step')},'${new Date().toISOString().slice(0, 19)}',(''),(''),'LOCKSMITHCAD 3D','LOCKSMITHCAD 3D','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));", 'ENDSEC;', 'DATA;', ...L, 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
}
