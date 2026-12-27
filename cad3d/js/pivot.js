// 掴んだ所（設定で原点）を支点に回す（3D の画面と「合うか調べる」で共通）
//   OrbitControls は画面の中心（target）のまわりに回すので、回った分だけカメラと target を一緒に動かし、
//   支点が画面の同じ場所にとどまるようにする。移動・拡大のときは何もしない
//   hit(x, y) = 画面の点にある立体の表面 [x, y, z]（なければ null）、center() = 何もない所を掴んだときの支点（立体の中心。その場所を支点にすると、立体が画面の外へ飛び出しやすい）
import * as TH from '#three';

// 回転の支点の設定。3D と「合うか調べる」で共通に覚える
const KEY = 'locksmithcad3d.pivot';
export const PIVOTS = [['grab', '掴んだ所'], ['origin', '原点']];
export const pivotMode = () => { try { return localStorage.getItem(KEY) === 'origin' ? 'origin' : 'grab'; } catch { return 'grab'; } };
export const setPivotMode = (v) => { try { localStorage.setItem(KEY, v); } catch { /* */ } };

export function grabPivot({ cv, cam, ctl, hit, center }) {
  let P = null, at = null, tmr = 0; const Q = new TH.Quaternion(), dot = document.createElement('i'); dot.className = 'pivot'; dot.hidden = true; cv.after(dot);
  // カメラから見た P の位置
  const seen = () => P.clone().sub(cam.position).applyQuaternion(cam.quaternion.clone().invert());
  const set = (e) => {
    const r = cv.getBoundingClientRect(), h = pivotMode() === 'origin' ? [0, 0, 0] : hit(e.clientX - r.left, e.clientY - r.top); cam.updateMatrixWorld();
    P = h ? new TH.Vector3(...h) : center(); const q = P.clone().project(cam);
    at = seen(); Q.copy(cam.quaternion); dot.style.left = ((q.x + 1) / 2) * r.width + 'px'; dot.style.top = ((1 - q.y) / 2) * r.height + 'px';
  };
  const clear = () => { P = null; dot.hidden = true; };
  ctl.addEventListener('change', () => {
    if (!P) return; if (Math.abs(Q.dot(cam.quaternion)) > 1 - 1e-14) { at = seen(); return; }
    const v = seen().sub(at).applyQuaternion(cam.quaternion); cam.position.add(v); ctl.target.add(v); cam.updateMatrixWorld(); Q.copy(cam.quaternion); dot.hidden = false;
  });
  cv.addEventListener('pointerdown', (e) => { if (e.isPrimary && ctl.enabled) set(e); else clear(); }, true);
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, clear, true);
  // Shift + 二本指（ホイール）: なぞり始めの場所が支点
  cv.addEventListener('wheel', (e) => { clearTimeout(tmr); if (!e.shiftKey || e.ctrlKey || !ctl.enabled) { if (P && !e.buttons) clear(); return; } if (!P) set(e); tmr = setTimeout(clear, 300); }, { capture: true, passive: true });
  return { origin: (e) => { if (pivotMode() === 'origin') set(e); } };   // キューブで回すとき用（掴んだ所の設定なら、今までどおり画面の中心のまわり）
}
