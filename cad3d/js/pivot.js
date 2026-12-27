// 掴んだ所（設定で原点）を支点に回す（3D の画面と「合うか調べる」で共通）
//   OrbitControls は画面の中心（target）のまわりに回すので、回った分だけカメラと target を一緒に動かし、
//   支点が画面の同じ場所にとどまるようにする。移動・拡大のときは何もしない
//   支点は掴んだ所の少し上（指やカーソルで青い点が隠れないように）。奥行きは、掴んだ面 = hit(x, y) に、何もない所なら画面でいちばん近い立体の中心 = near(x, y) に合わせる
import * as TH from '#three';

// 回転の支点の設定。3D と「合うか調べる」で共通に覚える
const KEY = 'locksmithcad3d.pivot';
export const PIVOTS = [['grab', '掴んだ所'], ['origin', '原点']];
export const pivotMode = () => { try { return localStorage.getItem(KEY) === 'origin' ? 'origin' : 'grab'; } catch { return 'grab'; } };
export const setPivotMode = (v) => { try { localStorage.setItem(KEY, v); } catch { /* */ } };

// 画面の点にいちばん近い箱（立体を囲む箱）の中心
export function nearBox(boxes, cam, x, y, w, h) {
  let best = null, bd = Infinity; const v = new TH.Vector3();
  for (const b of boxes) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(cam); const px = ((v.x + 1) / 2) * w, py = ((1 - v.y) / 2) * h; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
    const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)); if (d < bd) { bd = d; best = b; }
  }
  return best?.getCenter(new TH.Vector3());
}

export function grabPivot({ cv, cam, ctl, hit, near }) {
  let P = null, at = null, tmr = 0; const Q = new TH.Quaternion(), dot = document.createElement('i'); dot.className = 'pivot'; dot.hidden = true; cv.after(dot);
  // カメラから見た P の位置
  const seen = () => P.clone().sub(cam.position).applyQuaternion(cam.quaternion.clone().invert());
  const set = (e) => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; cam.updateMatrixWorld();
    if (pivotMode() === 'origin') P = new TH.Vector3();
    else { const h = hit(x, y), q = (h ? new TH.Vector3(...h) : near(x, y)).project(cam); q.x = (x / r.width) * 2 - 1; q.y = 1 - ((y - (e.pointerType === 'touch' ? 48 : 24)) / r.height) * 2; P = q.unproject(cam); }
    const q = P.clone().project(cam);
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
