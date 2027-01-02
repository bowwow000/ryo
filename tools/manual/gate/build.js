// LOCKSMITH GATE 図解説明書（A4 横・タブレット／パソコンの画面で説明）
// 使い方: WORK=作業フォルダ node build.js → 作業フォルダの manual.pdf
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
const D = process.env.WORK || path.join(os.tmpdir(), 'gate-manual');   // shoot.js と同じ作業フォルダ
const REPO = path.resolve(__dirname, '../../..');
const img = (f) => 'file://' + (path.isAbsolute(f) ? f : path.join(D, f));
const shot = (n) => img('shots/' + n + '.png');
const MARKS = JSON.parse(fs.readFileSync(path.join(D, 'marks.json'), 'utf8'));
const TODAY = (() => { const d = new Date(); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; })();

// タブレットの画面 + 番号の印。pick = [[元の番号, 出す番号], …]（省略で全部）
const tab = (n, cap = '', w = 170, pick = null) => {
  let mk = MARKS[n] || [];
  if (pick) mk = pick.map(([a, b]) => { const m = mk.find((x) => x[2] === a); return m && [m[0], m[1], b]; }).filter(Boolean);
  return `<figure class="tab" style="width:${w}mm">
    <div class="scr"><img src="${shot(n)}">${mk.map(([x, y, k]) => `<i class="mk" style="left:${x}%;top:${y}%">${k}</i>`).join('')}</div>
    ${cap ? `<figcaption>${cap}</figcaption>` : ''}
  </figure>`;
};
// 画面の一部だけを大きく出す。x0〜x1 = 横の範囲（%）。印もその中に入れる
const part = (n, cap, w, x0, x1, pick = null) => tab(n, cap, w, pick)
  .replace('<img ', `<img style="width:${10000 / (x1 - x0)}%;margin-left:${-100 * x0 / (x1 - x0)}%" `)
  .replace(/left:([\d.]+)%/g, (_, x) => `left:${Math.max(4, Math.min(96, (x - x0) / (x1 - x0) * 100))}%`);
const ex = (items, cls = '') => `<ol class="ex ${cls}">${items.map(([k, t, d]) => `<li><b class="n">${k}</b><div><b>${t}</b>${d ? `<p>${d}</p>` : ''}</div></li>`).join('')}</ol>`;
const page = (title, lead, body) => ({ title, lead, body });
const one = (n, items, extra = '', w = 172) => `<div class="row">${tab(n, '', w)}<div class="side">${ex(items)}${extra}</div></div>`;

