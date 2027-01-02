import * as db from './db.js';
import * as cloud from './cloud.js';
import { makeReportPdf, NOTICE } from './report-pdf.js';
import { dayPart, dayReport, dayText, DAY_TITLE } from './day-report.js';
import { goodsText, goodsLines, lockSets, goodsCards, goodsSheet, goodsListSheet, ownGoods, goodsRows } from './goods.js';
import { swingList, swingOf, swingText, swingAfter, swingSvg, miwaName, miwaNote } from './swing.js';
import { PRACTICE, prefs } from './mode.js';
import { samplePick, boot as bootPractice } from './practice.js';
import { helpSheet } from './help.js';
import './keyboard.js';

// ============================================================
// 設定
// ============================================================
const APP_NAME = 'LOCKSMITH GATE';
// 版の番号。GATE を直したらここだけ上げる（中 = 機能が増えた、右 = 直しだけ）。
// APP_AT（公開した日時、UTC の年月日時分）と sw.js の番号は tools/publish-gate.sh が合わせる
const APP_VER = '0.60.0';
const APP_AT = '202701021327';
const PDFJS = './vendor/pdfjs/pdf.min.js';
const PDFJS_WORKER = './vendor/pdfjs/pdf.worker.min.js';
const PDFJS_CMAPS = new URL('./vendor/pdfjs/cmaps/', location.href).href;
const MAX_DRAWING = 4000;   // 図面画像の最大辺(px)
const MAX_AREA = 16e6;      // iOS のキャンバス上限対策
const MAX_PHOTO = 1920;     // 写真の最大辺(px)

const STATUSES = [
  { v: 'todo', label: '現場調査', color: '#8e8e93' },
  { v: 'wip', label: '施工中', color: '#e8a100' },
  { v: 'done', label: '完了', color: '#28a745' },
  { v: 'ng', label: '要是正', color: '#e5242b' },
];
const KINDS = ['扉', '窓', 'シャッター', '点検口', 'その他'];
const OPEN_TYPES = ['片開き', '親子', '両開き', '片引き', '引分け', '引違い', '折戸', '自動ドア', 'その他'];
const FIRE = ['なし', '防火設備', '特定防火設備'];
// 錠前メーカー（ほかは手入力の値もそのまま残る）
// 取り付ける錠（選ぶ）。[メーカー, [品番…]]。リストにないものは「その他」を選んで、品番・メモの欄に書く
const NEW_LOCKS = [
  ['MIWA', ['LA', 'LAMA', 'LAF', 'LH', '6LH', 'DA', 'DAF', 'HM', 'BH', 'AL4M', 'ALN', 'AU', '6AU', 'U9 交換シリンダー', 'PR 交換シリンダー', 'TK5LT', 'ALV']],
  ['GOAL', ['LX', 'LG', 'HD', 'EM', 'EU', 'V-LX 交換シリンダー']],
  ['SHOWA', ['ユニロック', '交換シリンダー']],
  ['ALPHA', ['交換シリンダー']],
  ['その他', ['同じ品番で交換', 'その他（品番・メモに記入）']],
];
// 写真の欄（前に撮った写真は「現場調査」）
const PH_STAGES = [{ v: 'survey', label: '現場調査' }, { v: 'before', label: '施工前' }, { v: 'after', label: '施工後' }, { v: 'other', label: 'その他' }];
const phStage = (ph) => (PH_STAGES.some((x) => x.v === ph.stage) ? ph.stage : 'survey');
const phStageLabel = (ph) => PH_STAGES.find((x) => x.v === phStage(ph)).label;
const sortPhotos = (l) => l.sort((a, b) => PH_STAGES.findIndex((x) => x.v === phStage(a)) - PH_STAGES.findIndex((x) => x.v === phStage(b)) || a.createdAt - b.createdAt);
// 写真の元の画像。この端末になければ保存先（OneDrive など）から取ってくる。取れなければ見本（小さい画像）
async function photoBlob(ph, quiet) {
  if (ph.blob) return ph.blob;
  try { return (await cloud.fetchFull(ph)) || ph.thumb; } catch (e) { if (!quiet) toast('元の写真を取れませんでした（電波を確認してください）。小さい画像で表示します', 4000); return ph.thumb; }
}
const LOCK_MAKERS = ['MIWA', 'GOAL', 'SHOWA', 'ALPHA', 'WEST', 'KABA', 'NAGASAWA', 'その他'];

// 項目（扉など）の入力欄。CSV・レポートもこの定義から作られる
// 取り付ける錠の欄は、既存錠と入れ替える扉（交換）と、既存錠を残して足す扉（追加）の両方で使う。newWork = '' 未定 / 交換 / 追加
const newWord = (i) => (i.newWork === '追加' ? '追加する錠' : i.newWork === '交換' ? '交換後の錠' : '取り付ける錠');
const labelOf = (f, i) => (f.k === 'newLock' ? newWord(i) : f.k === 'newBs' ? `${newWord(i)}の BS` : f.k === 'newNote' ? `${newWord(i)}の品番・メモ` : f.k === 'newWork' ? '錠の工事' : f.label);
// 取り付ける錠の BS。前の版で選んだ「同じ」は、保存した中身はそのままで、既存錠の BS の数値として読む
const newBsText = (i) => (i.newBs === '同じ' ? String(i.bs || '').trim() || '既存と同じ' : i.newBs || '');
const valOf = (f, i) => (f.k === 'newBs' ? newBsText(i) : f.k === 'newWork' && i[f.k] === '追加' ? '追加（既存錠は残す）' : i[f.k]);
const bsNum = (v) => /^(\d+(?:\.\d+)?)\s*(?:mm)?$/i.exec(String(v ?? '').normalize('NFKC').trim())?.[1] || '';
const BS_COMMON = ['38', '51', '64', '76', '100'];
// 選んだ錠にある BS。sets = 商品の一覧でわかっている数値（わからなければ空）、keep = ケースを替えないので BS が変わらないもの
function lockBs(lock) {
  const keep = lock === '同じ品番で交換' || / 交換シリンダー$/.test(lock || '');
  return { keep, sets: keep ? [] : lockSets(lock) };
}
// 錠を選んだときに、はじめから選んでおく BS: 既存錠と同じ数値がその錠にあれば、それ。なければ空（勝手に決めない）
function defaultBs(lock, bs) {
  const { keep, sets } = lockBs(lock), n = bsNum(bs);
  return n && (keep || sets.includes(n)) ? n : '';
}
function newBsOptions(it) {
  const { sets } = lockBs(it.newLock), v = it.newBs || '', n = bsNum(it.bs), same = v === '同じ', shown = newBsText(it);
  const l = [...(sets.length ? sets : [...new Set([...BS_COMMON, ...(n ? [n] : [])])])];
  if (shown && !l.includes(shown)) l.push(shown);
  if (l.every((x) => bsNum(x))) l.sort((a, b) => a - b);
  return `<option value=""></option>${l.map((o) => `<option value="${esc(same && o === shown ? v : o)}" ${o === shown ? 'selected' : ''}>${esc(o)}</option>`).join('')}<option value="__other">✎ 一覧にない（入力する）</option>`;
}
function newBsHint(it) {
  if (!it.newLock) return '';
  const { keep, sets } = lockBs(it.newLock), v = newBsText(it), n = bsNum(it.bs), l = sets.join('・');
  if (keep) return '';
  if (!sets.length) return v ? '' : 'この錠にある BS は登録がないので、数値を選んでください';
  if (v) return sets.includes(bsNum(v)) ? '' : `この錠の BS は ${l} です。${v} でよいか確認してください`;
  return n && !sets.includes(n) ? `既存錠と同じ BS ${n} は、この錠にありません。${l} から選んでください` : '';
}
const FIELDS = [
  { k: 'code', label: '符号', ph: '例: SD-1' },
  { k: 'kind', label: '種別', options: KINDS },
  { k: 'room', label: '室名・場所', ph: '例: 1F 事務室', full: true },
  { k: 'openType', label: '開き方', options: OPEN_TYPES },
  { k: 'fire', label: '防火', options: FIRE },
  { k: 'swing', label: '開く向き', swing: true },   // 図で選ぶ（swing.js）。CSV では右端
  { k: 'w', label: 'W (mm)', num: true, third: true },
  { k: 'h', label: 'H (mm)', num: true, third: true },
  { k: 't', label: '扉厚 (mm)', num: true, third: true },
  { k: 'maker', label: 'メーカー', options: LOCK_MAKERS, third: true, other: true },
  { k: 'model', label: '品番', ph: '例: U9LA-1', third: true },
  { k: 'bs', label: 'BS (mm)', ph: '例: 64', num: true, third: true },
  { k: 'newWork', label: '錠の工事（追加 = 既存錠は残して、別の錠を足す）', seg: [['', '未定'], ['交換', '交換'], ['追加', '追加']] },   // CSV では右端
  { k: 'newLock', label: '取り付ける錠', groups: NEW_LOCKS, wide: true },
  { k: 'newBs', label: '取り付ける錠の BS', lockBs: true, third: true, other: true },
  { k: 'newSwing', label: '施工後の開く向き', swing: true },   // はじめは「変更なし」（空）。施工で向きが変わる扉だけ選ぶ
  { k: 'newNote', label: '取り付ける錠の品番・メモ', ph: '例: U9LA-1 シルバー、シリンダー同一キー', full: true },
  { k: 'otherHw', label: 'その他金物', ph: '例: ドアクローザー交換、ストライク調整', textarea: true, rows: 3 },
  { k: 'status', label: '状態', status: true },
  { k: 'note', label: 'メモ', textarea: true },
  { k: 'showNote', label: 'メモを図面にも出す（コメント）', check: true },
];
// 開く向きの欄（swing / newSwing）の中身。その欄に出すものがなければ null
const swingAt = (i, k) => (k === 'newSwing' ? swingAfter(i) : swingOf(i) ? i : null);
const swingWords = (i, k) => { const x = swingAt(i, k); return x ? [k === 'newSwing' && '向き変更', swingText(x), miwaName(x)].filter(Boolean).join(' ') : ''; };
// 扉以外の印: メモ（番号つきの四角）と、文字・矢印の書き込み
const MEMO_COLOR = '#d6336c', TEXT_COLOR = '#e03131', PC_COLOR = '#1c7ed6';
const isDoor = (i) => !i.type;
// 機器（制御盤・リーダーなど）。type は 'memo' のまま、dev: 1 の印で見分ける。
// 前の版のアプリは知らない type を消して扉にしてしまうので、type は増やさない（前の版では「メモ」として見え、中身は消えない）
const isDev = (i) => i.type === 'memo' && !!i.dev && !i.log;
// 不具合対応・交換の履歴の 1 件。これも type は 'memo' のまま log: 1 の印。どの扉・機器のものかは of。
// drawingId は 'log'（実際にはない図面）なので、前の版のアプリでは画面に出ず、同期とバックアップだけがそのまま通る
const isLog = (i) => i.type === 'memo' && !!i.log;
const isMemo = (i) => i.type === 'memo' && !i.dev && !i.log;
const isWork = (i) => isDoor(i) || isDev(i);   // 状態を持つもの（扉と機器）
const tcls = (i) => (isDev(i) ? 't-dev' : i.type === 'memo' || i.type === 'text' ? 't-' + i.type : '');   // 決まった種類だけを画面の部品の名前に使う
const n01 = (v) => (Number.isFinite(+v) ? +v : 0.5);                                   // 図面上の位置（数字でなければ真ん中）
const doorsOf = (l) => l.filter(isDoor);
const devsOf = (l) => l.filter(isDev);
const worksOf = (l) => l.filter(isWork);
const noCode = (i) => (i.type === 'memo' ? '(番号なし)' : '(符号なし)');
// 機器の種類と、番号の頭につける文字（2D の系統図の記号に合わせる）
const DEV_KINDS = [['制御盤', 'CP'], ['カードリーダー', 'CR'], ['テンキー', 'T'], ['テンキーカードリーダー', 'R'], ['指紋・顔認証', 'F'], ['操作表示器', 'S'], ['解錠ボタン', 'PB'], ['センサー', 'PS'], ['インターホン', 'IP'], ['電源装置', 'PW'], ['その他', 'D']];
// 機器の型番（選ぶ）。[メーカー, 種類, 型番]。各社の公式サイトに載っていたものだけ（2026/12/30 に確認）。
// ないものは「✎ 一覧にない（入力する）」で入れる。確かめていない型番は足さない
const DEV_MODELS = [
  ['ART', '制御盤', 'BAN-Fs01 BAN-F02C BAN-F04C BAN-F06C BAN-F08C BAN-L05NA BAN-L10NA BAN-L15NA BAN-L20NA BAN-L25NA BAN-L30NA BAN-L40NA BAN-L50NA BAN-J02A-M BAN-J02A-ML BAN-J04A-M NW-BAN10A NW-BAN10AE NW-BAN10AP TS-Us601 TS-U501B C-3830SB XA-01 XA-02 XFC-08 XFC-16 XEV-08 XEV-24'],
  ['ART', 'カードリーダー', 'XR-10W XR-10WT XR-10B XR-10BT XTR-01B XQ-10'],
  ['ART', 'テンキー', 'T-3830SA T-3312A'],
  ['ART', 'テンキーカードリーダー', 'R-2810'],
  ['ART', '指紋・顔認証', 'XFR-01 F-5830'],
  ['ART', '操作表示器', 'B-9612F B-9615F B-9710F B-9711F B-9711FA B-9711FDP B-9712F B-9712FA'],
  ['ART', '電源装置', 'PW-24 PW-24-BU'],
  ['ART', '制御盤', 'BAN-F01B BAN-F02B BAN-F04A BAN-F06A BAN-F08A TS-U501A TS-U501 C-3830 C-3820', '生産終了'],
  ['ART', 'テンキー', 'T-3830S T-3820', '生産終了'],
  ['ART', 'カードリーダー', 'AIR-R601A', '生産終了'],
  ['MIWA', '制御盤', 'BAN-DS1 BAN-DS2 BAN-DS2C BAN-VS4 BAN-VS8 BAN-VS12B BAN-VS16B BAN-VS20B BAN-VS24B BAN-VS28B BAN-VS32B BAN-AS4 BAN-AS8 BAN-AS16 BAN-AS24 BAN-AS32 BAN-ES1 BAN-MS1 MIU-201 MIU-301 TKU-003.C CMCU-801 CMVR-120 CMVR-220 CMVR-221 CMVR-321'],
  ['MIWA', 'カードリーダー', 'RDNT-S02A RDNT-B03A'],
  ['MIWA', 'テンキー', 'TKU-003.D TKU-003.DCV'],
  ['MIWA', 'テンキーカードリーダー', 'RDTK-B01 RDTK-B01CV'],
  ['GOAL', '制御盤', 'RCB-500シリーズ JRC 2WS-EL100'],
  ['GOAL', 'カードリーダー', 'KRS-310 KRS-320 CLS-JCLM-301-CR CLS-JCL-102'],
  ['GOAL', 'テンキー', '2WS-TK100'],
  ['GOAL', '操作表示器', 'RSPシリーズ'],
].map(([maker, kind, l, end]) => ({ maker, kind, list: l.split(' '), end }));
const makerOfModel = (m) => DEV_MODELS.find((g) => g.list.includes(m))?.maker || '';
// 型番の選択肢: 選んだメーカーのものだけ。今の種類のものを上に出す
function modelOptions(it) {
  const v = it.model || '';
  const gs = DEV_MODELS.filter((g) => !it.maker || g.maker === it.maker);
  const l = [...gs.filter((g) => g.kind === it.kind), ...gs.filter((g) => g.kind !== it.kind)];
  return `<option value=""></option>
    ${v && !l.some((g) => g.list.includes(v)) ? `<option selected>${esc(v)}</option>` : ''}
    ${l.map((g) => `<optgroup label="${esc([g.maker, g.kind, g.end && `（${g.end}）`].filter(Boolean).join(' '))}">${g.list.map((m) => `<option ${m === v ? 'selected' : ''}>${esc(m)}</option>`).join('')}</optgroup>`).join('')}
    <option value="__other">✎ 一覧にない（入力する）</option>`;
}
const DEV_MAKERS = ['ART', 'MIWA', 'GOAL', 'ALPHA', 'アイホン', 'パナソニック', 'その他'];
const DEV_FIELDS = [
  { k: 'kind', label: '種類', options: DEV_KINDS.map((x) => x[0]), wide: true, other: true, ph2: '例: 出入管理装置' },
  { k: 'code', label: '番号', ph: '例: CR-1', third: true },
  { k: 'maker', label: 'メーカー', options: DEV_MAKERS, other: true, ph2: '例: メーカー名' },
  { k: 'model', label: '型番', models: true, ph2: '例: 本体の銘板に書いてある型番' },
  { k: 'room', label: '場所', ph: '例: 1F 事務室 入口 外側', full: true },
  { k: 'doors', label: 'どの扉の機器', doors: true },
  { k: 'status', label: '状態', status: true },
  { k: 'note', label: 'メモ', textarea: true, ph: '例: 出力1 自動ドア 5秒、製造番号' },
  { k: 'showNote', label: 'メモを図面にも出す（コメント）', check: true },
];
const fieldsOf = (i) => (isDev(i) ? DEV_FIELDS : isDoor(i) ? FIELDS : MEMO_FIELDS);
// 新しい機器の番号: 同じ種類でいちばん新しいものの次。なければ「CR-1」のように始める
function devCode(kind, items) {
  const last = devsOf(items).filter((i) => i.kind === kind && i.code).sort((a, b) => b.createdAt - a.createdAt)[0];
  return last ? nextCode(last.code) : `${(DEV_KINDS.find((x) => x[0] === kind) || ['', 'D'])[1]}-1`;
}
// 機器 → つながる扉、扉 → その扉の機器（items は同じ現場のもの。消された扉は出ない）
const doorIds = (i) => (Array.isArray(i.doors) ? i.doors : []);
const byCode = (a, b) => natural(a.code, b.code);
const linkedOf = (i, items) => (isDev(i) ? items.filter((x) => isDoor(x) && doorIds(i).includes(x.id)) : isDoor(i) ? items.filter((x) => isDev(x) && doorIds(x).includes(i.id)) : []).sort(byCode);
const linkText = (i, items) => linkedOf(i, items).map((x) => (isDev(x) ? [x.code, x.kind].filter(Boolean).join(' ') || noCode(x) : x.code || noCode(x))).join('、');
const MEMO_FIELDS = [
  { k: 'code', label: '番号・名前', ph: '例: 1' },
  { k: 'note', label: 'コメント（図面に出ます）', textarea: true, rows: 6, ph: '例: 搬入は裏口から' },
];
const MEMO_STAGES = [{ v: 'other', label: '写真' }];
// ---- 不具合対応・交換の履歴 ----
const LOG_STAGES = [{ v: 'before', label: '対応前' }, { v: 'after', label: '対応後' }];
const LOG_RES = [{ v: 'open', label: '対応中', color: '#e5242b' }, { v: 'watch', label: '様子見', color: '#c77700' }, { v: 'done', label: '対応済み', color: '#28a745' }];
// 選ぶボタンの、初めの言葉。自分で直した言葉は logLists()
const LOG_ACTS = { door: ['調整', '建付調整', '修理', '交換', '清掃・注油', '設定変更', '点検のみ'], dev: ['調整', '修理', '交換', '清掃・注油', '設定変更', '点検のみ'] };
const ACT_LOCK = ['交換', '点検のみ'];   // 特別な動きが付いている言葉。消したり変えたりできない
const LOG_TROUBLES = {
  door: ['鍵が回りにくい', '鍵が抜けない', '施錠できない', '解錠できない', '扉が閉まりきらない', '扉がこすれる', 'ラッチが引っかかる', '電気錠が動かない', 'ガタつき', '異音'],
  dev: ['反応しない', 'カードを読まない', '番号が押せない', '画面が出ない', 'ときどき動かない', '通信エラー', '警報・ブザーが止まらない', '電源が入らない'],
};
// 交換した所。main は、扉・機器の「メーカー・品番」に書いてある品そのもの
const LOG_PARTS = {
  door: ['錠ケース', '電気錠', 'シリンダー', 'ハンドル・レバー', 'サムターン', 'ドアクローザー', '丁番', 'ストライク・受け', '通電金具', 'その他'],
  dev: ['本体', '電源', '電池', '配線', 'カード・鍵', 'その他'],
};
const LOG_MAIN = ['錠ケース', '電気錠', '本体'];
const logRes = (l) => LOG_RES.find((x) => x.v === l.res) || LOG_RES[0];
const ymd = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const logDay = (l) => l.at || ymd(l.createdAt || 0);
const logDate = (l) => logDay(l).split('-').map(Number).join('/');
const logNew = (a, b) => logDay(b).localeCompare(logDay(a)) || (b.createdAt || 0) - (a.createdAt || 0);   // 新しい順
const logsOf = (id, items) => items.filter((x) => isLog(x) && x.of === id).sort(logNew);
const logTo = (l) => [l.toMaker, l.toModel].filter(Boolean).join(' ');
// したことは、いくつでも（「、」でつなげて 1 つの文で持つ）。交換が 2 か所以上のときは、2 つめからを more に持つ
const logActs = (l) => String(l.act || '').split(/[、\n]/).map((x) => x.trim()).filter(Boolean);
const logExs = (l) => (logActs(l).includes('交換') ? [l, ...(Array.isArray(l.more) ? l.more : [])] : []);
// したこと（交換なら、どこを 何から何に）
const logAct = (l) => logActs(l).map((w) => (w === '交換' ? logExs(l).map(exText).join('、') : w)).join('、');
const exText = (l) => {
  const to = logTo(l), what = l.from && to ? `${l.from} → ${to}` : to ? `新 ${to}` : l.from ? `旧 ${l.from}` : '';
  return [`${l.part ? l.part + 'を' : ''}交換`, what].filter(Boolean).join('：');
};
// ---- 選ぶボタンの言葉（自分で直せる）----
// 4 つの一覧（扉・機器 × 不具合・したこと）を、直した日時つきで持つ。この端末の設定と、現場（project.json の words）の両方に書き、
// いちばん新しいものを使う。現場に書くのは、クラウドを通して、ほかの端末でも同じにするため。
const WORDS_KEY = 'genba.log.words';
const WORD_DEF = { door: LOG_TROUBLES.door, dev: LOG_TROUBLES.dev, doorAct: LOG_ACTS.door, devAct: LOG_ACTS.dev };
async function logLists() {
  let mine = {}; try { mine = cloud.wordsClean(JSON.parse(prefs().getItem(WORDS_KEY) || '{}')); } catch { /* noop */ }
  const out = (await db.all('projects')).reduce((x, p) => cloud.wordsMerge(x, p.words), mine);
  if (JSON.stringify(out) !== JSON.stringify(mine)) try { prefs().setItem(WORDS_KEY, JSON.stringify(out)); } catch { /* noop */ }
  return out;
}
const listOf = (lists, key) => { const l = lists[key]?.w || WORD_DEF[key]; return key.endsWith('Act') ? [...l, ...ACT_LOCK.filter((x) => !l.includes(x))] : l; };
// 言葉の一覧を、現場に書く（同じなら書かない）
async function putLists(pid, lists, touch) {
  const p = await db.get('projects', pid); if (!p) return;
  const words = Object.keys(lists).length ? lists : p.words, same = JSON.stringify(words) === JSON.stringify(p.words);
  if (same && !touch) return;
  if (!same) p.words = words;
  if (touch) p.updatedAt = Date.now();
  await db.put('projects', p);
}
// 言葉を足す・直す・消す・並べ替えるシート。保存したら新しい一覧、やめたら null
function wordsSheet(title, list, def, lock = []) {
  return new Promise((resolve) => {
    const row = (w) => `<div class="w-row">${lock.includes(w) ? `<b data-lock="${esc(w)}">${esc(w)}<small>（変えられません）</small></b>` : `<input value="${esc(w)}" maxlength="40" placeholder="ボタンの言葉" autocomplete="off" aria-label="ボタンの言葉">`}
      <button type="button" data-m="-1" aria-label="上へ">▲</button><button type="button" data-m="1" aria-label="下へ">▼</button><button type="button" data-rm aria-label="消す" ${lock.includes(w) ? 'disabled' : ''}>✕</button></div>`;
    const s = openSheet(`<form class="sheet-form words"><div class="sheet-title">${esc(title)}</div>
      <p class="w-note">前に書いた履歴の文は変わりません。</p>
      <div class="w-list">${list.map(row).join('')}</div>
      <div class="w-foot"><button type="button" class="btn sm" data-add>＋ 言葉を足す</button><button type="button" class="btn sm" data-def>初めの言葉に戻す</button></div>
      <div class="row"><button type="button" class="btn" data-cancel>キャンセル</button><button type="button" class="btn primary" data-ok>保存</button></div></form>`);
    const box = $('.w-list', s.el);
    $('form', s.el).addEventListener('submit', (e) => e.preventDefault());
    s.el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const r = b.closest('.w-row');
      if (b.dataset.m) { if (b.dataset.m < 0) r.previousElementSibling?.before(r); else r.nextElementSibling?.after(r); b.focus(); }
      else if ('rm' in b.dataset) r.remove();
      else if ('add' in b.dataset) { box.insertAdjacentHTML('beforeend', row('')); const n = box.lastElementChild; n.scrollIntoView({ block: 'nearest' }); $('input', n).focus(); }
      else if ('def' in b.dataset) box.innerHTML = def.map(row).join('');
      else if ('cancel' in b.dataset) { s.close(); resolve(null); }
      else if ('ok' in b.dataset) { s.close(); resolve(cloud.wordList([...box.children].map((x) => $('[data-lock]', x)?.dataset.lock ?? $('input', x).value))); }
    });
  });
}
const logWords = (l) => String(l.trouble || '').split(/[、\n]/).map((x) => x.trim()).filter(Boolean);
// 同じ扉・機器で、同じ不具合が何回目か（1 回目は 0）
function logTimes(l, logs) {
  const old = logs.filter((x) => x.id !== l.id && logNew(l, x) < 0);
  const n = Math.max(0, ...logWords(l).map((w) => old.filter((x) => logWords(x).includes(w)).length));
  return n ? n + 1 : 0;
}
// 図面に出すコメント（メモの印はいつも、扉は「図面にも出す」にしたとき）
const cmtOf = (i) => (isMemo(i) || (isWork(i) && i.showNote) ? String(i.note || '').trim() : '');
const markColor = (i) => (isMemo(i) ? MEMO_COLOR : i.type === 'text' ? TEXT_COLOR : statusOf(i.status).color);

