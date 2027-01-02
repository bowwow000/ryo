// 練習中かどうか。練習は「?practice=印」を付けて開き直した画面で行う（practice.js）。
// 練習の間は、データの置き場所（db.js）も、覚えておく設定（prefs）も、本物とは別のものを使う。クラウドにもつながない（cloud.js）。
export const PRACTICE = new URLSearchParams(location.search).get('practice') || '';
// 端末に覚えておく設定（報告書の選び方、対応した人の名前など）の置き場所。練習の分は、タブを閉じると消える
export const prefs = () => (PRACTICE ? sessionStorage : localStorage);
