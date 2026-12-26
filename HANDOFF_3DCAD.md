# 次のチャットへの引き継ぎ: LOCKSMITHCAD 3D 版

## やりたいこと
- エスカッションや錠前ケースを立体で見て、取付（穴位置・重なり・厚み）を確かめたい
- これまで Fusion で 3D プリント品を作ってきた → 3D プリント用の出力（STL / 3MF）も視野に

## 場所・公開の決まり
- リポジトリ: `bowwow000/ryo`（公開リポジトリ）。作業ブランチ: `claude/charming-euler-uvrbjx`
- 3D 版は同じリポジトリの新しいフォルダ `cad3d/` に作る（2D 版は `cad/`、`gate/` は別アプリ「LOCKSMITH GATE」）
- 公開は GitHub Pages
  - 正式版: https://bowwow000.github.io/ryo/cad/ （3D 版は /ryo/cad3d/ の予定）
  - 試し版: https://bowwow000.github.io/ryo/preview/cad/ （開発ブランチの cad/ を `.github/workflows/pages.yml` が /preview/cad/ に置く → cad3d/ も置くように足す）
  - 試し版の反映: `gh api -X POST repos/bowwow000/ryo/actions/workflows/pages.yml/dispatches -f ref=main`
- **main へのマージは「mainにマージして（公開して）」と言われたときだけ**。それ以外は開発ブランチと試し版まで
- 作業データはブラウザ（localStorage）だけ。クラウドには何も残さない
- メーカーの図面（MIWA の DXF・画像など）はリポジトリに入れない（公開リポジトリのため）。寸法の数値だけはテンプレートに使ってよい
- 返事は日本語で

## 2D 版（LOCKSMITHCAD, cad/）の作り
- 素の HTML / CSS / JS（ビルドなし、グローバルな classic script）。読み込み順:
  geom → model → hatch → sheet → solver → dxf → print → app → tidy → esc-data → strike-data → templates → compare
- キャッシュ対策: `cad/index.html` の `?v=年月日時分`（UTC）を毎回上げる。右下に「版 日時」を表示
- 中身: Fusion のスケッチ風の 2D CAD。拘束ソルバー（Levenberg–Marquardt）、駆動寸法・参考寸法、レイヤー、タブ、DXF 入出力、印刷、ハッチング、図枠、
  かんたんキレイ（取り込んだ DXF の整理）、重ね合わせ（重ねる・移動・測る・比較）、タッチ操作、PWA（cad/sw.js・manifest）
- テンプレート（3D 化でそのまま使える形のデータ）
  - `cad/js/esc-data.js`: NLS エスカッション 33 種（Notion「NLS エスカッション 商品・定価・仕入」から）。SUS304 t1.5 ヘアーライン。角 R5、四隅 M4 皿ビス（φ4・皿φ6、辺から 10）
  - `cad/js/strike-data.js`: JL AU.SK_LA（ストライク 36.5×110・R3 左 2 か所）、JL エスカ SET.TK5LT（85×310・R3・皿穴 φ4.2/D6）、MIWA EAL19-1 外形（上 70・下 86・高さ 190 の台形。角 R と辺のカーブは推定）
  - 形式: 原点 = 左下、x 右・y 上、mm。`outline: {type:'rect'|'taper'|'circle', ...}`、`features: [{type:'circle', d, x, y} | {type:'rect', w, h, x, y}]`、`screwPos`、`cornerR / cornerRs`
  - `cad/js/templates.js` の `buildTemplate(t)` が寸法・拘束つきで描く（寸法は直列寸法＋全体の参考寸法）
- 参考図（日本ロックセキュリティ協同組合）: LA→AU 交換（JL AU.SK_LA 利用時の AU 本体位置、B/S64・76、No.31 との組み合わせ）

## 3D 版で最初に作るもの（提案）
1. 2D スケッチ（今の cad/ の部品を使い回す）→ 押し出し・穴あけ（切り取り）で立体に
2. エスカ・ストライクのテンプレートを厚み付きの板として出す（t1.5 など）
3. 錠前ケース（LA・AU など）を簡単な箱＋穴で置き、扉の厚み・バックセット（B/S64・76）に合わせて重ねて取付を確認
4. 立体を回す・断面で見る・距離を測る
5. STL（できれば 3MF）を書き出して 3D プリント
- 3D の表示は three.js（vendor に置いて読み込む）。形の計算は、まずは押し出し＋穴の単純な形から。
  ブール演算や面取りが必要になったら OpenCascade（WASM・数十 MB）を検討（重くなるなら別リポジトリも）

## 決めておきたいこと（次のチャットで最初に聞く）
- 確認したい錠前ケースの種類と寸法の出どころ（MIWA LA・AU・TK5L など。図面は手元の PDF・実測）
- 扉の厚み・バックセットの想定
- 3D プリントでよく作る物（Fusion で作ってきた物の例）と、出力形式（STL / 3MF / STEP）

## 進み具合
- 決まったこと: 最初のケースは MIWA AU（寸法は図面 PDF をチャットに貼ってもらい、数値だけ `cad3d/js/case-data.js` へ）。扉 40・B/S 64 が最初の値。書き出しは STL・3MF・STEP
- 最初の版を `cad3d/` に作った（使い方と構成は README）。AU の寸法は間隔 95 以外すべて「仮」（`provisional`）
- 試し版に出すには、main の `.github/workflows/pages.yml` にも cad3d を置く変更が必要（開発ブランチでは変更済み）
- 「基本は Fusion と同じ使い勝手で、鍵屋向けは残す」とのことで、メイン画面をスケッチ・押し出し・履歴の CAD に作り替えた。最初に作った取付確認は `cad3d/fit.html` に残した
- OpenCascade の本体は約 22MB（通信は圧縮されて約 7MB）。最初に開く時だけ時間がかかる