const statusOf = (v) => STATUSES.find((s) => s.v === v) || STATUSES[0];

// ============================================================
// ユーティリティ
// ============================================================
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const natural = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'ja', { numeric: true });
const pad = (n) => String(n).padStart(2, '0');
function fmtDate(t) {
  if (!t) return '';
  const d = new Date(t);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const app = $('#app');
const titleEl = $('#title');
const backBtn = $('#back');
const actionsEl = $('#actions');
const sheetRoot = $('#sheet-root');
const toastEl = $('#toast');

let blobUrls = [];
function objUrl(blob) {
  const u = URL.createObjectURL(blob);
  blobUrls.push(u);
  return u;
}
let cleanups = [];
const onCleanup = (fn) => cleanups.push(fn);
function runCleanup() {
  cleanups.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  cleanups = [];
  blobUrls.forEach((u) => URL.revokeObjectURL(u));
  blobUrls = [];
}

function toast(msg, ms = 2200) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast.t);
  if (ms) toast.t = setTimeout(() => toastEl.classList.remove('show'), ms);
}

const pickFiles = (o = {}) => (PRACTICE ? samplePick(o, { actionSheet, resizeToBlob }, () => pickReal(o)) : pickReal(o));
function pickReal({ accept, multiple = false, capture } = {}) {
  return new Promise((resolve) => {
    const i = document.createElement('input');
    i.type = 'file';
    if (accept) i.accept = accept;
    i.multiple = multiple;
    if (capture) i.setAttribute('capture', capture);
    i.style.display = 'none';
    document.body.appendChild(i);
    i.addEventListener('change', () => { resolve([...i.files]); i.remove(); });
    i.addEventListener('cancel', () => { resolve([]); i.remove(); });
    i.click();
  });
}

async function shareOrDownload(blob, filename) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
      // ユーザー操作の期限切れなど → ダウンロードにフォールバック
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

// ---------- 画像処理 ----------
function loadImageFromBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { resolve(img); setTimeout(() => URL.revokeObjectURL(url), 30000); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('画像を読み込めませんでした')); };
    img.src = url;
  });
}

async function resizeToBlob(src, maxDim, type = 'image/jpeg', q = 0.85) {
  const w0 = src.naturalWidth || src.width;
  const h0 = src.naturalHeight || src.height;
  const k = Math.min(1, maxDim / Math.max(w0, h0), Math.sqrt(MAX_AREA / (w0 * h0)));
  const w = Math.max(1, Math.round(w0 * k));
  const h = Math.max(1, Math.round(h0 * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(src, 0, 0, w, h);
  const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('画像の変換に失敗しました'))), type, q));
  c.width = c.height = 0;
  return { blob, width: w, height: h };
}

const drawingImgCache = new Map();
async function getDrawingImage(d) {
  if (!drawingImgCache.has(d.id)) {
    if (drawingImgCache.size >= 3) drawingImgCache.delete(drawingImgCache.keys().next().value);
    drawingImgCache.set(d.id, loadImageFromBlob(d.blob));
  }
  return drawingImgCache.get(d.id);
}

// 図面の一部（ピン周辺）を切り出して canvas に描く
// 番号の札を、扉から引き出し線で離して置いてあるか
const hasLead = (it) => typeof it.lx === 'number' && typeof it.ly === 'number';
async function renderCrop(d, focus, others, canvas, cssW, cssH, frac = 0.22) {
  const img = await getDrawingImage(d);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext('2d');
  const aspect = cssW / cssH;
  const sw = Math.max(d.width, d.height) * frac;
  const sh = sw / aspect;
  const sx = focus.x * d.width - sw / 2;
  const sy = focus.y * d.height - sh / 2;
  const k = canvas.width / sw;
  ctx.fillStyle = '#d9d9de';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const x0 = Math.max(0, sx), y0 = Math.max(0, sy);
  const x1 = Math.min(d.width, sx + sw), y1 = Math.min(d.height, sy + sh);
  if (x1 > x0 && y1 > y0) {
    ctx.drawImage(img, x0, y0, x1 - x0, y1 - y0, (x0 - sx) * k, (y0 - sy) * k, (x1 - x0) * k, (y1 - y0) * k);
  }
  const toC = (it) => [(it.x * d.width - sx) * k, (it.y * d.height - sy) * k];
  const lead = (it) => (hasLead(it) ? [(it.lx * d.width - sx) * k, (it.ly * d.height - sy) * k] : []);
  const marks = [];
  for (const o of others) {
    if (o.id === focus.id) continue;
    const [x, y] = toC(o);
    if (x < -50 || y < -50 || x > canvas.width + 50 || y > canvas.height + 50) continue;
    marks.push([ctx, o, x, y, ...(lead(o).length ? lead(o) : [null, null]), dpr * 0.8, 0.55]);
  }
  marks.push([ctx, focus, ...toC(focus), ...(lead(focus).length ? lead(focus) : [null, null]), dpr * 1.1, 1]);
  drawMarks(marks);
}

// 札と先をつなぐ線。図面の線にまぎれないように、白いふちを付ける（画面の図面と、画面のレポート）
const leadSvg = (l, W, H) => {
  const line = (i, c, col) => `<line class="${c}${i.type === 'text' ? ' t' : ''}" x1="${n01(i.lx) * W}" y1="${n01(i.ly) * H}" x2="${n01(i.x) * W}" y2="${n01(i.y) * H}" stroke="${col}" style="--len:${Math.hypot((i.lx - i.x) * W, (i.ly - i.y) * H)}px"/>`;
  return `<svg class="leads" viewBox="0 0 ${+W || 1} ${+H || 1}" preserveAspectRatio="none">${l.map((i) => line(i, 'edge', '#fff')).join('')}${l.map((i) => line(i, 'ink', markColor(i))).join('')}</svg>`;
};
// 図面の印をまとめて描く。線が札の上を横切らないように、線と先を全部描いてから、札を描く。marks = drawMark に渡すもの
function drawMarks(marks) { marks.forEach((m) => drawLead(...m)); marks.forEach((m) => drawMark(...m)); }
// 札と先をつなぐ線と、先の丸（文字は矢印）
function drawLead(ctx, it, X, Y, LX, LY, scale, alpha) {
  if (LX == null || LY == null) return;
  const text = it.type === 'text', color = text ? TEXT_COLOR : markColor(it), len = Math.hypot(X - LX, Y - LY) || 1;
  ctx.save(); ctx.globalAlpha = alpha;
  const t = text ? Math.max(0, 1 - 9 * scale / len) : 1;   // 矢印の先から線がはみ出さないように、手前で止める
  for (const [w, c] of [[4.4, '#fff'], [2.4, color]]) {
    ctx.strokeStyle = c; ctx.lineWidth = w * scale;
    ctx.beginPath(); ctx.moveTo(LX, LY); ctx.lineTo(LX + (X - LX) * t, LY + (Y - LY) * t); ctx.stroke();
  }
  ctx.fillStyle = color;
  if (text) {
    const a = Math.atan2(Y - LY, X - LX), L = 13 * scale, w = 6 * scale, c = Math.cos(a), s = Math.sin(a);
    ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X - L * c + w * s, Y - L * s - w * c); ctx.lineTo(X - L * c - w * s, Y - L * s + w * c); ctx.closePath(); ctx.fill();
  } else {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5 * scale;
    ctx.beginPath(); ctx.arc(X, Y, 4.5 * scale, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// 図面の印を 1 つ描く（扉・メモ・文字。線は drawLead）。pc は写真の枚数
function drawMark(ctx, it, X, Y, LX, LY, scale, alpha, pc) {
  const lead = LX != null && LY != null;
  if (it.type === 'text') {
    ctx.save(); ctx.globalAlpha = alpha;
    const tx = lead ? LX : X, ty = lead ? LY : Y;
    textBlock(ctx, it.note || '', tx, ty, scale, 'center');
    ctx.restore();
    return;
  }
  const r = drawPinMarker(ctx, X, Y, it.code, markColor(it), scale, alpha, lead ? LX : undefined, lead ? LY : undefined, isDev(it) ? 'dev' : isMemo(it), pc);
  const c = cmtOf(it);
  if (c) { ctx.save(); ctx.globalAlpha = alpha; textBlock(ctx, c, r.cx + r.w / 2 + 5 * scale, r.cy, scale, 'left'); ctx.restore(); }
}
// 赤い文字（白いふちどり）。y は文字のかたまりの真ん中
function textBlock(ctx, text, x, y, scale, align) {
  const lines = String(text).split('\n').slice(0, 10).map((l) => (l.length > 40 ? l.slice(0, 40) + '…' : l));
  const fs = 12 * scale, lh = fs * 1.3;
  ctx.font = `bold ${fs}px -apple-system, "Hiragino Sans", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = 3 * scale; ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.fillStyle = TEXT_COLOR;
  lines.forEach((l, k) => { const yy = y + (k - (lines.length - 1) / 2) * lh; ctx.strokeText(l, x, yy); ctx.fillText(l, x, yy); });
}

// lx, ly があれば引き出し線: 扉の位置 (x, y) に点、そこから線を引いた先 (lx, ly) に番号の札
function drawPinMarker(ctx, x, y, label, color, scale, alpha, lx, ly, square, pc) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = 'bold 13px -apple-system, "Hiragino Sans", sans-serif';
  const text = label || '●';
  const w = Math.max(28, ctx.measureText(text).width + 16);
  const h = 22, rr = square ? 3 : 11;
  // 番号の札。機器は白い四角に状態の色のふち、扉・メモは色で塗る
  const plate = (cy) => {
    roundRect(ctx, -w / 2, cy - h / 2, w, h, rr);
    if (square === 'dev') {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.stroke();
    } else { ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = square === 'dev' ? '#111' : '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, cy + 1);
  };
  // 写真の枚数（札の右上の青い丸）
  const badge = () => {
    if (!pc) return;
    ctx.fillStyle = PC_COLOR; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(w / 2, -h / 2, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 10px -apple-system, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(pc), w / 2, -h / 2 + 0.5);
  };
  if (lx != null) {
    ctx.fillStyle = color; ctx.strokeStyle = '#fff';
    ctx.translate(lx, ly); ctx.scale(scale, scale);
    ctx.lineWidth = 2;
    plate(0);
    badge();
    ctx.restore();
    return { cx: lx, cy: ly, w: w * scale };
  }
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-6, -9); ctx.lineTo(0, 0); ctx.lineTo(6, -9); ctx.closePath();
  ctx.fill();
  plate(-9 - h / 2);
  ctx.translate(0, -9 - h / 2); badge();
  ctx.restore();
  return { cx: x, cy: y - (9 + h / 2) * scale, w: w * scale };
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ============================================================
// シート（ダイアログ）
// ============================================================
function openSheet(html) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet">${html}</div>`;
  sheetRoot.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  const close = () => { wrap.classList.remove('open'); setTimeout(() => wrap.remove(), 220); };
  return { el: wrap, close };
}

function actionSheet(title, options) {
  return new Promise((resolve) => {
    const s = openSheet(
      `${title ? `<div class="sheet-title">${esc(title)}</div>` : ''}` +
      options.map((o, i) => `<button class="sheet-btn ${o.danger ? 'danger' : ''}" data-i="${i}">${esc(o.label)}</button>`).join('') +
      `<button class="sheet-btn cancel" data-i="-1">キャンセル</button>`
    );
    s.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (e.target !== s.el && !b) return;
      s.close();
      const i = b ? +b.dataset.i : -1;
      resolve(i >= 0 ? options[i].value : null);
    });
  });
}

function formSheet(title, fields, okLabel = '保存') {
  return new Promise((resolve) => {
    const s = openSheet(`<form class="sheet-form"><div class="sheet-title">${esc(title)}</div>
      ${fields.map((f) => `<label class="fld full"><span>${esc(f.label)}</span>${f.textarea ? `<textarea name="${f.k}" rows="${f.rows || 3}" placeholder="${esc(f.ph || '')}">${esc(f.value || '')}</textarea>` : `<input name="${f.k}" value="${esc(f.value || '')}" placeholder="${esc(f.ph || '')}" autocomplete="off">`}</label>`).join('')}
      <div class="row"><button type="button" class="btn" data-cancel>キャンセル</button><button class="btn primary">${esc(okLabel)}</button></div></form>`);
    const form = $('form', s.el);
    setTimeout(() => $('input, textarea', form)?.focus(), 250);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(form));
      s.close();
      resolve(v);
    });
    s.el.addEventListener('click', (e) => {
      if (e.target === s.el || e.target.closest('[data-cancel]')) { s.close(); resolve(null); }
    });
  });
}

const confirmSheet = async (msg, okLabel = '削除') => (await actionSheet(msg, [{ label: okLabel, value: true, danger: true }])) === true;

// ============================================================
// ナビゲーション
// ============================================================
const navStack = [];
function trackNav() {
  const h = location.hash || '#/';
  if (navStack.length > 1 && navStack[navStack.length - 2] === h) navStack.pop();
  else if (navStack[navStack.length - 1] !== h) navStack.push(h);
}
function goBack(fallback) {
  if (navStack.length > 1) history.back();
  else { navStack.pop(); location.replace(fallback); }
}
const go = (h) => { location.hash = h; };

function setBar({ title, back, actions = [] }) {
  titleEl.textContent = title;
  document.title = `${title} - ${APP_NAME}`;
  backBtn.hidden = !back;
  backBtn.onclick = back ? () => goBack(back) : null;
  actionsEl.innerHTML = '';
  for (const a of actions) {
    const b = document.createElement('button');
    b.className = 'bar-btn' + (a.active ? ' active' : '') + (a.cls ? ' ' + a.cls : '');
    b.textContent = a.label;
    if (a.id) b.id = a.id;
    b.onclick = a.onClick;
    actionsEl.appendChild(b);
  }
}

let routeToken = 0;
let viewRefresh = null; // 他の人の変更を受信したときの画面更新（未設定なら画面を再表示）
async function route() {
  updateLoginBanner();
  trackNav();
  runCleanup();
  viewRefresh = null;
  const token = ++routeToken;
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  const q = new URLSearchParams(qs || '');
  const p = path.split('/').filter(Boolean);
  document.body.dataset.view = p[0] || 'home';
  window.scrollTo(0, 0);
  const stale = () => token !== routeToken;
  try {
    if (!p.length) await viewHome(stale);
    else if (p[0] === 'p') await viewProject(p[1], p[2] || 'drawings', stale);
    else if (p[0] === 'd') await viewDrawing(p[1], q, stale);
    else if (p[0] === 'i') await viewItem(p[1], stale);
    else if (p[0] === 'r') await viewReport(p[1], stale);
    else await viewHome(stale);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="empty">エラーが発生しました<br><small>${esc(e.message)}</small></div>`;
  }
}

// 図面の並び順（order があればそれを優先、なければ取り込み順）
const drawingKey = (d) => d.order ?? d.createdAt;
const sortDrawings = (list) => list.sort((a, b) => drawingKey(a) - drawingKey(b));

async function moveDrawing(d, dir) {
  const list = sortDrawings(await db.by('drawings', 'projectId', d.projectId));
  const i = list.findIndex((x) => x.id === d.id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return toast(dir < 0 ? 'すでに先頭です' : 'すでに最後です');
  [list[i], list[j]] = [list[j], list[i]];
  for (let k = 0; k < list.length; k++) {
    if (list[k].order !== k) { list[k].order = k; await db.put('drawings', list[k]); }
  }
}

async function touchProject(pid) {
  const p = await db.get('projects', pid);
  if (p) { p.updatedAt = Date.now(); await db.put('projects', p); }
}

// ============================================================
// 画面: 現場一覧
// ============================================================
async function viewHome(stale) {
  const [projects, allItems] = await Promise.all([db.all('projects'), db.all('items')]);
  if (stale()) return;
  listState.clear();
  const items = worksOf(allItems);
  setBar({ title: '現場一覧', actions: [HELP_BTN, ...(cloud.isConfigured() ? [{ label: '☁', onClick: cloudMenu }] : []), { label: '⋯', onClick: homeMenu }] });
  projects.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const cnt = {};
  items.forEach((i) => {
    const c = (cnt[i.projectId] ??= { total: 0, done: 0, ng: 0 });
    c.total++;
    if (i.status === 'done') c.done++;
    if (i.status === 'ng') c.ng++;
  });
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  app.innerHTML = `
    ${cloudLineHtml()}
    ${!standalone && /iPhone|iPad/.test(navigator.userAgent) ? `<div class="tip">📲 Safari の共有ボタン →「ホーム画面に追加」でアプリとして使えます。データの保持も安定します。</div>` : ''}
    <div class="list">
      ${projects.length ? projects.map((p) => {
        const c = cnt[p.id] || { total: 0, done: 0, ng: 0 };
        return `<a class="card" href="#/p/${esc(p.id)}">
          <div class="card-main"><div class="card-title">${esc(p.name)}</div>
          <div class="card-sub">${p.cloud ? '☁ ' : ''}${esc(p.address || '')}</div>
          ${!p.cloud && cloud.hasSession() ? `<button class="up-btn" data-up="${esc(p.id)}">☁ まだ${esc(cloudWord())}にありません。押すと保存して、スマホなどでも見られます</button>` : ''}</div>
          <div class="card-meta">${progressHtml(c)}</div></a>`;
      }).join('') : `<div class="empty">現場がまだありません。<br>右下の「＋ 新規現場」から作成してください。${PRACTICE ? '' : '<br><br><button class="btn" id="toPractice">はじめての方は、見本で練習できます</button>'}</div>`}
    </div>
    <div id="cloudNew"></div>
    <button class="fab" id="newProject">＋ 新規現場</button>`;
  if ($('#toPractice')) $('#toPractice').onclick = openHelp;
  // まだクラウドにない現場を保存する
  app.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', async (e) => {
    e.preventDefault(); e.stopPropagation();
    try {
      const x = await pickCloud('どこに保存しますか'); if (!x) return;
      b.disabled = true; toast(`${x.name} に保存中…（写真が多いと時間がかかります）`, 0);
      await cloud.linkProject(b.dataset.up, x.id);
      toast(`${x.name} に保存しました。スマホなどでは ☁ →「${x.name} の現場を開く」で入れられます`, 6000);
      route();
    } catch (err) { b.disabled = false; toast(`保存できませんでした: ${err.message}`, 6000); }
  }));
  // クラウドにあって、この端末にまだない現場を知らせる（保存先ごとに 1 つ）
  for (const x of cloud.providers().filter((v) => v.hasSession())) {
    cloud.listCloudProjects(x.id).then((list) => {
      if (stale()) return;
      const linked = new Set(projects.filter((p) => p.cloud).map((p) => p.cloud.folderId));
      const n = list.filter((e) => !linked.has(e.folderId)).length;
      const box = $('#cloudNew'); if (!box || !n) return;
      const b = document.createElement('button');
      b.className = 'tip cloud-new';
      b.textContent = `☁ ${x.name} に、この端末にまだない現場が ${n} 件あります。押すと選んで入れられます`;
      b.onclick = () => openCloudPicker(x);
      box.append(b);
      app.querySelector('.list')?.before(box);
    }).catch(() => {});
  }
  $('#newProject').onclick = async () => {
    const v = await formSheet('新規現場', [
      { k: 'name', label: '現場名', ph: '例: ○○ビル新築工事' },
      { k: 'address', label: '住所・メモ' },
    ], '作成');
    if (!v || !v.name.trim()) return;
    const now = Date.now();
    const p = { id: uid(), name: v.name.trim(), address: v.address.trim(), createdAt: now, updatedAt: now };
    await db.put('projects', p);
    navigator.storage?.persist?.();
    go(`#/p/${p.id}`);
  };
}

function progressHtml(c) {
  const pct = c.total ? Math.round((c.done / c.total) * 100) : 0;
  return `<div class="prog-text">${c.done}/${c.total} 完了${c.ng ? ` <span class="badge ng">是正 ${c.ng}</span>` : ''}</div>
    <div class="prog"><i style="width:${pct}%"></i></div>`;
}

// 使い方・練習（help.js）。練習・困ったときの答え・図解の説明書（PDF）の入口は、ここ 1 つ
const openHelp = () => helpSheet({ openSheet, actionSheet, toast, go, projectMenu, exportCsv, exportBackup, importBackup, showUsage, cloudMenu });
const HELP_BTN = { label: '使い方・練習', cls: 'pill', onClick: openHelp };
const HELP_SUB = { ...HELP_BTN, cls: 'pill hp-pill' };   // 現場・図面・扉の画面。せまい画面では「⋯」の中から
const HELP_MENU = { label: '使い方・練習', value: 'help' };

async function homeMenu() {
  const a = await actionSheet(null, [
    HELP_MENU,
    ...(cloud.isConfigured() ? [{ label: cloud.providers().length > 1 ? '☁ クラウドに保存（連携）' : '☁ OneDrive 連携', value: 'cloud' }] : []),
    ...(PRACTICE ? [] : [{ label: '全データをバックアップ', value: 'backup' }, { label: 'バックアップから復元', value: 'restore' }]),   // 練習の置き場所は毎回空になるので、本物を入れさせない
    { label: '使用容量を確認', value: 'usage' },
  ]);
  if (a === 'help') openHelp();
  if (a === 'cloud') cloudMenu();
  if (a === 'backup') exportBackup();
  if (a === 'restore') importBackup();
  if (a === 'usage') showUsage();
}
async function showUsage() {
  const est = await navigator.storage?.estimate?.();
  const persisted = await navigator.storage?.persisted?.();
  if (!est) return toast('この端末では確認できません');
  const mb = (n) => (n / 1024 / 1024).toFixed(1) + 'MB';
  toast(`使用量 ${mb(est.usage)} / 上限目安 ${mb(est.quota)}${persisted ? '（保護済み）' : ''}`, 4000);
}

