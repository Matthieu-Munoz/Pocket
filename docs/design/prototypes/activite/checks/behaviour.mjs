import {open} from './open.mjs';
let ok=0,ko=0;const t=(n,a,e)=>{JSON.stringify(a)===JSON.stringify(e)?ok++:(ko++,console.log('KO',n,a,e))};
const N=s=>s.replace(/[  ]/g,' ');
const {b,p,errs}=await open({h:1000});p.setDefaultTimeout(5000);const P=p.locator('#phone'),D=p.locator('#desk');
const ev=(f,a)=>p.evaluate(f,a),tx=async l=>N((await l.innerText()).trim()).replace(/\s*\n\s*/g,' '),load=k=>ev(k=>{phone.load(k);desk.load(k)},k);
const mar=async(r=P)=>{await p.waitForTimeout(520);return tx(r.locator('.mar'))},row=n=>P.locator('.op',{hasText:n}).first();
// the rows on screen, in cents, must equal the pocket
const rows=sel=>ev(sel=>[...document.querySelectorAll('#phone .op')].filter(x=>!sel||x.querySelector(sel)).reduce((a,x)=>{const [e,c='']=x.querySelector('b').textContent.replace(/[^\d,]/g,'').split(',');return a+ +e*100+ +c.padEnd(2,'0')},0),sel),fig=()=>ev(()=>+document.querySelector('#phone .mar').dataset.fig);
t('december',await mar(),'294,70 €');t('same as Home',await ev(()=>phone.s.ops.filter(o=>o.k=='day'&&!o.pot&&o.d>=-5).reduce((a,o)=>a+o.c,0)),29470);
t('bar is full',await ev(()=>Math.round([...document.querySelectorAll('#phone .sg')].reduce((a,x)=>a+parseFloat(x.style.width),0))),100);
t('day totals',(await P.locator('.dy header').allInnerTexts()).map(x=>N(x).replace(/\s*\n\s*/g,' ')).slice(0,6),['Aujourd’hui 228,90 €','Hier 95,40 €','Mardi 8 décembre 64,00 €','Lundi 7 décembre','Dimanche 6 décembre 122,40 €','Samedi 5 décembre']);
for(const [f,v] of [['sorties','80,00 €'],['courses','64,30 €'],['carburant','50,00 €'],['cadeaux','45,00 €'],['animaux','12,90 €'],['off','42,50 €']]){await load('today');await P.locator(`.sg[data-v=${f}]`).click();t(f,await mar(),v);t(f+' list',await rows(),await fig());}
await P.locator('.sg[data-v=off]').click();t('tap again clears',await mar(),'294,70 €');
for(const [k,v] of [['in','2 580,00 €'],['fix','996,00 €'],['mv','426,40 €']]){await load('today');await P.locator('.dots button').nth(1).click();await p.waitForTimeout(600);await P.locator(`.al [data-v=${k}]`).click();t(k,await mar(),v);t(k+' list',await rows(),await fig());await P.locator('.clr').click();t(k+' back',await mar(),'294,70 €')}
// search
const q=async s=>{await load('today');await P.locator('[data-a=search]').click();await P.locator('.find input').fill(s)};
await q('léa');t('lea',[await mar(),await P.locator('.op').count(),await P.locator('mark').count()],['170,00 €',3,3]);t('focus stays',await ev(()=>document.activeElement.matches('.find input')),true);
await q('LEA');t('no accent',await P.locator('.op').count(),3);await q('courses novembre');t('line and month',[await mar(),await P.locator('.op').count()],['144,50 €'.replace('144,50',N(await ev(()=>String(phone.s.ops.filter(o=>o.l=='courses'&&o.d<-5).reduce((a,o)=>a+o.c,0)/100).replace('.',',').replace(/,(\d)$/,',$10')))),await ev(()=>phone.s.ops.filter(o=>o.l=='courses'&&o.d<-5).length)]);
await q('42');t('amount',await P.locator('.op').count(),await ev(()=>phone.s.ops.filter(o=>/^42/.test(String(Math.floor(o.c/100)))).length));await q('42,30');t('cents',await P.locator('.op').count(),1);
await q('zzz');t('nothing',await tx(P.locator('.nil p')),'Aucune opération pour « zzz »');await P.locator('.nil button').click();t('cleared',await mar(),'294,70 €');
await P.locator('[data-a=search]').click();t('ideas',await P.locator('.ideas button').count(),10);await P.locator('[data-a=idea]').nth(1).click();t('tag',await P.locator('.op').count(),1);
// give a line
await load('today');await row('Pharmacie').click();t('dock hidden',await P.locator('.dock').isVisible(),false);t('no tray',await P.locator('.tray').isVisible(),false);t('line offered once',await P.locator('select[data-k=l]').count(),0);
await P.locator('[data-v=coiffeur]').click();t('effect',[await tx(P.locator('.lv2 p')),await tx(P.locator('.eff'))],['Coiffeur : il reste 17,60 € sur 25 €','Reste à dépenser 515,25 €']);
await P.locator('[data-v=coiffeur]').click();t('tap again',await P.locator('.tray').isVisible(),false);await P.locator('[data-v=coiffeur]').click();await P.locator('.tray .pri').click();t('saved',[await mar(),await tx(row('Pharmacie').locator('small')),await tx(P.locator('.snack span'))],['294,70 €','Coiffeur','Dépense rangée dans Coiffeur']);
await P.locator('[data-a=undo]').click();t('undo',await tx(row('Pharmacie').locator('small')),'hors plan');
// correct an amount, and leave without saving
await row('Resto').click();await P.locator('.amtl input').fill('52.5x');t('typed',[await P.locator('.amtl input').inputValue(),await tx(P.locator('.eff b'))],['52,5','497,35 €']);await P.locator('.amtl input').fill('0');t('zero',await P.locator('.tray .pri').isDisabled(),true);await P.locator('[data-a=drop]').click();t('dropped',await P.locator('.amtl input').inputValue(),'42');
await P.locator('.amtl input').fill('52,50');await P.locator('.tray .pri').click();t('new total',await mar(),'305,20 €');
// month it counts for
await load('today');await row('Cordonnerie').click();await P.locator('summary').click();await P.locator('[data-k=per]').selectOption('-1');t('closed month',(await tx(P.locator('.lv2'))).startsWith('Novembre est clôturé'),true);await P.locator('.tray .pri').click();t('left december',await mar(),'280,70 €');
// menu
await load('today');await row('Resto').click();await P.locator('[data-a=menu]').click();await P.locator('[data-a=part]').click();for(const k of ['1','2'])await P.locator(`[data-a=key][data-v="${k}"]`).click();t('remains',await tx(P.locator('.hint')),'30 € restent dans Sorties');await P.locator('[data-a=partok][data-v=cadeaux]').click();t('split keeps total',[await mar(),await P.locator('.op',{hasText:'Resto'}).count()],['294,70 €',2]);
await load('today');await row('Resto').click();await P.locator('[data-a=menu]').click();await P.locator('[data-a=again]').click();t('again',await mar(),'336,70 €');
await load('today');await row('Pharmacie').click();await P.locator('[data-a=menu]').click();await P.locator('[data-a=rm]').click();t('delete',[await mar(),await tx(P.locator('.snack span'))],['287,30 €','Dépense supprimée']);await P.locator('[data-a=undo]').click();t('undelete',await mar(),'294,70 €');
// swipe
const sw=async dx=>{const r=await row('Croquettes').boundingBox(),x=r.x+r.width-40,y=r.y+20;await p.mouse.move(x,y);await p.mouse.down();for(let i=1;i<=8;i++)await p.mouse.move(x+dx*i/8,y);await p.mouse.up();await p.waitForTimeout(450)};
await load('today');await sw(-60);t('short swipe',[await P.locator('.op',{hasText:'Croquettes'}).count(),await P.locator('.dtop').count()],[1,0]);await sw(-160);t('long swipe',[await P.locator('.op',{hasText:'Croquettes'}).count(),await mar()],[0,'281,80 €']);
// twice
await load('twice');t('slip',await mar(),'344,70 €');await P.locator('.slip .btn').click();await P.locator('[data-a=twindel]').click();t('one left',[await mar(),await P.locator('.slip').count()],['294,70 €',0]);await load('twice');await P.locator('.slip .btn').click();await P.locator('[data-a=keep2]').click();await p.waitForTimeout(250);t('both',[await mar(),await P.locator('.slip').count()],['344,70 €',0]);
// months
await load('today');await P.locator('[data-a=m][data-v="-1"]').click();t('november',await mar(),await ev(()=>{const c=phone.s.ops.filter(o=>o.k=='day'&&!o.pot&&o.d<-5).reduce((a,o)=>a+o.c,0);return Math.floor(c/100)+','+String(c%100).padStart(2,'0')+' €'}));await P.locator('.tonow').click();t('back to now',await mar(),'294,70 €');
await load('next');t('january',[await P.locator('.mar').count(),await tx(P.locator('.nil p'))],[0,'Rien ce mois-ci pour l’instant']);await load('first');t('first',await P.locator('.pk').count(),0);
// scroll position comes back, focus too
await load('today');await ev(()=>phone.sc.scrollTop=500);await P.locator('.op',{hasText:'Cadeaux'}).click();await P.locator('.dtop [data-a=back]').click();t("place kept",await ev(()=>[phone.sc.scrollTop==phone.keep,document.activeElement.textContent.includes("Cadeaux")]),[true,true]);
// computer
await load('today');await D.locator('.pane .bar').first().click();t('pane filters',[await mar(D),await D.locator('.op').count()],['80,00 €',2]);await D.locator('.clr').click();await D.locator('.find input').fill('week-end');t('desk search',[await D.locator('.op').count(),await tx(D.locator('.mh b'))],[1,'Tous les mois']);await D.locator('.find .ib').click();t('desk back',await mar(D),'294,70 €');
await D.locator('.op',{hasText:'Pharmacie'}).click();t('beside',[await D.locator('.op').count()>10,await D.locator('.pane h4').innerText()],[true,'Pharmacie']);await p.keyboard.press('Escape');t('escape',await D.locator('.pane h4').innerText(),'Où va l’argent');
for(const k of ['color','page','sort','find']){await p.locator(`[data-try=${k}]`).click();await p.waitForTimeout(450)}t('try',await P.locator('.find').count(),1);
t('errors',errs,[]);console.log(ok,'ok',ko,'ko');await b.close();
