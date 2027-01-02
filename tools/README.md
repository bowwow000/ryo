# 開発の道具（アプリの利用者には関係ありません）

このフォルダも公開されます。メーカーの図面・写真・個人の情報・社内の URL は入れないでください。

## テスト（`test/`）— LOCKSMITHCAD 2D・3D

```
bash tools/test/run.sh          # 全部（207 本、5 分ほど。裏で動かす）
bash tools/test/run.sh r6j      # 名前で絞る
```

- `cases/` の 1 ファイルが 1 本。Playwright（`require('playwright')`）でアプリを実際に動かす
- 途中のファイルや画面の写真は `/tmp/lsc-test`（`LSC_WORK` で変えられる）に出る。リポジトリには入れない
- 同時に動かす数は `JOBS`（最初は 6）。落ちたテストは 1 本ずつもう一度動かす。それでも落ちたら `NG` と出る
- `LA.dxf`・`AU.dxf`（美和ロックの製品図）を読む 7 本は、図面がないと飛ばす。動かすときは、図面を入れたフォルダを `LSC_DXF=/path` で渡す。図面はリポジトリに入れない
- 画面や文言を変えて落ちたら、アプリとテストのどちらが古いかを確かめてから直す。通すためだけに消さない
- GATE とパチパチブロックのテストはない

## 試し版（`claude/preview`）— LOCKSMITHCAD 2D・3D

試し版は https://bowwow000.github.io/ryo/preview/cad/ と https://bowwow000.github.io/ryo/preview/cad3d/ 。
専用ブランチ `claude/preview` の `cad/`・`cad3d/` が出る（決めている所は `.github/workflows/pages.yml` の `PREVIEW_BRANCH`）。GATE とパチパチブロックの試し版はない。

開発は自分のブランチで行い、できたものを `claude/preview` に写す。

1. ほかの確認待ちがないか見る。何か出たら、その変更が正式版に出るかやめになるまで待つ（自分が前に出したものなら進んでよい）

   ```
   git fetch origin main claude/preview
   git log --oneline origin/main..origin/claude/preview
   ```

2. 自分のブランチに main の最新を取り込み、テストを通してから写す。`--force` は付けない（断られたら、ほかの変更が入っているので 1 に戻る）

   ```
   git merge origin/main
   git push origin HEAD:claude/preview
   ```

3. push だけでは試し版は変わらない。公開の処理を動かす（`ref` はいつも `main`）

   ```
   gh api -X POST repos/bowwow000/ryo/actions/workflows/pages.yml/dispatches -f ref=main
   ```

4. 試し版のページが新しくなったのを確かめて、利用者に見てもらう
5. 正式版に出したら（下の「公開」）、`claude/preview` を main と同じにして、3 をもう一度動かす

   ```
   git fetch origin main && git push origin origin/main:claude/preview
   ```

- 利用者が「やめる」と決めた変更を試し版から消すときだけ、5 の push に `--force` を付ける
- `claude/preview` は消さない（ないと試し版のページがなくなる）

## 公開（`publish.sh`）

利用者の OK をもらってから、`bash tools/publish.sh "題" "本文"`。2D・3D 用。番号とリリースノートは先に直す（CLAUDE.md）。

- 今いるブランチの中身がそのまま main に出る。`claude/preview` ではなく、OK をもらった変更を作った自分のブランチで動かす
- 公開が終わったら、「試し版」の 5 を行う

## GATE の公開（`publish-gate.sh`）

`gate/app.js` の `APP_VER` を上げてから、`bash tools/publish-gate.sh "題" "本文"`。

- 番号が main より上がっていないと止まる。画面に出す日時と `gate/sw.js` の番号は、この道具が合わせる
- `gate/sw.js` の番号が変わると、端末に残った古い版が新しい版に入れ替わる。手で main に出すと入れ替わらないことがあるので、必ずこれを使う
- 変更はコミットしてあっても、していなくてもよい。`cad/`・`cad3d/` の変更が混ざっていると止まる

## 片方だけの一式（`edition/`）— 2D だけ・3D だけで渡すとき

```
python3 tools/edition/build.py          # 両方 → /tmp/lsc-edition/2d・3d（2d・3d だけや、出す場所も選べる）
```

- いつもの `cad/`・`cad3d/` は変えずに、写しを作って `<html data-edition="2d">` の印を付ける。画面の側は `cad/js/geom.js` の `EDITION` でこの印を見て、もう片方へ移るボタン・受け渡しのボタンを出さない
- できたフォルダは、中身をそのまま Web の置き場所に上げれば動く（ファイルを直接ダブルクリックしても動かない）
- 2D だけ = `cad/`。3D だけ = `cad3d/` と、スケッチ画面と共用の部品としての `cad/`（単独で開くと 3D に移る）。3D は 2D の部品なしでは動かないので、中に入れておく
- 3D だけの方には、使っている部品の使用条件（`LICENSES.txt`）が付く。`cad3d/vendor/` の部品を替えたら `build.py` の一覧も直す
- もう片方へ移る・もう片方のデータを使うボタンや説明を足すときは、`EDITION` が空のときだけ出す。確かめるテストは `ed1.js`
- 説明書（PDF）とリリースノートは両方そろった版のまま入るので、もう片方の話が出てくる。売るときは作り分ける