// ============================================================
// 画面: 現場（図面一覧 / 項目一覧）
// ============================================================
// 一覧・履歴の検索と絞り込み。扉を開いて戻ったときや、ほかの端末の直しが届いたときに、続きから見られるように残す（現場一覧に戻るまで）
const listState = new Map();
const stateOf = (key, init) => { if (!listState.has(key)) listState.set(key, { ...init, y: 0 }); return listState.get(key); };
async function viewProject(id, tab, stale) {
  const p = await db.get('projects', id);
  if (!p) return go('#/');
  const [drawings, allItems] = await Promise.all([db.by('drawings', 'projectId', id), db.by('items', 'projectId', id)]);
  const items = worksOf(allItems), logs = allItems.filter(isLog);
  if (stale()) return;
  setBar({ title: p.name, back: '#/', actions: [HELP_SUB, { label: '⋯', onClick: () => projectMenu(p) }] });
  sortDrawings(drawings);
  const pinCount = {}, devCount = {};
  items.forEach((i) => { const c = isDev(i) ? devCount : pinCount; c[i.drawingId] = (c[i.drawingId] || 0) + 1; });

  app.innerHTML = `
    ${p.cloud ? cloudLineHtml(p.cloud.provider) : ''}
    <div class="quick">
      <button type="button" class="btn" data-quick="pdf"><i>📄</i><span>報告書・日報を作成</span></button>
      <button type="button" class="btn" data-quick="report"><i>🖼</i><span>写真付きレポートを見る</span></button>
      <button type="button" class="btn" data-quick="goods"><i>🔩</i><span>使う商品の一覧</span></button>
    </div>
    <div class="tabs">
      <button data-tab="drawings" class="${tab === 'drawings' ? 'active' : ''}">図面 <small>${drawings.length}</small></button>
      <button data-tab="list" class="${tab === 'list' ? 'active' : ''}">一覧 <small>${items.length}</small></button>
      <button data-tab="log" class="${tab === 'log' ? 'active' : ''}">履歴 <small>${logs.length}</small></button>
    </div>
    <div id="tabBody"></div>`;
  app.querySelectorAll('[data-quick]').forEach((b) => {
    b.onclick = async () => {
      const k = b.dataset.quick;
      if (k === 'report') go(`#/r/${id}`);
      else if (k === 'goods') showGoodsList(id);
      else reportDialog((await db.get('projects', id)) || p);   // 画面を開いたあとに、名前が変わっていることがある
    };
  });
  app.querySelectorAll('[data-tab]').forEach((b) => {
    b.onclick = () => { navStack.pop(); location.replace(`#/p/${id}/${b.dataset.tab}`); };
  });
  const body = $('#tabBody');

  if (tab === 'drawings') {
    body.innerHTML = `
      <div class="grid">
        ${drawings.map((d) => `
          <a class="dcard" href="#/d/${esc(d.id)}">
            <div class="dthumb"><img src="${objUrl(d.thumb || d.blob)}" alt="" loading="lazy"></div>
            <div class="dinfo"><div class="dname">${esc(d.name)}</div><div class="dsub">GATE ${pinCount[d.id] || 0}${devCount[d.id] ? ` ・ 機器 ${devCount[d.id]}` : ''}</div></div>
            <button class="dmenu" data-id="${esc(d.id)}" aria-label="メニュー">⋯</button>
          </a>`).join('')}
      </div>
      ${drawings.length ? '' : `<div class="empty">図面がありません。<br>PDF・画像・カメラ撮影で取り込めます。</div>`}
      <button class="fab" id="importBtn">＋ 図面を取り込む</button>`;
    $('#importBtn').onclick = () => importDrawings(id);
    body.querySelectorAll('.dmenu').forEach((b) => {
      b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        drawingMenu(drawings.find((d) => d.id === b.dataset.id), () => route());
      };
    });
  } else if (tab === 'log') {
    await logTab(body, id, stale);
  } else {
    await listTab(body, id, stale);
  }
}
// 一覧・履歴の画面が使う、現場の中身
async function projectData(id) {
  const [p, drawings, allItems, photos] = await Promise.all([db.get('projects', id), db.by('drawings', 'projectId', id), db.by('items', 'projectId', id), db.by('photos', 'projectId', id)]);
  const photoCount = {};
  photos.forEach((ph) => { photoCount[ph.itemId] = (photoCount[ph.itemId] || 0) + 1; });
  return { p, drawings, allItems, items: worksOf(allItems), logs: allItems.filter(isLog).sort(logNew), photoCount };
}
// 開いた画面のまま、中身だけを新しくする（検索の欄は作り直さないので、打っている途中でも文字が消えない）
function refreshTab(id, S, stale, apply) {
  viewRefresh = async () => {
    const D = await projectData(id);
    if (stale()) return;
    if (!D.p) return route();
    titleEl.textContent = D.p.name;
    for (const [k, n] of [['drawings', D.drawings.length], ['list', D.items.length], ['log', D.logs.length]]) app.querySelector(`[data-tab="${k}"] small`).textContent = n;
    apply(D);
  };
  onCleanup(() => { S.y = window.scrollY; });
  window.scrollTo(0, S.y);
}

// 現場の「一覧」
async function listTab(body, id, stale) {
  const S = stateOf(`${id}/list`, { q: '', s: '', t: '' });
  let D = await projectData(id);
  if (stale() || !D.p) return;
  body.innerHTML = `
      <div class="filter">
        <input type="search" id="q" placeholder="符号・室名・型番・メモで検索" value="${esc(S.q)}">
        <div class="tabs kinds" id="kinds" hidden>${[['', 'すべて'], ['door', '扉'], ['dev', '機器']].map(([v, l]) => `<button data-t="${v}">${l} <small></small></button>`).join('')}</div>
        <div class="chips" id="chips">
          <button class="chip" data-s="">すべて</button>
          ${STATUSES.map((s) => `<button class="chip" data-s="${s.v}" style="--c:${s.color}">${s.label}</button>`).join('')}
        </div>
      </div>
      <div class="rows" id="rows"></div>`;
  let hay, dName, logN;
  const prep = () => {
    dName = Object.fromEntries(D.drawings.map((d) => [d.id, d.name]));
    logN = {};
    D.logs.forEach((l) => { const c = (logN[l.of] ??= { n: 0, open: 0 }); c.n++; if (logRes(l).v === 'open') c.open++; });
    // 検索の対象: 入力欄の中身と、図面の名前・つながる扉（機器）の符号
    hay = new Map(D.items.map((i) => [i.id, [...fieldsOf(i).filter((f) => !f.check && !f.doors).map((f) => (f.status ? statusOf(i.status).label : f.swing ? swingWords(i, f.k) : valOf(f, i) ?? '')), dName[i.drawingId] || '', linkText(i, D.allItems), goodsText(i)].join('\n').toLowerCase()]));
    const devN = devsOf(D.items).length;
    $('#kinds').hidden = !devN; if (!devN) S.t = '';
    $('#kinds').querySelectorAll('small').forEach((el, k) => { el.textContent = [D.items.length, D.items.length - devN, devN][k]; });
  };
  const render = () => {
    const { items, allItems, photoCount } = D, q = S.q.trim().toLowerCase();
    $('#chips').querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c.dataset.s === S.s));
    $('#kinds').querySelectorAll('button').forEach((c) => c.classList.toggle('active', c.dataset.t === S.t));
    const list = items
      .filter((i) => !S.s || (i.status || 'todo') === S.s)
      .filter((i) => !S.t || isDev(i) === (S.t === 'dev'))
      .filter((i) => !q || hay.get(i.id).includes(q))
      .sort((a, b) => isDev(a) - isDev(b) || natural(a.code, b.code));
    $('#rows').innerHTML = list.length ? list.map((i) => {
      const s = statusOf(i.status);
      return `<a class="row-item" href="#/i/${esc(i.id)}">
        <span class="dot ${isDev(i) ? 'dev' : ''}" style="--c:${s.color}"></span>
        <div class="ri-main"><div class="ri-title">${esc(i.code || noCode(i))} <small>${esc((isDev(i) ? [i.kind, [i.maker, i.model].filter(Boolean).join(' ')] : [i.kind, i.openType]).filter(Boolean).join(' / '))}</small></div>
        <div class="ri-sub">${esc([i.room, isDev(i) && linkText(i, allItems) && `扉 ${linkText(i, allItems)}`, dName[i.drawingId]].filter(Boolean).join(' ・ '))}</div></div>
        <div class="ri-meta"><span class="st" style="--c:${s.color}">${s.label}</span>${photoCount[i.id] ? `<small>📷${photoCount[i.id]}</small>` : ''}${logN[i.id] ? `<small class="${logN[i.id].open ? 'log-open-n' : ''}">履歴${logN[i.id].n}${logN[i.id].open ? ' 対応中' : ''}</small>` : ''}</div>
      </a>`;
    }).join('') : `<div class="empty">該当する項目がありません${items.length ? '' : '。<br>図面を開いて「＋追加」で置きます。'}</div>`;
  };
  $('#q').addEventListener('input', (e) => { S.q = e.target.value; render(); });
  $('#chips').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) { S.s = b.dataset.s; render(); } });
  $('#kinds').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { S.t = b.dataset.t; render(); } });
  prep(); render();
  refreshTab(id, S, stale, (n) => { D = n; prep(); render(); });
}

// 現場の「履歴」: 全部の扉・機器の不具合対応と交換。新しい順か、扉ごと（回数の多い順）
async function logTab(body, id, stale) {
  const S = stateOf(`${id}/log`, { q: '', s: '', order: 'new' });
  let D = await projectData(id);
  if (stale() || !D.p) return;
  let by, same;
  const prep = () => { by = new Map(D.items.map((i) => [i.id, i])); same = {}; D.logs.forEach((l) => (same[l.of] ??= []).push(l)); };
  prep();
  const code = (l) => { const i = by.get(l.of); return i ? i.code || noCode(i) : `${l.ofCode || '(符号なし)'}（消した${l.ofDev ? '機器' : '扉'}）`; };
  const room = (l) => by.get(l.of)?.room || '';
  if (!D.logs.length) {
    body.innerHTML = '<div class="empty">履歴はまだありません。<br>図面で扉や機器を押し、「不具合・交換の履歴」の「＋ 記録」で残せます。</div>';
    return;
  }
  body.innerHTML = `<div class="filter">
      <input type="search" id="q" placeholder="符号・室名・不具合・品番で検索" value="${esc(S.q)}">
      <div class="tabs kinds" id="order"><button data-o="new">新しい順</button><button data-o="item">扉・機器ごと（多い順）</button></div>
      <div class="chips" id="chips"><button class="chip" data-s="">すべて</button>
        ${LOG_RES.map((x) => `<button class="chip" data-s="${x.v}" style="--c:${x.color}">${x.label} <span></span></button>`).join('')}
        <button class="chip" data-s="ex">交換</button></div>
    </div>
    <div id="rows"></div>
    <div class="bottom-actions"><button class="btn" id="logCsv">履歴を CSV（Excel）で出力</button></div>`;
  const card = (l, head) => logCard(l, same[l.of], D.photoCount[l.id], head ? [code(l), room(l)].filter(Boolean).join(' ') : '');
  const render = () => {
    const q = S.q.trim().toLowerCase(), fs = S.s;
    $('#order').querySelectorAll('button').forEach((x) => x.classList.toggle('active', x.dataset.o === S.order));
    $('#chips').querySelectorAll('.chip').forEach((x) => { x.classList.toggle('on', x.dataset.s === fs); const n = x.querySelector('span'); if (n) n.textContent = D.logs.filter((l) => logRes(l).v === x.dataset.s).length; });
    const list = D.logs.filter((l) => (!fs || (fs === 'ex' ? logActs(l).includes('交換') : logRes(l).v === fs))
      && (!q || [code(l), room(l), l.trouble, logAct(l), l.note, l.by].join('\n').toLowerCase().includes(q)));
    const groups = {};
    list.forEach((l) => (groups[l.of] ??= []).push(l));
    $('#rows').innerHTML = !list.length ? '<div class="empty">該当する履歴がありません</div>'
      : S.order === 'new' ? `<div class="log-list">${list.map((l) => card(l, true)).join('')}</div>`
        : Object.values(groups).sort((a, b) => b.length - a.length || natural(code(a[0]), code(b[0])))
          .map((g) => `<h3 class="log-group">${esc([code(g[0]), room(g[0])].filter(Boolean).join(' '))} <small>${g.length} 回</small></h3><div class="log-list">${g.map((l) => card(l)).join('')}</div>`).join('');
  };
  $('#q').addEventListener('input', (e) => { S.q = e.target.value; render(); });
  $('#order').addEventListener('click', (e) => { const b = e.target.closest('[data-o]'); if (!b) return; S.order = b.dataset.o; render(); });
  $('#chips').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (!b) return; S.s = b.dataset.s; render(); });
  $('#rows').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-log]'); if (!b) return;
    const l = D.logs.find((x) => x.id === b.dataset.log);
    if (by.has(l.of)) return go(`#/i/${l.of}?log=${l.id}`);
    // 前の版のアプリなどで扉だけが消されたもの。記録は残しておき、いらなければここで消せる
    if (await confirmSheet(`${code(l)} の履歴です。扉・機器がもうないので、開けません。この履歴を削除しますか？`, '履歴を削除')) { await deleteItem(l.id); route(); }
  });
  $('#logCsv').onclick = () => exportLogCsv(D.p, D.logs, code, room);
  render();
  refreshTab(id, S, stale, (n) => { if (!n.logs.length) return route(); D = n; prep(); render(); });
}
// 履歴の 1 件（押すと開く）
function logCard(l, logs, photos, head) {
  const x = logRes(l), n = logTimes(l, logs), act = logAct(l);
  return `<button type="button" class="log" data-log="${esc(l.id)}" style="--c:${x.color}">
    <span class="log-top"><b>${esc(logDate(l))}</b>${head ? `<span class="log-head">${esc(head)}</span>` : ''}<span class="st">${x.label}</span>${n ? `<span class="log-n">同じ不具合 ${n}回目</span>` : ''}${photos ? `<small>📷${photos}</small>` : ''}</span>
    ${l.trouble ? `<span class="log-t">${esc(l.trouble)}</span>` : ''}
    ${act || l.note ? `<span class="log-a">${act ? `<b>${esc(act)}</b>` : ''}${act && l.note ? '　' : ''}${esc(l.note)}</span>` : ''}
  </button>`;
}

async function projectMenu(p) {
  p = (await db.get('projects', p.id)) || p;   // 画面を開いたあとに変わっていることがある
  const cl = p.cloud ? cloud.provider(p.cloud.provider) : null;   // この現場の保存先
  const a = await actionSheet(p.name, [
    ...(!cloud.isConfigured() ? [] : p.cloud
      ? [{ label: `☁ ${cl?.name} のフォルダを開く${cl?.canShare ? '（共有設定）' : ''}`, value: 'odopen' }, { label: '☁ 今すぐ同期', value: 'sync' }, { label: '☁ この端末の写真の容量を空ける', value: 'free' }]
      : [{ label: cloud.providers().length > 1 ? '☁ クラウドに保存' : '☁ OneDrive に保存（チームで共有）', value: 'link' }]),
    { label: '一覧をCSVで出力', value: 'csv' },
    ...(PRACTICE ? [] : [{ label: 'この現場をバックアップ', value: 'backup' }]),
    { label: '現場情報を編集', value: 'edit' },
    HELP_MENU,
    { label: '現場を削除', value: 'delete', danger: true },
  ]);
  if (a === 'help') openHelp();
  if (a === 'odopen') {
    if (p.cloud.webUrl) window.open(p.cloud.webUrl, '_blank');
    else toast(`フォルダの場所を取得できませんでした。${cl?.name} のアプリで「LOCKSMITH GATE」フォルダを開いてください`, 5000);
  }
  if (a === 'sync') syncNow(cl);
  if (a === 'free') {
    if (!confirm(`${cl?.name} に送り終えた写真を、この端末からだけ消して容量を空けます。\n小さい見本は残り、写真を開いたときに ${cl?.name} から取ってきます（電波が必要です）。よろしいですか？`)) return;
    const n = await cloud.freePhotos(p.id);
    toast(n ? `${n} 枚分の容量を空けました` : '空けられる写真はありませんでした（まだ送っていない写真は残します）', 4000);
  }
  if (a === 'link') {
    const x = await pickCloud('どこに保存しますか', true);
    if (!x) return;
    if (!x.hasSession()) return cloudMenu(x);
    try {
      toast(`${x.name} に保存中…（写真が多いと時間がかかります）`, 0);
      await cloud.linkProject(p.id, x.id);
      toast(x.canShare ? `${x.name} に保存しました。共有するには「${x.name} のフォルダを開く」から共有してください` : `${x.name} に保存しました。同じアカウントでログインしたほかの端末でも開けます`, 6000);
    } catch (e) {
      toast(`保存できませんでした: ${e.message}`, 6000);
    }
    route();
  }
  if (a === 'csv') exportCsv(p);
  if (a === 'backup') exportBackup(p);
  if (a === 'edit') {
    const v = await formSheet('現場情報', [
      { k: 'name', label: '現場名', value: p.name },
      { k: 'address', label: '住所・メモ', value: p.address },
    ]);
    if (!v || !v.name.trim()) return;
    Object.assign(p, { name: v.name.trim(), address: v.address.trim(), updatedAt: Date.now() });
    await db.put('projects', p);
    route();
  }
  if (a === 'delete') {
    if (p.cloud) {
      const n = await cloud.unsent(p.id);
      if (!(await confirmSheet(`「${p.name}」をこの端末から外します。${cl?.name} のデータは残ります（完全に消すときは ${cl?.name} でフォルダを削除してください）。${n ? `\n⚠ まだ ${cl?.name} に送っていない変更が ${n} 件あります。いま外すと、その変更は消えます。「☁ 今すぐ同期」で送ってから外してください。` : ''}`, 'この端末から外す'))) return;
      await deleteProject(p.id, { localOnly: true });
      toast('この端末から外しました');
      return location.replace('#/');
    }
    if (!(await confirmSheet(`「${p.name}」の図面・項目・写真をすべて削除します。元に戻せません。`))) return;
    await deleteProject(p.id);
    toast('削除しました');
    location.replace('#/');
  }
}

async function drawingMenu(d, after) {
  const a = await actionSheet(d.name, [
    { label: '名前を変更', value: 'rename' },
    { label: '◀ 前へ移動（並び順）', value: 'up' },
    { label: '▶ 後ろへ移動（並び順）', value: 'down' },
    HELP_MENU,
    { label: '図面を削除', value: 'delete', danger: true },
  ]);
  if (a === 'help') openHelp();
  if (a === 'up' || a === 'down') {
    await moveDrawing(d, a === 'up' ? -1 : 1);
    after?.();
  }
  if (a === 'rename') {
    const v = await formSheet('図面名', [{ k: 'name', label: '名前', value: d.name }]);
    if (!v || !v.name.trim()) return;
    const cur = await db.get('drawings', d.id); if (!cur) return;
    d.name = cur.name = v.name.trim();
    await db.put('drawings', cur);
    after?.();
  }
  if (a === 'delete') {
    const n = (await db.by('items', 'drawingId', d.id)).length;
    if (!(await confirmSheet(`「${d.name}」${n ? `と配置済みの ${n} 件（写真・履歴を含む）` : ''}を削除します。${await sharedNote(d.projectId)}`))) return;
    await deleteDrawing(d.id);
    toast('削除しました');
    if (location.hash.startsWith('#/d/')) location.replace(`#/p/${d.projectId}`);
    else after?.();
  }
}

// ---------- 図面の取り込み ----------
async function importDrawings(projectId) {
  const files = await pickFiles({ accept: 'image/*,application/pdf', multiple: true });
  if (!files.length) return;
  let added = 0;
  try {
    for (const f of files) {
      const base = f.name.replace(/\.[^.]+$/, '') || '図面';
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        added += await importPdf(projectId, f, base);
      } else {
        toast(`取り込み中… ${f.name}`, 0);
        const img = await loadImageFromBlob(f);
        await addDrawing(projectId, base === 'image' ? `図面 ${new Date().toLocaleDateString('ja-JP')}` : base, img);
        added++;
      }
    }
    toast(`${added} 枚の図面を取り込みました`);
  } catch (e) {
    console.error(e);
    toast(`取り込みに失敗しました: ${e.message}`, 5000);
  }
  await touchProject(projectId);
  if (location.hash.startsWith(`#/p/${projectId}`)) route();
}

async function addDrawing(projectId, name, source) {
  const full = await resizeToBlob(source, MAX_DRAWING, 'image/jpeg', 0.9);
  const thumb = await resizeToBlob(source, 480, 'image/jpeg', 0.8);
  await db.put('drawings', {
    id: uid(), projectId, name, blob: full.blob, thumb: thumb.blob,
    width: full.width, height: full.height, createdAt: Date.now(),
  });
}

async function loadPdfJs() {
  if (window.pdfjsLib) return window.pdfjsLib;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PDFJS;
    s.onload = resolve;
    s.onerror = () => reject(new Error('PDF読み込み機能を取得できませんでした'));
    document.head.appendChild(s);
  });
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  return window.pdfjsLib;
}

async function importPdf(projectId, file, base) {
  toast('PDFを読み込み中…', 0);
  const pdfjs = await loadPdfJs();
  // cMap = 文字を埋め込んでいない日本語の PDF を読むための表（ないと室名などの日本語が消える）
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer(), cMapUrl: PDFJS_CMAPS, cMapPacked: true, isEvalSupported: false }).promise;
  for (let n = 1; n <= pdf.numPages; n++) {
    toast(`PDFを変換中… ${n} / ${pdf.numPages} ページ`, 0);
    const page = await pdf.getPage(n);
    const vp1 = page.getViewport({ scale: 1 });
    const scale = Math.min(MAX_DRAWING / Math.max(vp1.width, vp1.height), Math.sqrt(MAX_AREA / (vp1.width * vp1.height)));
    const vp = page.getViewport({ scale });
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width);
    c.height = Math.floor(vp.height);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    await addDrawing(projectId, pdf.numPages > 1 ? `${base} (${n})` : base, c);
    c.width = c.height = 0;
    page.cleanup();
  }
  const n = pdf.numPages;
  await pdf.destroy();
  return n;
}

