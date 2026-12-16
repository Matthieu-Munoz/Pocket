import {open} from './open.mjs';
const {b,p,errs}=await open({h:1000,rm:false});
const ok=(n,v)=>console.log(v?'ok  ':'FAIL',n,v===true||v===false?'':v);
const fig=()=>p.evaluate(()=>phone.fig),T=k=>p.evaluate(k=>phone.load(k),k),has=s=>p.evaluate(s=>!!phone.el.querySelector(s),s);
// geometry
console.log(await p.evaluate(()=>{phone.load('today');const r=phone.el.getBoundingClientRect(),y=s=>Math.round(phone.el.querySelector(s).getBoundingClientRect().top-r.top),dock=phone.el.querySelector('.dock').getBoundingClientRect().top;return {bill:y('.slip:not(.back)'),btn:y('.slip .btn'),lines:[...phone.el.querySelectorAll('.lines>li')].filter(x=>x.getBoundingClientRect().bottom<=dock).length,total:phone.el.querySelector('.scroll-y').scrollHeight,small:[...phone.el.querySelectorAll('button')].filter(x=>{const q=x.getBoundingClientRect();return q.width&&(q.height<40||q.width<40)}).map(x=>x.textContent.slice(0,20)+' '+x.getBoundingClientRect().height)}}));
ok('start 507,85',await fig()==50785);
// hold: press, reveal, slide up, release
const add=p.locator('#phone .add'),bb=await add.boundingBox();await p.mouse.move(bb.x+30,bb.y+30);await p.waitForTimeout(400);ok('hover reveals',await has('.addw.up'));
await p.mouse.move(10,10);await p.waitForTimeout(500);ok('leave hides',!await has('.addw.up'));
const cdp=await p.context().newCDPSession(p);const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]});
await touch('touchStart',bb.x+30,bb.y+30);await p.waitForTimeout(500);ok('hold reveals',await has('.addw.up'));await touch('touchEnd');await p.waitForTimeout(150);ok('release keeps it, no sheet',await has('.addw.up')&&!await has('dialog'));
const ab=await p.locator('#phone .alt').boundingBox();
await touch('touchStart',ab.x+50,ab.y+20);await touch('touchEnd');await p.waitForTimeout(200);ok('tap opens test',(await p.locator('#phone dialog h4').textContent())=='Tester un achat');
await p.keyboard.press('Escape');await p.waitForTimeout(150);
await touch('touchStart',bb.x+30,bb.y+30);await p.waitForTimeout(500);await touch('touchMove',ab.x+80,ab.y+25);await p.waitForTimeout(60);await touch('touchEnd');await p.waitForTimeout(250);ok('slide and release opens test',await has('dialog'));await p.keyboard.press('Escape');
await p.waitForTimeout(150);await touch('touchStart',bb.x+30,bb.y+30);await touch('touchEnd');await p.waitForTimeout(250);ok('tap opens add',(await p.locator('#phone dialog h4').textContent().catch(()=>''))=='Nouvelle dépense');await p.keyboard.press('Escape');await p.waitForTimeout(150);
await p.evaluate(()=>phone.el.querySelector('.add').focus());await p.keyboard.press('ArrowUp');ok('arrow up focuses test',await p.evaluate(()=>document.activeElement.className)=='alt');await p.keyboard.press('Enter');await p.waitForTimeout(150);ok('enter opens',await has('dialog'));await p.keyboard.type('89');await p.waitForTimeout(80);ok('verdict',(await p.locator('#phone .verd').textContent()).includes('Oui'));await p.keyboard.press('Escape');await p.waitForTimeout(100);ok('focus back',await p.evaluate(()=>phone.el.contains(document.activeElement)&&document.activeElement.className));
// money
const log=async(v,c)=>{await p.evaluate(([v,c])=>{phone.act('add');phone.sh.amt=c;phone.out();phone.act('log',v)},[v,c]);return fig()};
await T('today');ok('planned leaves it',await log('courses','12')==50785);ok('unplanned moves it',await log('off','10')==49785);await p.evaluate(()=>phone.act('undo'));ok('undo',await fig()==50785);ok('overspend',await log('carburant','40')==49785);
await T('today');await p.evaluate(()=>{phone.act('real');phone.sh.amt='71,2';phone.act('realok')});await p.waitForTimeout(400);ok('bill 504,65',await fig()==50465);ok('next slip is Voyage',await has('[data-s=voyage]'));await p.evaluate(()=>phone.act('taken'));await p.waitForTimeout(400);ok('pocket empty',!await has('.slips'));
await T('today');await p.evaluate(()=>{phone.act('cover','sorties');phone.act('take','cadeaux')});ok('cover gives 20 back',await fig()==52785);
await T('short');ok('short',await fig()==5215&&await has('.neg'));await p.evaluate(()=>{phone.act('find');phone.act('take','courses')});ok('short covered',await fig()==0&&!await has('[data-s=find]'));
await T('first');for(let i=0;i<3;i++){await p.evaluate(()=>phone.el.querySelector('.slip.tip .btn').click());await p.waitForTimeout(300)}ok('tips end on real slips',await has('[data-s=elec]'));
const L=p.locator('#phone .bar').first();await T('today');await L.click();await p.waitForTimeout(350);ok('unfold shows amount',(await p.locator('#phone .more').textContent()).startsWith('Il reste 13'));ok('focus kept',await p.evaluate(()=>document.activeElement.dataset.v)=='courses');await p.keyboard.press('Enter');await p.waitForTimeout(350);ok('folds',!await has('.more'));
console.log(await p.locator('#phone .bar').evaluateAll(x=>x.length));
console.log(errs);await b.close();
for(const w of [320,360,390,720,1024,1440]){const o=await open({w,h:900});console.log(w,await o.p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,phone.page.scrollWidth-phone.page.clientWidth]));if(w==360)await o.p.locator('#phone').screenshot({path:'w360.png'});await o.b.close()}