## 図解の説明書（PDF）を作る道具（`manual/`）

画像がたくさんできるので、リポジトリの中では動かさない（`all.sh` は自分で作業用のフォルダに写す）。

### `cad/` — 2D・3D（公開中の PDF と同じもの。2D は Ver. 0.77.1、3D は 0.43.1 の画面）

```
bash tools/manual/cad/all.sh         # 画面を撮って PDF を作る（1 分ほど）→ /tmp/lsc-manual/2d.pdf・3d.pdf
bash tools/manual/cad/all.sh text    # 撮り直さず、文だけ直したとき（一度は撮ったあとで）
```

- できた PDF は、全ページを目で確かめてから `cad/manual.pdf`・`cad3d/manual.pdf` に写す。Google ドライブと Notion のリンクも直す（CLAUDE.md）
- 「はみ出し []」なら、ページからこぼれた所はない。「撮れていない図がある」と出たら、画面の変更に合わせて `cap2.js`・`cap3.js` を直す
- 表紙の版の番号は `cad/js/geom.js` から、日付は作った日が入る
- 作業用のフォルダは `LSC_MANUAL` で変えられる。フォント（Noto Sans JP）は npm から取る

| ファイル | 中身 |
|---|---|
| `pdf3.py`・`cap3.js` | 3D の全 18 ページの文と並び・画面の写真 |
| `pdf2.py`・`cap2.js` | 2D のうち 8 ページ（表紙と 1・2・5・9・24・33・34 章）の文と並び・画面の写真 |
| `build.js`・`cap.js` | 2D のほかの 27 ページの文と並び・画面の写真（`cut.py`・`shrink.py` は画像の切り抜きと縮小、`scan.jpg` は自作の見本の図） |
| `join.py` | 2D の 27 ページと 8 ページを合わせて 35 ページにする（ページの番号は中に書いてある。番号がずれたら止まる） |
| `lib.js`・`pdf.js`・`start.json` | 共通の部品、PDF にする道具、図に使う見本の板 |

24 章（取り込んだ DXF どうしを比べる）の 3 枚は、公開中の PDF から取り出して使う。撮り直すにはメーカーの DXF が要る（リポジトリに入れない）。

画面を変えて 27 ページの写真を直すときは `cap.js`。一部だけ撮るなら、作業用のフォルダで `node cap.js 名前,名前`。`build.js` の `at` で、番号の印を置く位置を変えられる（`'r'` は枠の右上）。`python3 n.py 列数 画像…` で見比べ用の一覧画像を作れる。

### `gate/` — LOCKSMITH GATE（全部を最初から作る）

```
bash tools/manual/gate/run.sh /tmp/gate-manual    # → /tmp/gate-manual/manual.pdf（29 ページ、1〜2 分）
```

- `run.sh` が順に動かす: アプリを `localhost:8123` で動かす（もう動いていればそのまま）→ `assets.py`（見本の図面 2 枚と扉の写真 4 枚。すべて絵で描いた架空のもの）→ `shoot.js`（タブレット横向き 1180×820 で画面の写真を撮り、番号の印の位置を `marks.json` に書く。報告書 PDF も作る）→ 報告書の 4 ページを画像に → `build.js`（A4 横の PDF）
- 作業フォルダ（引数か `WORK`）に画像などがたくさんできる。リポジトリには何も残らない（見本の写真を `gate/_manual_ph*.jpg` に一時的に写し、終わったら消す）
- OneDrive は通信のふりをして、ログイン済みの画面を撮る。名前は「（サンプル）」、メールは `example.com`
- 画面を変えたら: `shoot.js` の操作と印の場所（`[セレクター, 番号, 置き方]`、置き方は `l` 左の外・`r` 右の外・`b` 下・`a` 上・`in` 中の左・`t` 左上・`tr` 右上）と、`build.js` のページの文章を直す。`build.js` の `tab(画面, 説明, 幅, [[元の番号, 出す番号]…])` で、印の番号を付け替えられる
- できたら、ページの見た目を画像にして確かめる（`pdftoppm -r 45 -png manual.pdf m`）。印が文字に重なっていないか、ページからはみ出していないか
- できた PDF は `gate/manual.pdf` に置き、Google ドライブ・Notion も新しくする（CLAUDE.md）

## GATE の商品の一覧（`gate-goods.js`）

```
node tools/gate-goods.js     # 2D のテンプレートの図と品名を、gate/goods-data.js に書き出す
```

- 2D のテンプレートを足した・直したら動かし、GATE の番号を上げて公開する。2D の変更が main に出たあとで行う（GATE の公開は、2D の変更が混ざっていると止まる）
- 名前が「A→B」の板を足したときは、どの錠用かを `gate-goods.js` の `USE` に書く。ないと書き出しが止まる