// ============================================================
// 図面ビューア（パン・ピンチズーム）
// ============================================================
function createViewer(stage, content, W, H, { onTap, onPin, onPinDrag, onTipDrag, onPan } = {}) {
  let s = 1, tx = 0, ty = 0, minS = 0.05, maxS = 10, still = 0;
  content.style.width = W + 'px';
  content.style.height = H + 'px';
  const apply = () => {
    content.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${s})`;
    content.style.setProperty('--inv', 1 / s);
    // 動かしている間だけ軽い描き方にし、止まったら今の倍率で描き直す（付けたままだと、大きくしたときに線や札がぼやける）
    content.style.willChange = 'transform';
    clearTimeout(still); still = setTimeout(() => { content.style.willChange = 'auto'; }, 200);
  };
  const rect = () => stage.getBoundingClientRect();
  function fit() {
    const r = rect();
    s = Math.min(r.width / W, r.height / H) * 0.96;
    minS = s * 0.5;
    maxS = Math.max(s * 25, 3);
    tx = (r.width - W * s) / 2;
    ty = (r.height - H * s) / 2;
    apply();
  }
  function zoomAt(f, cx, cy) {
    const ns = clamp(s * f, minS, maxS);
    const px = (cx - tx) / s, py = (cy - ty) / s;
    s = ns; tx = cx - px * s; ty = cy - py * s;
    apply();
  }
  function centerOn(nx, ny, scale) {
    const r = rect();
    s = clamp(scale, minS, maxS);
    tx = r.width / 2 - nx * W * s;
    ty = r.height / 2 - ny * H * s;
    apply();
  }
  const pts = new Map();
  let g = null;
  let lastTap = 0;
  const local = (e) => { const r = rect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  // 指している先（矢印の先・線の先の丸）。重なっているときは、いちばん近いものをつかむ
  const tipAt = (e, p) => {
    if (!onTipDrag || !e.target.closest('.ptip')) return null;
    return document.elementsFromPoint(e.clientX, e.clientY).filter((t) => t.matches('.ptip') && stage.contains(t)).map((t) => {
      const ox = tx + (parseFloat(t.style.left) / 100) * W * s - p.x, oy = ty + (parseFloat(t.style.top) / 100) * H * s - p.y;
      return { id: t.dataset.tip, ox, oy, d: Math.hypot(ox, oy) };
    }).sort((a, b) => a.d - b.d)[0] || null;
  };
  // つかんだ所と先とのずれ（ox, oy）を保って動かす（つかんだだけで先が飛ばないように）
  const dragTo = (p, done) => {
    if (g.type === 'tip') onTipDrag(g.tip.id, (p.x + g.tip.ox - tx) / s / W, (p.y + g.tip.oy - ty) / s / H, done);
    else onPinDrag(g.pin, (p.x - tx) / s / W, (p.y - ty) / s / H, done, s * W);
  };

  stage.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    stage.setPointerCapture?.(e.pointerId);
    pts.set(e.pointerId, local(e));
    if (pts.size === 1) {
      const p = local(e);
      g = { type: 'pan', sx: p.x, sy: p.y, tx, ty, moved: false, fresh: true, t: Date.now(), pin: e.target.closest('.pin')?.dataset.id };
      if (g.pin && onPinDrag && !e.target.closest('.off')) g.type = 'pin';   // 番号の札をつかんだ: 動かせば札が動く（扉の位置はそのまま）。薄い札は押して開くだけで、動かすと図面が動く
      else if (!g.pin && (g.tip = tipAt(e, p))) g.type = 'tip';   // 指している先をつかんだ: 先だけが動く（札はそのまま）
    } else if (pts.size === 2) {
      if ((g?.type === 'pin' || g?.type === 'tip') && g.moved) dragTo(pts.values().next().value, true);   // 動かしている途中で 2 本目の指: そこまでで決める
      const [a, b] = [...pts.values()];
      g = { type: 'pinch', d: dist(a, b) || 1, m: mid(a, b), s, tx, ty };
    }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !g) return;
    pts.set(e.pointerId, local(e));
    if (g.type === 'pinch' && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const nm = mid(a, b);
      const px = (g.m.x - g.tx) / g.s, py = (g.m.y - g.ty) / g.s;
      s = clamp((g.s * dist(a, b)) / g.d, minS, maxS);
      tx = nm.x - px * s; ty = nm.y - py * s;
      apply();
    } else if (g.type === 'pin' || g.type === 'tip') {
      const p = local(e);
      if (!g.moved && Math.hypot(p.x - g.sx, p.y - g.sy) > 8) g.moved = true;
      if (g.moved) dragTo(p, false);
    } else if (g.type === 'pan') {
      const p = local(e);
      const dx = p.x - g.sx, dy = p.y - g.sy;
      if (!g.moved && Math.hypot(dx, dy) > 8) g.moved = true;
      if (g.moved) { tx = g.tx + dx; ty = g.ty + dy; apply(); }
      // 図面をつかんで動かした（1 回につき 1 度だけ知らせる）。指は、二本指の拡大の置き始めと間違えないよう、少し長く動いてから
      if (g.moved && g.fresh && Math.hypot(dx, dy) > (e.pointerType === 'mouse' ? 8 : 24)) { g.fresh = false; onPan?.(); }
    }
  });
  const end = (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = local(e);
    pts.delete(e.pointerId);
    if (g?.type === 'tip' && !g.moved) g.type = 'pan';   // 先を押しただけなら、図面を押したのと同じ
    if (g?.type === 'pin' || g?.type === 'tip') {
      if (g.moved) dragTo(p, true);
      else if (e.type === 'pointerup') onPin?.(g.pin);
    } else if (g?.type === 'pan' && !g.moved && e.type === 'pointerup' && Date.now() - g.t < 600) {
      if (g.pin) onPin?.(g.pin);
      else {
        const nx = (p.x - tx) / s / W, ny = (p.y - ty) / s / H;
        const now = Date.now();
        const handled = onTap?.(nx, ny);
        // 何もしないタップを素早く2回 → ズーム
        if (!handled) {
          if (now - lastTap < 320) { zoomAt(2, p.x, p.y); lastTap = 0; } else lastTap = now;
        }
      }
    }
    if (pts.size === 1 && g?.type === 'pinch') {
      const [q] = [...pts.values()];
      g = { type: 'pan', sx: q.x, sy: q.y, tx, ty, moved: true };
    } else if (pts.size === 0) g = null;
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = local(e);
    zoomAt(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
  }, { passive: false });
  fit();
  return {
    fit,
    centerOn,
    zoom: (f) => { const r = rect(); zoomAt(f, r.width / 2, r.height / 2); },
    visible: (nx, ny) => { const r = rect(); const X = tx + nx * W * s, Y = ty + ny * H * s; return X > 30 && Y > 30 && X < r.width - 30 && Y < r.height - 30; },
    get scale() { return s; },
  };
}

// ============================================================
// 画面: 図面（ピン配置）
// ============================================================
async function viewDrawing(id, q, stale) {
  const d = await db.get('drawings', id);
  if (!d) return go('#/');
  let items = await db.by('items', 'drawingId', id);
  if (stale()) return;
  let moveId = q.get('move');
  let moveLocal = false;            // 横の枠から「位置を変更」したとき（終わったら枠に戻る）
  const focusId = q.get('focus');
  let addMode = false, addKind = 'door', addDev = DEV_KINDS[0][0];
  let hideDev = false;
  const hidden = new Set();
  let pc = {};                      // 写真の枚数
  let bad = new Set();              // 履歴に「対応中」がある扉・機器
  let pane = null, paneId = null;
  const countPhotos = async () => {
    pc = {};
    (await db.by('photos', 'projectId', d.projectId)).forEach((ph) => { pc[ph.itemId] = (pc[ph.itemId] || 0) + 1; });
    bad = new Set((await db.by('items', 'projectId', d.projectId)).filter((x) => isLog(x) && logRes(x).v === 'open').map((x) => x.of));
  };
  await countPhotos();
  if (stale()) return;

  const ADD_HINT = { door: '扉の位置をタップ', dev: '', memo: 'メモを置く位置をタップ', text: '矢印の先（指したい所）をタップ' };
  const showAddBar = () => {
    $('#addBtn')?.classList.toggle('active', addMode);
    $('#addbar').hidden = !addMode; $('#stage').classList.toggle('placing', !!moveId || addMode);
    $('#addhint').textContent = addKind === 'dev' ? `${addDev}の位置をタップ` : ADD_HINT[addKind];
    $('#adddev').hidden = addKind !== 'dev';
    $('#adddev').querySelectorAll('[data-dk]').forEach((b) => b.classList.toggle('on', b.dataset.dk === addDev));
    $('#addbar').querySelectorAll('[data-k]').forEach((b) => b.classList.toggle('on', b.dataset.k === addKind));
  };
  const toggleAdd = () => { if (moveId) endMove(); addMode = !addMode; showAddBar(); };
  setBar({
    title: d.name,
    back: `#/p/${d.projectId}`,
    actions: moveId ? [] : [
      HELP_SUB,
      { label: '＋追加', id: 'addBtn', onClick: toggleAdd },
      { label: '⋯', onClick: () => drawingMenu(d, () => { titleEl.textContent = d.name; }) },
    ],
  });

  app.innerHTML = `
    <div class="dview" id="dview">
      <div class="dwrap">
        <div class="stage" id="stage"><div class="content" id="content">
          <img src="${objUrl(d.blob)}" draggable="false" alt="">
          <div class="pins" id="pins"></div>
        </div></div>
        <div class="hint" id="hint" ${moveId ? '' : 'hidden'}><span>新しい位置をタップ</span><button type="button" id="moveCancel">やめる</button></div>
        <div class="addbar" id="addbar" hidden>
          <div class="seg2"><button data-k="door">扉（GATE）</button><button data-k="dev">機器</button><button data-k="memo">メモ</button><button data-k="text">文字・矢印</button></div>
          <div class="adddev" id="adddev" hidden>${DEV_KINDS.map(([k]) => `<button data-dk="${k}">${k}</button>`).join('')}</div>
          <div class="addhint" id="addhint"></div>
        </div>
        <div class="floating">
          <div class="chips" id="chips"></div>
          <div class="zoom">
            <button data-z="in" aria-label="拡大">＋</button>
            <button data-z="out" aria-label="縮小">－</button>
            <button data-z="fit" aria-label="全体">⤢</button>
          </div>
        </div>
      </div>
      <aside class="dpanel item-page" id="dpanel" hidden></aside>
    </div>`;
  $('#addbar').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) { addKind = b.dataset.k; showAddBar(); } const k = e.target.closest('[data-dk]'); if (k) { addDev = k.dataset.dk; showAddBar(); } });

  const renderPins = () => {
    if (stale() || !$('#pins')) return;   // ほかの画面に移ったあとに呼ばれても何もしない
    const W = d.width, H = d.height;
    const isOff = (i) => isWork(i) && (hidden.has(i.status || 'todo') || (hideDev && isDev(i)));   // 下の色のボタンで外した状態: 薄く残す
    $('#stage').classList.toggle('placing', !!moveId || addMode);
    // 引き出し線（図面の大きさの SVG に描き、線の太さは拡大しても変わらない）と、扉の位置の点（文字は矢印）
    const draw = (shown, off) => { const led = shown.filter(hasLead); return (led.length ? `${leadSvg(led, W, H)}
      ${led.map((i) => (i.type === 'text'
        ? `<div class="ahead" style="left:${n01(i.x) * 100}%;top:${n01(i.y) * 100}%;--c:${markColor(i)};--a:${Math.atan2((i.y - i.ly) * H, (i.x - i.lx) * W)}rad"></div>`
        : `<div class="gdot" style="left:${n01(i.x) * 100}%;top:${n01(i.y) * 100}%;--c:${markColor(i)}"></div>`)).join('')}${moveId || off ? '' : led.map((i) => `<div class="ptip" data-tip="${esc(i.id)}" style="left:${n01(i.x) * 100}%;top:${n01(i.y) * 100}%"></div>`).join('')}` : '') + shown
      .map((i) => {
        const L = hasLead(i);
        const cls = ['pin', L ? 'lead' : '', tcls(i), i.id === moveId ? 'moving' : '', i.id === focusId ? 'focus' : '', i.id === paneId ? 'sel' : ''].join(' ');
        const style = `left:${n01(L ? i.lx : i.x) * 100}%;top:${n01(L ? i.ly : i.y) * 100}%;--c:${markColor(i)}`;
        if (i.type === 'text') return `<div class="${cls}" data-id="${esc(i.id)}" style="${style}"><span>${esc(i.note || '（文字）')}</span></div>`;
        const c = cmtOf(i), n = pc[i.id];
        return `<div class="${cls}" data-id="${esc(i.id)}" style="${style}"><span>${esc(i.code || '●')}</span>${n ? `<i class="pc">${n}</i>` : ''}${bad.has(i.id) ? '<i class="bad" title="対応中の不具合があります">!</i>' : ''}${c && !off ? `<div class="cmt">${esc(c)}</div>` : ''}</div>`;
      }).join(''); };
    // 薄い札を先に描き、濃い札が必ず上になる（重なったら濃い札が先に押せる）。開いている扉・動かしている扉は、外した状態でも見つけられる濃さにする
    const offs = items.filter(isOff), cur = (i) => i.id === paneId || i.id === moveId || i.id === focusId;
    $('#pins').innerHTML = `<div class="off">${draw(offs.filter((i) => !cur(i)), true)}</div><div class="off cur">${draw(offs.filter(cur), true)}</div>${draw(items.filter((i) => !isOff(i)))}`;
    $('#chips').innerHTML = STATUSES.map((s) => {
      const n = items.filter((i) => isWork(i) && (i.status || 'todo') === s.v).length;
      return `<button class="chip ${hidden.has(s.v) ? '' : 'on'}" data-s="${s.v}" style="--c:${s.color}">${s.label} <b>${n}</b></button>`;
    }).join('') + (items.some(isDev) ? `<button class="chip dev ${hideDev ? '' : 'on'}" data-dev>機器 <b>${devsOf(items).length}</b></button>` : '');
  };
  renderPins();
  viewRefresh = async () => {
    if (!(await db.get('drawings', id))) return location.replace(`#/p/${d.projectId}`);
    items = await db.by('items', 'drawingId', id);
    if (moveLocal && !items.some((i) => i.id === moveId)) endMove();   // ほかの端末で消された
    await countPhotos();
    renderPins();
    pane?.refresh();
  };
  $('#chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    if ('dev' in b.dataset) hideDev = !hideDev;
    else hidden.has(b.dataset.s) ? hidden.delete(b.dataset.s) : hidden.add(b.dataset.s);
    renderPins();
  });

  // ---- 図面の横（せまい画面では下）に情報と写真の枠を出す ----
  const putItem = (x) => { const k = items.findIndex((i) => i.id === x.id); if (k >= 0) items[k] = { ...x }; else items.push({ ...x }); };
  const closePane = () => {
    pane?.flush(); pane = null; paneId = null;
    $('#dpanel').hidden = true; $('#dpanel').innerHTML = ''; $('#dpanel')._pane = null;
    $('#dview').classList.remove('pane-open');
    renderPins();
  };
  onCleanup(() => pane?.flush());
  const openPane = async (pid, isNew) => {
    pane?.flush();
    const it = await db.get('items', pid);
    if (!it || stale()) return;
    if (it.type === 'text') return editText(it);
    paneId = pid;
    $('#dview').classList.add('pane-open');
    $('#dpanel').hidden = false;
    $('#dpanel').scrollTop = 0;
    pane = itemPane(it, $('#dpanel'), {
      panel: true, stale, isNew, d,
      onOpen: (x) => { if (x.drawingId === d.id) openPane(x.id); else { pane?.flush(); go(`#/i/${x.id}`); } },
      onSaved: (x) => { putItem(x); renderPins(); },
      onPhotos: async () => { await countPhotos(); renderPins(); },
      onGone: closePane,
      actions: `<button class="btn" data-a="move">図面上の位置を変更</button>
        <button class="btn danger" data-a="del">${isMemo(it) ? 'このメモを削除' : isDev(it) ? 'この機器を削除' : 'この項目を削除'}</button>`,
      onAction: async (a) => {
        const cur = pane?.it || it;
        if (a === 'close') closePane();
        if (a === 'full') { pane.flush(); go(`#/i/${cur.id}`); }
        if (a === 'move') startMove(cur.id);
        if (a === 'del') {
          if (!(await confirmSheet(`「${cur.code || '(番号なし)'}」と写真${await logNote(cur)}を削除します。${await sharedNote(cur.projectId)}`))) return;
          await deleteItem(cur.id);
          items = items.filter((i) => i.id !== cur.id);
          if (moveId === cur.id) endMove();
          closePane();
          toast('削除しました');
        }
        if (a === 'menu') {
          const m = await actionSheet(cur.code || '', [
            { label: '同じ内容で複製（位置を指定）', value: 'dup' },
            { label: '全体の画面で開く', value: 'full' },
            ...(isMemo(cur) ? [{ label: '機器（制御盤・リーダーなど）に変える', value: 'todev' }] : []),
            { label: '削除', value: 'del', danger: true },
          ]);
          if (m === 'dup') {
            pane.flush();
            const now = Date.now();
            const copy = { ...cur, id: uid(), code: nextCode(cur.code), status: 'todo', x: Math.min(1, cur.x + 0.02), createdAt: now, updatedAt: now };
            delete copy.lx; delete copy.ly; delete copy.doors;
            hidden.delete('todo');
            await db.put('items', copy);
            putItem(copy);
            await openPane(copy.id);
            startMove(copy.id);
            toast('複製しました。置く位置をタップしてください', 3000);
          } else if (m === 'todev') {
            pane.flush();   // メモに書いてあることは、そのまま機器のメモに残る（図面にも出したまま）
            const x = await db.get('items', cur.id); if (!x) return;
            Object.assign(x, { note: cur.note, code: cur.code, dev: 1, _hw2: 1, kind: '', status: 'todo', showNote: x.note || cur.note ? '1' : '', updatedAt: Date.now() });
            await db.put('items', x);
            pane = null;
            putItem(x);
            await openPane(x.id);
            toast('機器に変えました。種類を選んでください', 3000);
          } else if (m) pane.onAction?.(m);
        }
      },
    });
    pane.onAction = (m) => $('#dpanel').querySelector(`[data-a="${m}"]`)?.click();
    renderPins();
    // 枠に隠れたら、印が見える所まで図面を動かす
    requestAnimationFrame(() => { const x = hasLead(it) ? it.lx : it.x, y = hasLead(it) ? it.ly : it.y; if (!viewer.visible(x, y)) viewer.centerOn(x, y, viewer.scale); });
  };
  const startMove = (pid) => {
    moveId = pid; moveLocal = true;
    addMode = false; showAddBar();
    const x = items.find((i) => i.id === pid);
    $('#hint').hidden = false; $('#hint span').textContent = `${x?.code ? `「${x.code}」の` : ''}新しい位置をタップ`;
    renderPins();
  };
  // 位置の変更をやめる・終える
  const endMove = () => { moveId = null; moveLocal = false; $('#hint').hidden = true; renderPins(); };
  $('#moveCancel').onclick = () => (moveLocal ? endMove() : goBack(`#/i/${moveId}`));

  // 文字・矢印の書き込みを直す
  const editText = async (it) => {
    const a = await actionSheet(it.note || '（文字）', [
      { label: '文字を直す', value: 'edit' },
      ...(hasLead(it) ? [{ label: '矢印をやめる（文字だけにする）', value: 'nolead' }] : []),
      { label: '削除', value: 'del', danger: true },
    ]);
    if (a === 'edit') {
      const r = await formSheet('図面に書く文字', [{ k: 't', label: '文字', value: it.note, textarea: true }], '保存');
      if (!r || !r.t.trim()) return;
      it.note = r.t.trim();
    } else if (a === 'nolead') {
      delete it.lx; delete it.ly;
    } else if (a === 'del') {
      await deleteItem(it.id);
      items = items.filter((i) => i.id !== it.id);
      renderPins();
      return toast('削除しました');
    } else return;
    it.updatedAt = Date.now();
    await db.put('items', it);
    putItem(it);
    renderPins();
  };

  const viewer = createViewer($('#stage'), $('#content'), d.width, d.height, {
    onPin: (pid) => { if (!moveId) openPane(pid); },
    // 枠が出ているときに図面をドラッグしたら、枠を閉じて図面に戻る（打ちかけの文字は closePane が保存する）。新しい位置を選んでいる間は閉じない
    onPan: () => { if (pane && !moveId) closePane(); },
    // 札・文字をつかんで動かす。元の位置の近く（20px 以内）で離すと、引き出し線をやめて元の形に戻る
    onPinDrag: (pid, nx, ny, done, px) => {
      if (moveId) return;
      const it = items.find((i) => i.id === pid); if (!it) return;
      it.lx = Math.min(1, Math.max(0, nx)); it.ly = Math.min(1, Math.max(0, ny));
      const near = Math.hypot((it.lx - it.x) * px, (it.ly - it.y) * px * d.height / d.width) < 20;
      if (done) {
        if (near) { delete it.lx; delete it.ly; }
        it.updatedAt = Date.now();
        renderPins();
        (async () => {
          // 枠で開いている項目なら、枠の方の入力も消さないように、保存してから位置だけ直す
          if (pid === paneId && pane) { pane.flush(); Object.assign(pane.it, { lx: it.lx, ly: it.ly, updatedAt: it.updatedAt }); if (near) { delete pane.it.lx; delete pane.it.ly; } await pane.write(); }
          else {
            // 位置だけを書く（その間に届いた、ほかの端末の直しを消さない）
            const cur = await db.get('items', pid); if (!cur) return;
            Object.assign(cur, { lx: it.lx, ly: it.ly, updatedAt: it.updatedAt }); if (near) { delete cur.lx; delete cur.ly; }
            await db.put('items', cur);
          }
        })();
        toast(near ? '元の位置に戻しました（線なし）' : '位置を変えました（元の位置の近くで離すと線なしに戻ります）', 2500);
      } else renderPins();
    },
    // 指している先（矢印の先・線の先の丸）をつかんで動かす。札・文字は動かない
    onTipDrag: (pid, nx, ny, done) => {
      const it = items.find((i) => i.id === pid); if (!it) return;
      it.x = clamp(nx, 0, 1); it.y = clamp(ny, 0, 1);
      if (done) {
        const pos = { x: it.x, y: it.y, updatedAt: it.updatedAt = Date.now() };
        (async () => {
          if (pid === paneId && pane) { pane.flush(); Object.assign(pane.it, pos); await pane.write(); }
          else { const cur = await db.get('items', pid); if (!cur) return; await db.put('items', Object.assign(cur, pos)); }   // 位置だけを書く
        })();
        toast(it.type === 'text' ? '矢印の先を動かしました' : '指している位置を動かしました');
      }
      renderPins();
    },
    onTap: (nx, ny) => {
      // 枠が出ているときに図面の何もない所（図面の外の灰色も）を押したら、枠を閉じる。場所を決めている間は、そちらが先
      if (pane && !moveId && !addMode) { closePane(); return false; }
      if (nx < 0 || ny < 0 || nx > 1 || ny > 1) return false;
      if (moveId) {
        (async () => {
          const mid = moveId;
          const it = (mid === paneId && pane?.it) || items.find((i) => i.id === mid) || (await db.get('items', mid));
          if (!it) return;
          const pos = { x: nx, y: ny, drawingId: d.id, updatedAt: Date.now() };
          Object.assign(it, pos);
          if (mid === paneId && pane) { pane.flush(); await pane.write(); }
          else { const cur = await db.get('items', mid); if (!cur) return; await db.put('items', Object.assign(cur, pos)); }
          toast('位置を変更しました');
          if (moveLocal) {
            putItem(it); endMove();
          } else goBack(`#/i/${mid}`);
        })();
        return true;
      }
      if (addMode) {
        const kind = addKind;
        addMode = false; showAddBar();
        (async () => {
          const projectItems = await db.by('items', 'projectId', d.projectId);
          const now = Date.now();
          hidden.delete('todo'); if (kind === 'dev') hideDev = false;   // 外している状態でも、足したものは濃く見えるように
          const base = { id: uid(), projectId: d.projectId, drawingId: d.id, x: nx, y: ny, createdAt: now, updatedAt: now };
          let it;
          if (kind === 'text') {
            const r = await formSheet('図面に書く文字', [{ k: 't', label: '文字（あとで、つかんで動かせます）', ph: '例: ※RDML-B01 人感センサーあり', textarea: true }], '置く');
            if (!r || !r.t.trim()) return;
            it = { ...base, type: 'text', note: r.t.trim(), lx: clamp(nx - 0.07, 0.01, 0.99), ly: clamp(ny - 0.05, 0.01, 0.99) };
            await db.put('items', it);
            putItem(it); renderPins();
            toast('文字も矢印の先も、つかむと動かせます。文字は押すと直せます', 3500);
          } else if (kind === 'memo') {
            const last = projectItems.filter(isMemo).sort((a, b) => b.createdAt - a.createdAt)[0];
            it = { ...base, type: 'memo', code: last ? nextCode(last.code) || '1' : '1', note: '' };
            await db.put('items', it);
            putItem(it); renderPins();
            openPane(it.id, true);
          } else if (kind === 'dev') {
            // _hw2 は「もう新しい形」の印。ないと、前の版のアプリがメーカー・型番を並べ替えてしまう
            it = { ...base, type: 'memo', dev: 1, _hw2: 1, kind: addDev, code: devCode(addDev, projectItems), status: 'todo', note: '' };
            await db.put('items', it);
            putItem(it); renderPins();
            openPane(it.id, true);
          } else {
            const last = doorsOf(projectItems).sort((a, b) => b.createdAt - a.createdAt)[0];
            it = { ...base, _hw2: 1, code: nextCode(last?.code), kind: last?.kind || '扉', status: 'todo' };
            await db.put('items', it);
            putItem(it); renderPins();
            openPane(it.id, true);
          }
          await touchProject(d.projectId);
        })();
        return true;
      }
      return false;
    },
  });
  document.querySelector('.zoom').addEventListener('click', (e) => {
    const z = e.target.closest('[data-z]')?.dataset.z;
    if (z === 'in') viewer.zoom(1.6);
    if (z === 'out') viewer.zoom(1 / 1.6);
    if (z === 'fit') viewer.fit();
  });
  const focus = items.find((i) => i.id === (focusId || moveId));
  if (focus) viewer.centerOn(focus.x, focus.y, viewer.scale * 4);
  const onResize = () => viewer.fit();
  window.addEventListener('orientationchange', onResize);
  onCleanup(() => window.removeEventListener('orientationchange', onResize));
}

function nextCode(code) {
  if (!code) return '';
  const m = String(code).match(/^(.*?)(\d+)(\D*)$/);
  if (!m) return code;
  const n = String(+m[2] + 1).padStart(m[2].length, '0');
  return m[1] + n + m[3];
}

