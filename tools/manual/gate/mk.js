const {chromium}=require('playwright'),fs=require('fs');
const img=n=>'data:image/png;base64,'+fs.readFileSync(__dirname+'/s-'+n+'.png').toString('base64');
const T=['現場一覧','はじめての現場','現場の画面','図面を見る・GATE','GATE を押したところ','メモと文字・矢印','扉の画面：位置と写真','扉の画面：情報','扉の画面：状態と操作','写真を開いたところ','写真に黒板を入れる','便利な操作','一覧で探す','報告書 PDF を作る','報告書の中身','バックアップと復元','OneDrive で共有する','アプリとして入れる・困ったとき'];
const foot=n=>`<div class="f"><span>LOCKSMITH GATE 図解説明書</span><span>${n}</span></div>`;
const head=(n,t,s)=>`<div class="h"><b class="n">${n}</b><h1>${t}</h1><span>${s}</span></div>`;
// 端末の絵。marks は画面(1180x820)の座標
const dev=(n,w,marks)=>{const k=(w-16)/1180;return `<div class="dev" style="width:${w}px;height:${820*k+16}px"><img src="${img(n)}" style="width:${1180*k}px;height:${820*k}px">${marks.map(([i,x,y])=>`<i class="m" style="left:${8+x*k-11.5}px;top:${8+y*k-11.5}px">${i}</i>`).join('')}</div>`};
const li=(a)=>a.map(([i,t,s])=>`<div class="li"><i class="k">${i}</i><div><b>${t}</b><p>${s}</p></div></div>`).join('');
const pages=[
`<div style="position:absolute;left:522px;top:70px;width:548px"><b style="font-size:15px">目次</b><table class="toc">${T.map((t,i)=>`<tr><td class="a">${i+1}</td><td>${t}</td><td class="c">${i+2}</td></tr>`).join('')}</table><div class="box" style="margin-top:14px">初めての方は 2「はじめての現場」だけで使い始められます。報告書の作り方は 14〜15。</div></div><div style="position:absolute;left:53px;top:625px;font-size:12px;color:#555">2026年12月30日</div>`,
head(10,'写真を開いたところ','扉の画面で写真を押すと、大きく表示されます。')+`<div class="two"><div>${dev('open',650,[[1,43,62],[2,1029,62],[3,1087,62],[4,1145,62],[5,20,741],[6,560,788]])}</div><div class="r">${li([[1,'閉じる','欄やキャプションの変更は、閉じるときに保存される'],[2,'黒板','工事名・符号などの黒板を重ねる（次のページ）'],[3,'共有','メール・LINE・AirDrop などで送る'],[4,'削除','この写真だけを消す'],[5,'欄を変える','現場調査・施工前・施工後・その他。入れる欄を間違えたら、ここで付け替える'],[6,'キャプション','「正面」「錠・レバー」など。報告書の写真の下に出る']])}<div class="box">OneDrive の現場では、ほかの機器で撮った写真は、まず小さい見本だけが入ります。開いたときに元の写真を取ってきます（電波が必要）。</div></div></div>`+foot(11),
head(11,'写真に黒板を入れる','写真を開いて「黒板」を押すと入ります。元の写真はそのままです。')+`<div class="cols"><div>${dev('board',500,[[1,1029,62],[2,360,517],[3,390,551],[4,220,591],[5,182,631],[6,268,671],[7,945,671]])}<p class="cap">「黒板」を押したところ（白）</p></div><div>${dev('share',500,[[8,430,667],[9,430,720]])}<p class="cap">緑の黒板で「共有」を押したところ</p></div></div>
<div class="cols g3"><div>${li([[1,'黒板','押すと黒板が入り、設定が開く。もう一度押すと設定だけ閉じる'],[2,'黒板を入れる','チェックを外すと、いつでも元の写真に戻る'],[3,'位置','左上・右上・左下・右下']])}</div><div>${li([[4,'色','白か、緑の黒板'],[5,'大きさ','小・中・大'],[6,'この扉の写真すべてを同じにする','同じ扉の写真の黒板をそろえる']])}</div><div>${li([[7,'これから撮る写真にも入れる','次から付ける写真に、同じ設定で入る'],[8,'黒板入りで共有','黒板を写し込んだ写真を送る'],[9,'元の写真のまま共有','黒板なしで送る']])}</div></div>
<div class="box" style="margin-top:10px">中身は、工事名・場所（室名）・符号・区分・日付・備考（キャプション）。扉の情報から自動で入り、あとで直すと黒板も変わります。黒板を入れた写真は、報告書 PDF にも黒板入りで出ます。</div>`+foot(12),
...[...Array(7)].map((_,i)=>`<b class="n" style="position:absolute;left:53px;top:46px;background:none">${12+i}</b>`+foot(13+i))];
const css=`@page{size:841.92pt 595.92pt;margin:0}*{box-sizing:border-box;margin:0}body{font-family:IPAPGothic;color:#222}
.pg{position:relative;width:1122.5px;height:794px;overflow:hidden;break-after:page;padding:46px 53px}.pg:last-child{break-after:auto}
.h{display:flex;align-items:center;height:45px;border-bottom:1px solid #1f5fbf;padding-bottom:11px;gap:15px}.n{width:34px;height:34px;border-radius:5px;background:#1f5fbf;color:#fff;font-size:17.3px;display:flex;align-items:center;justify-content:center;flex:none}
h1{font-size:22.7px}.h span{font-size:13.3px;color:#555;padding-top:5px}
.two{display:grid;grid-template-columns:650px 1fr;gap:23px;margin-top:20px}.cols{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:18px}.cols.g3{grid-template-columns:1fr 1fr 1fr;margin-top:12px;gap:22px}
.dev{position:relative;background:#222;border-radius:14px;padding:8px}.dev img{display:block;border-radius:6px}
.m,.k{font-style:normal;font-weight:bold;width:21px;height:21px;border-radius:50%;background:#f07800;color:#fff;font-size:12px;display:flex;align-items:center;justify-content:center;flex:none}.m{position:absolute;width:23px;height:23px;border:2px solid #fff}
.li{display:flex;gap:9px;margin-bottom:11px}.li b{font-size:14px}.li p{font-size:12.7px;color:#444;line-height:1.55;margin-top:3px}
.box{background:#e9f1fc;border-radius:7px;padding:10px 13px;font-size:12.7px;line-height:1.55}.cap{text-align:center;font-size:12px;color:#555;margin-top:5px;width:500px}
.f{position:absolute;left:53px;right:53px;bottom:26px;display:flex;justify-content:space-between;font-size:10.7px;color:#888}
.toc{width:100%;border-collapse:collapse;font-size:13.3px;margin-top:4px}.toc td{border-bottom:1px solid #ddd;height:31px}.toc .a{color:#1f5fbf;font-weight:bold;width:42px;padding-left:8px}.toc .c{text-align:right;color:#888;padding-right:8px}`;
(async()=>{const b=await chromium.launch();const p=await b.newPage();await p.setContent(`<meta charset=utf-8><style>${css}</style>`+pages.map(x=>`<div class=pg>${x}</div>`).join(''));await p.waitForTimeout(300);await p.pdf({path:__dirname+'/new.pdf',preferCSSPageSize:true,printBackground:true});await b.close()})();
