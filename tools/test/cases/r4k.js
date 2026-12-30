const {chromium}=require('playwright');const A=require('assert');const D=((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/');(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1300,height:700}}),p=await c.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const order=()=>p.$$eval('.rgroup',l=>l.map(g=>g.dataset.group).join(' '));const o0=await order();console.log(o0);
const mid=async(s)=>{const r=await (await p.$(s)).boundingBox();return [r.x+r.width/2,r.y+r.height/2,r]};const G=n=>`.rgroup[data-group="${n}"]`;
const drag=async(from,to,side,esc)=>{const [x,y]=await mid(from),[,,r]=await mid(to);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+20,y,{steps:3});await p.mouse.move(side>0?r.x+r.width-3:r.x+3,y,{steps:6});if(esc)await p.screenshot({path:D+'dg.png',clip:{x:0,y:0,width:1300,height:140}});if(esc==='esc')await p.keyboard.press('Escape');await p.mouse.up();await p.waitForTimeout(80)};
// 1 行で名前つき
A(await p.evaluate(()=>{const t=[...document.querySelectorAll('[data-group="拘束"] .rbtn:not(.off)')].map(b=>[b.getBoundingClientRect().top,b.textContent]);return new Set(t.map(v=>v[0])).size===1&&t.every(v=>v[1])}));
// 欄の名前をつかんで: 拘束を 作成 の左へ
await drag(G('拘束')+' .rlabel',G('作成'),-1,true);let o=await order();console.log(o);A(/選択 拘束 作成/.test(o));A(!await p.$('#rib-menu'),'一覧は開かない');A(!await p.$('#rib-mark'));
// アイコンをつかんで右端へ。道具は変わらない
await drag(G('修正')+' .rlabel',G('編集'),1);o=await order();A(/編集 修正$/.test(o));A.equal(await p.evaluate(()=>tool.name),'select');
// ふつうのクリックは効く
await p.click('[data-id=line]');A.equal(await p.evaluate(()=>tool.name),'line');await p.keyboard.press('Escape');await p.click(G('作成')+' .rlabel');A(await p.$('#rib-menu .rm-reset'));await p.keyboard.press('Escape');
// 読み直しても残る・Esc でやめる
await p.reload();await p.waitForTimeout(400);A.equal(await order(),o);await drag(G('ファイル')+' .rlabel',G('修正'),1,'esc');A.equal(await order(),o);
// 3D のスケッチ（欄が少ない）でも同じ順。そこで動かしても、ファイルなどの場所は残る
await p.goto('http://localhost:8123/cad/?embed=1');await p.waitForTimeout(400);A.equal(await order(),'選択 拘束 作成 寸法 編集 修正');await drag(G('編集')+' .rlabel',G('選択'),-1);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);o=await order();console.log(o);A(/^ファイル 編集 選択/.test(o));
// 右クリックで戻す
await p.click(G('作成')+' .rlabel',{button:'right'});await p.screenshot({path:D+'dg2.png',clip:{x:0,y:0,width:1300,height:240}});await p.click('#pop-menu button:has-text("欄の並びを最初に戻す")');A.equal(await order(),o0);await p.click('[data-id=line]',{button:'right'});A(await p.$eval('#pop-menu button',b=>b.disabled));await p.keyboard.press('Escape');await b.close()})()