// ============================================================
// 画面: 項目（扉など）の詳細
// ============================================================
function fieldHtml(f, it) {
  const v = it[f.k] ?? '';
  if (f.doors) return `<div class="fld full"><span>${f.label}（押して選ぶ。いくつでも）</span><div class="doorpick" data-doors></div></div>`;
  if (f.swing) return `<div class="fld full" data-swing="${f.k}"></div>`;
  if (f.models) return `<label class="fld"><span>${f.label}</span><select name="${f.k}">${modelOptions(it)}</select></label>`;
  if (f.check) return `<label class="fld full check-row"><input type="checkbox" name="${f.k}" value="1" ${v ? 'checked' : ''}><span>${f.label}</span></label>`;
  if (f.status) {
    return `<div class="fld full"><span>${f.label}</span><div class="seg">
      ${STATUSES.map((s) => `<label style="--c:${s.color}"><input type="radio" name="status" value="${s.v}" ${(v || 'todo') === s.v ? 'checked' : ''}><span>${s.label}</span></label>`).join('')}
    </div></div>`;
  }
  if (f.seg) {
    return `<div class="fld full"><span>${f.label}</span><div class="seg seg-3">${f.seg.map(([o, t]) => `<label style="--c:var(--accent)"><input type="radio" name="${f.k}" value="${o}" ${v === o ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></div>`;
  }
  if (f.lockBs) return `<label class="fld third"><span>BS (mm)</span><select name="${f.k}">${newBsOptions(it)}</select></label><small class="fld full bs-hint" data-bshint hidden></small>`;
  if (f.groups) {
    const all = f.groups.flatMap(([m, l]) => l.map((x) => (m === 'その他' ? x : `${m} ${x}`)));
    return `<label class="fld ${f.full ? 'full' : f.third ? 'third' : f.wide ? 'wide' : ''}"><span>${f.label}</span><select name="${f.k}">
      <option value="">（なし・未定）</option>
      ${f.groups.map(([m, l]) => `<optgroup label="${esc(m)}">${l.map((x) => { const o = m === 'その他' ? x : `${m} ${x}`; return `<option value="${esc(o)}" ${o === v ? 'selected' : ''}>${esc(o)}</option>`; }).join('')}</optgroup>`).join('')}
      ${v && !all.includes(v) ? `<option selected>${esc(v)}</option>` : ''}
      <option value="__other">✎ 一覧にない（入力する）</option>
    </select></label>`;
  }
  if (f.options) {
    return `<label class="fld ${f.full ? 'full' : f.third ? 'third' : f.wide ? 'wide' : ''}"><span>${f.label}</span><select name="${f.k}">
      <option value=""></option>
      ${f.options.map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}
      ${v && !f.options.includes(v) ? `<option selected>${esc(v)}</option>` : ''}
      ${f.other ? `<option value="__other">✎ 一覧にない（入力する）</option>` : ''}
    </select></label>`;
  }
  if (f.textarea) {
    return `<label class="fld full"><span>${f.label}</span><textarea name="${f.k}" rows="${f.rows || 4}" placeholder="${esc(f.ph || '')}">${esc(v)}</textarea></label>`;
  }
  return `<label class="fld ${f.full ? 'full' : f.third ? 'third' : f.wide ? 'wide' : ''}"><span>${f.label}</span><input name="${f.k}" value="${esc(v)}"
    placeholder="${esc(f.ph || '')}" autocomplete="off" ${f.num ? 'inputmode="numeric"' : ''}></label>`;
}

async function viewItem(id, stale) {
  const it = await db.get('items', id);
  if (!it) return goBack('#/');
  if (it.type === 'text') return location.replace(`#/d/${it.drawingId}?focus=${it.id}`);
  const [d, siblings] = await Promise.all([db.get('drawings', it.drawingId), db.by('items', 'drawingId', it.drawingId)]);
  if (stale()) return;
  const hq = new URLSearchParams(location.hash.split('?')[1] || ''), isNew = hq.has('new'), logId = hq.get('log');
  if (isLog(it)) return location.replace(`#/i/${it.of}?log=${it.id}`);
  const titleOf = () => it.code || noCode(it);
  setBar({
    title: titleOf(),
    back: `#/d/${it.drawingId}`,
    actions: [HELP_SUB, { label: '⋯', onClick: () => itemMenu(it) }],
  });
  app.innerHTML = '<div class="item-page" id="ipage"></div>';
  const pane = itemPane(it, $('#ipage'), {
    stale, d, siblings, isNew,
    onSaved: () => { if (!stale()) titleEl.textContent = titleOf(); },
    actions: `<button class="btn" data-a="back">‹ 図面に戻る</button>
      <button class="btn" data-a="move">図面上の位置を変更</button>
      <button class="btn danger" data-a="del">この項目を削除</button>`,
    onOpen: (x) => go(`#/i/${x.id}`),
    onAction: (a) => {
      if (a === 'back') {   // 図面から来たときは戻る。一覧などから来たときは、図面を開く
        const u = `#/d/${it.drawingId}`;
        if (navStack[navStack.length - 2]?.split('?')[0] === u) history.back(); else { navStack.pop(); location.replace(`${u}?focus=${it.id}`); }
      }
      if (a === 'move') go(`#/d/${it.drawingId}?move=${it.id}`);
      if (a === 'del') removeItem(it);
    },
  });
  viewRefresh = pane.refresh;
  onCleanup(pane.flush);
  if (logId) pane.openLog(logId);
  if (isNew || logId) {
    const clean = `#/i/${it.id}`;
    history.replaceState(null, '', clean);
    navStack[navStack.length - 1] = clean;
  }
}

// 写真（JPEG）に記録されている、撮った日時。なければ 0
async function shotDate(file) {
  try {
    const v = new DataView(await file.slice(0, 262144).arrayBuffer());
    if (v.getUint16(0) !== 0xffd8) return 0;
    let p = 2;
    while (v.getUint16(p) !== 0xffe1 || v.getUint32(p + 4) !== 0x45786966) {   // 「Exif」の区画をさがす
      if (v.getUint8(p) !== 0xff || v.getUint16(p) === 0xffda) return 0;
      p += 2 + v.getUint16(p + 2);
    }
    const t = p + 10, le = v.getUint16(t) === 0x4949;
    const find = (dir, tag) => { for (let i = 0, n = v.getUint16(dir, le); i < n; i++) { const e = dir + 2 + i * 12; if (v.getUint16(e, le) === tag) return v.getUint32(e + 8, le); } return 0; };
    const sub = find(t + v.getUint32(t + 4, le), 0x8769), at = sub && find(t + sub, 0x9003); if (!at) return 0;
    let s = ''; for (let i = 0; i < 19; i++) s += String.fromCharCode(v.getUint8(t + at + i));
    const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)$/.exec(s); if (!m || +m[1] < 1990) return 0;
    const d = +new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    return d <= Date.now() + 864e5 ? d : 0;
  } catch { return 0; }
}

// ---------- 写真の欄（扉・メモ・履歴で共用） ----------
function photoGroups(stages) {
  return stages.map((g) => `<div class="ph-group">
      <div class="sec-head"><h3>${g.label} <small data-cnt="${g.v}"></small></h3>
        <div class="sec-actions"><button type="button" class="btn sm" data-cam="${g.v}">📷 撮影</button><button type="button" class="btn sm" data-lib="${g.v}">🖼 選択</button></div>
      </div>
      <div class="photos" data-ph="${g.v}"></div>
    </div>`).join('');
}
// o = { stageOf(写真), what, stale, onChange, before（入れる前にすること）, onAdd（入れたあとにすること）, viewStages }。描き直す関数を返す
function photoArea(root, itemId, projectId, stages, o) {
  const q = (s) => root.querySelector(s);
  const render = async () => {
    const photos = sortPhotos(await db.by('photos', 'itemId', itemId));
    if (o.stale?.() || !root.isConnected) return;
    q('[data-phcount]').textContent = photos.length || '';
    for (const g of stages) {
      const l = photos.filter((ph) => o.stageOf(ph) === g.v), box = q(`[data-ph="${g.v}"]`);
      q(`[data-cnt="${g.v}"]`).textContent = l.length || '';
      box.innerHTML = l.length
        ? l.map((ph) => `<button type="button" class="ph" data-id="${esc(ph.id)}"><img src="${objUrl(ph.thumb || ph.blob)}" alt="">${boardOn(ph) ? `<i class="bd-tag ${ph.board.style === 'green' ? 'g' : ''}">黒板</i>` : ''}${ph.caption ? `<span>${esc(ph.caption)}</span>` : ''}</button>`).join('')
        : `<div class="ph-empty">まだありません</div>`;
      box.querySelectorAll('.ph').forEach((b) => {
        b.onclick = () => openPhoto(photos.find((p) => p.id === b.dataset.id), () => { render(); o.onChange?.(); }, o.what, o.viewStages);
      });
    }
  };
  const add = async (files, stage) => {
    if (!files.length) return;
    try {
      await o.before?.();
      for (let n = 0; n < files.length; n++) {
        toast(`写真を保存中… ${n + 1}/${files.length}`, 0);
        const img = await loadImageFromBlob(files[n]), shotAt = await shotDate(files[n]);
        const full = await resizeToBlob(img, MAX_PHOTO, 'image/jpeg', 0.85);
        const th = await resizeToBlob(img, 360, 'image/jpeg', 0.75);
        await db.put('photos', {
          id: uid(), itemId, projectId, blob: full.blob, thumb: th.blob,
          width: full.width, height: full.height, caption: '', stage, createdAt: Date.now(), ...(shotAt ? { shotAt } : {}),
          ...(boardAuto() ? { board: { ...boardAuto(), on: 1 } } : {}),
        });
      }
      await o.onAdd?.();
      toast(`${files.length} 枚保存しました`);
    } catch (e) {
      toast(`保存に失敗しました: ${e.message}`, 5000);
    }
    render();
    o.onChange?.();
  };
  root.querySelectorAll('[data-cam]').forEach((b) => { b.onclick = async () => add(await pickFiles({ accept: 'image/*', capture: 'environment', stage: b.dataset.cam }), b.dataset.cam); });
  root.querySelectorAll('[data-lib]').forEach((b) => { b.onclick = async () => add(await pickFiles({ accept: 'image/*', multiple: true, stage: b.dataset.lib }), b.dataset.lib); });
  render();
  return render;
}
// 選ぶ欄に、その値がなければ足してから選ぶ
function setSelect(sel, v) {
  if (sel.tagName === 'SELECT' && ![...sel.options].some((x) => x.value === v)) sel.insertBefore(new Option(v, v), sel.querySelector('option[value="__other"]'));
  sel.value = v;
}
// 「一覧にない（入力する）」を選んだら、文字を入れてもらって、その値を選んだことにする。cur(名前) = 今の値、done = 決まったあと
function bindOther(form, fields, cur, done) {
  form.addEventListener('change', async (e) => {
    const sel = e.target;
    if (sel.tagName !== 'SELECT' || sel.value !== '__other') return;
    e.stopImmediatePropagation();
    const f = fields.find((x) => x.k === sel.name);
    sel.value = cur(sel.name) || '';
    const r = await formSheet(f.label, [{ k: 'v', label: '一覧にないときは、ここに入れてください', ph: f.ph2 || (f.k === 'newBs' ? '例: 89' : '例: SHOWA 663 / 美和 U9 ケースごと交換') }], '決定');
    const v = r?.v?.trim(); if (!v) return;
    setSelect(sel, v); done(sel.name);
  }, true);
}

// ---------- 履歴の 1 件を書く欄 ----------
// 扉の枠（host）の中身と入れ替わりに出す。押すだけで済むように、不具合と対応は選ぶボタンが中心。入力は自動保存。
// o = { onClose, onSaved, setItem(メーカー, 品番) }
async function logEditor(host, it, logId, o) {
  const items = await db.by('items', 'projectId', it.projectId);
  let lists = await logLists();
  const old = logId ? items.find((x) => x.id === logId && isLog(x)) : null;
  if (logId && !old) { toast('この履歴は削除されています'); return null; }
  if (!host.isConnected) return null;
  const dev = isDev(it), K = dev ? 'dev' : 'door', id = old?.id || uid(), others = logsOf(it.id, items).filter((x) => x.id !== id);
  let exists = !!old, resTouched = !!old, closed = false;
  const rec = old || { at: ymd(Date.now()), res: 'open', by: (() => { try { return prefs().getItem('genba.log.by') || ''; } catch { return ''; } })() };
  const fields = [
    { k: 'part', label: '交換した所', options: LOG_PARTS[K], other: true, wide: true, ph2: '例: フロアヒンジ' },
    { k: 'toMaker', label: '新しい品のメーカー', options: dev ? DEV_MAKERS : LOCK_MAKERS, other: true, ph2: '例: メーカー名' },
    dev ? { k: 'toModel', label: '新しい型番', models: true, ph2: '例: 本体の銘板に書いてある型番' } : { k: 'toModel', label: '新しい品番', ph: '例: U9LA-1' },
  ];
  // 交換の欄 1 つ分。2 つめからは、欄の名前の後ろに _番号 を付ける
  const nm = (k, i) => (i ? `${k}_${i}` : k), exIds = [0];
  const exHtml = (i, r) => {
    const f = fields.slice(0, 3).map((x) => ({ ...x, k: nm(x.k, i) })), v = { [nm('part', i)]: r.part, [nm('toMaker', i)]: r.toMaker, [nm('toModel', i)]: r.toModel, kind: it.kind, maker: r.toMaker, model: r.toModel };
    if (i) { fields.push(...f); exIds.push(i); }
    return `<div class="log-ex" data-one="${i}">
        ${i ? '<div class="fld full log-more"><b>もう 1 か所の交換</b><button type="button" class="btn sm danger" data-l="exdel">この欄を消す</button></div>' : ''}
        ${fieldHtml(f[0], v)}
        <label class="fld full"><span>前の品</span><input name="${nm('from', i)}" value="${esc(r.from)}" placeholder="例: MIWA LA" autocomplete="off"></label>
        ${fieldHtml(f[1], v)}${fieldHtml(f[2], v)}
        <button type="button" class="btn sm fld full" data-l="apply" hidden></button>
      </div>`;
  };
  const wordBtns = () => listOf(lists, K).map((w) => `<button type="button" class="chip" data-w="${esc(w)}">${esc(w)}</button>`).join('');
  // 一覧から消した言葉でも、この履歴に書いてあれば出す（見えないまま残らないように）
  const actBtns = (act) => { const l = listOf(lists, K + 'Act'); return [...l, ...logActs({ act }).filter((w) => !l.includes(w))].map((w) => `<button type="button" class="chip" data-act="${esc(w)}">${esc(w)}</button>`).join(''); };
  const el = document.createElement('div');
  el.className = 'log-edit';
  el.innerHTML = `
    <div class="pane-head"><button type="button" class="btn sm" data-l="back">‹ 戻る</button><b class="pane-title">${esc(it.code || noCode(it))} の履歴</b><button type="button" class="btn sm danger" data-l="del">削除</button></div>
    <section><form class="form" autocomplete="off">
      <label class="fld"><span>日付</span><input type="date" name="at" value="${esc(rec.at)}"></label>
      <div class="fld full"><div class="w-head"><span>不具合の内容（押して選ぶ。いくつでも）</span><button type="button" class="btn sm" data-l="words" data-k="">ボタンを編集</button></div><div class="doorpick" data-words>${wordBtns()}</div>
        <textarea name="trouble" rows="2" placeholder="ほかの内容は、ここに書く">${esc(rec.trouble)}</textarea></div>
      <div class="fld full"><div class="w-head"><span>したこと（押して選ぶ。いくつでも）</span><button type="button" class="btn sm" data-l="words" data-k="Act">ボタンを編集</button></div><div class="doorpick" data-acts>${actBtns(rec.act)}</div><input type="hidden" name="act" value="${esc(rec.act)}"></div>
      <div class="log-exs" data-ex hidden>${[rec, ...(Array.isArray(rec.more) ? rec.more : [])].map((r, i) => exHtml(i, r)).join('')}<button type="button" class="btn sm" data-l="exadd">＋ 交換した所を足す</button></div>
      <div class="fld full"><span>今の様子</span><div class="seg seg-3">${LOG_RES.map((x) => `<label style="--c:${x.color}"><input type="radio" name="res" value="${x.v}" ${logRes(rec).v === x.v ? 'checked' : ''}><span>${x.label}</span></label>`).join('')}</div></div>
      <label class="fld full"><span>メモ</span><textarea name="note" rows="2" placeholder="例: ストライクを 2mm 調整。次に出たらケース交換">${esc(rec.note)}</textarea></label>
      <label class="fld full"><span>対応した人</span><input name="by" value="${esc(rec.by)}" autocomplete="off"></label>
    </form></section>
    <section><h2>写真 <small data-phcount></small></h2>${photoGroups(LOG_STAGES)}</section>
    <div class="bottom-actions"><button type="button" class="btn primary" data-l="back">完了</button></div>`;
  host.querySelector('.log-edit')?.remove();
  host.appendChild(el);
  host.classList.add('log-open');
  if (host.classList.contains('dpanel')) host.scrollTop = 0; else window.scrollTo(0, 0);
  const form = $('form', el);
  const EX = ['part', 'from', 'toMaker', 'toModel'], vals = {};   // vals = 「一覧にない」を選んでいる間に使う、その前の値
  const exOf = (fd, i) => Object.fromEntries(EX.map((k) => { const n = nm(k, i), v = String(fd.get(n) ?? '').trim(); if (v !== '__other') vals[n] = v; return [k, vals[n] || '']; }));
  const read = () => {
    const fd = new FormData(form);
    return { ...Object.fromEntries(['at', 'trouble', 'act', 'res', 'note', 'by'].map((k) => [k, String(fd.get(k) ?? '').trim()])), ...exOf(fd, 0), more: exIds.slice(1).map((i) => exOf(fd, i)).filter((x) => EX.some((k) => x[k])) };
  };
  let last = read(), timer = null, chain = Promise.resolve();
  // 欄の中身は呼ばれたその時に読む（画面が消えるときにも間に合うように）。書くのは順番に 1 つずつ
  const save = (force) => {
    clearTimeout(timer); timer = null;
    const v = read(), was = last;
    const keys = Object.keys(v).filter((k) => JSON.stringify(v[k]) !== JSON.stringify(was[k]));
    if (!exists && !force && !(v.trouble || v.act || v.note)) return chain;   // まだ何も書いていない → 残さない
    if (exists && !keys.length) return chain;
    last = v;
    const first = !exists; exists = true;
    if (v.by) try { prefs().setItem('genba.log.by', v.by); } catch { /* noop */ }
    chain = chain.then(async () => {
      const now = Date.now();
      if (first) {
        await db.put('items', { id, projectId: it.projectId, drawingId: 'log', type: 'memo', log: 1, _hw2: 1, of: it.id, ofCode: it.code || '', ...(dev ? { ofDev: 1 } : {}), x: 0.5, y: 0.5, ...v, more: v.more.length ? v.more : undefined, createdAt: now, updatedAt: now });
        await putLists(it.projectId, lists, true);
      } else {
        const cur = await db.get('items', id);   // 直した欄だけを書く（その間に届いたほかの人の直しを消さない）
        if (!cur) { toast('この履歴は、ほかの人に削除されました', 4000); return; }
        for (const k of keys) cur[k] = v[k];
        if (!cur.more?.length) delete cur.more;
        cur.updatedAt = now;
        await db.put('items', cur);
      }
      o.onSaved?.();
    }).catch((e) => toast(`保存に失敗しました: ${e.message}`, 5000));
    return chain;
  };
  const sync = () => {
    const words = logWords({ trouble: form.trouble.value }), acts = logActs({ act: form.act.value });
    el.querySelectorAll('[data-w]').forEach((b) => b.classList.toggle('on', words.includes(b.dataset.w)));
    el.querySelectorAll('[data-act]').forEach((b) => b.classList.toggle('on', acts.includes(b.dataset.act)));
    $('[data-ex]', el).hidden = !acts.includes('交換');
    const fd = new FormData(form);
    exIds.forEach((i) => syncApply(exOf(fd, i), $(`[data-one="${i}"] [data-l=apply]`, el)));
  };
  const syncApply = (v, b) => {
    const same = v.toModel === (it.model || '') && (!v.toMaker || v.toMaker === (it.maker || ''));
    b.hidden = !(LOG_MAIN.includes(v.part) && v.toModel);
    b.disabled = same;
    b.textContent = same ? `✓ ${dev ? '機器' : '扉'}の情報も、この品になっています` : `${dev ? '機器の情報の型番' : '扉の情報の品番'}も、新しい品に変える`;
  };
  // 前の品: 同じ所の前の交換で入れた品。なければ、扉・機器の情報の品番
  const autoFrom = {}, fel = (k, i) => form.elements[nm(k, i)];
  const fillFrom = (i) => {
    const part = fel('part', i).value, from = fel('from', i);
    if (from.value && from.value !== autoFrom[i]) return;
    const prev = others.flatMap(logExs).find((x) => x.part === part && logTo(x));
    from.value = autoFrom[i] = prev ? logTo(prev) : LOG_MAIN.includes(part) ? [it.maker, it.model].filter(Boolean).join(' ') : '';
  };
  const models = (i) => { if (dev) fel('toModel', i).innerHTML = modelOptions({ kind: it.kind, maker: fel('toMaker', i).value, model: fel('toModel', i).value }); };
  const changed = (name) => {
    const [k, n] = String(name).split('_'), i = +n || 0;
    if (k === 'res') resTouched = true;
    if (k === 'part') fillFrom(i);
    if (k === 'toModel' && dev && !fel('toMaker', i).value && makerOfModel(fel('toModel', i).value)) { setSelect(fel('toMaker', i), makerOfModel(fel('toModel', i).value)); models(i); }
    if (k === 'toMaker') models(i);
    sync(); save();
  };
  bindOther(form, fields, (k) => vals[k], changed);
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('input', (e) => { if (e.target.value === '__other') return; sync(); clearTimeout(timer); timer = setTimeout(save, 500); });
  form.addEventListener('change', (e) => changed(e.target.name));
  const renderPh = photoArea(el, id, it.projectId, LOG_STAGES, { stageOf: (ph) => (ph.stage === 'after' ? 'after' : 'before'), what: '履歴', viewStages: LOG_STAGES, stale: () => closed, before: () => save(true), onChange: () => o.onSaved?.() });
  const close = async () => {
    if (closed) return;
    const w = save(); closed = true;
    await w;
    el.remove(); host.classList.remove('log-open');
    o.onClose?.();
  };
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.w) {
      // 手で打った文や改行は、そのまま残す
      const t = form.trouble.value, w = b.dataset.w;
      if (logWords({ trouble: t }).includes(w)) {
        const s = t.split(/([、\n])/), k = s.findIndex((x, n) => n % 2 === 0 && x.trim() === w);
        s.splice(k ? k - 1 : 0, 2);
        form.trouble.value = s.join('');
      } else form.trouble.value = t.trim() ? t.replace(/[、\s]+$/, '') + '、' + w : w;
      changed('trouble');
    } else if (b.dataset.act) {
      // いくつでも選べる。「点検のみ」だけは、ほかと一緒に選べない
      const w = b.dataset.act, was = logActs({ act: form.act.value }), order = [...el.querySelectorAll('[data-act]')].map((x) => x.dataset.act);
      const acts = was.includes(w) ? was.filter((x) => x !== w) : w === '点検のみ' ? [w] : [...was.filter((x) => x !== '点検のみ'), w].sort((a, c) => order.indexOf(a) - order.indexOf(c));
      form.act.value = acts.join('、');
      // 対応を選んだら「対応済み」にしておく（自分で様子を選んだあとは変えない）
      if (!resTouched) form.res.value = acts.length && !acts.includes('点検のみ') ? 'done' : 'open';
      if (w === '交換' && acts.includes(w) && !form.part.value && dev) { form.part.value = '本体'; fillFrom(0); }
      changed('act');
    } else if (b.dataset.l === 'back') close();
    else if (b.dataset.l === 'words') {
      const key = K + b.dataset.k, r = await wordsSheet(`「${b.dataset.k ? 'したこと' : '不具合の内容'}」のボタン（${dev ? '機器' : '扉'}）`, listOf(lists, key), WORD_DEF[key], b.dataset.k ? ACT_LOCK : []);
      if (!r || JSON.stringify(r) === JSON.stringify(listOf(lists, key))) return;
      lists = await logLists();
      lists[key] = { at: Math.max(Date.now(), (lists[key]?.at || 0) + 1), w: r };
      try { prefs().setItem(WORDS_KEY, JSON.stringify(lists)); } catch { /* 端末に残せなくても、現場には書く */ }
      await putLists(it.projectId, lists);
      $('[data-words]', el).innerHTML = wordBtns(); $('[data-acts]', el).innerHTML = actBtns(form.act.value);
      sync(); toast('ボタンの言葉を変えました');
    } else if (b.dataset.l === 'exadd') {
      const i = Math.max(...exIds) + 1;
      b.insertAdjacentHTML('beforebegin', exHtml(i, {}));
      sync(); fel('part', i).focus();
    } else if (b.dataset.l === 'exdel') {
      const x = b.closest('[data-one]'), i = +x.dataset.one;
      exIds.splice(exIds.indexOf(i), 1); x.remove();
      sync(); save();
    } else if (b.dataset.l === 'apply') {
      const v = exOf(new FormData(form), +b.closest('[data-one]').dataset.one);
      await o.setItem(v.toMaker || makerOfModel(v.toModel) || it.maker || '', v.toModel);
      sync(); toast(`${dev ? '機器' : '扉'}の情報を ${logTo(v)} に変えました`);
    } else if (b.dataset.l === 'del') {
      if (exists) {
        if (!(await confirmSheet(`この履歴と写真を削除します。${await sharedNote(it.projectId)}`))) return;
        clearTimeout(timer); timer = null; last = read(); closed = true;
        await chain; await deleteItem(id);
        toast('削除しました');
      }
      closed = true; clearTimeout(timer); timer = null;
      el.remove(); host.classList.remove('log-open');
      o.onSaved?.(); o.onClose?.();
    }
  });
  sync();
  return { flush: () => { if (!closed && timer) save(); }, refresh: renderPh, isOpen: () => !closed };
}

