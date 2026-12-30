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
const ex = (items, cls = '') => `<ol class="ex ${cls}">${items.map(([k, t, d]) => `<li><b class="n">${k}</b><div><b>${t}</b>${d ? `<p>${d}</p>` : ''}</div></li>`).join('')}</ol>`;
const page = (title, lead, body) => ({ title, lead, body });
const one = (n, items, extra = '', w = 172) => `<div class="row">${tab(n, '', w)}<div class="side">${ex(items)}${extra}</div></div>`;

const pages = [
  page('現場一覧', 'アプリを開くと最初に出る画面です。「現場一覧 → 現場 → 図面 → 扉」の順に開いていきます。',
    one('01_home', [
      [1, '説明書', 'この説明書が開きます'],
      [2, '☁ OneDrive', 'ログイン・同期・OneDrive の現場を開く'],
      [3, '⋯ メニュー', 'バックアップ・復元・使用容量'],
      [4, 'OneDrive の状態', 'ログイン中の名前と、最後に同期した時刻'],
      [5, '現場', '押すと開く。完了数と要是正の数が出る。☁ は OneDrive に保存済みの印'],
      [6, 'まだ OneDrive にありません', 'ログイン中に出る。押すと OneDrive に保存して、ほかの機器でも見られる'],
      [7, '＋ 新規現場', ''],
    ])),

  page('はじめての現場', '現場を作り、図面を入れて、扉に GATE を立てるまで。',
    `<div class="g4">
      <div class="st">${tab('02_newproject', '', 90)}<div><h3><b>1</b>現場を作る</h3><p>「＋ 新規現場」→ 現場名と住所・メモを入れて「作成」。</p></div></div>
      <div class="st">${tab('03_project_empty', '', 90)}<div><h3><b>2</b>図面を入れる</h3><p>「＋ 図面を取り込む」→ PDF・画像を選ぶ。PDF は 1 ページずつ図面になる。何枚でもまとめて入れられる。</p></div></div>
      <div class="st">${tab('06_addmode', '', 90)}<div><h3><b>3</b>GATE を立てる</h3><p>図面を開いて「＋追加」→「扉（GATE）」→ 扉の位置をタップ。符号は前の続きの番号が自動で入る。</p></div></div>
      <div class="st">${tab('07_item', '', 90, [])}<div><h3><b>4</b>情報と写真</h3><p>図面の横に出る枠に、寸法・錠前などを入れ、写真を撮る。入力は自動で保存される。</p></div></div>
    </div>`),

  page('現場の画面', '現場を押すと開きます。「図面」と「一覧」の 2 つのタブがあります。',
    one('04_project_drawings', [
      [1, '図面タブ', '取り込んだ図面が並ぶ'],
      [2, '一覧タブ', '全部の扉を番号順に並べる（「一覧で探す」のページ）'],
      [3, '図面', '押すと開く。下に GATE の数'],
      [4, '図面の ⋯', '名前の変更・並び順・削除'],
      [5, '現場の ⋯', '報告書 PDF・CSV・バックアップ・OneDrive'],
      [6, '＋ 図面を取り込む', 'PDF・画像・カメラ撮影'],
    ])),

  page('図面を見る・GATE', '状態ごとに GATE の色が変わるので、残っている扉がひと目で分かります。',
    one('05_drawing', [
      [1, '＋追加', '扉（GATE）・メモ・文字と矢印を置く'],
      [2, 'GATE を押す', '図面の横に、その扉の情報と写真の枠が出る'],
      [3, 'つかんで動かす', '札をつかんで動かすと、扉から線を引いて見やすい所に置ける。点の近くで離すと元に戻る'],
      [4, '扉の位置の点', ''],
      [5, '状態のボタン', '押すと、その状態の GATE を隠す・出す'],
      [6, '＋ － ⤢', '拡大・縮小・全体。2 本指やマウスのホイールでも'],
      [7, '写真の枚数', '写真が付いている扉に、青い丸で枚数'],
      [8, 'コメント', '扉のメモを「図面にも出す」にすると、赤字で出る'],
      [9, 'メモの印', '扉ではない所のメモ（次のページ）'],
      [10, '文字と矢印', '図面への書き込み（次のページ）'],
    ], '<div class="note">GATE の色：<span class="pill" style="background:#8e8e93">現場調査</span> <span class="pill" style="background:#e8a100">施工中</span> <span class="pill" style="background:#28a745">完了</span> <span class="pill" style="background:#e5242b">要是正</span></div>')),

  page('GATE を押したところ', '図面はそのままで、横に情報と写真の枠が出ます。スマホでは下半分に出ます。',
    `<div class="row2">${tab('05c_panel', '枠の上（情報）', 128)}${tab('05d_panel_bottom', '枠の下（写真・操作）', 128, [[1, 6], [2, 7], [3, 8]])}</div>
    ${ex([
      [1, '選んでいる GATE', '青いふちで分かる。ほかの GATE を押すと、枠の中身が替わる'],
      [2, '⤢ 全体の画面で開く', '扉の画面を大きく開く（次のページから）'],
      [3, '⋯', '同じ内容で複製・削除'],
      [4, '✕ 閉じる', '枠を閉じて、図面を広く見る'],
      [5, '情報', '入れ方は「扉の画面：情報」と同じ。自動で保存される'],
      [6, '写真', '現場調査・施工前・施工後・その他'],
      [7, '図面上の位置を変更', '押してから、図面の正しい位置をタップ'],
      [8, 'この項目を削除', '写真も一緒に消える'],
    ], 'cols')}`),

  page('メモと文字・矢印', '扉ではない所のメモや、図面への書き込み。扉の一覧・件数・報告書の一覧表には入りません。',
    `<div class="row2">${tab('06_addmode', '「＋追加」を押したところ', 128)}${tab('06b_textmenu', '文字を押したところ', 128, [[1, 5], [2, 6], [3, 7]])}</div>
    ${ex([
      [1, '扉（GATE）', '扉を追加する'],
      [2, 'メモ', 'ピンク色の四角い番号の印。搬入場所・制御盤など。コメントはいつも図面に出て、写真も付けられる'],
      [3, '文字・矢印', '指したい所をタップして文字を入れると、矢印つきの赤い文字になる'],
      [4, '何をすればよいか', 'ここに出る。置いたら元に戻る'],
      [5, '文字を直す', '文字はつかむと動かせる（矢印はついてくる）'],
      [6, '矢印をやめる', '文字だけにする'],
      [7, '削除', ''],
    ], 'cols')}`),

  page('扉の画面：位置と写真', '枠の「⤢」や、一覧から開く画面です。上から順に入れていきます。',
    one('07_item', [
      [1, '位置', '図面のどこの扉か。押すと図面が開く'],
      [2, '現場調査の写真', '欄ごとに写真を付ける'],
      [3, '📷 撮影', 'カメラが開く'],
      [4, '🖼 選択', '撮ってある写真から（まとめて選べる）'],
      [5, '施工前の写真', ''],
      [6, '施工後の写真', ''],
      [7, 'その他の写真', ''],
    ], '<div class="note">写真の欄は、あとから付け替えられます（「写真を開いたところ」のページ）。報告書でも、この 4 つの欄の順に並びます。</div>')),

  page('扉の画面：情報', '入れた内容は自動で保存されます。保存ボタンはありません。',
    one('07b_form', [
      [1, '符号', '「1F-1」など。報告書はこの番号順'],
      [2, '室名・場所', ''],
      [3, '扉厚', '寸法は mm。W・H・扉厚'],
      [4, 'メーカー', '選ぶ。一覧にないときは「✎ 一覧にない（入力する）」'],
      [5, '品番', '打ち込み（例: U9LA-1）'],
      [6, 'BS（バックセット）', '手書きの「64/40」は BS 64・扉厚 40'],
      [7, '変更予定の錠', '交換する品を選ぶ。一覧にないものは「✎ 一覧にない」で入力'],
      [8, '変更後 BS', ''],
      [9, '変更予定の品番・メモ', '色・キー番号など'],
    ])),

  page('扉の画面：状態と操作', '画面のいちばん下です。',
    one('08_item_bottom', [
      [1, 'その他金物', 'クローザー・ストライクなどのメモ'],
      [2, '状態', '現場調査・施工中・完了・要是正。GATE の色が変わる'],
      [3, 'メモ', '気づいたことを自由に'],
      [4, 'メモを図面にも出す', 'チェックすると、メモが図面の番号の横に赤字で出る（報告書の配置図にも）'],
      [5, '‹ 図面に戻る', '左上の「‹ 戻る」と同じ'],
      [6, '図面上の位置を変更', '押してから、図面の正しい位置をタップ'],
      [7, 'この項目を削除', '写真も一緒に消える'],
    ])),

  page('写真を開いたところ', '扉の画面で写真を押すと、大きく表示されます。',
    one('10_photo', [
      [1, '閉じる', '欄やキャプションの変更は、閉じるときに保存される'],
      [2, '黒板', '工事名・符号などの黒板を重ねる（次のページ）'],
      [3, '共有', 'メール・LINE・AirDrop などで送る'],
      [4, '削除', 'この写真だけを消す'],
      [5, '欄を変える', '現場調査・施工前・施工後・その他。入れる欄を間違えたら、ここで付け替える'],
      [6, 'キャプション', '「正面」「錠・レバー」など。報告書の写真の下に出る'],
    ], '<div class="note">OneDrive の現場では、ほかの機器で撮った写真は、まず小さい見本だけが入ります。開いたときに元の写真を取ってきます（電波が必要）。</div>')),

  page('写真に黒板を入れる', '写真を開いて「黒板」を押すと入ります。元の写真はそのままです。',
    `<div class="row2">${tab('10b_board', '白の黒板（最初はこちら）', 112)}${tab('10c_share', '「黒板（緑）」に切り替えて「共有」を押したところ', 112)}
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
    <div class="note">中身は、工事名・場所（室名）・符号・区分・日付・備考（キャプション）。扉の情報から自動で入り、あとで直すと黒板も変わります。黒板を入れた写真は、報告書 PDF にも黒板入りで出ます。扉の画面の写真には「黒板」の印が付き、印の色（白・緑）で黒板の色が分かります。</div>`),

  page('便利な操作', '同じ扉が続くときの複製と、図面の並べ替え。',
    `<div class="row2">${tab('09_itemmenu', '扉の画面の「⋯」', 128)}${tab('11_drawingmenu', '図面の「⋯」', 128, [[1, 2], [2, 3], [3, 4], [4, 5]])}</div>
    ${ex([
      [1, '同じ内容で複製', '同じ寸法・錠の扉が続くときに。符号は次の番号になり、置く位置をタップする'],
      [2, '名前を変更', '「1F 平面図」など。報告書の見出しになる'],
      [3, '◀ 前へ移動', '図面の並び順を前へ'],
      [4, '▶ 後ろへ移動', '並び順は報告書の順番にもなる（1F → 2F → 3F…）'],
      [5, '図面を削除', 'その上の GATE と写真も一緒に消える'],
    ], 'cols')}`),

  page('一覧で探す', '現場の「一覧」タブ。全部の扉が番号順に並びます。',
    `<div class="row2">${tab('13_list', '一覧', 128)}${tab('14_list_search', '「WC」で検索したところ', 128, [])}</div>
    ${ex([
      [1, '検索', '符号・室名・品番・メモの言葉で探す。「要是正」など、状態の名前でも探せる'],
      [2, '状態で絞り込む', '「要是正」を押すと、直す扉だけが並ぶ'],
      [3, '扉', '押すとその扉の画面が開く。右に状態と写真の枚数'],
    ], 'cols')}`),

  page('報告書 PDF を作る', '現場の「⋯」→「📄 報告書PDFを作成」。',
    `<div class="row2">${tab('15_report_dialog', '', 128)}${tab('17_report_done', '', 128, [[1, 7], [2, 8]])}</div>
    ${ex([
      [1, 'タイトル・作成者', '前回の入力が次も残る'],
      [2, '入れる内容', '表紙・配置図・一覧表・扉ごとの詳細・写真'],
      [3, '詳細の配置', '1 ページに 2 件、または 1 件（写真を大きく）'],
      [4, '対象', 'すべて／要是正のみ／完了以外／完了のみ'],
      [5, '図面（フロア）', '入れる図面を選ぶ'],
      [6, 'PDF を作成', ''],
      [7, 'プレビュー', 'できた PDF を確かめる'],
      [8, '保存・共有', 'ファイルに保存、メールなどで送る'],
    ], 'cols')}`),

  page('報告書の中身', '表紙のあと、図面（フロア）ごとに「配置図 → 一覧表 → 扉ごとの詳細」が続きます。',
    `<div class="rp">
      <figure><img src="${img('rp-1.png')}"><figcaption><b>表紙</b>：タイトル・現場・作成者と、図面ごとの状態の集計</figcaption></figure>
      <figure><img src="${img('rp-2.png')}"><figcaption><b>配置図</b>：番号つきの GATE・写真の枚数・コメント・メモ・文字と矢印も出る</figcaption></figure>
      <figure><img src="${img('rp-3.png')}"><figcaption><b>一覧表</b>：番号順。寸法・メーカー品番・BS・変更予定・状態</figcaption></figure>
      <figure><img src="${img('rp-4.png')}"><figcaption><b>詳細</b>：位置の拡大図・情報・変更予定・写真（欄の色の札つき）</figcaption></figure>
    </div>
    <div class="note">PDF の文字は画像として入っているので、文字の検索やコピーはできません。そのかわり、どの機器で開いても見た目が崩れません。Excel で使いたいときは、現場の「⋯」→「一覧をCSVで出力」。</div>`),

  page('バックアップと復元', 'OneDrive に保存しない現場は、その機器の中だけにあります。区切りごとにファイルに書き出しておきます。',
    `<div class="row2">${tab('20_homemenu', '現場一覧の「⋯」', 128)}${tab('12_projectmenu', '現場の「⋯」', 128, [[4, 4], [5, 5]])}</div>
    ${ex([
      [1, '全データをバックアップ', '全部の現場を 1 つのファイル（.json）にする'],
      [2, 'バックアップから復元', 'ファイルを選ぶと戻る。同じ現場があると上書き'],
      [3, '使用容量を確認', '写真が増えたときの目安'],
      [4, '一覧を CSV で出力', 'Excel で開ける一覧表'],
      [5, 'この現場をバックアップ', '1 つの現場だけを書き出す。別の人や別の機器に渡すときにも'],
    ], 'cols')}
    <div class="note" style="margin-top:2mm">「元の写真を取ってこられなかった写真が ○ 枚あります」と出たら「キャンセル」を押し、電波のある所でもう一度作ります。そのまま作ると、小さい見本だけが入ります。</div>
    <div class="warn" style="margin-top:2mm">機種変更の前と、現場が終わったときは必ずバックアップを取ってください。</div>`),

  page('OneDrive で共有する', '現場を OneDrive に置くと、パソコン・タブレット・スマホや、何人かで同じ現場を見て直せます。',
    `<div class="row2">${tab('22_nolog', 'ログインしていないとき', 128)}${tab('21_cloudmenu', '「☁」を押したところ', 128, [[2, 2]])}</div>
    <div class="two" style="margin-top:3mm">
      <ol class="flow">
        <li>上の黄色い帯（<b>1</b>）か「☁」→「Microsoft アカウントでログイン」</li>
        <li>現場一覧で、現場の下の「☁ まだ OneDrive にありません」を押して保存する（現場の「⋯」→「☁ OneDrive に保存」でも同じ）</li>
        <li>ほかの機器では、同じアカウントでログインして、現場一覧の上の「この端末にまだない現場があります」か「☁」→「OneDrive の現場を開く」（<b>2</b>）</li>
        <li>別のアカウントの人には、現場の「⋯」→「OneDrive のフォルダを開く」から共有する</li>
      </ol>
      <ul class="dots">
        <li>ログインしていない・ログインが切れたときは、どの画面でも上に黄色い帯が出る</li>
        <li>つながっている間は自動で同期。電波がない間の変更は、戻ってから送られる</li>
        <li>同じ現場がもう OneDrive にあるときは、2 つに分かれず、そこへ合わさる</li>
        <li>写真は、開いたときに元の画像を取ってくる。現場の「⋯」→「この端末の写真の容量を空ける」で、送り終えた写真を機器から消せる（OneDrive には残る）</li>
      </ul>
    </div>`),

  page('何人かで同じ現場を使うとき', 'OneDrive につないだ現場は、ほかの人の画面にも同じ内容が出ます。直し方と消し方の決まりです。',
    `<div class="row">${tab('23_delshared', '扉を消すときの案内', 150)}<div class="side">
      <h4>同じ扉を 2 人が直したとき</h4>
      <table class="t">
        <tr><th>別々の欄</th><td>両方残る。1 人が「メーカー」、もう 1 人が「状態」を直したときなど</td></tr>
        <tr><th>同じ欄</th><td>あとから直した方が残る</td></tr>
      </table>
      <h4>消すとき</h4>
      <table class="t">
        <tr><th>図面・扉・写真</th><td>ほかの端末・ほかの人の画面からも消える。図面と扉は、消す前に案内が出る（<b>1</b>）</td></tr>
        <tr><th>現場</th><td>「この端末から外す」になる。OneDrive とほかの人の画面には残る</td></tr>
      </table>
    </div></div>
    <div class="note">電波がない所で直した分は、電波が戻ってから、同じ決まりで合わさります。ログインの続きも残るので、入り直しはいりません。</div>`),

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
          <li>データは使っている機器のブラウザの中に保存されます。OneDrive に保存した現場は OneDrive にも置かれます</li>
          <li>iPad・iPhone は、Safari とホーム画面のアプリで保存場所が別です。ログインもそれぞれで必要です</li>
          <li>一度開いておけば、電波がなくても使えます。この説明書も、一度開けば電波がなくても見られます</li>
        </ul>
      </div>
      <div>
        <h4>困ったとき</h4>
        <table class="t">
          <tr><th>症状</th><th>試すこと</th></tr>
          <tr><td>ほかの機器で現場が見えない</td><td>元の機器で「☁ まだ OneDrive にありません」を押して保存。見る側は同じアカウントでログインして「OneDrive の現場を開く」</td></tr>
          <tr><td>ログインで英語のエラーが出る</td><td>アプリを閉じて開き直してから、もう一度ログイン</td></tr>
          <tr><td>GATE の位置を間違えた</td><td>扉の画面の「図面上の位置を変更」</td></tr>
          <tr><td>GATE が重なって見にくい</td><td>番号の札をつかんで、空いている所へ動かす</td></tr>
          <tr><td>報告書のフロアの順番が違う</td><td>図面の「⋯」→「前へ移動」「後ろへ移動」</td></tr>
          <tr><td>「OneDrive の別のフォルダとつながっています」と出る</td><td>同じ現場のフォルダが OneDrive に 2 つある。使わない方を OneDrive で消す</td></tr>
          <tr><td>図面の日本語が消えている</td><td>前の版で取り込んだ図面は、PDF を取り込み直す</td></tr>
          <tr><td>新しい機能が出てこない</td><td>アプリを閉じて開き直す。自動で新しい版になる</td></tr>
        </table>
      </div>
    </div>`),
];

const css = fs.readFileSync(path.join(__dirname, 'base.css'), 'utf8') + `
.ex.cols3 { columns: 3; column-gap: 8mm; }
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
.toc td { padding: 1.3mm 2mm; font-size: 10pt; }
</style></head><body>
<div class="pg-wrap"><div class="cover">
  <div class="l"><img src="${img(path.join(REPO, 'gate/logo.png'))}">
    <h1>LOCKSMITH GATE<span>図解説明書</span></h1>
    <div class="desc">図面に GATE を立てて、扉ごとの情報と写真をまとめる。<br>最後は報告書 PDF にして渡す。</div>
    <div><b>開く場所</b><br>https://bowwow000.github.io/ryo/gate/</div>
    <div class="meta">この説明書は、タブレット・パソコンの画面で説明しています。スマホも同じ操作です（並び方が縦長になります）。<br><br>${TODAY}<br>Takami Kogyo Co., Ltd.</div>
  </div>
  <div class="r"><b style="font-size:12pt">目次</b><table class="toc">${toc}</table>
    <div class="note">初めての方は 2「はじめての現場」だけで使い始められます。報告書の作り方は 14〜15。</div></div>
</div><footer><span>LOCKSMITH GATE 図解説明書</span><span>1</span></footer></div>
${pages.map((p, i) => `<div class="pg-wrap"><header><span class="no">${i + 1}</span><h2>${p.title}</h2><span class="lead">${p.lead}</span></header>${p.body}<footer><span>LOCKSMITH GATE 図解説明書</span><span>${i + 2}</span></footer></div>`).join('\n')}
</body></html>`;
fs.writeFileSync(path.join(D, 'manual.html'), html);
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage();
  await pg.goto('file://' + path.join(D, 'manual.html'));
  await pg.waitForLoadState('networkidle');
  await pg.pdf({ path: path.join(D, 'manual.pdf'), width: '297mm', height: '210mm', printBackground: true });
  await b.close();
  console.log('ok');
})();