const pages = [
  page('現場一覧', 'アプリを開くと最初に出る画面です。「現場一覧 → 現場 → 図面 → 扉」の順に開いていきます。',
    one('01_home', [
      [1, '説明書', 'この説明書が開きます'],
      [2, '☁ 保存先', 'OneDrive・Google ドライブ・Dropbox へのログイン、同期、保存してある現場を開く'],
      [3, '⋯ メニュー', 'バックアップ・復元・使用容量'],
      [4, '保存先の状態', 'ログイン中の名前と、最後に同期した時刻'],
      [5, '現場', '押すと開く。完了数と要是正の数が出る。☁ は保存先に保存済みの印'],
      [6, 'まだ OneDrive にありません', 'ログイン中に出る。押すと保存して、ほかの機器でも見られる'],
      [7, '＋ 新規現場', ''],
      [8, 'Ver.', '今使っている版の番号と、公開した日時'],
    ])),

  page('はじめての現場', '現場を作り、図面を入れて、扉に GATE を立てるまで。',
    `<div class="g4">
      <div class="st">${tab('02_newproject', '', 90)}<div><h3><b>1</b>現場を作る</h3><p>「＋ 新規現場」→ 現場名と住所・メモを入れて「作成」。</p></div></div>
      <div class="st">${tab('03_project_empty', '', 90)}<div><h3><b>2</b>図面を入れる</h3><p>「＋ 図面を取り込む」→ PDF・画像を選ぶ。PDF は 1 ページずつ図面になる。何枚でもまとめて入れられる。</p></div></div>
      <div class="st">${tab('06_addmode', '', 90)}<div><h3><b>3</b>GATE を立てる</h3><p>図面を開いて「＋追加」→「扉（GATE）」→ 扉の位置をタップ。符号は前の続きの番号が自動で入る。</p></div></div>
      <div class="st">${tab('05c_panel', '', 90, [])}<div><h3><b>4</b>情報と写真</h3><p>図面の横に出る枠に、寸法・錠前などを入れ、写真を撮る。入力は自動で保存される。</p></div></div>
    </div>`),

  page('現場の画面', '現場を押すと開きます。「図面」「一覧」「履歴」の 3 つのタブがあります。',
    one('04_project_drawings', [
      [1, '図面タブ', '取り込んだ図面が並ぶ'],
      [2, '一覧タブ', '全部の扉と機器を番号順に並べる（→ {{一覧で探す}}）'],
      [3, '履歴タブ', '現場全体の不具合と交換の記録（→ {{不具合・交換の履歴}}）'],
      [4, '図面', '押すと開く。下に GATE と機器の数'],
      [5, '図面の ⋯', '名前の変更・並び順・削除'],
      [6, '現場の ⋯', '報告書 PDF・日報・使う商品の一覧・CSV・バックアップ・保存先'],
      [7, '＋ 図面を取り込む', 'PDF・画像・カメラ撮影'],
    ])),

  page('図面を見る・GATE', '状態ごとに GATE の色が変わるので、残っている扉がひと目で分かります。',
    one('05_drawing', [
      [1, '＋追加', '扉（GATE）・機器・メモ・文字と矢印を置く'],
      [2, 'GATE を押す', '図面の横に、その扉の情報と写真の枠が出る'],
      [3, 'つかんで動かす', '札をつかんで動かすと、扉から線を引いて見やすい所に置ける。点の近くで離すと元に戻る'],
      [4, '扉の位置の点', ''],
      [5, '状態のボタン', '押すと、その状態の GATE を隠す・出す'],
      [6, '＋ － ⤢', '拡大・縮小・全体。2 本指やマウスのホイールでも'],
      [7, '写真の枚数', '写真が付いている扉に、青い丸で枚数'],
      [8, 'コメント', '扉のメモを「図面にも出す」にすると、赤字で出る'],
      [9, 'メモの印', '扉ではない所のメモ。写真も付けられる（→ {{メモと文字・矢印}}）'],
      [10, '文字と矢印', '図面への書き込み（→ {{メモと文字・矢印}}）'],
      [11, '白い四角', '制御盤やカードリーダーなどの機器（→ {{機器（制御盤・リーダーなど）}}）'],
      [12, '赤い「!」', '対応中の不具合がある（→ {{不具合・交換の履歴}}）'],
    ]).replace('</figure>', '<div style="margin-top:4mm;font-size:9.5pt">GATE の色：<span class="pill" style="background:#8e8e93">現場調査</span> <span class="pill" style="background:#e8a100">施工中</span> <span class="pill" style="background:#28a745">完了</span> <span class="pill" style="background:#e5242b">要是正</span></div></figure>')),

  page('GATE を押したところ', '図面はそのままで、横に扉の情報と写真の枠が出ます。スマホでは下半分に出ます。',
    one('05c_panel', [
      [1, '選んでいる GATE', '青いふちで分かる。ほかの GATE を押すと、枠の中身が替わる'],
      [2, '⤢ 大きく開く', '下の図のように、画面いっぱいに開くこともできる'],
      [3, '⋯', '同じ内容で複製・削除'],
      [4, '✕ 閉じる', '枠を閉じて、図面を広く見る'],
      [5, '枠の中', '上から、履歴・情報（状態とメモも）・使う商品・この扉の機器・写真。くわしくは {{扉の枠：情報}}〜{{扉の枠：写真と操作}} と {{不具合・交換の履歴}}'],
    ], tab('07_item', '「⤢」で大きく開いたところ（入れる欄は同じ。写真が上に来る）', 84))),

  page('メモと文字・矢印', '扉ではない所のメモや、図面への書き込み。扉の一覧・件数・報告書の一覧表には入りません。',
    `<div class="row2">${tab('06_addmode', '「＋追加」を押したところ', 128)}${tab('06b_textmenu', '文字を押したところ', 128, [[1, 6], [2, 7], [3, 8]])}</div>
    ${ex([
      [1, '扉（GATE）', '扉を追加する'],
      [2, '機器', '制御盤・リーダーなど（→ {{機器（制御盤・リーダーなど）}}）'],
      [3, 'メモ', 'ピンク色の四角い番号の印。搬入場所など。コメントはいつも図面に出る。付けた写真は報告書にも入る'],
      [4, '文字・矢印', '指したい所をタップして文字を入れると、矢印つきの赤い文字になる'],
      [5, '何をすればよいか', 'ここに出る。置いたら元に戻る'],
      [6, '文字を直す', '文字はつかむと動かせる（矢印はついてくる）'],
      [7, '矢印をやめる', '文字だけにする'],
      [8, '削除', ''],
    ], 'cols')}`),

  page('扉の枠：情報', '履歴の下にあります。入れた内容は自動で保存されます。',
    `<div class="row2">${tab('07_pinfo', '情報の上の方', 128, [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]])}${tab('07b_pinfo2', '下へ送ったところ', 128)}</div>
    ${ex([
      [1, '符号', '「1F-1」など。報告書はこの番号順'],
      [2, '室名・場所', ''],
      [3, '開き方・防火', ''],
      [4, '開く向き', '図を押して選ぶ（→ {{開く向きを図で選ぶ}}）'],
      [5, 'W・H・扉厚', '寸法は mm'],
      [6, 'メーカー', '一覧にないときは「✎ 一覧にない（入力する）」'],
      [7, '品番', '打ち込み（例: U9LA-1）'],
      [8, 'BS（バックセット）', '手書きの「64/40」は BS 64・扉厚 40'],
      [9, '錠の工事', '交換か追加か（次のページ）'],
      [10, '取り付ける錠・BS', '一覧にないものは「✎ 一覧にない」で入力'],
      [11, '施工後の開く向き', '施工で向きが変わる扉だけ「変更あり」にする'],
      [12, '取り付ける錠の品番・メモ', '色・キー番号など'],
    ], 'cols3')}`),

  page('錠の工事：交換と追加', '既存の錠と入れ替える扉と、既存の錠を残して別の錠を足す扉を、分けて残せます。',
    `<div class="row2">${tab('40_work', '「追加」を選んだところ', 128)}${tab('40b_work', '「交換」を選んだところ', 128, [[1, 1]])}</div>
    ${ex([
      [1, '錠の工事', '「未定」「交換」「追加」から選ぶ。選ぶと、下の見出しが「追加する錠」「交換後の錠」に変わる'],
      [2, 'いまの錠', '追加のときも、消さずにそのまま残す'],
      [3, '追加する錠', '電気錠を足すときなど'],
      [4, 'BS', '選んだ錠にある数値だけが並ぶ。今の錠と同じ数値があれば、はじめから選ばれる'],
    ], 'cols')}
    <div class="note">同じ数値がその錠にないときは、空のままになり、選べる数値が下に出ます。図面や実物で確かめて選んでください。選んだ「交換」「追加」は、報告書 PDF・CSV・作業報告書の言葉にも出ます。</div>`),

  page('開く向きを図で選ぶ', '「開き方」を選ぶと、その開き方の図が並びます。扉と同じ図を押します。',
    `<div class="row2">${tab('34_swing', '図を選ぶところ', 128)}${tab('34b_newswing', '施工で向きが変わる扉', 128)}</div>
    ${ex([
      [1, '開き方', '片開き・親子・両開き・片引き・引違い・引込み・折戸・自動ドア。先にこれを選ぶ'],
      [2, '開く向きの図', '上から見た図。押すと選ばれ、その図と言葉だけが残る。「向きを変える」で選び直し、「未定に戻す」で消す'],
      [3, '施工後の開く向き', 'はじめは「変更なし」。「変更あり」を押すと図が並ぶ'],
      [4, '選んだ向き', '図と言葉で出る。片開きと引違いには、美和ロックの呼び方（左勝手・右勝手）も添えられる'],
    ], 'cols')}
    <div class="note"><b>左右の見方</b>：室外（廊下や外。シリンダーのある側）に立って見た向きです。右勝手・左勝手はメーカーや品番で見方が違うので、GATE では図で残します。美和ロックで見方が逆になる品番は、※で出ます。選んだ向きは、報告書 PDF と CSV にも出ます。</div>`),

  page('扉の枠：状態とメモ', '枠の中を下へ送ると出ます。',
    one('08_pstatus', [
      [1, 'その他金物', 'クローザー・ストライクなどのメモ'],
      [2, '状態', '現場調査・施工中・完了・要是正。図面の GATE の色もすぐ変わる'],
      [3, 'メモ', '気づいたことを自由に'],
      [4, 'メモを図面にも出す', 'チェックすると、メモが図面にも出る（報告書の配置図にも）'],
      [5, '図面に出たメモ', '番号の横に赤字で出る'],
    ])),

  page('使う商品を選ぶ', '扉ごとに、使う品と数を、図を見ながら選んでおけます。金額は入りません。',
    `<div class="row2 r3">${part('31_goods', '枠の「使う商品」', 56, 55, 100)}${part('32_goodspick', '「＋ 商品を足す」を押したところ', 62, 25, 75)}${part('33_goodsform', '品を押したところ', 62, 25, 75, [[1, 9], [2, 10], [3, 11], [4, 12], [5, 13]])}</div>
    ${ex([
      [1, '入れた商品', '押すと、直す・外す'],
      [2, '＋ 商品を足す', ''],
      [3, '現場全体の一覧', '全部の扉の分を合計した一覧（次のページ）'],
      [4, 'さがす', '品名・品番で探す'],
      [5, '種類', '錠ケース／エスカ・部材／シリンダー／電気・機器'],
      [6, 'メーカー', '1 つのメーカーだけにする'],
      [7, '✎ ほかの品を書く', '一覧にない品は名前を書く。次からは「前に書いた品」に出る'],
      [8, '品', '押すと右の画面になる'],
      [9, 'バックセット', ''],
      [10, '扉の開く向き', '扉の情報と同じもの。ここで変えると、扉の情報も変わる'],
      [11, '色・仕上げなど', '書かなくてもよい'],
      [12, '数', ''],
      [13, 'この扉に入れる', ''],
    ], 'cols3')}
    <div class="note">寸法は目安です。加工や発注の前に、現物またはメーカーの最新のカタログ・図面で確認してください。</div>`),

  page('使う商品の一覧（現場全体）', '現場の「⋯」→「🔩 使う商品の一覧（現場全体）」。品ごとに、全部の扉の分を合計します。',
    `<div class="row">${tab('38_goodslist', '', 160, [[6, 1]])}<div class="side">${ex([
      [1, '1 つの行', '同じ品・同じバックセット・同じ色を 1 行にまとめる。右が合計の数'],
    ])}
      <ul class="dots">
        <li>図の横の数は、開く向きごとの数。右用・左用を分けて手配するときに見ます</li>
        <li>施工で向きが変わる扉は、施工後の向きで数えます</li>
        <li>「扉」の欄で、どの扉に使うかが分かります</li>
        <li>まだ商品を入れていない扉は、表の下に並びます</li>
        <li>報告書 PDF にも、同じ一覧を入れられます（→ {{報告書 PDF を作る}}）</li>
      </ul></div></div>`),

  page('扉の枠：写真と操作', '枠のいちばん下です。写真は 4 つの欄に分けて付けます。',
    `<div class="row2">${tab('09_pphoto', '写真', 128)}${tab('05d_panel_bottom', '枠のいちばん下', 128)}</div>
    ${ex([
      [1, '写真の欄', '現場調査・施工前・施工後・その他。報告書でもこの順に並ぶ'],
      [2, '📷 撮影', 'カメラが開く'],
      [3, '🖼 選択', '撮ってある写真から（まとめて選べる）'],
      [4, '付けた写真', '押すと大きく開く。欄はあとから付け替えられる（次のページ）'],
      [5, '図面上の位置を変更', '押してから、図面の正しい位置をタップ。上に出る「やめる」で元のまま'],
      [6, 'この項目を削除', '写真と履歴も一緒に消える'],
    ], 'cols')}`),

  page('写真を開いたところ', '扉の枠で写真を押すと、大きく表示されます。',
    one('10_photo', [
      [1, '閉じる', '欄やキャプションの変更は、閉じるときに保存される'],
      [2, '黒板', '工事名・符号などの黒板を重ねる（次のページ）'],
      [3, '共有', 'メール・LINE・AirDrop などで送る'],
      [4, '削除', 'この写真だけを消す'],
      [5, '欄を変える', '現場調査・施工前・施工後・その他。入れる欄を間違えたら、ここで付け替える'],
      [6, 'キャプション', '「正面」「錠・レバー」など。報告書の写真の下に出る'],
    ], '<div class="note">保存先につないだ現場では、ほかの機器で撮った写真は、まず小さい見本だけが入ります。開いたときに元の写真を取ってきます（電波が必要）。</div>')),

  page('写真に黒板を入れる', '写真を開いて「黒板」を押すと入ります。元の写真はそのままです。',
    `<div class="row2">${tab('10b_board', '白の黒板（最初はこちら）', 106)}${tab('10c_share', '「黒板（緑）」に切り替えて「共有」を押したところ', 106)}
      <div class="bdcmp"><figure><img src="${shot('10d_white')}"><figcaption>白（最初）</figcaption></figure><figure><img src="${shot('10e_green')}"><figcaption>黒板（緑）</figcaption></figure></div></div>
    ${ex([
      [1, '黒板', '押すと黒板が入り、設定が開く。もう一度押すと設定だけ閉じる'],
      [2, '黒板を入れる', 'チェックを外すと、いつでも元の写真に戻る'],
      [3, '位置', '左上・右上・左下・右下'],
      [4, '色（白・緑）', '最初は白。「黒板（緑）」を押すと緑の黒板に、「白」で白に戻る。写真ごとに選べる'],
      [5, '大きさ', '小・中・大'],
      [6, 'この扉の写真すべてを同じにする', '同じ扉の写真の黒板をそろえる'],
      [7, 'これから撮る写真にも入れる', '次から付ける写真に、同じ位置・色・大きさで入る'],
      [8, '黒板入りで共有', '黒板を写し込んだ写真を送る'],
      [9, '元の写真のまま共有', '黒板なしで送る'],
    ], 'cols3')}
    <div class="note">中身は、工事名・場所（室名）・符号・区分・日付・備考（キャプション）。扉の情報から自動で入り、あとで直すと黒板も変わります。日付は撮った日（写真に記録がないときは GATE に入れた日）。黒板を入れた写真は、報告書 PDF にも黒板入りで出ます。枠の中の写真には「黒板」の印が付き、印の色（白・緑）で黒板の色が分かります。</div>`),

  page('機器（制御盤・リーダーなど）', '扉とは別に、制御盤・カードリーダー・テンキー・電源装置などの位置と型番を残せます。',
    `<div class="row2">${tab('06c_adddev', '「＋追加」→「機器」を押したところ', 118)}${tab('35_dev', '機器の印を押したところ', 118)}</div>
    ${ex([
      [1, '機器', '「＋追加」→「機器」'],
      [2, '種類', '選んでから、図面の位置をタップする'],
      [3, '機器の印', '白い四角。ふちの色が状態'],
      [4, '種類・番号', '番号は CR-1・CP-1 のように自動で入る'],
      [5, 'メーカー', ''],
      [6, '型番', '一覧から選ぶ。ないものは「✎ 一覧にない（入力する）」'],
      [7, 'どの扉の機器', '近い扉が並ぶので押す。いくつでも。ほかは「ほかの扉…」'],
      [8, '状態', '扉と同じ 4 つ'],
    ], 'cols')}
    <div class="note">写真と履歴も、扉と同じように付けられます。つないだ扉の枠には「この扉の機器」として出て、押すと機器が開きます。一覧・報告書 PDF・CSV にも入ります。メモの印の「⋯」→「機器（制御盤・リーダーなど）に変える」で、メモを機器に変えられます。</div>`),

  page('不具合・交換の履歴', '「いつ・何が起きて・何をしたか」を、扉や機器ごとに残せます。次に行ったときに、前のことが分かります。',
    `<div class="row2 r3">${part('30_panellog', '枠のいちばん上', 54, 55, 100)}${part('36_logedit', '記録するところ', 54, 55, 100)}${part('37_logtab', '現場の「履歴」タブ', 100, 9, 91)}</div>
    ${ex([
      [1, '＋ 記録', '新しく書く'],
      [2, '前の記録', '押すと直せる。同じ不具合が続くと「2 回目」と出る'],
      [3, '不具合の内容', '押して選ぶ。ほかの内容は下に書く'],
      [4, 'したこと', '「交換」を選ぶと、交換した所・前の品・新しい品の欄が出る'],
      [5, '今の様子', '対応中／様子見／対応済み。対応中の間は、図面の印に「!」が付く'],
      [6, 'メモ', ''],
      [7, '日付・対応した人', '下に、対応前・対応後の写真も付けられる'],
      [8, '並べ方', '新しい順か、扉・機器ごと（回数の多い順）'],
      [9, 'しぼり込む', '「対応中」だけ、「交換」だけなど'],
      [10, '1 件の記録', '押すと、その扉・機器の記録が開く'],
      [11, 'CSV で出力', 'Excel で開ける'],
    ], 'cols3')}
    <div class="note">履歴を書いても、扉の「状態」（現場調査・完了など）は変わりません。錠ケースを交換したときは、「扉の情報の品番も、新しい品に変える」を押すと、扉の情報もそろいます。</div>`),

  page('便利な操作', '同じ扉が続くときの複製と、図面の並べ替え。',
    `<div class="row2">${tab('09_itemmenu', '扉の枠の「⋯」', 128)}${tab('11_drawingmenu', '図面の「⋯」', 128, [[1, 2], [2, 3], [3, 4], [4, 5]])}</div>
    ${ex([
      [1, '同じ内容で複製', '同じ寸法・錠の扉が続くときに。符号は次の番号になり、置く位置をタップする'],
      [2, '名前を変更', '「1F 平面図」など。報告書の見出しになる'],
      [3, '◀ 前へ移動', '図面の並び順を前へ'],
      [4, '▶ 後ろへ移動', '並び順は報告書の順番にもなる（1F → 2F → 3F…）'],
      [5, '図面を削除', 'その上の GATE と写真も一緒に消える'],
    ], 'cols')}`),

  page('一覧で探す', '現場の「一覧」タブ。扉が番号順に、そのあとに機器が並びます。',
    `<div class="row2">${tab('13_list', '一覧', 128)}${tab('14_list_search', '「WC」で検索したところ', 128, [])}</div>
    ${ex([
      [1, '検索', '符号・室名・品番・メモ・使う商品の言葉で探す。「要是正」など、状態の名前でも探せる。扉を開いて戻っても、続きから見られる'],
      [2, '状態で絞り込む', '「要是正」を押すと、直す扉だけが並ぶ。機器があるときは、扉だけ・機器だけにもできる'],
      [3, '扉', '押すと、その扉が大きい画面で開く（入れる欄は枠と同じ）。右に状態・写真の枚数・履歴の数'],
    ], 'cols')}`),

  page('報告書 PDF を作る', '現場の「⋯」→「📄 報告書PDFを作成」。',
    `<div class="row2 r3">${part('15_report_dialog', '最初に出るところ', 64, 25, 75)}${part('15b_report_dialog2', '下へ送ったところ', 64, 25, 75)}${part('17_report_done', 'できたところ', 64, 25, 75, [[1, 7], [2, 8]])}</div>
    ${ex([
      [1, 'タイトル・作成者', '前回の入力が次も残る'],
      [2, '入れる内容', '表紙・配置図・一覧表・扉ごとの詳細・写真。機器・履歴・使う商品は、その現場にあるときだけ出る'],
      [3, '詳細の配置', '1 ページに 2 件、または 1 件（写真を大きく）'],
      [4, '対象', 'すべて／要是正のみ／完了以外／完了のみ'],
      [5, '図面（フロア）', '入れる図面を選ぶ。あとから足した図面には、はじめからチェックが入る'],
      [6, 'PDF を作成', ''],
      [7, 'プレビュー', 'できた PDF を確かめる'],
      [8, '保存・共有', 'ファイルに保存、メールなどで送る'],
    ], 'cols')}`),

  page('報告書の中身', '表紙のあと、図面（フロア）ごとに「配置図 → 一覧表 → 扉ごとの詳細」が続き、最後に履歴と使う商品が入ります。',
    `<div class="rp">
      <figure><img src="${img('rp-1.png')}"><figcaption><b>表紙</b>：タイトル・現場・作成者と、図面ごとの状態の集計</figcaption></figure>
      <figure><img src="${img('rp-2.png')}"><figcaption><b>配置図</b>：番号つきの GATE・写真の枚数・コメント・メモ・文字と矢印も出る</figcaption></figure>
      <figure><img src="${img('rp-3.png')}"><figcaption><b>一覧表</b>：番号順。寸法・メーカー品番・BS・取り付ける錠・状態。機器は別の表</figcaption></figure>
      <figure><img src="${img('rp-4.png')}"><figcaption><b>詳細</b>：位置の拡大図・開く向き・情報・取り付ける錠・使う商品・写真。写真を付けたメモも、最後に入る</figcaption></figure>
      <figure><div class="crop"><img src="${img('rp-5.png')}"></div><figcaption><b>不具合・交換の履歴</b>：古い順の表（写真は入らない）</figcaption><div class="crop"><img src="${img('rp-6.png')}"></div><figcaption><b>使う商品の一覧</b>：現場全体の合計</figcaption></figure>
    </div>
    <div class="note">PDF の文字は画像として入っているので、文字の検索やコピーはできません。そのかわり、どの機器で開いても見た目が崩れません。Excel で使いたいときは、現場の「⋯」→「一覧をCSVで出力」。</div>`),

  page('作業報告書（日報）', '現場の「⋯」→「📝 作業報告書（日報）を作成」。その日に入れた記録と写真が、1 つの PDF になります。',
    `<div class="row">${tab('39_day', '', 150)}<figure class="dayp"><img src="${img('day-1.png')}"><figcaption>できた PDF</figcaption></figure><div class="side">${ex([
      [1, '作業日', '記録や写真がある日が並ぶ。ほかの日も選べる'],
      [2, '時間', ''],
      [3, '会社名・作業した人', '次からは入ったままになる'],
      [4, 'この日の扉・機器', 'チェックした分が入る。履歴のない扉は「したこと」を書ける'],
      [5, 'そのほかの報告', '次回の予定など'],
    ])}</div></div>
    <div class="note">履歴は「日付」の欄の日で、写真は GATE に入れた日で選ばれます（撮った日ではありません）。ここに書いた時間・名前・文は、その機器の中だけに残ります。</div>`),

  page('バックアップと復元', 'OneDrive や Google ドライブなどに保存しない現場は、その機器の中だけにあります。区切りごとにファイルに書き出しておきます。',
    `<div class="row2">${tab('20_homemenu', '現場一覧の「⋯」', 128)}${tab('12_projectmenu', '現場の「⋯」', 128, [[6, 4], [7, 5]])}</div>
    ${ex([
      [1, '全データをバックアップ', '全部の現場を 1 つのファイル（.json）にする'],
      [2, 'バックアップから復元', 'ファイルを選ぶと戻る。同じ現場があると上書き'],
      [3, '使用容量を確認', '写真が増えたときの目安'],
      [4, '一覧を CSV で出力', 'Excel で開ける一覧表'],
      [5, 'この現場をバックアップ', '1 つの現場だけを書き出す。別の人や別の機器に渡すときにも'],
    ], 'cols')}
    <div class="note" style="margin-top:2mm">「元の写真を取ってこられなかった写真が ○ 枚あります」と出たら「キャンセル」を押し、電波のある所でもう一度作ります。そのまま作ると、小さい見本だけが入ります。</div>
    <div class="warn" style="margin-top:2mm">機種変更の前と、現場が終わったときは必ずバックアップを取ってください。</div>`),

  page('保存先を選ぶ', 'OneDrive・Google ドライブ・Dropbox。現場をクラウドに置くと、パソコン・タブレット・スマホで同じ現場を見て直せます。',
    `<div class="row2">${tab('22_nolog', 'ログインしていないとき', 128)}${tab('21_cloudpick', '「☁」を押したところ', 128)}</div>
    ${ex([
      [1, '黄色い帯', 'ログインしていない間、どの画面でも上に出る。押しても「☁」と同じ画面が開く'],
      [2, 'OneDrive', '自分の機器どうしと、ほかの人との共有'],
      [3, 'Google ドライブ', '自分の機器どうし（同じ Google アカウント）'],
      [4, 'Dropbox', '自分の機器どうし（同じ Dropbox アカウント）'],
    ], 'cols')}
    <table class="t" style="margin-top:2mm">
      <tr><th></th><th>OneDrive</th><th>Google ドライブ</th><th>Dropbox</th></tr>
      <tr><th>ほかの人と共有</th><td>できる（次のページ）</td><td>できない</td><td>できない</td></tr>
      <tr><th>ログイン</th><td>続きが残るので、ふだんは入り直さなくてよい</td><td>約 1 時間で切れる。上の帯を押すと、つなぎ直して続きから同期する</td><td>続きが残るので、ふだんは入り直さなくてよい</td></tr>
    </table>
    <div class="note">1 つの現場の保存先は 1 つです。現場一覧の「☁ まだ ○○ にありません」か、現場の「⋯」→「☁ クラウドに保存」で保存します。</div>`),

  page('ほかの機器・ほかの人と使う', '保存した現場を、別の機器やほかの人の画面で開きます。',
    `<div class="row">${tab('21_cloudmenu', '「☁」→「OneDrive」を押したところ', 150)}<div class="side">${ex([
      [1, '今すぐ同期', 'ふだんは自動。すぐに合わせたいときに'],
      [2, 'OneDrive の現場を開く', '保存してある現場を、この機器に入れる'],
      [3, '共有リンクから追加', 'もらったリンクで現場を入れる（OneDrive だけ）'],
      [4, 'ほかの保存先', 'Google ドライブ・Dropbox に切り替える'],
      [5, 'ログアウト', '現場は機器に残り、同期だけ止まる'],
    ])}</div></div>
    <div class="two" style="margin-top:3mm">
      <ol class="flow">
        <li>自分の別の機器：同じアカウントでログインして、現場一覧の上の「この端末にまだない現場があります」か <b>2</b></li>
        <li>ほかの人：現場の「⋯」→「☁ OneDrive のフォルダを開く（共有設定）」から共有する</li>
      </ol>
      <ul class="dots">
        <li>つながっている間は自動で同期。電波がない間の変更は、戻ってから送られる</li>
        <li>同じ現場がもうあるときは、2 つに分かれず、そこへ合わさる</li>
        <li>写真は、開いたときに元の画像を取ってくる。現場の「⋯」→「この端末の写真の容量を空ける」で、送り終えた写真を機器から消せる（保存先には残る）</li>
      </ul>
    </div>`),

  page('何人かで同じ現場を使うとき', 'OneDrive で共有した現場は、ほかの人の画面にも同じ内容が出ます。直し方と消し方の決まりです。',
    `<div class="row">${tab('23_delshared', '扉を消すときの案内', 150)}<div class="side">
      <h4>同じ扉を 2 人が直したとき</h4>
      <table class="t">
        <tr><th>別々の欄</th><td>両方残る。1 人が「メーカー」、もう 1 人が「状態」を直したときなど</td></tr>
        <tr><th>同じ欄</th><td>あとから直した方が残る</td></tr>
        <tr><th>開いている間</th><td>ほかの人の直しが届くと、開いている枠にも入る</td></tr>
      </table>
      <h4>消すとき</h4>
      <table class="t">
        <tr><th>図面・扉・写真</th><td>ほかの端末・ほかの人の画面からも消える。図面と扉は、消す前に案内が出る（<b>1</b>）</td></tr>
        <tr><th>現場</th><td>「この端末から外す」になる。OneDrive とほかの人の画面には残る。まだ送っていない変更があると件数が出るので、「今すぐ同期」で送ってから外す</td></tr>
      </table>
    </div></div>
    <div class="note">電波がない所で直した分は、電波が戻ってから、同じ決まりで合わさります。自分の機器どうしで使うときも同じです。</div>`),

  page('アプリとして入れる・困ったとき', '',
    `<div class="two">
      <div>
        <h4>ホーム画面・デスクトップに入れる</h4>
        <table class="t">
          <tr><th>iPad・iPhone</th><td>Safari で開く → 共有ボタン →「ホーム画面に追加」</td></tr>
          <tr><th>Android</th><td>Chrome で開く →「⋯」→「ホーム画面に追加」</td></tr>
          <tr><th>Windows・Mac</th><td>Chrome か Edge で開く → アドレスバー右端のインストールのアイコン</td></tr>
        </table>
        <h4>データの保存場所</h4>
        <ul class="dots">
          <li>データは使っている機器のブラウザの中に保存されます。OneDrive・Google ドライブ・Dropbox に保存した現場は、そこにも置かれます</li>
          <li>iPad・iPhone は、Safari とホーム画面のアプリで保存場所が別です。ログインもそれぞれで必要です</li>
          <li>一度開いておけば、電波がなくても使えます。この説明書も、一度開けば電波がなくても見られます</li>
        </ul>
      </div>
      <div>
        <h4>困ったとき</h4>
        <table class="t">
          <tr><th>症状</th><th>試すこと</th></tr>
          <tr><td>ほかの機器で現場が見えない</td><td>元の機器で「☁ まだ … にありません」を押して保存。見る側は、同じ保存先に同じアカウントでログインして「… の現場を開く」</td></tr>
          <tr><td>「Google ドライブ のログイン切れ」と出る</td><td>約 1 時間で切れるきまり。帯を押すと続きから同期する</td></tr>
          <tr><td>ログインで英語のエラーが出る</td><td>アプリを閉じて開き直してから、もう一度ログイン</td></tr>
          <tr><td>GATE の位置を間違えた</td><td>GATE を押して、枠のいちばん下の「図面上の位置を変更」</td></tr>
          <tr><td>GATE が重なって見にくい</td><td>番号の札をつかんで、空いている所へ動かす</td></tr>
          <tr><td>報告書のフロアの順番が違う</td><td>図面の「⋯」→「前へ移動」「後ろへ移動」</td></tr>
          <tr><td>「OneDrive の別のフォルダとつながっています」と出る</td><td>同じ現場のフォルダが OneDrive に 2 つある。使わない方を OneDrive で消す</td></tr>
          <tr><td>図面の日本語が消えている</td><td>前の版で取り込んだ図面は、PDF を取り込み直す</td></tr>
          <tr><td>新しい機能が出てこない</td><td>アプリを閉じて開き直す。自動で新しい版になる。右下の「Ver.」で確かめられる</td></tr>
        </table>
      </div>
    </div>`),
];