// 扉・メモの情報と写真。扉の画面（全体）と、図面の横の枠（panel）の両方で使う
function itemPane(it, host, opt) {
  const memo = isMemo(it), dev = isDev(it);
  const fields = fieldsOf(it);
  const stages = memo ? MEMO_STAGES : PH_STAGES;
  const q = (s) => host.querySelector(s);
  const qa = (s) => host.querySelectorAll(s);
  const name = () => it.code || noCode(it);
  // 枠はほかの扉と使い回すので、中身が入れ替わったあとに、前の扉の続きの処理が書き込まないようにする
  const me = host._pane = {}, live = () => host._pane === me && host.isConnected;
  host.classList.remove('log-open');
  host.innerHTML = `
    ${opt.panel ? `<div class="pane-head"><b class="pane-title">${memo ? '<i class="memo-tag">メモ</i>' : dev ? '<i class="memo-tag dev">機器</i>' : ''}<span data-title>${esc(name())}</span></b>
      <button class="btn sm" data-a="full" title="全体の画面で開く">⤢</button><button class="btn sm" data-a="menu" aria-label="メニュー">⋯</button><button class="btn sm" data-a="close" aria-label="閉じる">✕</button></div>` : ''}
    ${!opt.panel && opt.d !== undefined ? `<button class="loc" data-loc ${opt.d ? '' : 'disabled'}>
      <canvas></canvas><div class="loc-label">${esc(opt.d?.name || '図面なし')} ・ タップで図面を開く</div></button>` : ''}
    ${memo ? '' : `<section data-logs><div class="sec-head"><h2>不具合・交換の履歴 <small></small></h2><button type="button" class="btn sm" data-addlog>＋ 記録</button></div><div class="log-list"></div></section>`}
    ${opt.panel ? '' : `<section><h2>写真 <small data-phcount></small></h2>${photoGroups(stages)}</section>`}
    <section>
      <h2>${memo ? 'メモ' : '情報'}</h2>
      <form class="form" autocomplete="off">${fields.map((f) => fieldHtml(f, it)).join('')}</form>
      <div class="meta">登録 ${fmtDate(it.createdAt)} ・ 更新 <span data-upd>${fmtDate(it.updatedAt)}</span></div>
    </section>
    ${isDoor(it) ? `<section data-goods><div class="sec-head"><h2>使う商品</h2><button type="button" class="btn sm" data-goodslist>現場全体の一覧</button></div><div class="g-list"></div><p class="notice">${NOTICE}</p></section>` : ''}
    ${isDoor(it) ? '<section data-devs hidden><h2>この扉の機器</h2><div class="doorpick"></div></section>' : ''}
    ${opt.panel ? `<section><h2>写真 <small data-phcount></small></h2>${photoGroups(stages)}</section>` : ''}
    <div class="bottom-actions">${opt.actions || ''}</div>`;
  qa('[data-a]').forEach((b) => { b.onclick = () => opt.onAction?.(b.dataset.a); });

  if (opt.d && q('[data-loc]')) {
    const cv = q('[data-loc] canvas');
    renderCrop(opt.d, it, opt.siblings, cv, cv.clientWidth || 340, 170, 0.4).catch(console.error);
    q('[data-loc]').onclick = () => go(`#/d/${opt.d.id}?focus=${it.id}`);
  }

  const renderPhotos = photoArea(host, it.id, it.projectId, stages, {
    stageOf: memo ? () => 'other' : phStage, what: dev ? '機器' : memo ? 'メモ' : '扉', stale: () => opt.stale?.() || !live(), onChange: opt.onPhotos,
    onAdd: async () => { it.updatedAt = Date.now(); await write(); },
  });

  // ---- 入力（自動保存） ----
  const form = q('form');
  let timer = null;
  // この画面を開いている間に、ほかの端末の直しが届くことがある。画面が持っている写し（it）を丸ごと書くと、その直しを消してしまうので、
  // 「この画面で変えた欄」だけを、保存してある今の中身に書く。snap = 最後に保存してある中身とそろえたときの写し
  const J = JSON.stringify, copy = (v) => (v === undefined ? undefined : JSON.parse(J(v)));
  const pub = (o) => Object.keys(o).filter((k) => k[0] !== '_' && k !== 'id');
  const eq = (k, a, b) => (k === 'status' ? (a || 'todo') === (b || 'todo') : J(a ?? '') === J(b ?? ''));
  let snap = copy(it), chain = Promise.resolve();
  const setField = (f, v) => {
    const el = form.elements[f.k]; if (!el) return;
    if (f.check) el.checked = !!v; else if (f.status) el.value = v || 'todo'; else if (f.models) el.innerHTML = modelOptions(it);
    else if (f.lockBs) return;   // renderNew で描き直す
    else if (el.tagName === 'SELECT') setSelect(el, String(v ?? '')); else el.value = v ?? '';
  };
  // 保存してある中身（cur）のうち、ほかの端末が変えた欄を、この画面にも入れる。この画面で直している最中の欄は、そのまま。入れたら true
  const adopt = (cur) => {
    const fd = new FormData(form); let n = 0;
    for (const k of new Set([...pub(cur), ...pub(snap)])) {
      if (J(cur[k]) === J(snap[k])) continue;
      const f = fields.find((x) => x.k === k && !x.doors && !x.swing);
      if ((f && !eq(k, String(fd.get(k) ?? '').trim(), typeof snap[k] === 'string' ? snap[k].trim() : snap[k])) || !eq(k, it[k], snap[k])) continue;
      if (cur[k] === undefined) { delete it[k]; delete snap[k]; } else { it[k] = copy(cur[k]); snap[k] = copy(cur[k]); }
      if (f) setField(f, it[k]);
      if (k === 'bs') bsWas = it.bs;
      if (k !== 'updatedAt') n++;
    }
    for (const k of Object.keys(cur)) if (k[0] === '_') it[k] = cur[k];
    if (n && live()) {
      if (dev) form.model.innerHTML = modelOptions(it);
      renderSwing(); renderGoods(); renderNew();
      q('[data-upd]').textContent = fmtDate(it.updatedAt);
      const t = q('[data-title]'); if (t) t.textContent = name();
    }
    return n > 0;
  };
  // 書くのは順番に 1 つずつ。消された項目には書かない（よみがえらせない）
  const write = () => (chain = chain.then(async () => {
    const cur = await db.get('items', it.id);
    if (!cur) return;
    const mine = [...new Set([...pub(it), ...pub(snap)])].filter((k) => !eq(k, it[k], snap[k]));
    if (!cur._hw2 && !cur.hardware && !cur.maker) cur._hw2 = 1;   // 分ける前の版で空だった扉: ここで入れるメーカーは今の形なので、あとで分け直さない
    for (const k of mine) {
      if (k === 'goods') cur.goods = cloud.goodsMerge(it.goods, snap.goods, cur.goods, true);   // 商品は 1 品ずつ合わせる
      else if (it[k] === undefined) delete cur[k]; else cur[k] = it[k];
    }
    await db.put('items', cur);
    for (const k of mine) { if (cur[k] === undefined) { delete it[k]; delete snap[k]; } else { it[k] = copy(cur[k]); snap[k] = copy(cur[k]); } }
    if (mine.includes('goods') && live()) renderGoods();   // 合わせた結果（ほかの端末が足した品も）を出す
    if (adopt(cur)) opt.onSaved?.(it);
  }).catch((e) => toast(`保存に失敗しました: ${e.message}`, 5000)));
  const save = async () => {
    timer = null;
    if (dev && form.model.value && form.model.value !== (it.model || '') && !form.maker.value) form.maker.value = makerOfModel(form.model.value);   // 型番からメーカーを入れる
    const was = `${it.kind}|${it.maker}`;
    const fd = new FormData(form);
    fields.forEach((f) => { if (!f.doors && !f.swing) it[f.k] = String(fd.get(f.k) ?? '').trim(); });
    if (dev && was !== `${it.kind}|${it.maker}`) form.model.innerHTML = modelOptions(it);
    renderSwing(); renderNew();
    it.updatedAt = Date.now();
    await write();
    if (live()) {
      q('[data-upd]').textContent = fmtDate(it.updatedAt);
      const t = q('[data-title]'); if (t) t.textContent = name();
    }
    opt.onSaved?.(it);
  };
  // ---- 取り付ける錠: 見出しを「交換・追加」に合わせ、BS は選んだ錠にある数値だけを出す ----
  const renderNew = () => {
    if (!isDoor(it)) return;
    for (const k of ['newLock', 'newNote']) form.elements[k].closest('.fld').querySelector('span').textContent = labelOf(fields.find((f) => f.k === k), it);
    const same = [...form.elements.newLock.options].find((o) => o.value === '同じ品番で交換');
    if (same) same.disabled = it.newWork === '追加' && !same.selected;
    const h = newBsOptions(it), sel = form.elements.newBs;
    if (renderNew.h !== h) { sel.innerHTML = h; renderNew.h = h; }
    sel.value = it.newBs || '';
    const t = newBsHint(it), box = q('[data-bshint]');
    box.textContent = t; box.hidden = !t;
  };
  // 錠か既存錠の BS を変えたとき: 自分で選んだ別の数値がその錠にもあれば残し、それ以外は「既存錠と同じ数値」を選び直す
  const pickBs = (k) => {
    if (!isDoor(it) || (k !== 'newLock' && k !== 'bs')) return;
    const lock = form.elements.newLock.value, bs = form.elements.bs.value, sel = form.elements.newBs, cur = sel.value;
    if (lock === (it.newLock || '') && k === 'newLock') return;
    const { sets } = lockBs(lock), own = cur && cur !== '同じ' && cur !== bsNum(bsWas);
    const v = !lock ? (k === 'bs' ? cur : '') : own && (k === 'bs' || sets.includes(cur)) ? cur : defaultBs(lock, bs);
    bsWas = bs;
    setSelect(sel, v);
  };
  let bsWas = it.bs;
  renderNew();
  // ---- 開く向き（図を押して選ぶ）。選んだあとは、その図だけにする。変更後は、「変更あり」を押したときだけ図を出す ----
  const swingOpen = {}, swingSig = {};
  const swingBtn = (o, cur, now) => `<button type="button" class="swing ${o === cur ? 'on' : ''}" data-sw="${o.v}" aria-pressed="${o === cur}" ${o === now ? 'disabled' : ''}>${swingSvg(o)}${o === now ? '<small>今の向き</small>' : ''}</button>`;
  const swingCur = (x) => `<div class="swing-cur">${swingSvg(swingOf(x))}<div><b>${swingText(x)}</b>
      ${miwaName(x) ? `<small>美和ロックの呼び方：${miwaName(x)}${miwaNote(x) ? `<br>※ ${miwaNote(x)}` : ''}</small>` : ''}
      <button type="button" class="btn sm" data-swopen>向きを変える</button></div></div>`;
  const SWING_GUIDE = '<small>上から見た図です。左右は、室外（廊下や外。シリンダーのある側）に立って見た向きです</small>';
  const renderSwing = () => {
    const l = swingList(it), cur = swingOf(it), aft = swingAfter(it);
    for (const k of ['swing', 'newSwing']) {
      const box = q(`[data-swing="${k}"]`); if (!box) continue;
      if (swingSig[k] && swingSig[k].type !== it.openType) swingOpen[k] = false;
      const sig = [it.openType, it.swing, it.newSwing, !!swingOpen[k]].join('|');
      if (swingSig[k]?.sig === sig) continue;
      swingSig[k] = { sig, type: it.openType };
      if (k === 'swing') {
        box.hidden = !l.length && !!it.openType;   // 向きのない開き方（その他）では出さない
        box.innerHTML = '<span>開く向き</span>' + (!l.length ? '<small>「開き方」を選ぶと、ここに図が出ます</small>'
          : cur && !swingOpen.swing ? swingCur(it)
            : `${SWING_GUIDE}<div class="swings">${l.map((o) => swingBtn(o, cur)).join('')}</div>${cur ? '<button type="button" class="btn sm" data-sw="">未定に戻す</button>' : ''}`);
      } else {
        const on = !!aft || !!swingOpen.newSwing, ac = aft && swingOf(aft);
        box.hidden = !l.length;
        box.innerHTML = `<div class="swing-chg"><span>施工後の開く向き</span><button type="button" class="chip ${on ? '' : 'on'}" data-sw="" aria-pressed="${!on}">変更なし</button><button type="button" class="chip ${on ? 'on' : ''}" ${on ? '' : 'data-swopen'} aria-pressed="${on}">変更あり</button></div>`
          + (!on ? '' : aft && !swingOpen.newSwing ? swingCur(aft)
            : `<small>施工後の向きの図を押してください。${aft ? '' : '押すまでは「変更なし」のままです。'}左右は、室外に立って見た向きです</small><div class="swings">${l.map((o) => swingBtn(o, ac, cur)).join('')}</div>`);
      }
    }
  };
  qa('[data-swing]').forEach((box) => box.addEventListener('click', (e) => {
    const k = box.dataset.swing;
    if (e.target.closest('[data-swopen]')) { swingOpen[k] = true; return renderSwing(); }
    const b = e.target.closest('[data-sw]');
    if (!b) return;
    swingOpen[k] = false;
    if ((it[k] || '') === b.dataset.sw) return renderSwing();
    it[k] = b.dataset.sw;
    clearTimeout(timer); save();
  }));
  renderSwing();
  // ---- 使う商品（goods.js） ----
  const renderGoods = () => { const box = q('.g-list'); if (box) box.innerHTML = goodsCards(it, esc); };
  if (isDoor(it)) {
    renderGoods();
    const now = () => { clearTimeout(timer); return save(); };
    q('[data-goodslist]').onclick = async () => { if (timer) await now(); showGoodsList(it.projectId); };
    q('.g-list').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-good]'); if (!b) return;
      const own = ownGoods(await db.all('items'));
      goodsSheet(it, b.dataset.good, TOOLS, { own, set: (l) => { it.goods = l; renderGoods(); now(); }, setSwing: (k, v) => { it[k] = v; now(); } });
    });
  }
  bindOther(form, fields, (k) => it[k], (k) => { pickBs(k); clearTimeout(timer); save(); });
  form.addEventListener('input', (e) => { if (e.target.value === '__other') return; clearTimeout(timer); timer = setTimeout(save, 500); });
  form.addEventListener('change', (e) => { pickBs(e.target.name); clearTimeout(timer); save(); });
  // ---- つながり（機器 → 扉を選ぶ / 扉 → その扉の機器を見る） ----
  const renderLinks = async () => {
    if (memo) return;
    const all = await db.by('items', 'projectId', it.projectId);
    if (opt.stale?.() || !live()) return;
    if (!dev) {
      const l = linkedOf(it, all), sec = q('[data-devs]');
      sec.hidden = !l.length;
      sec.querySelector('.doorpick').innerHTML = l.map((x) => `<button type="button" class="chip" data-id="${esc(x.id)}">${esc([x.code, x.kind].filter(Boolean).join(' ') || noCode(x))} ›</button>`).join('');
      sec.querySelectorAll('[data-id]').forEach((b) => { b.onclick = () => opt.onOpen?.(l.find((x) => x.id === b.dataset.id)); });
      return;
    }
    // 選んだ扉と、同じ図面で近い扉 3 つをすぐ押せるように出す。ほかは「ほかの扉」から
    const R = opt.d ? opt.d.height / opt.d.width : 1;
    const dist = (x) => (x.drawingId === it.drawingId ? Math.hypot(x.x - it.x, (x.y - it.y) * R) : 9);
    const doors = doorsOf(all).sort((a, b) => dist(a) - dist(b) || byCode(a, b));
    const on = (x) => doorIds(it).includes(x.id);
    const label = (x) => [x.code || noCode(x), x.room].filter(Boolean).join(' ');
    const set = (ids) => { it.doors = ids; clearTimeout(timer); save(); renderLinks(); };
    const show = [...doors.filter(on).sort(byCode), ...doors.filter((x) => !on(x) && x.drawingId === it.drawingId).slice(0, 3)];
    const box = q('[data-doors]');
    box.innerHTML = doors.length
      ? show.map((x) => `<button type="button" class="chip ${on(x) ? 'on' : ''}" data-id="${esc(x.id)}">${on(x) ? '✓ ' : ''}${esc(label(x))}</button>`).join('') + (doors.length > show.length ? '<button type="button" class="chip more" data-more>ほかの扉…</button>' : '')
      : '<small>この現場には、まだ扉がありません</small>';
    box.querySelectorAll('[data-id]').forEach((b) => { b.onclick = () => set(doorIds(it).includes(b.dataset.id) ? doorIds(it).filter((x) => x !== b.dataset.id) : [...doorIds(it), b.dataset.id]); });
    const more = box.querySelector('[data-more]');
    if (more) more.onclick = () => {
      const s = openSheet(`<form class="sheet-form"><div class="sheet-title">どの扉の機器ですか（近い順）</div>
        <div class="checks">${doors.map((x) => `<label class="check"><input type="checkbox" name="d" value="${esc(x.id)}" ${on(x) ? 'checked' : ''}><span>${esc(label(x))}</span></label>`).join('')}</div>
        <div class="row"><button type="button" class="btn" data-cancel>キャンセル</button><button class="btn primary">決定</button></div></form>`);
      s.el.addEventListener('click', (e) => { if (e.target === s.el || e.target.closest('[data-cancel]')) s.close(); });
      $('form', s.el).addEventListener('submit', (e) => { e.preventDefault(); const ids = new FormData(e.target).getAll('d').map(String); s.close(); set(ids); });
    };
  };
  renderLinks();
  // ---- 不具合・交換の履歴 ----
  let log = null, allLogs = false;
  const renderLogs = async () => {
    if (memo) return;
    const [all, photos] = await Promise.all([db.by('items', 'projectId', it.projectId), db.by('photos', 'projectId', it.projectId)]);
    if (opt.stale?.() || !live()) return;
    const l = logsOf(it.id, all), sec = q('[data-logs]'), box = sec?.querySelector('.log-list');
    if (!box) return;
    sec.querySelector('h2 small').textContent = l.length || '';
    const show = allLogs ? l : l.slice(0, 3);
    box.innerHTML = show.map((x) => logCard(x, l, photos.filter((ph) => ph.itemId === x.id).length)).join('') + (l.length > show.length ? `<button type="button" class="btn sm" data-morelog>ほか ${l.length - show.length} 件を見る</button>` : '');
  };
  const openLog = async (id) => {
    if (timer) { clearTimeout(timer); await save(); }
    log = await logEditor(host, it, id, {
      onSaved: () => { renderLogs(); opt.onPhotos?.(); },
      onClose: () => { log = null; renderLogs(); if (opt.panel) host.scrollTop = 0; },
      setItem: async (maker, model) => { setSelect(form.maker, maker); setSelect(form.model, model); clearTimeout(timer); await save(); },
    });
  };
  if (!memo) {
    q('[data-addlog]').onclick = () => openLog(null);
    q('[data-logs]').addEventListener('click', (e) => {
      if (e.target.closest('[data-morelog]')) { allLogs = true; renderLogs(); }
      const b = e.target.closest('[data-log]'); if (b) openLog(b.dataset.log);
    });
    renderLogs();
  }
  // 機器は番号が自動で入るので、入力欄は選ばない（キーボードを出さず、すぐ写真も撮れるように）
  if (opt.isNew && !dev) setTimeout(() => (memo ? form.querySelector('[name=note]') : form.querySelector('[name=code]'))?.[memo ? 'focus' : 'select'](), 300);

  return {
    it,
    openLog,
    write,
    flush: () => { log?.flush(); if (timer) { clearTimeout(timer); save(); } },
    refresh: async () => {
      const cur = await db.get('items', it.id);
      if (!cur) { toast('この項目は他の人に削除されました', 4000); return opt.onGone ? opt.onGone() : goBack(`#/d/${it.drawingId}`); }
      renderPhotos();
      // ほかの端末の直しを、この画面にも入れる（書いている途中の保存が終わってから）
      await (chain = chain.then(async () => {
        const now = await db.get('items', it.id);
        if (now && live() && adopt(now)) { opt.onSaved?.(it); toast('ほかの端末で直した所を、この画面にも入れました', 3500); }
      }).catch(console.error));
      renderLinks();
      renderLogs();
      log?.refresh();
    },
  };
}

async function removeItem(it) {
  if (!(await confirmSheet(`「${it.code || noCode(it)}」と写真${await logNote(it)}を削除します。${await sharedNote(it.projectId)}`))) return;
  await deleteItem(it.id);
  toast('削除しました');
  goBack(`#/d/${it.drawingId}`);
}

async function itemMenu(it) {
  const a = await actionSheet(it.code || noCode(it), [
    { label: '図面上で表示', value: 'show' },
    { label: '同じ内容で複製（位置を指定）', value: 'dup' },
    HELP_MENU,
    { label: '削除', value: 'delete', danger: true },
  ]);
  if (a === 'help') openHelp();
  if (a === 'show') go(`#/d/${it.drawingId}?focus=${it.id}`);
  if (a === 'dup') {
    const now = Date.now();
    const copy = { ...it, id: uid(), code: nextCode(it.code), status: 'todo', x: Math.min(1, it.x + 0.02), y: it.y, createdAt: now, updatedAt: now };
    delete copy.lx; delete copy.ly;   // 番号の札は、引き出し線なしで置く
    delete copy.doors;   // つながる扉は、置いた所で選び直す
    await db.put('items', copy);
    toast('複製しました。配置する位置をタップしてください');
    location.replace(`#/i/${copy.id}`);
    setTimeout(() => go(`#/d/${copy.drawingId}?move=${copy.id}`), 50);
  }
  if (a === 'delete') removeItem(it);
}


