# 開発の道具（アプリの利用者には関係ありません）

このフォルダも公開されます。メーカーの図面・写真・個人の情報・社内の URL は入れないでください。

## テスト（`test/`）— LOCKSMITHCAD 2D・3D

```
bash tools/test/run.sh          # 全部（159 本、5 分ほど。裏で動かす）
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

## 図解の説明書（PDF）を作る道具（`manual/`）

画像がたくさんできるので、リポジトリの中では動かさない（`all.sh` は自分で作業用のフォルダに写す）。

### `cad/` — 2D・3D（公開中の PDF と同じもの。2D は Ver. 0.57.2、3D は 0.33.0 の画面）

```
bash tools/manual/cad/all.sh         # 画面を撮って PDF を作る（1 分ほど）→ /tmp/lsc-manual/2d.pdf・3d.pdf
bash tools/manual/cad/all.sh text    # 撮り直さず、文だけ直したとき
```

- できた PDF は、全ページを目で確かめてから `cad/manual.pdf`・`cad3d/manual.pdf` に写す。Google ドライブと Notion のリンクも直す（CLAUDE.md）
- 「はみ出し []」なら、ページからこぼれた所はない。「撮れていない図がある」と出たら、画面の変更に合わせて `cap2.js`・`cap3.js` を直す
- 表紙の版の番号は `cad/js/geom.js` から、日付は作った日が入る
- 作業用のフォルダは `LSC_MANUAL` で変えられる。フォント（Noto Sans JP）は npm から取る

| ファイル | 中身 |
|---|---|
| `pdf3.py`・`cap3.js` | 3D の全 16 ページの文と並び・画面の写真 |
| `pdf2.py`・`cap2.js` | 2D のうち 8 ページ（表紙と 1・2・5・9・20・27・28 章）の文と並び・画面の写真 |
| `join.py` | 2D は、公開中の PDF の 8 ページだけを入れ替える（ページの番号は中に書いてある） |
| `lib.js`・`pdf.js`・`start.json` | 共通の部品、PDF にする道具、図に使う見本の板 |

20 章（取り込んだ DXF どうしを比べる）の 3 枚は、公開中の PDF から取り出して使う。撮り直すにはメーカーの DXF が要る（リポジトリに入れない）。

**2D のほかの 21 ページ**（Ver. 0.53.0 のときの道具。直すときだけ使う）

「寸法」の欄が前の位置のままの写真が残っている。上の 8 ページは `pdf2.py` の方が新しい。

1. 作業用のフォルダに写し、`mkdir -p img small`、アプリを `localhost:8123` で動かす
2. `node cap.js`（`cap.js 名前` で一部だけ）、`node cap4.js`（2D→3D の図）→ `img/` に画面の写真、`marks.json` に印の位置
3. `node build.js` → 2D の PDF（全ページ）。`python3 shrink.py 元.pdf 先.pdf 256` で小さくする（`pikepdf` が要る）
4. `python3 n.py 列数 画像…` で見比べ用の一覧画像を作る
5. 使うページだけを、公開中の PDF と差し替える。`scan.jpg` は自作の見本の図

### `gate/` — LOCKSMITH GATE（全部を最初から作る）

```
bash tools/manual/gate/run.sh /tmp/gate-manual    # → /tmp/gate-manual/manual.pdf（19 ページ、1〜2 分）
```

- `run.sh` が順に動かす: アプリを `localhost:8123` で動かす（もう動いていればそのまま）→ `assets.py`（見本の図面 2 枚と扉の写真 4 枚。すべて絵で描いた架空のもの）→ `shoot.js`（タブレット横向き 1180×820 で画面の写真を撮り、番号の印の位置を `marks.json` に書く。報告書 PDF も作る）→ 報告書の 4 ページを画像に → `build.js`（A4 横の PDF）
- 作業フォルダ（引数か `WORK`）に画像などがたくさんできる。リポジトリには何も残らない（見本の写真を `gate/_manual_ph*.jpg` に一時的に写し、終わったら消す）
- OneDrive は通信のふりをして、ログイン済みの画面を撮る。名前は「（サンプル）」、メールは `example.com`
- 画面を変えたら: `shoot.js` の操作と印の場所（`[セレクター, 番号, 置き方]`、置き方は `l` 左の外・`r` 右の外・`b` 下・`a` 上・`in` 中の左・`t` 左上・`tr` 右上）と、`build.js` のページの文章を直す。`build.js` の `tab(画面, 説明, 幅, [[元の番号, 出す番号]…])` で、印の番号を付け替えられる
- できたら、ページの見た目を画像にして確かめる（`pdftoppm -r 45 -png manual.pdf m`）。印が文字に重なっていないか、ページからはみ出していないか
- できた PDF は `gate/manual.pdf` に置き、Google ドライブ・Notion も新しくする（CLAUDE.md）