const css = fs.readFileSync(path.join(__dirname, 'base.css'), 'utf8') + `
.ex.cols3 { columns: 3; column-gap: 8mm; }
.ex.cols3 li { margin-bottom: 1.6mm; }
.row2.r3 { gap: 9mm; }
.crop { height: 38mm; overflow: hidden; border: 0.5pt solid #aaa; }
.crop img { border: 0 !important; box-shadow: none !important; display: block; }
.dayp { margin: 0; width: 50mm; flex: none; }
.dayp img { width: 100%; border: 0.5pt solid #aaa; }
.bdcmp { width: 38mm; flex: none; display: flex; flex-direction: column; gap: 3mm; }
.bdcmp figure { margin: 0; }
.bdcmp img { width: 100%; border: 0.5pt solid #999; border-radius: 1.5mm; display: block; }
.ex.cols3 li { break-inside: avoid; }
.tab { margin: 0; flex: none; }
.tab .scr { position: relative; border: 2.2mm solid #222; border-radius: 4mm; overflow: hidden; background: #000; }
.tab .scr img { display: block; width: 100%; }
.row2 { display: flex; gap: 8mm; justify-content: center; align-items: flex-start; margin-bottom: 4mm; }
.ex.cols { columns: 2; column-gap: 10mm; }
.ex.cols li { break-inside: avoid; }
.g4 { display: grid; grid-template-columns: 1fr 1fr; gap: 6mm 8mm; }
.g4 .st { display: flex; gap: 4mm; align-items: flex-start; }
.g4 h3 { margin: 0 0 2mm; font-size: 12pt; display: flex; align-items: center; gap: 2mm; }
.g4 h3 b { background: #1f5fbf; color: #fff; width: 6.5mm; height: 6.5mm; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 10pt; }
.g4 p { font-size: 9.5pt; margin: 0; }
.mk { width: 5.6mm; height: 5.6mm; font-size: 9pt; }
`;
const toc = pages.map((p, i) => `<tr><td class="no">${i + 1}</td><td>${p.title}</td><td class="pg">${i + 2}</td></tr>`).join('');
const html = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>LOCKSMITH GATE 図解説明書</title><style>${css}
.toc td { padding: 0.6mm 2mm; font-size: 9.3pt; }
.cover .r { padding-top: 0; }
.cover .l { padding-top: 8mm; }
.cover .note { margin-top: 7mm; }
</style></head><body>
<div class="pg-wrap"><div class="cover">
  <div class="l"><img src="${img(path.join(REPO, 'gate/logo.png'))}">
    <h1>LOCKSMITH GATE<span>図解説明書</span></h1>
    <div class="desc">図面に GATE を立てて、扉ごとの情報・写真・履歴をまとめる。<br>最後は報告書 PDF にして渡す。</div>
    <div><b>開く場所</b><br>https://bowwow000.github.io/ryo/gate/</div>
    <div class="note">初めての方は 2「はじめての現場」だけで使い始められます。報告書の作り方は {{報告書 PDF を作る}}〜{{作業報告書（日報）}}、ほかの機器やほかの人と使うときは {{保存先を選ぶ}}〜{{何人かで同じ現場を使うとき}}。</div>
    <div class="meta">この説明書は、タブレット・パソコンの画面で説明しています。スマホも同じ操作です（並び方が縦長になります）。<br><br>${TODAY}<br>Takami Kogyo Co., Ltd.</div>
  </div>
  <div class="r"><b style="font-size:12pt">目次</b><table class="toc">${toc}</table></div>
