// 0.58.0: カスタムテンプレートの書き出し・読み込み、印刷の目盛り、インチなどの DXF を mm に直す
const {chromium}=require('playwright');const A=require('assert');const fs=require('fs');(async()=>{const b=await chromium.launch();
const cx=await b.newContext({viewport:{width:1300,height:900},acceptDownloads:true});const p=await cx.newPage();p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});
let ans=true;p.on('dialog',d=>ans?d.accept():d.dismiss());
await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
// 登録 → 書き出し
await p.evaluate(()=>{closeNewDialog();localStorage.removeItem(MY_KEY);commit(()=>{const a=addPt(0,0),c=addPt(40,0);const l=addLine(a,c);addCircle(addPt(20,10),4);});for(const id in doc.ents)sel.add('e:'+id);
  const q=myClip();mySave((l)=>[...l,{id:'my:a',name:'板A',W:q.W,H:q.H,clip:q.clip},{id:'my:b',name:'板B',W:q.W,H:q.H,clip:q.clip}]);});
const [dl]=await Promise.all([p.waitForEvent('download'),p.evaluate(()=>{myExport();})]);
A(/^カスタムテンプレート_\d{8}\.lsct$/.test(dl.suggestedFilename()));const path='out/t73.lsct';await dl.saveAs(path);
const file=JSON.parse(fs.readFileSync(path,'utf8'));A.equal(file.kind,'mytpl');A.equal(file.items.length,2);
// 別のパソコンのつもりで空にして読み込む
A.equal(await p.evaluate((d)=>{localStorage.removeItem(MY_KEY);return myImportData(d);},file),2);
A.deepEqual(await p.evaluate(()=>myLoad().map(x=>x.name)),['板A','板B']);
// 同じ名前: キャンセル = 残す、OK = 置き換える。名前の違うものは入る
file.items[0].W=999;file.items.push({...file.items[1],name:'板C'});
ans=false;A.equal(await p.evaluate((d)=>myImportData(d),file),1);A.deepEqual(await p.evaluate(()=>myLoad().map(x=>[x.name,x.W===999])),[['板A',false],['板B',false],['板C',false]]);
ans=true;A.equal(await p.evaluate((d)=>myImportData(d),file),3);A.equal(await p.evaluate(()=>myLoad().find(x=>x.name==='板A').W),999);A.equal(await p.evaluate(()=>myLoad().length),3);
// 違うファイルは入れない。読み込んだものを図面に入れられる
A.equal(await p.evaluate(()=>myImportData({pts:{},ents:{},cons:{}})),-1);
A.equal(await p.evaluate(()=>{doc=newDoc();reanalyze();const t=allTpls().find(x=>x.name==='板B');commit(()=>{buildMy(t,{x:0,y:0});});return Object.values(doc.ents).filter(e=>e.type==='line'||e.type==='circle').length;}),2);
// 画面のボタンから（ファイルを選んで読み込む → 一覧に出る）
await p.evaluate(()=>{localStorage.removeItem(MY_KEY);tplCls='my';templateDialog();});await p.waitForTimeout(200);
A(await p.locator('.my-exp').isDisabled());
const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('.my-imp')]);await fc.setFiles(path);await p.waitForTimeout(300);
A.equal(await p.locator('#new-dlg input[name=t]').count(),2);A(!(await p.locator('.my-exp').isDisabled()));await p.screenshot({path:'shots/t73-tpl.png'});
await p.evaluate(()=>closeNewDialog());
// 印刷の目盛り: 紙の上で 50 mm。チェックを外すと出ない
const r=await p.evaluate(()=>{const L=printLayout(),on=buildPrintSVG(L,{ruler:true}),off=buildPrintSVG(L,{});const m=on.match(/<g class="ruler"><line x1="([\d.]+)" y1="[\d.]+" x2="([\d.]+)"/);return{len:m&&(+m[2]-+m[1]),off:off.includes('class="ruler"'),def:printColor().ruler,vb:on.match(/viewBox="0 0 ([\d.]+) /)[1]==String(L.w)};});
A.equal(r.len,50);A.equal(r.off,false);A.equal(r.def,true);A(r.vb);
await p.evaluate(()=>printDialog());await p.waitForTimeout(200);A(await p.locator('input[name=ruler]').isChecked());A.equal(await p.locator('.pv .ruler').count(),1);await p.screenshot({path:'shots/t73-print.png'});
await p.locator('input[name=ruler]').uncheck();A.equal(await p.locator('.pv .ruler').count(),0);await p.evaluate(()=>closeNewDialog());
// DXF: インチ・cm は mm に直す。mm と、単位なしは数字のまま
const d=await p.evaluate(()=>{const mk=(u)=>[...(u===null?[]:['0','SECTION','2','HEADER','9','$INSUNITS','70',u,'0','ENDSEC']),'0','SECTION','2','ENTITIES','0','CIRCLE','8','0','10','2','20','1','40','0.5','0','TEXT','8','0','10','1','20','1','40','0.1','1','A','0','ENDSEC','0','EOF'].join('\n');
  return [1,5,4,0,null].map(u=>{const s=importDXF(mk(u));return[s[0].c.x,s[0].r,+s[1].h.toFixed(4),skippedNote(s)!=='']});});
A.deepEqual(d,[[50.8,12.7,2.54,true],[20,5,1,true],[2,0.5,0.1,false],[2,0.5,0.1,false],[2,0.5,0.1,false]]);
console.log('ok');await b.close()})().catch(e=>{console.log(e.message,e.stack.split('\n').find(l=>/t73/.test(l)));process.exit(1)})