// ============================================================
// 黒板（写真に重ねて表示するだけ。元の写真はそのまま）
// ph.board = { on: 1, pos: 'bl'|'br'|'tl'|'tr', size: 's'|'m'|'l', style: 'white'(既定)|'green' }
// 中身は扉・現場の情報からその時に作るので、あとで符号や室名を直しても黒板も変わる
// ============================================================
const BOARD_POS = [['tl', '↖ 左上'], ['tr', '↗ 右上'], ['bl', '↙ 左下'], ['br', '↘ 右下']];
const BOARD_SIZE = [['s', '小'], ['m', '中'], ['l', '大']];
const BOARD_STYLE = [['white', '白'], ['green', '黒板（緑）']];
const boardOn = (ph) => !!ph.board?.on;
async function boardInfo(ph) {
  const [own, p] = await Promise.all([db.get('items', ph.itemId), db.get('projects', ph.projectId)]);
  const log = own && isLog(own), it = log ? (await db.get('items', own.of)) || { code: own.ofCode } : own;   // 履歴の写真は、その扉・機器の符号と場所
  const d0 = new Date(ph.shotAt || ph.createdAt || Date.now());   // 撮った日がわかればその日、わからなければ GATE に入れた日
  return [
    ['工事名', p?.name || ''],
    ['場所', it?.room || ''],
    ['符号', it?.code || ''],
    ['区分', log ? (ph.stage === 'after' ? '対応後' : '対応前') : it && isMemo(it) ? 'メモ' : phStageLabel(ph)],
    ['日付', `${d0.getFullYear()}年${d0.getMonth() + 1}月${d0.getDate()}日`],
    ['備考', ph.caption || ''],
  ];
}
function drawBoard(ctx, W, H, ph, rows) {
  const b = ph.board || {};
  const f = { s: 0.3, m: 0.4, l: 0.52 }[b.size] || 0.4;
  const bw = Math.min(W, H * 1.33) * f, rh = bw * 0.105, lw = bw * 0.24, pad = bw * 0.035;
  const bh = rh * rows.length + pad * 2, m = Math.min(W, H) * 0.025;
  const x = (b.pos || 'bl')[1] === 'r' ? W - bw - m : m;
  const y = (b.pos || 'bl')[0] === 't' ? m : H - bh - m;
  ctx.save();
  const green = b.style === 'green';
  ctx.fillStyle = green ? '#8a6a3d' : '#9aa0a6'; ctx.fillRect(x - bw * 0.018, y - bw * 0.018, bw + bw * 0.036, bh + bw * 0.036);  // 枠（黒板は木・白はアルミ）
  ctx.fillStyle = green ? '#1e5a45' : '#fff'; ctx.fillRect(x, y, bw, bh);
  ctx.strokeStyle = green ? 'rgba(255,255,255,.85)' : '#222'; ctx.lineWidth = Math.max(1, bw * 0.004);
  const ix = x + pad, iw = bw - pad * 2, iy = y + pad;
  ctx.strokeRect(ix, iy, iw, rh * rows.length);
  for (let k = 1; k < rows.length; k++) { ctx.beginPath(); ctx.moveTo(ix, iy + rh * k); ctx.lineTo(ix + iw, iy + rh * k); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(ix + lw, iy); ctx.lineTo(ix + lw, iy + rh * rows.length); ctx.stroke();
  ctx.fillStyle = green ? '#fff' : '#111'; ctx.textBaseline = 'middle';
  const fs = rh * 0.52;
  rows.forEach(([label, v], k) => {
    const cy = iy + rh * k + rh / 2;
    ctx.font = `bold ${fs}px -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif`;
    ctx.textAlign = 'center'; ctx.fillText(label, ix + lw / 2, cy);
    ctx.textAlign = 'left';
    let t = String(v).replace(/\s*\n\s*/g, ' ');
    const max = iw - lw - rh * 0.4;
    while (t && ctx.measureText(t).width > max) t = t.slice(0, -1);
    if (t !== String(v).replace(/\s*\n\s*/g, ' ')) t = t.slice(0, -1) + '…';
    ctx.fillText(t, ix + lw + rh * 0.25, cy);
  });
  ctx.restore();
}
// 黒板入りの画像（共有・報告書用）。黒板なしなら元のまま返す
async function boardedBlob(ph, blob) {
  if (!boardOn(ph) || !blob) return blob;
  const img = await loadImageFromBlob(blob);
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  drawBoard(ctx, c.width, c.height, ph, await boardInfo(ph));
  return new Promise((res) => c.toBlob((b) => res(b || blob), 'image/jpeg', 0.9));
}
const boardAuto = () => { try { return JSON.parse(prefs().getItem('genba.board.auto') || 'null'); } catch { return null; } };

// ---------- 写真の拡大表示 ----------
function openPhoto(ph, onChange, what = '扉', stages = PH_STAGES) {
  const wrap = document.createElement('div');
  wrap.className = 'photo-view';
  wrap.innerHTML = `
    <div class="pv-bar">
      <button class="bar-btn" data-a="close">閉じる</button>
      <div class="pv-date">${fmtDate(ph.createdAt)}</div>
      <button class="bar-btn" data-a="board">黒板</button>
      <button class="bar-btn" data-a="share">共有</button>
      <button class="bar-btn danger" data-a="del">削除</button>
    </div>
    <div class="stage pv-stage"><div class="content"><img alt="" draggable="false"><canvas class="pv-board"></canvas></div></div>
    <div class="pv-bd" hidden>
      <label class="pv-sw"><input type="checkbox" data-b="on" ${boardOn(ph) ? 'checked' : ''}><span>黒板を入れる（写真そのものは変わりません）</span></label>
      <div class="pv-row"><span>位置</span>${BOARD_POS.map(([v, l]) => `<button data-pos="${v}">${l}</button>`).join('')}</div>
      <div class="pv-row"><span>色</span>${BOARD_STYLE.map(([v, l]) => `<button data-style="${v}">${l}</button>`).join('')}</div>
      <div class="pv-row"><span>大きさ</span>${BOARD_SIZE.map(([v, l]) => `<button data-size="${v}">${l}</button>`).join('')}</div>
      <div class="pv-row pv-row2"><button data-b="all">この${what}の写真すべてを同じにする</button>
        <label class="pv-sw sm"><input type="checkbox" data-b="auto" ${boardAuto() ? 'checked' : ''}><span>これから撮る写真にも入れる</span></label></div>
      <div class="pv-note">中身は 工事名・場所（室名）・符号・区分・日付・備考（下のキャプション）。${what}の情報を直すと黒板も変わります。</div>
    </div>
    <div class="pv-cap"><div class="pv-stage-seg">${stages.map((g) => `<label><input type="radio" name="pvst" value="${g.v}" ${phStage(ph) === g.v ? 'checked' : ''}><span>${g.label}</span></label>`).join('')}</div>
      <input placeholder="キャプション（例: 丁番取付状況）" value="${esc(ph.caption || '')}"></div>`;
  document.body.appendChild(wrap);
  let url = URL.createObjectURL(ph.blob || ph.thumb);
  $('img', wrap).src = url;
  if (!ph.blob) {
    toast('元の写真を取ってきています…', 0);
    photoBlob(ph).then((b) => { if (closed || b === ph.thumb) return; toast('', 1); URL.revokeObjectURL(url); url = URL.createObjectURL(b); $('img', wrap).src = url; });
  }
  const viewer = createViewer($('.pv-stage', wrap), $('.content', wrap), ph.width || 1000, ph.height || 1000, { onTap: () => false });
  let closed = false;
  // ---- 黒板 ----
  const bcv = $('.pv-board', wrap), PW = ph.width || 1000, PH = ph.height || 1000;
  const bscale = Math.min(1, 1600 / Math.max(PW, PH));
  bcv.width = Math.round(PW * bscale); bcv.height = Math.round(PH * bscale);
  const boardDirty = { v: false };
  const drawB = async () => {
    const ctx = bcv.getContext('2d');
    ctx.clearRect(0, 0, bcv.width, bcv.height);
    wrap.querySelectorAll('[data-pos]').forEach((b) => b.classList.toggle('on', (ph.board?.pos || 'bl') === b.dataset.pos));
    wrap.querySelectorAll('[data-style]').forEach((b) => b.classList.toggle('on', (ph.board?.style || 'white') === b.dataset.style));
    wrap.querySelectorAll('[data-size]').forEach((b) => b.classList.toggle('on', (ph.board?.size || 'm') === b.dataset.size));
    if (!boardOn(ph)) return;
    const rows = await boardInfo({ ...ph, caption: $('.pv-cap input:not([type=radio])', wrap).value.trim(), stage: $('[name=pvst]:checked', wrap)?.value || ph.stage });
    drawBoard(ctx, bcv.width, bcv.height, ph, rows);
  };
  const setBoard = (o) => { ph.board = { pos: 'bl', size: 'm', style: 'white', ...(ph.board || {}), ...o }; boardDirty.v = true; drawB(); };
  drawB();
  $('.pv-cap', wrap).addEventListener('input', () => boardOn(ph) && drawB());
  $('.pv-cap', wrap).addEventListener('change', () => boardOn(ph) && drawB());
  $('.pv-bd', wrap).addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.pos) setBoard({ pos: t.dataset.pos, on: 1 });
    if (t.dataset.size) setBoard({ size: t.dataset.size, on: 1 });
    if (t.dataset.style) setBoard({ style: t.dataset.style, on: 1 });
    if (t.dataset.b === 'all') {
      const l = await db.by('photos', 'itemId', ph.itemId);
      for (const x of l) if (x.id !== ph.id) { x.board = { ...(ph.board || {}), on: boardOn(ph) ? 1 : 0 }; x.updatedAt = Date.now(); await db.put('photos', x); }
      toast(`この${what}の写真 ${l.length} 枚を同じにしました`);
      onChange?.();
    }
    $('[data-b=on]', wrap).checked = boardOn(ph);
  });
  $('[data-b=on]', wrap).addEventListener('change', (e) => setBoard({ on: e.target.checked ? 1 : 0 }));
  $('[data-b=auto]', wrap).addEventListener('change', (e) => {
    if (e.target.checked) prefs().setItem('genba.board.auto', JSON.stringify({ pos: ph.board?.pos || 'bl', size: ph.board?.size || 'm', style: ph.board?.style || 'white' }));
    else prefs().removeItem('genba.board.auto');
  });
  const close = async () => {
    if (closed) return;
    closed = true;
    const cap = $('.pv-cap input:not([type=radio])', wrap).value.trim(), st = $('[name=pvst]:checked', wrap)?.value || phStage(ph);
    if (cap !== (ph.caption || '') || st !== phStage(ph) || boardDirty.v) { 
      // 変えた所だけを、保存してある今の中身に書く（開いている間に届いた、ほかの端末の直しを消さない）。消された写真は戻さない
      const o = { ...(cap !== (ph.caption || '') ? { caption: cap } : {}), ...(st !== phStage(ph) ? { stage: st } : {}), ...(boardDirty.v ? { board: ph.board } : {}), updatedAt: Date.now() };
      const cur = await db.get('photos', ph.id);
      if (cur) { Object.assign(ph, o); await db.put('photos', Object.assign(cur, o)); } else toast('この写真は、ほかの端末で削除されました', 4000);
      onChange?.();
    }
    URL.revokeObjectURL(url);
    wrap.remove();
  };
  onCleanup(close);
  wrap.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'close') close();
    if (a === 'board') { const el = $('.pv-bd', wrap); el.hidden = !el.hidden; if (!el.hidden && !boardOn(ph)) { setBoard({ on: 1 }); $('[data-b=on]', wrap).checked = true; } requestAnimationFrame(() => viewer.fit()); }
    if (a === 'share') {
      let blob = await photoBlob(ph);
      if (boardOn(ph)) {
        const c = await actionSheet('共有する写真', [{ label: '黒板入りで共有', value: 'b' }, { label: '元の写真のまま共有', value: 'o' }]);
        if (!c) return;
        if (c === 'b') blob = await boardedBlob({ ...ph, caption: $('.pv-cap input:not([type=radio])', wrap).value.trim() }, blob);
      }
      shareOrDownload(blob, `photo_${ph.id.slice(0, 8)}.jpg`);
    }
    if (a === 'del') {
      if (!(await confirmSheet('この写真を削除します'))) return;
      await db.del('photos', ph.id);
      closed = true;
      URL.revokeObjectURL(url);
      wrap.remove();
      onChange?.();
    }
  });
  void viewer;
}

// ============================================================
// 画面: レポート（印刷・PDF保存用）
// ============================================================
async function viewReport(pid, stale) {
  const p = await db.get('projects', pid);
  if (!p) return go('#/');
  const [drawings, allItems, photos] = await Promise.all([
    db.by('drawings', 'projectId', pid), db.by('items', 'projectId', pid), db.by('photos', 'projectId', pid),
  ]);
  if (stale()) return;
  const items = worksOf(allItems);
  setBar({ title: 'レポート', back: `#/p/${pid}`, actions: [{ label: '印刷 / PDF', onClick: () => window.print() }] });
  sortDrawings(drawings);
  const phBy = {};
  photos.sort((a, b) => a.createdAt - b.createdAt).forEach((ph) => (phBy[ph.itemId] ??= []).push(ph));
  const c = { total: items.length, done: 0, ng: 0 };
  items.forEach((i) => { if (i.status === 'done') c.done++; if (i.status === 'ng') c.ng++; });

  app.innerHTML = `<div class="report">
    <div class="r-head"><h1>${esc(p.name)}</h1><div>${esc(p.address || '')}</div>
      <div class="r-sum">出力日 ${fmtDate(Date.now())} ・ 全 ${c.total} 件 ・ ${STATUSES.map((s) => `${s.label} ${items.filter((i) => (i.status || 'todo') === s.v).length}`).join(' ・ ')}</div><p class="notice">${NOTICE}</p>
    </div>
    ${drawings.map((d) => {
      const its = items.filter((i) => i.drawingId === d.id).sort((a, b) => isDev(a) - isDev(b) || natural(a.code, b.code));
      return `<section class="r-drawing">
        <h2>${esc(d.name)} <small>${its.length} 件</small></h2>
        <div class="r-plan"><img src="${objUrl(d.blob)}" alt="">
          ${(() => { const all = allItems.filter((i) => i.drawingId === d.id); return (all.some(hasLead) ? leadSvg(all.filter(hasLead), d.width, d.height) : '')
            + all.map((i) => `<div class="r-pin ${hasLead(i) ? 'lead' : ''} ${tcls(i)}" style="left:${n01(hasLead(i) ? i.lx : i.x) * 100}%;top:${n01(hasLead(i) ? i.ly : i.y) * 100}%;--c:${markColor(i)}">${esc(i.type === 'text' ? i.note : i.code || '●')}${cmtOf(i) ? `<div class="cmt">${esc(cmtOf(i))}</div>` : ''}</div>`).join(''); })()}
        </div>
        ${its.map((i) => `<article class="r-item">
          <div class="r-item-head"><b>${esc(i.code || noCode(i))}</b><span class="st" style="--c:${statusOf(i.status).color}">${statusOf(i.status).label}</span></div>
          <div class="r-item-body">
            <canvas class="r-crop" data-item="${esc(i.id)}" data-drawing="${esc(d.id)}"></canvas>
            <table>${fieldsOf(i).filter((f) => !f.status && !f.check && !f.doors && f.k !== 'code' && (f.swing ? swingAt(i, f.k) : i[f.k])).map((f) => f.swing ? `<tr><th>${f.label}</th><td class="r-swing">${swingSvg(swingOf(swingAt(i, f.k)))}${esc(swingText(swingAt(i, f.k)))}</td></tr>` : `<tr><th>${labelOf(f, i)}</th><td>${esc(valOf(f, i)).replace(/\n/g, '<br>')}</td></tr>`).join('')}
              ${linkText(i, allItems) ? `<tr><th>${isDev(i) ? 'つながる扉' : 'この扉の機器'}</th><td>${esc(linkText(i, allItems))}</td></tr>` : ''}
              ${isDoor(i) && goodsText(i) ? `<tr><th>使う商品</th><td>${goodsLines(i).map(esc).join('<br>')}</td></tr>` : ''}
              <tr><th>更新</th><td>${fmtDate(i.updatedAt)}</td></tr></table>
          </div>
          ${logsOf(i.id, allItems).length ? `<div class="r-logs"><b>不具合・交換の履歴</b>${logsOf(i.id, allItems).map((l) => `<div>${esc([logDate(l), logRes(l).label, l.trouble, logAct(l), l.note].filter(Boolean).join('　'))}</div>`).join('')}</div>` : ''}
          ${(phBy[i.id] || []).length ? `<div class="r-photos">${sortPhotos(phBy[i.id]).map((ph) => `<figure><img src="${objUrl(ph.blob || ph.thumb)}" alt=""><figcaption>${esc([phStageLabel(ph), ph.caption].filter(Boolean).join('｜'))}</figcaption></figure>`).join('')}</div>` : ''}
        </article>`).join('')}
        ${allItems.filter((i) => i.drawingId === d.id && isMemo(i) && phBy[i.id]).sort(byCode).map((i) => `<article class="r-item">
          <div class="r-item-head"><b>${esc(`メモ ${i.code || ''}`.trim())}</b></div>
          <div class="r-item-body"><canvas class="r-crop" data-item="${esc(i.id)}" data-drawing="${esc(d.id)}"></canvas>
            <table><tr><th>メモ</th><td>${esc(i.note || '').replace(/\n/g, '<br>')}</td></tr></table></div>
          <div class="r-photos">${phBy[i.id].map((ph) => `<figure><img src="${objUrl(ph.blob || ph.thumb)}" alt=""><figcaption>${esc(ph.caption)}</figcaption></figure>`).join('')}</div>
        </article>`).join('')}
      </section>`;
    }).join('')}
  </div>`;

  // ピン周辺の切り出し図を順に描画
  for (const cv of app.querySelectorAll('.r-crop')) {
    if (stale()) return;
    const d = drawings.find((x) => x.id === cv.dataset.drawing);
    const it = allItems.find((x) => x.id === cv.dataset.item);
    const sib = allItems.filter((x) => x.drawingId === d.id);
    try { await renderCrop(d, it, sib, cv, 220, 160, 0.25); } catch (e) { console.error(e); }
  }
}

// ============================================================
// 報告書PDF
// ============================================================
const REPORT_FILTERS = [
  { v: 'all', label: 'すべて', fn: () => true },
  { v: 'ng', label: '要是正のみ', fn: (i) => i.status === 'ng' },
  { v: 'open', label: '完了以外', fn: (i) => i.status !== 'done' },
  { v: 'done', label: '完了のみ', fn: (i) => i.status === 'done' },
];

// 報告書の履歴の載せ方。まとめ方（扉ごと・日付ごと）と、載せる範囲（すべて・期間・最新の 1 件）
const LOG_BY = [['item', '扉ごと'], ['day', '日付ごと']];
const LOG_RANGE = [['all', 'すべて'], ['term', '期間を選ぶ'], ['last', '最新の 1 件だけ']];
// 報告書に載せる扉・機器（選んだ図面・対象のもの）を、図面ごとに、符号の順で
function reportSections(drawings, allItems, opts) {
  const filter = REPORT_FILTERS.find((f) => f.v === opts.filter) || REPORT_FILTERS[0];
  return drawings
    .filter((d) => opts.drawings.includes(d.id))
    .map((d) => {
      const siblings = allItems.filter((i) => i.drawingId === d.id && (opts.dev || !isDev(i)));
      const pick = (l) => l.filter(filter.fn).sort((a, b) => (a.code ? 0 : 1) - (b.code ? 0 : 1) || natural(a.code, b.code));
      return { d, its: pick(doorsOf(siblings)), devs: pick(devsOf(siblings)), memos: siblings.filter((i) => isMemo(i) && i._pc).sort(byCode), siblings, extra: siblings.filter((i) => !isWork(i)) };
    });
}
// 期間。空けた所は「はじめから」「最新まで」。逆に入れてあれば入れ替える
const logTerm = (o) => { const a = o.logFrom || '', b = o.logTo || ''; return a && b && a > b ? [b, a] : [a, b]; };
// 報告書に載せる履歴を、まとまり（扉ごと・日付ごと）に分ける。どちらも古い順。all = 範囲で減らす前の件数
function reportLogs(sections, allItems, o) {
  const [from, to] = logTerm(o), groups = new Map();
  let all = 0, n = 0;
  for (const i of sections.flatMap((x) => [...x.its, ...x.devs])) {
    const own = logsOf(i.id, allItems);   // 新しい順
    all += own.length;
    const use = o.logRange === 'last' ? own.slice(0, 1) : o.logRange === 'term' ? own.filter((l) => (!from || logDay(l) >= from) && (!to || logDay(l) <= to)) : own;
    for (const l of use.reverse()) {
      const k = o.logBy === 'day' ? logDay(l) : i.id, code = i.code || noCode(i), room = i.room || '';
      if (!groups.has(k)) groups.set(k, { key: k, head: o.logBy === 'day' ? logDate(l) : code, sub: o.logBy === 'day' ? '' : room, rows: [] });
      groups.get(k).rows.push({ date: logDate(l), code, room, trouble: l.trouble || '', act: [logAct(l), l.note, l.by && `（${l.by}）`].filter(Boolean).join('\n'), res: logRes(l) });
      n++;
    }
  }
  const list = [...groups.values()];
  if (o.logBy === 'day') list.sort((a, b) => a.key.localeCompare(b.key));
  const d = (v) => v.split('-').map(Number).join('/');
  const label = o.logRange === 'last' ? '最新の 1 件だけ' : o.logRange === 'term' && (from || to) ? `${from ? d(from) : ''}〜${to ? d(to) : ''}` : '';
  return { groups: list, n, all, label, by: o.logBy };
}

// 作るもの。現場全体の報告書・その日の作業報告書（日報）・両方を 1 つの PDF に
const REPORT_KINDS = [['site', '現場全体'], ['day', 'その日の作業<br>（日報）'], ['both', '両方を<br>1 つに']];
async function reportDialog(p) {
  const [drawings, allItems, allPhotos] = await Promise.all([db.by('drawings', 'projectId', p.id).then(sortDrawings), db.by('items', 'projectId', p.id), db.by('photos', 'projectId', p.id)]);
  const hasDev = allItems.some(isDev), hasLog = allItems.some(isLog), hasGoods = allItems.some((i) => isDoor(i) && goodsText(i));
  const key = 'genba.report.' + p.id;
  let saved = {};
  try { saved = JSON.parse(prefs().getItem(key) || '{}'); } catch { /* noop */ }
  const o = {
    kind: 'site', title: '建具調査報告書', author: '', cover: true, plan: true, list: true, detail: true, photos: true, dev: true, log: true,
    perPage: 2, filter: 'all', goods: true, logBy: 'item', logRange: 'all', logFrom: '', logTo: '', drawings: drawings.map((d) => d.id), ...saved,
  };
  // 前に報告書を作ったあとで足した図面は、はじめからチェックを入れておく（known = そのとき現場にあった図面）
  if (Array.isArray(saved.drawings)) { const known = Array.isArray(saved.known) ? saved.known : saved.drawings; o.drawings = [...saved.drawings, ...drawings.map((d) => d.id).filter((id) => !known.includes(id))]; }
  if (!drawings.length) o.kind = 'day';   // 図面がなければ、日報だけ作れる
  const day = dayPart(p, TOOLS, allItems, allPhotos);
  const chk = (k, label) => `<label class="check"><input type="checkbox" name="${k}" ${o[k] ? 'checked' : ''}><span>${label}</span></label>`;
  const seg = (k, list) => `<div class="seg" style="grid-template-columns:repeat(${list.length},1fr)">${list.map(([v, t]) => `<label style="--c:var(--accent)"><input type="radio" name="${k}" value="${v}" ${o[k] === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
  const s = openSheet(`<form class="sheet-form report-form">
    <div class="sheet-title">報告書・日報を作成</div>
    <div class="fld full" ${drawings.length ? '' : 'hidden'}><span>作るもの</span>${seg('kind', REPORT_KINDS)}</div>
    <div class="form-part day-part" data-part="day"><h3>その日の作業（日報）</h3>${day.html}</div>
    <div class="form-part" data-part="site"><h3>現場全体の報告書</h3>
    <label class="fld full"><span>タイトル</span><input name="title" value="${esc(o.title)}"></label>
    <label class="fld full"><span>作成者（会社名・氏名）</span><input name="author" value="${esc(o.author)}" placeholder="例: 高見興業株式会社"></label>
    <div class="fld full"><span>入れる内容</span><div class="checks">
      ${chk('cover', '表紙（集計表）')}${chk('plan', '図面（GATE の位置）')}${chk('list', '一覧表（番号順）')}${chk('detail', hasDev ? '扉・機器ごとの詳細' : '扉ごとの詳細')}${chk('photos', '詳細に写真を入れる')}${hasDev ? chk('dev', '機器（制御盤・リーダーなど）も入れる') : ''}${hasLog ? chk('log', '不具合・交換の履歴') : ''}${hasGoods ? chk('goods', '使う商品の一覧（現場全体）') : ''}
    </div></div>
    ${hasLog ? `<div class="fld full log-opts" data-logopts><span>履歴のまとめ方</span>${seg('logBy', hasDev ? [['item', '扉・機器ごと'], LOG_BY[1]] : LOG_BY)}
      <span>載せる履歴</span>${seg('logRange', LOG_RANGE)}
      <div class="log-term" data-term><input type="date" name="logFrom" value="${esc(o.logFrom)}" aria-label="いつから"><b>〜</b><input type="date" name="logTo" value="${esc(o.logTo)}" aria-label="いつまで"></div>
      <button type="button" class="btn sm" data-sameday>日報の作業日と同じ日にする</button>
      <small data-logn></small></div>` : ''}
    <div class="row2">
      <label class="fld"><span>詳細の配置</span><select name="perPage">
        <option value="2" ${+o.perPage === 2 ? 'selected' : ''}>1ページに2件</option>
        <option value="1" ${+o.perPage === 1 ? 'selected' : ''}>1ページに1件（写真大きめ）</option></select></label>
      <label class="fld"><span>対象</span><select name="filter">
        ${REPORT_FILTERS.map((f) => `<option value="${f.v}" ${o.filter === f.v ? 'selected' : ''}>${f.label}</option>`).join('')}</select></label>
    </div>
    <div class="fld full"><span>図面（フロア）※ 並び順は図面一覧の「⋯」で変更</span><div class="checks">
      ${drawings.map((d) => `<label class="check"><input type="checkbox" name="d" value="${esc(d.id)}" ${o.drawings.includes(d.id) ? 'checked' : ''}><span>${esc(d.name)}</span></label>`).join('')}
    </div></div></div>
    <div class="row"><button type="button" class="btn" data-cancel>キャンセル</button><button class="btn primary">PDFを作成</button></div>
  </form>`);
  const form = $('form', s.el);
  day.mount($('[data-part=day]', form));
  let dayShown = false;   // 日報の欄を一度でも開いたら、書きかけを残す
  s.el.addEventListener('click', (e) => { if (e.target === s.el || e.target.closest('[data-cancel]')) { if (dayShown) day.keep(); s.close(); } });
  const read = () => {
    const fd = new FormData(form);
    return {
      kind: String(fd.get('kind') || o.kind),
      title: String(fd.get('title') || '').trim() || '建具調査報告書',
      author: String(fd.get('author') || '').trim(),
      cover: fd.has('cover'), plan: fd.has('plan'), list: fd.has('list'), detail: fd.has('detail'), photos: fd.has('photos'), dev: hasDev ? fd.has('dev') : o.dev, log: hasLog ? fd.has('log') : o.log, goods: hasGoods ? fd.has('goods') : o.goods,
      ...Object.fromEntries(['logBy', 'logRange', 'logFrom', 'logTo'].map((k) => [k, hasLog ? String(fd.get(k) || '') : o[k]])),
      perPage: +fd.get('perPage') || 2, filter: String(fd.get('filter') || 'all'), drawings: fd.getAll('d').map(String),
    };
  };
  // 履歴の載せ方は「不具合・交換の履歴」を入れるときだけ出す。何件載るかを、選ぶたびに数え直す
  const showLogs = () => {
    const box = $('[data-logopts]', form); if (!box) return;
    const r = read(); box.hidden = !r.log; $('[data-term]', box).hidden = r.logRange !== 'term'; $('[data-sameday]', box).hidden = r.logRange !== 'term' || r.kind !== 'both';
    const { n, all } = reportLogs(reportSections(drawings, allItems, r), allItems, r);
    $('[data-logn]', box).textContent = (r.logRange === 'term' ? '空けておくと、はじめから・最新までになります。' : r.logRange === 'last' ? `${hasDev ? '扉・機器' : '扉'}ごとに、いちばん新しい 1 件を載せます。` : '')
      + (!n ? '載る履歴はありません（履歴のページは作りません）。' : n === all ? `全部の ${n} 件が載ります。` : `${all} 件のうち ${n} 件が載ります。`);
  };
  // 選んだものの欄だけを出す。見出しは、両方のときだけ
  const showKind = () => {
    const k = read().kind;
    for (const el of form.querySelectorAll('[data-part]')) { el.hidden = k !== 'both' && k !== el.dataset.part; $('h3', el).hidden = k !== 'both'; }
    form.elements.author.placeholder = k === 'both' ? '空けておくと、日報の会社名・作業した人が入ります' : '例: 高見興業株式会社';
    if (k !== 'site') dayShown = true;
  };
  const showAll = () => { showKind(); showLogs(); };
  form.addEventListener('input', showAll); form.addEventListener('change', showAll);
  $('[data-sameday]', form)?.addEventListener('click', () => { form.elements.logFrom.value = form.elements.logTo.value = day.day(); showLogs(); });
  showAll();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const opts = read();
    if (opts.kind !== 'day' && !opts.drawings.length) return toast('図面を1つ以上選んでください');
    const d = opts.kind === 'site' ? null : day.pick();
    if (opts.kind !== 'site' && !d) return toast('日報に入れる扉を選ぶか、「そのほかの報告」を書いてください', 4000);
    if (opts.kind === 'site' && dayShown) day.keep();
    if (drawings.length) try { prefs().setItem(key, JSON.stringify({ ...opts, known: drawings.map((d) => d.id) })); } catch { /* noop */ }
    s.close();
    await buildReportPdf(p, drawings, opts, d);
  });
}

