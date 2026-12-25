// つなぐ音・はずす音。録音は使わず、その場で作る
let ctx = null, noise = null;
export const sound = { on: true, played: 0 };
function ready() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!sound.on || !AC) return false;
  try {
    if (ctx && ctx.state === 'closed') ctx = null;
    if (!ctx) { ctx = new AC(); noise = null; }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    return true;
  } catch { return false; }
}
function click(at, pitch, vol) {   // パチ = 短い雑音（当たる音）+ すぐ消える高い響き（プラスチックの鳴り）
  const env = (v, t) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + 0.001); g.gain.exponentialRampToValueAtTime(0.0001, at + t); g.connect(ctx.destination); return g; };
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(); n.buffer = noise; f.type = 'bandpass'; f.frequency.value = 3400 * pitch; f.Q.value = 1.1; n.connect(f).connect(env(vol, 0.028)); n.start(at); n.stop(at + 0.05);
  for (const [hz, v, t] of [[1750, 0.35, 0.03], [2900, 0.18, 0.018], [420, 0.3, 0.035]]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(hz * pitch * 1.15, at); o.frequency.exponentialRampToValueAtTime(hz * pitch, at + 0.012); o.connect(env(vol * v, t)); o.start(at); o.stop(at + t + 0.01); }
  sound.played++;
}
// イヤホンの切り替えやスリープのあとは、動いているように見えても音の時計が止まっていることがある。
// 鳴らしてすぐ確かめ、進んでいなければ出口を作り直して、もう一度だけ鳴らす
function play(go, again = true) {
  if (!ready()) return; const c = ctx, t = c.currentTime; go(t + 0.02);
  if (again) setTimeout(() => { if (ctx !== c || c.currentTime > t) return; c.close().catch(() => {}); ctx = null; play(go, false); }, 300);
}
export function snap(n) {   // つながった口の数だけ、少しずつずらして鳴らす
  if (n > 0) play((t) => { for (let i = 0; i < Math.min(n, 12); i++) { click(t, 0.88 + Math.random() * 0.3, 0.75); t += 0.06 + Math.random() * 0.035; } });
}
export function pop() { play((t) => click(t, 0.58, 0.55)); }
