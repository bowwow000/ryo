// 図面の画面（data-view="d"）の高さを、いま見えている範囲に合わせる。
// iOS はキーボードが出てもページの高さを変えず、ページごと上へずらして入力欄を見せる。固定の画面の中に、別に動く枠（図面の横の情報の枠）があると、
// 1 文字打つたびに「枠を動かす」と「ページをずらす」が重なって、画面が上下に揺れる。
// そこで、キーボードが出ている間は画面をキーボードの上に収まる高さにし、ずれたページを戻し、入力欄は枠の中だけで見える所へ動かす。
const root = document.documentElement, vv = window.visualViewport;
const EDIT = 'textarea, input:not([type=checkbox], [type=radio], [type=button], [type=submit], [type=file], [type=hidden], [type=range], [type=color])';
const editing = () => { const el = document.activeElement; return el?.matches?.(EDIT) ? el : null; };
const onDrawing = () => document.body.dataset.view === 'd';
const GAP = 64;   // キーボードのすぐ上に重なる、半透明のボタンの分

// 入力欄が枠の外かキーボードの近くにあるときだけ、枠を必要な分だけ動かす。見えていれば動かさない（打つたびに動かないように）
function reveal(el) {
  let box = el.parentElement;
  while (box && box !== document.body && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  if (!box || box === document.body) return;
  const r = (el.closest('label.fld') || el).getBoundingClientRect(), b = box.getBoundingClientRect(), head = box.querySelector('.pane-head');
  const top = b.top + (head && getComputedStyle(head).position === 'sticky' ? head.offsetHeight : 0) + 4;
  const bottom = Math.min(b.bottom, vv.height) - GAP;
  if (r.bottom > bottom) box.scrollTop += Math.min(r.bottom - bottom, Math.max(0, r.top - top));
  else if (r.top < top) box.scrollTop -= Math.min(top - r.top, bottom - r.bottom);
}

function fit() {
  if (vv.scale > 1.01) return;   // 指で広げて見ているときは、そのまま
  const el = editing(), full = Math.max(root.clientHeight, window.innerHeight);
  const kb = !!el && full - vv.height > 120;
  root.style.setProperty('--vh', `${Math.round(kb ? vv.height : Math.max(vv.height, window.innerHeight))}px`);
  document.body.classList.toggle('kb', kb);
  document.body.classList.toggle('kb-low', kb && vv.height < 260);   // 横向きのスマホなど、残りがとても低いとき
  if (!onDrawing()) return;
  if (vv.offsetTop > 0 || window.scrollY > 0) window.scrollTo(0, 0);
  if (kb) reveal(el);
}

let timers = [];
// キーボードは動きながら出入りするので、動き終わるころにもう一度合わせる。文字を打ったときには呼ばない
const later = () => { timers.forEach(clearTimeout); timers = [80, 350, 700].map((t) => setTimeout(fit, t)); };
if (vv) {
  vv.addEventListener('resize', () => { fit(); later(); });
  for (const n of ['resize', 'orientationchange', 'hashchange', 'pageshow']) window.addEventListener(n, later);
  for (const n of ['focusin', 'focusout']) document.addEventListener(n, later);
  fit();
}
