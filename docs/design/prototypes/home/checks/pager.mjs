import {open} from './open.mjs';
const {b,p}=await open({h:1000,rm:false});
const ok=(n,v)=>console.log(v?'ok  ':'FAIL',n);
const at=()=>p.evaluate(()=>[phone.pgi,Math.round(phone.page.querySelector('.pg').scrollLeft/phone.page.querySelector('.pg').clientWidth*100)/100].join());
const title=()=>p.locator('#phone dialog h4').textContent({timeout:200}).catch(()=>'nothing');
const r=await p.locator('#phone .front').boundingBox(),cdp=await p.context().newCDPSession(p);
const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]});
const swipe=async(x0,x1,y)=>{await touch('touchStart',x0,y);for(let i=1;i<=8;i++){await touch('touchMove',x0+(x1-x0)*i/8,y);await p.waitForTimeout(16)}await touch('touchEnd');await p.waitForTimeout(800)};
const h1=r.height;
await swipe(r.x+300,r.x+60,r.y+90);ok('touch swipe to accounts '+await at(),await at()=='1,1');ok('swipe opened nothing',await title()=='nothing');
ok('same height',Math.abs((await p.locator('#phone .front').boundingBox()).height-h1)<1);
for(const [n,y] of [['Compte courant',65],['Titres-resto',118],['Espèces',171]]){await p.mouse.click(r.x+120,r.y+y);await p.waitForTimeout(150);const t=await title();ok('row opens '+t,t==n);await p.keyboard.press('Escape');await p.waitForTimeout(60)}
ok('page kept after a sheet '+await at(),await at()=='1,1');
await p.evaluate(()=>{phone.act('add');phone.sh.amt='10';phone.out();phone.act('log','off')});await p.waitForTimeout(100);ok('page kept after a save '+await at(),await at()=='1,1');
await swipe(r.x+60,r.x+300,r.y+90);ok('swipe back '+await at(),await at()=='0,0');
await p.locator('#phone .dots button').nth(1).click();await p.waitForTimeout(700);ok('dot '+await at(),await at()=='1,1');
await p.keyboard.press('ArrowLeft');await p.waitForTimeout(700);ok('arrow key '+await at(),await at()=='0,0');
ok('focus follows',await p.evaluate(()=>document.activeElement.dataset.a+document.activeElement.dataset.v)=='pg0');
await p.mouse.move(r.x+300,r.y+100);await p.mouse.down();await p.mouse.move(r.x+100,r.y+100,{steps:5});await p.mouse.up();await p.waitForTimeout(700);ok('mouse drag '+await at(),await at()=='1,1');ok('drag opened nothing',await title()=='nothing');
ok('hidden page inert',await p.evaluate(()=>phone.page.querySelector('.pg').children[0].inert&&!phone.page.querySelector('.pg').children[1].inert));
await p.evaluate(()=>phone.load('today'));const f=await p.locator('#phone .front').boundingBox();
for(const [n,x,y] of [['figure',60,90],['pace',200,180],['blank',345,90]]){await p.mouse.click(f.x+x,f.y+y);await p.waitForTimeout(120);console.log(n,'→',await title());await p.keyboard.press('Escape')}
await b.close();