</div><footer><span>LOCKSMITH GATE 図解説明書</span><span>1</span></footer></div>
${pages.map((p, i) => `<div class="pg-wrap"><header><span class="no">${i + 1}</span><h2>${p.title}</h2><span class="lead">${p.lead}</span></header>${p.body}<footer><span>LOCKSMITH GATE 図解説明書</span><span>${i + 2}</span></footer></div>`).join('\n')}
</body></html>`;
// 文の中の {{ページの題}} を、そのページの番号に直す（ページを足しても番号がずれないように）
const out = html.replace(/\{\{(.+?)\}\}/g, (_, t) => { const k = pages.findIndex((p) => p.title === t); if (k < 0) throw new Error('ページがない: ' + t); return k + 1; });
fs.writeFileSync(path.join(D, 'manual.html'), out);
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage();
  await pg.goto('file://' + path.join(D, 'manual.html'));
  await pg.waitForLoadState('networkidle');
  // 紙からはみ出したページを知らせる（1 mm 未満は数えない）
  const over = await pg.evaluate(() => [...document.querySelectorAll('.pg-wrap')].map((w, i) => { const f = w.querySelector('footer').getBoundingClientRect().top; const b = Math.max(...[...w.children].filter((x) => x.tagName !== 'FOOTER').map((x) => x.getBoundingClientRect().bottom)); return [i + 1, Math.round((b - f) / 3.78)]; }).filter((x) => x[1] > 0));
  console.log('はみ出し（ページ, mm）', JSON.stringify(over));
  await pg.pdf({ path: path.join(D, 'manual.pdf'), width: '297mm', height: '210mm', printBackground: true });
  await b.close();
  console.log('ok');
})();
