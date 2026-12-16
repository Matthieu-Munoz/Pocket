import {open} from './open.mjs';
const {b,p,errs}=await open({h:1000,rm:false});
let bad=0;const ok=(n,v)=>{if(!v)bad++;console.log(v?'ok  ':'FAIL',n)};
const ev=f=>p.evaluate(f),txt=s=>p.locator('#phone '+s).first().textContent().then(t=>t.replace(/ /g,' ')),T=k=>p.evaluate(k=>phone.load(k),k);
const P=p.locator('#phone'),tap=s=>P.locator(s).first().click(),w=ms=>p.waitForTimeout(ms);
// sums
ok('everyday 1 665,85',(await txt('.all b'))=='1 665,85 €');
ok('savings add up',await ev(()=>phone.s.pots.reduce((a,x)=>a+x.b,0)+20332==620000));
ok('end of month 1 253,60',(await txt('.endv'))=='1 253,60 €');
ok('path before salary is positive',await ev(()=>{phone.read(-6);const v=phone.page.querySelector('.bal').textContent;phone.read(0);return v}).then(v=>v.startsWith('735')));
// scrub by touch and keyboard
const c=await P.locator('.chart').boundingBox(),cdp=await p.context().newCDPSession(p),touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y}]});
await touch('touchStart',c.x+200,c.y+60);for(let x=200;x<=c.width-2;x+=20){await touch('touchMove',c.x+x,c.y+60);await w(12)}
ok('touch reads a planned day: '+await txt('.who'),(await txt('.bal')).startsWith('1 2')&&await ev(()=>phone.k>15));await touch('touchEnd');await w(60);ok('lift returns to today',(await txt('.who'))=='Compte courant');
await touch('touchStart',c.x+120,c.y+40);await touch('touchEnd');await w(60);ok('tap keeps the day: '+await txt('.who'),await ev(()=>phone.k<0));await tap('.sec h4');await w(60);
await T('today');await touch('touchStart',c.x+120,c.y+90);for(let y=90;y>0;y-=15){await touch('touchMove',c.x+121,c.y+y);await w(12)}ok('vertical scroll reads nothing',await ev(()=>!phone.k));await touch('touchEnd');await w(400);await T('today');
await P.locator('.chart').focus();await p.keyboard.press('ArrowLeft');ok('arrow reads yesterday',(await txt('.who'))=='Hier');await p.keyboard.press('Escape');ok('escape returns',(await txt('.who'))=='Compte courant');
// transfer
await tap('.slip .tx');ok('slip explains itself',(await txt('dialog')).includes('Billets de train'));await tap('dialog .pri');await w(350);
ok('done: 1 662,35 and Voyage 1 620',(await txt('.bal'))=='1 662,35 €'&&await ev(()=>phone.s.pots[0].b==162000));ok('same end of month',(await txt('.endv'))=='1 253,60 €');ok('no slip, no badge',await P.locator('.slips').count()==0&&!await P.locator('.bdg').isVisible());
await tap('.snack button');ok('undo',(await txt('.bal'))=='1 482,35 €');
await tap('.slip .tx');await tap('dialog .txt');await w(350);ok('ignore keeps the money, lowers the forecast',(await txt('.bal'))=='1 482,35 €'&&(await txt('.endv'))=='1 073,60 €');
// pot
await T('today');await tap('.pot');await w(300);ok('pot page',(await txt('.dtop h4'))=='Voyage');ok('2 820 in June',(await txt('.say')).startsWith('2 820 € en juin'));
for(let i=0;i<3;i++)await tap('[data-a="m+"]');ok('230 reaches it',(await txt('.say'))=='3 000 € en juin, objectif atteint');ok('focus stays on +',await ev(()=>document.activeElement.dataset.a=='m+'));
await tap('[data-a=keep]');ok('kept',await ev(()=>phone.s.pots[0].m==23000));await tap('[data-a=back]');await w(300);ok('tile updated',(await txt('.pot em'))=='sur 3 000 €');ok('focus back on tile',await ev(()=>document.activeElement.dataset.v=='v'));
await T('today');await tap('.pot');await w(300);await tap('[data-a=aim]');ok('Viser proposes 230',(await txt('[data-a=keep]'))=='Garder 230 €');
// sort, fix
await T('today');await tap('[data-a=sort]');await tap('dialog .chips button');ok('sorted',await ev(()=>phone.s.pots[0].b==200332)&&(await P.locator('[data-a=sort]').count())==0);
await T('today');await tap('.hb');await w(300);await tap('[data-a=fix]');await p.evaluate(()=>{phone.sh.amt='1469,95';phone.out()});ok('adjustment −12,40',(await txt('.hint')).startsWith('Ajustement de −12,40'));await tap('dialog .pri');ok('corrected',(await txt('.dbig'))=='1 469,95 €'&&(await txt('.cap')).includes('aujourd’hui'));
// short
await T('short');ok('warns 1er janv.',(await txt('.slip:not(.back) .sub')).includes('1er janv.'));await tap('.slip:not(.back) .btn');ok('50 proposed, ends 23,60',(await txt('.hint')).includes('23,60'));await tap('dialog .pri');ok('warning gone',!(await txt('.slips')).includes('trop juste'));
// loans
await T('today');await tap('.lines .bar');await w(300);await tap('[data-a=plus][data-v="5000"]');await w(350);ok('266 ends 2 months earlier',(await txt('.more')).includes('Fini en janv. 2028, 2 mois plus tôt'));await tap('[data-a=plus][data-v="10000"]');await w(350);ok('316 ends 4 months earlier',(await txt('.more')).includes('Fini en nov. 2027, 4 mois plus tôt'));
// menu
await T('today');await tap('.top [data-a=menu]');ok('menu focus',await ev(()=>document.activeElement.textContent.includes('Un compte')));await p.keyboard.press('Escape');ok('menu closes, focus back',await ev(()=>!phone.pop&&document.activeElement.dataset.a=='menu'));
// geometry
console.log(await ev(()=>{phone.load('today');const r=phone.el.getBoundingClientRect(),y=s=>Math.round(phone.el.querySelector(s).getBoundingClientRect().top-r.top);return {slip:y('.slip .btn'),loans:y('.lines'),total:phone.sc.scrollHeight,small:[...phone.el.querySelectorAll('button')].filter(x=>{const q=x.getBoundingClientRect();return q.width&&(q.height<38||q.width<40)}).map(x=>x.textContent.slice(0,20))}}));
console.log(errs.filter(x=>!x.includes('404')),bad,'failed');await b.close();
for(const W of [320,360,390,720,1024,1440]){const o=await open({w:W,h:900});console.log(W,await o.p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,phone.page.scrollWidth-phone.page.clientWidth]));if(W==320){for(const [i,f] of [[1,()=>0],[2,()=>phone.sc.scrollTop=9999],[3,()=>phone.go('v')],[4,()=>phone.go('cc')]]){await o.p.evaluate(f);await o.p.locator('#phone').screenshot({path:`w320_${i}.png`})}}await o.b.close()}
