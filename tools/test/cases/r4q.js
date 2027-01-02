const {chromium}=require('playwright');const A=require('assert');const D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch();
{ // Chrome・Edge: 本物のファイルの代わりに、ブラウザの中の置き場（OPFS）のファイルを使う
const x=await b.newContext({viewport:{width:1400,height:850}});const p=await x.newPage();p.setDefaultTimeout(6000);p.on('dialog',d=>d.accept());p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});
await p.addInitScript(()=>{window.asked=[];window.next='';const dir=()=>navigator.storage.getDirectory();window.showSaveFilePicker=async o=>{asked.push(o.suggestedName);if(next==='x')throw new DOMException('','AbortError');return (await dir()).getFileHandle(next||o.suggestedName,{create:true})};window.showOpenFilePicker=async()=>[await (await dir()).getFileHandle(next)];window.rd=async n=>Object.keys(JSON.parse(await (await (await (await dir()).getFileHandle(n)).getFile()).text()).ents).length});
await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);const line=()=>p.evaluate(()=>commit(()=>{const n=Object.keys(doc.ents).length;addLine(addPt(n*9,0),addPt(n*9+5,20))}));const nm=()=>p.evaluate(()=>[fileName,asked.length]);const toast=()=>p.textContent('#toast');const save=async(k='Control+s')=>{await p.keyboard.press(k);await p.waitForTimeout(250)};
await line();await p.evaluate(()=>{next='x'});await save();A.deepEqual(await nm(),['図面1',1]);A.deepEqual(await p.evaluate(()=>asked),['図面1.lsc2']);
await p.evaluate(()=>{next='○○様邸.lsc2'});await save();A.deepEqual(await nm(),['○○様邸',2]);A.equal(await p.evaluate(()=>rd('○○様邸.lsc2')),1);A.equal(await p.textContent('#tabs .tab.on span'),'○○様邸');
await line();await save();A.deepEqual(await nm(),['○○様邸',2]);A.match(await toast(),/上書き保存しました/);A.equal(await p.evaluate(()=>rd('○○様邸.lsc2')),2);
// 読み直しても上書き
await line();await p.waitForTimeout(700);await p.reload();await p.waitForTimeout(500);await save();A.deepEqual(await nm(),['○○様邸',0]);A.equal(await p.evaluate(()=>rd('○○様邸.lsc2')),3);
// 別名: 元のファイルはそのまま、次からは新しい方へ
await p.evaluate(()=>{next='別案.lsc2'});await line();await save('Control+Shift+S');A.deepEqual(await nm(),['別案',1]);await line();await save();A.deepEqual(await p.evaluate(async()=>[await rd('○○様邸.lsc2'),await rd('別案.lsc2')]),[3,5]);
// タブの名前を変えたら、前のファイルには書かない
await p.evaluate(()=>{fileName='改名:1';next=''});await save();A.equal(await p.evaluate(()=>asked.at(-1)),'改名_1.lsc2');A.deepEqual(await nm(),['改名_1',2]);
// 新しいタブ・空のタブは、前のファイルとつながらない
await p.evaluate(()=>{newTab();next='x'});await line();await save();A.equal((await nm())[1],3);A.equal(await p.evaluate(()=>rd('改名_1.lsc2')),5);
// 開いた .lsc2 には上書き
await p.evaluate(()=>{next='○○様邸.lsc2'});await save('Control+o');await save('Enter');A.equal((await nm())[0],'○○様邸');await line();await save();A.equal((await nm())[1],3);A.equal(await p.evaluate(()=>rd('○○様邸.lsc2')),4);
// メニュー
await p.click('.rgroup[data-group="ファイル"] .rlabel');A(await p.isVisible('[data-run=saveas]'));await p.screenshot({path:D+'sv.png',clip:{x:0,y:0,width:700,height:460}});await x.close(); }
{ // ほかのブラウザ
const p=await (await b.newContext({acceptDownloads:true})).newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});let ask=[],ans='現場A';p.on('dialog',d=>{ask.push(d.message());ans===null?d.dismiss():d.accept(ans)});await p.addInitScript(()=>{delete window.showSaveFilePicker;delete window.showOpenFilePicker});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const dl=async k=>{const [d]=await Promise.all([p.waitForEvent('download'),p.keyboard.press(k)]);return d.suggestedFilename()};
A.equal(await dl('Control+s'),'現場A.lsc2');A.equal(ask.length,1);A.equal(await dl('Control+s'),'現場A.lsc2');A.equal(ask.length,1);ans='現場B';A.equal(await dl('Control+Shift+S'),'現場B.lsc2');A.equal(ask.length,2);ans=null;await p.keyboard.press('Control+Shift+S');await p.waitForTimeout(200);A.equal(await p.evaluate(()=>fileName),'現場B'); }
await b.close()})().catch(e=>{console.log('FAIL',e.stack);process.exit(1)})
