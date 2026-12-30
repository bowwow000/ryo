// 保存先（OneDrive・Google ドライブ・Dropbox）のどれでも使う小さな部品
export const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 保存できなくても続行 */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* noop */ } },
};
export const lsJson = (k) => { try { return JSON.parse(ls.get(k) || 'null'); } catch { return null; } };
export const ROOT_NAME = 'LOCKSMITH GATE';
export const SUBS = ['drawings', 'items', 'photos'];
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const JSON_HDR = { 'Content-Type': 'application/json' };

export function offlineErr(name) {
  const err = new Error(`${name} に接続できません（電波を確認してください）`);
  err.offline = true;
  return err;
}
export class NeedLogin extends Error {
  constructor(name) { super(`${name} に再ログインしてください`); this.needLogin = true; }
}

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function randStr(n = 32) { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a); }
export async function challenge(v) { return b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))); }