// できた PDF を見る・送る。small = 元の写真を取ってこられず、小さい見本で入れた枚数
async function pdfDone(blob, name, pageCount, small) {
  const mb = (blob.size / 1024 / 1024).toFixed(1);
  const a = await actionSheet(`PDFができました（${pageCount} ページ・${mb}MB）${small ? `　※ 元の写真を取ってこられなかった ${small} 枚は、小さい写真で入っています（電波のある所で作り直すと、きれいに入ります）` : ''}`, [
    { label: 'プレビュー', value: 'view' },
    { label: '保存・共有（メール・ファイル・AirDrop など）', value: 'share' },
  ]);
  if (a === 'view') {
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank') || location.assign(url);
    setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
  }
  if (a === 'share') shareOrDownload(blob, name);
}

// dayO = 日報に入れるもの（dayPart の pick）。なければ現場全体の報告書だけ
async function buildReportPdf(p, drawings, opts, dayO) {
  if (opts.kind === 'day') opts = { ...opts, title: DAY_TITLE, cover: false, log: false, goods: false, drawings: [] };
  else if (dayO && !opts.author) opts = { ...opts, author: [dayO.org, dayO.who].filter(Boolean).join('　') };
  const filter = REPORT_FILTERS.find((f) => f.v === opts.filter) || REPORT_FILTERS[0];
  const [allItems, photos] = await Promise.all([db.by('items', 'projectId', p.id), db.by('photos', 'projectId', p.id)]);
  const pcs = {};
  photos.forEach((ph) => { pcs[ph.itemId] = (pcs[ph.itemId] || 0) + 1; });
  allItems.forEach((i) => { i._pc = pcs[i.id] || 0; i._links = opts.dev ? linkText(i, allItems) : ''; i._goods = isDoor(i) ? goodsLines(i).join('\n') : ''; });
  const sections = reportSections(drawings, allItems, opts);
  const logs = opts.log === false ? null : reportLogs(sections, allItems, opts);
  // 使う商品: 選んだ図面・対象の扉の分を、品ごとに合計する
  const goods = opts.goods === false ? [] : goodsRows(sections.flatMap((x) => x.its), noCode);
  const d0 = new Date();
  const date = `${d0.getFullYear()}年${d0.getMonth() + 1}月${d0.getDate()}日`;
  let small = 0;   // 元の写真を取ってこられず、小さい見本で入れた枚数
  try {
    toast('PDFを作成中…', 0);
    const dayPages = dayO ? await dayReport(p, TOOLS, dayO, () => small++) : [];
    const { blob, pageCount } = await makeReportPdf({
      ...opts, project: p, sections, logs, goods, date, dayPages,
      footer: opts.kind === 'day' ? `${p.name}　${DAY_TITLE}　${dayText(dayO.day)}` : `${p.name}　${opts.title}　${date}${opts.author ? '　' + opts.author : ''}`,
      filterLabel: filter.v === 'all' ? '' : filter.label,
    }, {
      STATUSES, statusOf, newWord, newBsText, isDev, isMemo, fmtDate, getDrawingImage, renderCrop, drawPinMarker, drawMarks, loadImageFromBlob,
      photosOf: async (itemId) => { const l = sortPhotos(await db.by('photos', 'itemId', itemId)); for (const ph of l) { if (!ph.blob) { ph.blob = await photoBlob(ph, true); if (ph.blob === ph.thumb) small++; } if (boardOn(ph)) ph.blob = await boardedBlob(ph, ph.blob); } return l; },
      phStageLabel,
    }, (n, total) => toast(`PDFを作成中… ${n} / ${total} ページ`, 0));
    toast('', 1);
    const name = `${p.name}_${opts.title}_${opts.kind === 'day' ? dayO.day.replace(/-/g, '') : dateStamp()}.pdf`;
    await pdfDone(blob, name, pageCount, small);
  } catch (e) {
    console.error(e);
    toast(`PDFを作成できませんでした: ${e.message}`, 6000);
  }
}

// ============================================================
// 出力（CSV / バックアップ）
// ============================================================
// 作業報告書（day-report.js）に渡す道具
const TOOLS = {
  NOTICE, uid, esc, natural, ymd, noCode, openSheet, toast, isDoor, isWork, isMemo, isLog, logDay, logRes, logAct, statusOf, sortPhotos, phStageLabel, loadImageFromBlob, pdfDone,
  photoFor: async (ph) => { const b = await photoBlob(ph, true); return { blob: await boardedBlob(ph, b), small: !ph.blob && b === ph.thumb }; },
};
// 現場全体の「使う商品」の一覧（goods.js）
async function showGoodsList(pid) {
  const [p, items] = await Promise.all([db.get('projects', pid), db.by('items', 'projectId', pid)]);
  if (p) goodsListSheet(p, doorsOf(items).sort(byCode), TOOLS);
}
async function exportCsv(p) {
  const [drawings, allItems, photos] = await Promise.all([
    db.by('drawings', 'projectId', p.id), db.by('items', 'projectId', p.id), db.by('photos', 'projectId', p.id),
  ]);
  const items = worksOf(allItems);
  const dn = Object.fromEntries(drawings.map((d) => [d.id, d.name]));
  const pc = {};
  photos.forEach((ph) => { pc[ph.itemId] = (pc[ph.itemId] || 0) + 1; });
  const cell = (v) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const F = FIELDS.filter((f) => !f.swing && !f.seg), miwaCell = (x) => [miwaName(x), miwaNote(x) && `（${miwaNote(x)}）`].filter(Boolean).join('');
  const head = ['図面', ...F.map((f) => f.label), '写真枚数', '登録日時', '更新日時', '区分', 'つながる扉・機器', '開く向き', '美和ロックの呼び方', '施工後の開く向き', '施工後の美和ロックの呼び方', '使う商品', '錠の工事'];   // 前からある列の並びは変えない（足すのは右端）
  const rows = items
    .sort((a, b) => natural(dn[a.drawingId], dn[b.drawingId]) || isDev(a) - isDev(b) || natural(a.code, b.code))
    .map((i) => [dn[i.drawingId], ...F.map((f) => (f.status ? statusOf(i.status).label : f.check ? (i[f.k] ? '○' : '') : valOf(f, i))), pc[i.id] || 0, fmtDate(i.createdAt), fmtDate(i.updatedAt), isDev(i) ? '機器' : '扉', linkText(i, allItems), swingText(i), miwaCell(i), ...(swingAfter(i) ? [swingText(swingAfter(i)), miwaCell(swingAfter(i))] : [swingOf(i) ? '変更なし' : '', '']), goodsText(i), i.newWork || '']);
  const csv = '﻿' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  await shareOrDownload(new Blob([csv], { type: 'text/csv' }), `${p.name}_一覧_${dateStamp()}.csv`);
}

async function exportLogCsv(p, logs, code, room) {
  const cell = (v) => { const s = String(v ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const ex = (l, f) => { const x = logExs(l).map(f); return x.length > 1 ? x.map((v) => v || '-').join(' / ') : x[0] || ''; };   // 2 か所以上は「/」で区切り、3 つの列の順をそろえる
  const rows = logs.map((l) => [logDate(l), code(l), room(l), l.trouble, l.act, ex(l, (x) => x.part), ex(l, (x) => x.from), ex(l, logTo), logRes(l).label, l.note, l.by]);
  const csv = '\ufeff' + [['日付', '符号', '室名・場所', '不具合の内容', 'したこと', '交換した所', '前の品', '新しい品', '今の様子', 'メモ', '対応した人'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  await shareOrDownload(new Blob([csv], { type: 'text/csv' }), `${p.name}_履歴_${dateStamp()}.csv`);
}

const dateStamp = () => { const d = new Date(); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; };
const blobToDataUrl = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });

async function exportBackup(project) {
  try {
    toast('バックアップを作成中…', 0);
    const out = { app: 'genba-pin', version: 1, exportedAt: Date.now(), data: {} };
    let small = 0;   // 元の写真を取ってこられず、小さい見本しか入らない枚数
    for (const s of ['projects', 'drawings', 'items', 'photos']) {
      let rows = await db.all(s);
      if (project) rows = rows.filter((r) => (s === 'projects' ? r.id === project.id : r.projectId === project.id));
      out.data[s] = [];
      for (const r of rows) {
        if (s === 'photos' && !r.blob) {   // 元の写真が端末になければ取ってくる。取れないときは見本だけ（見本を元の写真として入れない）
          const b = await photoBlob(r, true);
          if (b && b !== r.thumb) r.blob = b; else small++;
        }
        const o = { ...r };
        for (const k of ['_etag', '_dirty', '_blobDone', '_base', 'cloud']) delete o[k];
        for (const k of ['blob', 'thumb']) if (o[k] instanceof Blob) o[k] = { __blob: await blobToDataUrl(o[k]) };
        out.data[s].push(o);
      }
    }
    const name = `${project ? project.name : 'LOCKSMITH GATE 全データ'}_backup_${dateStamp()}.json`;
    if (small) {
      toast('', 1);
      if (!(await confirmSheet(`元の写真を取ってこられなかった写真が ${small} 枚あります（電波がない・ログインが切れている など）。この ${small} 枚は、小さい見本だけがバックアップに入ります。電波のある所でやり直すと、元の写真が入ります。`, 'このまま作る'))) return;
    }
    toast('保存先を選んでください');
    await shareOrDownload(new Blob([JSON.stringify(out)], { type: 'application/json' }), name);
  } catch (e) {
    toast(`バックアップに失敗しました: ${e.message}`, 5000);
  }
}

async function importBackup() {
  const [f] = await pickFiles({ accept: 'application/json,.json' });
  if (!f) return;
  try {
    toast('読み込み中…', 0);
    const json = JSON.parse(await f.text());
    if (json.app !== 'genba-pin' || !json.data) throw new Error('このアプリのバックアップファイルではありません');
    const n = json.data.projects?.length || 0;
    if (!(await confirmSheet(`${n} 件の現場を復元します。同じデータがある場合は上書きされます。`, '復元する'))) return toast('', 1);
    for (const s of ['projects', 'drawings', 'items', 'photos']) {
      const rows = [];
      for (const raw of json.data[s] || []) {
        const r = cloud.clean(s, raw);   // 形を確かめる（おかしなものは入れない）
        if (!r) continue;
        for (const k of ['blob', 'thumb']) if (typeof raw[k]?.__blob === 'string' && raw[k].__blob.startsWith('data:image/')) r[k] = await (await fetch(raw[k].__blob)).blob();
        // バックアップに元の写真が入っていないときは、この端末にある写真を残す
        if ((s === 'photos' || s === 'drawings') && !r.blob) { const cur = await db.get(s, r.id); if (cur?.blob) r.blob = cur.blob; if (!r.thumb && cur?.thumb) r.thumb = cur.thumb; }
        if (s === 'drawings' && !r.blob) continue;
        rows.push(r);
      }
      await db.putMany(s, rows);
    }
    await migrateItems();
    toast('復元しました');
    route();
  } catch (e) {
    toast(`復元に失敗しました: ${e.message}`, 5000);
  }
}

// ============================================================
// 削除（関連データもまとめて）
// ============================================================
// クラウドにつないだ現場では、消すとほかの人の端末からも消えることを伝える
async function sharedNote(projectId) {
  const c = (await db.get('projects', projectId))?.cloud;
  return c ? ` ${cloud.provider(c.provider)?.name} につないだ現場なので、ほかの端末・ほかの人の画面からも消えます。` : '';
}
async function logNote(it) {
  const n = logsOf(it.id, await db.by('items', 'projectId', it.projectId)).length;
  return n ? `・履歴 ${n} 件` : '';
}
async function deleteItem(id) {
  const it = await db.get('items', id);
  if (it && isWork(it)) for (const l of logsOf(id, await db.by('items', 'projectId', it.projectId))) await deleteItem(l.id);
  for (const ph of await db.by('photos', 'itemId', id)) await db.del('photos', ph.id);
  await db.del('items', id);
}
async function deleteDrawing(id) {
  for (const i of await db.by('items', 'drawingId', id)) await deleteItem(i.id);
  drawingImgCache.delete(id);
  await db.del('drawings', id);
}
async function deleteProject(id, { localOnly = false } = {}) {
  if (localOnly) {
    // 保存先は消さずに、この端末のデータだけ削除
    // 現場を先に消してから、動いている同期に「外した」と知らせる（外したあとに同期が書き戻さないように）
    cloud.dropProject(id);
    await db.delRaw('projects', id);
    cloud.dropProject(id);
    for (const s of ['photos', 'items', 'drawings', 'tombstones']) {
      for (const r of await db.by(s, 'projectId', id)) await db.delRaw(s, r.id);
    }
    return;
  }
  for (const d of await db.by('drawings', 'projectId', id)) await deleteDrawing(d.id);
  for (const i of await db.by('items', 'projectId', id)) await deleteItem(i.id);
  await db.del('projects', id);
}

// ============================================================
// クラウド（OneDrive・Google ドライブ・Dropbox）の画面
// ============================================================
const hhmm = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
// ログインしていない（期限切れも）ときは、どの画面でもヘッダーの下に帯を出す。
// どれか 1 つにログインしていれば、ほかの使っていない保存先のことは言わない
const loggedOut = () => cloud.providers().find((x) => x.account() && (!x.hasSession() || cloud.status(x.id).state === 'login'));
function updateLoginBanner() {
  const el = document.getElementById('nolog'); if (!el) return;
  const cut = loggedOut();
  const out = cloud.isConfigured() && (!cloud.account() || !!cut);
  el.textContent = cut ? `⚠ ${cut.name} のログイン切れ（同期していません）・押すとログイン` : `⚠ ${cloud.providers().length > 1 ? 'クラウドに' : 'OneDrive '}未ログイン（この端末だけに保存）・押すとログイン`;
  el.hidden = !out; document.body.classList.toggle('nolog', out);
}
document.getElementById('nolog')?.addEventListener('click', () => {
  const cut = loggedOut();
  // Google は約 1 時間で切れるきまりなので、帯を押したらすぐつなぎ直す
  if (cut?.id === 'google') return startLogin(cut);
  cloudMenu(cut);
});
const startLogin = (x) => x.login().catch((e) => toast(e.message, 5000));
// 「まだ ○○ にありません」の ○○
const cloudWord = () => { const on = cloud.providers().filter((x) => x.hasSession()); return on.length === 1 ? ` ${on[0].name} ` : 'クラウド'; };
// 保存先を選ぶ。1 つしかなければ聞かない。all: ログインしていない保存先も出す
async function pickCloud(title, all = false) {
  const list = cloud.providers().filter((x) => all || x.hasSession());
  if (list.length < 2) return list[0] || null;
  return actionSheet(title, list.map((x) => ({ label: `☁ ${x.name}${x.canShare ? '（ほかの人とも共有できる）' : '（自分の端末どうし）'}`, value: x })));
}
function cloudText(x) {
  const acc = x.account();
  if (!acc) return `⚠ ${x.name} にログインしていません（同期していません）`;
  const s = cloud.status(x.id);
  const t = {
    syncing: '同期中…',
    ok: `同期済み ${s.at ? hhmm(s.at) : ''}`,
    idle: '接続済み',
    offline: 'オフライン（電波が戻ると自動で送信します）',
    login: '⚠ 再ログインが必要です（タップ）',
    error: '⚠ 同期エラー（タップで詳細）',
  }[s.state] || '';
  return `☁ ${x.name}: ${esc(acc.name || acc.mail || '')} ・ ${t}`;
}
// 同期の様子の行。id を渡すとその保存先だけ、なければログインしたことのある保存先を全部
const cloudLineHtml = (id) => cloud.providers().filter((x) => (id ? x.id === id : x.account()))
  .map((x, i) => `<button class="cloud-line" ${i ? '' : 'id="cloudLine"'} data-cloud="${x.id}">${cloudText(x)}</button>`).join('');
document.addEventListener('click', (e) => { const b = e.target.closest('[data-cloud]'); if (b) cloudMenu(cloud.provider(b.dataset.cloud)); });

async function syncNow(x) {
  if (!x.hasSession()) return cloudMenu(x);
  toast('同期中…', 0);
  await cloud.syncAll();
  const s = cloud.status(x.id);
  toast(s.state === 'ok' ? '同期しました' : s.msg || '同期できませんでした', s.state === 'ok' ? 2000 : 5000);
}

// x: どの保存先か。なければ選んでもらう（1 つしかなければ、そのまま）
async function cloudMenu(x) {
  const list = cloud.providers();
  if (!list.length) return toast('クラウドの連携は準備中です', 3000);
  if (!list.includes(x)) {
    x = list.length === 1 ? list[0] : await actionSheet('現場を保存するところを選んでください。ほかの人と共有できるのは OneDrive です。', list.map((v) => ({
      label: `${v.name}${!v.account() ? '' : v.hasSession() ? '（ログイン中）' : '（ログイン切れ）'}`, value: v,
    })));
    if (!x) return;
  }
  const acc = x.account();
  if (!acc || !x.hasSession()) {
    const a = await actionSheet(
      acc ? (x.id === 'google' ? 'Google のログインは約 1 時間で切れます。もう一度ログインすると、続きから同期します。' : 'ログインの有効期限が切れました。もう一度ログインしてください。')
        : x.canShare ? `${x.name} にログインすると、現場を ${x.name} に保存してチームで共有できます。`
          : `${x.name} にログインすると、現場を ${x.name} に保存して、同じアカウントのほかの端末でも使えます。このアプリが見られるのは、このアプリが作ったファイルだけです。`,
      [{ label: x.loginLabel, value: 'login' }],
    );
    if (a === 'login') startLogin(x);
    return;
  }
  const st = cloud.status(x.id);
  if (st.state === 'error' && st.msg) toast(st.msg, 6000);
  const a = await actionSheet(`${list.length > 1 ? `${x.name}: ` : ''}${acc.name || ''}${acc.mail ? `（${acc.mail}）` : ''}`, [
    { label: '今すぐ同期', value: 'sync' },
    { label: `${x.name} の現場を開く`, value: 'open' },
    ...(x.canShare ? [{ label: '共有リンクから現場を追加', value: 'link' }] : []),
    ...(list.length > 1 ? [{ label: 'ほかの保存先', value: 'other' }] : []),
    { label: 'ログアウト', value: 'logout', danger: true },
  ]);
  if (a === 'sync') syncNow(x);
  if (a === 'open') openCloudPicker(x);
  if (a === 'other') cloudMenu();
  if (a === 'link') {
    const v = await formSheet('共有リンクから追加', [{ k: 'url', label: `${x.name} の共有リンク（フォルダ）`, ph: 'https://...' }], '追加');
    if (!v?.url?.trim()) return;
    try {
      toast('読み込み中…', 0);
      const id = await cloud.openCloudProject(await cloud.resolveShareLink(v.url));
      toast('追加しました');
      go(`#/p/${id}`);
    } catch (e) {
      toast(e.message, 5000);
    }
  }
  if (a === 'logout') {
    if (!(await confirmSheet(`ログアウトします。${x.name} の現場はこの端末に残りますが、同期は止まります。`, 'ログアウト'))) return;
    cloud.logout(x.id);
    route();
  }
}

async function openCloudPicker(x) {
  toast(`${x.name} を確認中…`, 0);
  let list;
  try { list = await cloud.listCloudProjects(x.id); } catch (e) { return toast(e.message, 5000); }
  const linked = new Set((await db.all('projects')).filter((p) => p.cloud).map((p) => p.cloud.folderId));
  const cands = list.filter((e) => !linked.has(e.folderId));
  if (!cands.length) return toast('追加できる現場はありません（すべてこの端末にあります）', 3500);
  toast('', 1);
  const e = await actionSheet('開く現場を選んでください（👥 は共有された現場）', cands.map((c) => ({
    label: `${c.shared ? '👥 ' : ''}${c.name}${c.owner ? `（${c.owner}）` : ''}`, value: c,
  })));
  if (!e) return;
  try {
    toast('ダウンロード中…', 0);
    const id = await cloud.openCloudProject(e);
    toast('追加しました');
    go(`#/p/${id}`);
  } catch (err) {
    toast(err.message, 5000);
  }
}

// ============================================================
// 起動
// ============================================================
document.addEventListener('gesturestart', (e) => e.preventDefault());
window.addEventListener('hashchange', route);

cloud.setThumbMaker(async (blob, max) => (await resizeToBlob(await loadImageFromBlob(blob), max, 'image/jpeg', 0.8)).blob);
cloud.onStatus(() => { document.querySelectorAll('[data-cloud]').forEach((el) => { el.innerHTML = cloudText(cloud.provider(el.dataset.cloud)); }); updateLoginBanner(); });
cloud.onRemoteChange(async () => {
  await migrateItems().catch(console.error);
  if (sheetRoot.children.length || document.querySelector('.photo-view')) return; // 操作中は画面を変えない
  if (viewRefresh) return viewRefresh();
  const y = window.scrollY; await route(); window.scrollTo(0, y);   // 見ていた所のまま
});
// 前の形（「錠・金物」「メーカー・品番」の自由入力）を、メーカー・品番・BS・その他金物に分ける。1件1回だけ
function splitMaker(text) {
  const m = String(text || '').trim().match(/^(\S+)\s*(.*)$/);
  if (!m) return { maker: '', rest: '' };
  const hit = LOCK_MAKERS.find((x) => x !== 'その他' && x.toLowerCase() === m[1].toLowerCase());
  return hit ? { maker: hit, rest: m[2] } : { maker: '', rest: String(text).trim() };
}
async function migrateItems() {
  const items = await db.all('items');
  for (const it of items) {
    if (it._hw2) continue;
    const oldHw = String(it.hardware || '').trim();
    const oldMk = String(it.maker || '').trim();
    if (!oldHw && !oldMk) continue; // 書き換えるものがない
    {
      const a = splitMaker(oldHw);
      const b = splitMaker(oldMk);
      let maker = '', model = '', other = '';
      if (a.maker) { maker = a.maker; model = a.rest; if (oldMk && !oldHw.includes(oldMk)) other = oldMk; }
      else if (b.maker) { maker = b.maker; model = b.rest; other = oldHw; } // 「錠・金物」はクローザーなどの金物だった
      else { model = oldMk || oldHw; if (oldMk && oldHw) other = oldHw; }
      const bsHit = model.match(/\s*BS\s*(\d+)\s*/i);
      if (bsHit) { if (!it.bs) it.bs = bsHit[1]; model = model.replace(bsHit[0], ' ').trim(); }
      it.legacy = { hardware: oldHw, maker: oldMk };
      it.maker = maker;
      it.model = it.model || model;
      if (other) it.otherHw = [it.otherHw, other].filter(Boolean).join('\n');
      delete it.hardware;
    }
    it._hw2 = 1;
    await db.put('items', it);
  }
}

(async () => {
  if (PRACTICE) {   // 練習: 見本の現場を用意して始める。クラウドのログインも同期もしない
    try { await bootPractice({ openHelp, resizeToBlob, uid, ymd }); } catch (e) { console.error(e); toast(`練習を始められませんでした: ${e.message}`, 6000); }
    return route();
  }
  await migrateItems().catch((e) => console.error('移行', e));
  try {
    const x = await cloud.handleRedirect();
    if (x) toast(`${x.name} にログインしました`, 3000);
  } catch (e) {
    toast(`ログインできませんでした: ${e.message}`, 6000);
  }
  cloud.startAutoSync();
  route();
  cloud.syncAll();
})();

// 版の表示（どの版を開いているか確かめるため。現場一覧と現場の画面の右下。形は LOCKSMITHCAD と同じ）
{
  const [, y, mo, d, h, mi] = APP_AT.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)$/);
  const at = new Date(Date.UTC(+y, mo - 1, +d, +h, +mi)).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  const el = document.createElement('div');
  el.id = 'ver';
  el.textContent = `Ver. ${APP_VER}（${at}）`;
  document.body.append(el);
}

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  // 新しいバージョンが入ったら自動で再読み込み（初回インストール時は除く）
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !window.__reloading) { window.__reloading = true; location.reload(); }
  });
  navigator.serviceWorker.register('./sw.js').then((r) => r.update()).catch((e) => console.warn('SW登録失敗', e));
}
