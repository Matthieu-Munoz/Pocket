import {open} from './open.mjs';
let ok=0,ko=0;const t=(n,a,e)=>{const g=JSON.stringify(a)===JSON.stringify(e);g?ok++:(ko++,console.log('KO',n,a,e))};
const N=s=>s.replace(/[  ]/g,' ');
const {b,p,errs}=await open({h:1000});const P=p.locator('#phone'),D=p.locator('#desk');
const ev=f=>p.evaluate(f),tx=async(l)=>N((await l.innerText()).trim()).replace(/\s*\n\s*/g,' '),load=k=>p.evaluate(k=>{phone.load(k);desk.load(k)},k),mar=()=>tx(P.locator('.mar')),dm=()=>tx(D.locator('.mar'));
const heads=async()=>(await P.locator('.sec[data-b] .shd b').allInnerTexts()).map(N);
t('margin',await mar(),'552,35 €');t('totals',await heads(),['2 580 €','1 188,48 €','510 €','329,17 €']);
// each section equals its bars, and the split fills the income
t('bars add up',await ev(()=>['in','fix','day','sav'].map(k=>[...document.querySelectorAll(`#phone [data-b=${k}] .bar .end`)].reduce((a,x)=>{const [e,c='']=x.textContent.replace(/[^\d,]/g,'').split(',');return a+ +e*100+ +c.padEnd(2,'0')},0))),[258000,118848,51000,32917]);
t('split full',await ev(()=>Math.round([...document.querySelectorAll('#phone .sg')].reduce((a,x)=>a+parseFloat(x.style.width),0))),100);
// months, against Home's locked figures for January and February
for(const [m,v] of [[1,'582,35 €'],[2,'597,35 €'],[3,'552,36 €']]){await ev(()=>phone.act('go',phone.s.month+1));t('month '+m,await mar(),v)}
t('yearly bill appears',await P.locator('.bar[data-v=sto]').count(),1);await load('today');t('and hides',await P.locator('.bar[data-v=sto]').count(),0);
await load('july');t('july',[await mar(),(await heads())[1],await P.locator('.bar.paid').count()],['582,35 €','1 188,48 €',1]);
await load('past');t('november',await mar(),'587,35 €');
// edit for good
await load('today');await P.locator('.bar[data-v=carb]').click();t('dock hidden',await P.locator('.dock').isVisible(),false);t('no tray yet',await P.locator('.tray').isVisible(),false);
await P.locator('[data-a=set]').click();t('tray',[await tx(P.locator('.eff')),await P.locator('.tray .pri').isVisible()],['Marge de décembre 557,35 €',true]);
await P.locator('.tray .pri').click();t('saved',await mar(),'557,35 €');await ev(()=>phone.act('go',1));t('stays in january',await mar(),'587,35 €');
await P.locator('[data-a=undo]').click();t('undo',await mar(),'552,35 €');
// edit for one month only
await P.locator('.bar[data-v=sort]').click();await P.locator('.amtl input').fill('100');await P.locator('[data-a=only][data-v="1"]').click();await P.locator('.tray .pri').click();t('this month',await mar(),'512,35 €');await ev(()=>phone.act('go',1));t('not the next',await mar(),'582,35 €');
// weekly
await load('today');await P.locator('.bar[data-v=courses]').click();await P.locator('.amtl input').fill('42');t('weekly words',(await tx(P.locator('.lv2 p').first())),'par semaine, soit 186 € en décembre');await P.locator('.tray [data-a=back]').click();t('cancel keeps the page',[await P.locator('.amtl input').inputValue(),await P.locator('.tray').isVisible()],['35',false]);
// carried money stays with its month
await load('today');await P.locator('.bar[data-v=cad]').click();await P.locator('[data-a=plus]').click();await P.locator('.tray .pri').click();t('carry',[await mar(),await tx(P.locator('.bar[data-v=cad] .end'))],['547,35 €','155 €']);
// savings goal, the same numbers as on Comptes
await load('today');await P.locator('.bar[data-v=voy]').click();t('goal',await tx(P.locator('.lv2 .row span')),'2 820 € en juin, sur 3 000 €');await P.locator('[data-a=set]').click();t('aim',[await P.locator('.amtl input').inputValue(),await tx(P.locator('.lv2 .row span'))],['230','Objectif atteint en juin']);
// several payments
await load('today');await P.locator('.newl').click();await P.locator('.pop [data-v=split]').click();await P.locator('.amtl input').fill('899,99');await P.locator('[data-k=n]').fill('Ordinateur');await P.locator('[data-k=times]').selectOption('4');t('split words',await tx(P.locator('.lv2 p')),'au total, soit 4 fois 225 € (la dernière, 224,99 €), jusqu’en mars');await P.locator('.tray .pri').click();t('split margin',[await mar(),await tx(P.locator('.bar',{hasText:'Ordinateur'}).locator('small'))],['327,35 €','1 sur 4']);
for(let i=0;i<3;i++)await ev(()=>phone.act('go',phone.s.month+1));t('last payment',[await tx(P.locator('.bar',{hasText:'Ordinateur'}).locator('.end'))],['224,99 €']);await ev(()=>phone.act('go',4));t('then it ends',await P.locator('.bar',{hasText:'Ordinateur'}).count(),0);
// provision: never short
await load('today');await ev(()=>phone.act('new','prov'));await P.locator('.amtl input').fill('350');await P.locator('[data-k=m0]').selectOption('7');await P.locator('[data-k=n]').fill('Chaudière');t('provision',await tx(P.locator('.lv2 p')),'à payer en juillet. Mets de côté 43,75 € par mois et elle sera prête.');await P.locator('.tray .pri').click();t('provision margin',await mar(),'508,60 €');await ev(()=>phone.act('go',7));t('bill paid by its pot',[await P.locator('.bar.paid').count(),await mar()],[2,'538,60 €']);
// plan over income
await load('over');t('short',[await tx(P.locator('.lab')),await mar()],['Il manque','87,65 €']);await P.locator('.slip .btn').click();await P.locator('dialog [data-v=voy]').click();t('covered',[await tx(P.locator('.lab')),await mar(),await P.locator('.slip').count(),await tx(P.locator('.bar[data-v=voy] .end'))],['Marge prévue','0,00 €',0,'112,35 €']);
// new income from an empty plan
await load('first');await P.locator('[data-a=new][data-v=in]').click();t('cannot save nothing',await P.locator('.tray .pri').isDisabled(),true);await P.locator('.amtl input').fill('2400');await P.locator('[data-k=n]').fill('Salaire');await P.locator('[data-k=n]').press('Enter');t('first income',[await mar(),await P.locator('.bar',{hasText:'Salaire'}).count()],['2 400,00 €',1]);
// archive, busy plan, subscriptions
await load('today');await P.locator('.bar[data-v=net]').click();await P.locator('[data-v=line]').click();await P.locator('.pop [data-a=arch]').first().click();t('archive',await mar(),'565,84 €');
await load('busy');const n=await P.locator('[data-b=fix] .bar').count();await P.locator('[data-v=Logement]').click();t('fold',[n,await P.locator('[data-b=fix] .bar').count()],[4,9]);
await load('today');await P.locator('.ends [data-a=subs]').click();t('subs',[await tx(P.locator('.dbig')),await tx(P.locator('.cap').first())],['31,98 €','par mois en moyenne, 383,75 € par an']);await P.locator('.chg [data-v=net]').click();await P.locator('[data-a=back]').first().click();t('back to subs',await tx(P.locator('.dtop h4')),'Abonnements');
// month chart and month list
await load('today');await P.locator('.months button').nth(6).click();t('chart opens a month',await mar(),'587,35 €');await P.locator('.mh').click();t('month list',await P.locator('.ml li').count(),14);await p.keyboard.press('Escape');t('escape',await P.locator('dialog').count(),0);
// computer: the plan follows while you type, and cancel brings it back
await load('today');await D.locator('.bar[data-v=loyer]').click();await D.locator('.amtl input').fill('900');t('live',[await dm(),await ev(()=>document.activeElement.matches('#desk .amtl input'))],['432,35 €',true]);await D.locator('.tray [data-a=back]').click();t('cancel',await dm(),'552,35 €');await D.locator('.dt [aria-label=Fermer]').click();t('closes',await tx(D.locator('.dt h4')),'Mois après mois');
// keyboard, names, targets
await load('today');await P.locator('.sg.sday').focus();t('segment name',N(await P.locator('.sg.sday').getAttribute('aria-label')),'Dépenses au fil du mois, 510 €, 20 % de tes revenus');
t('unnamed controls',await ev(()=>[...document.querySelectorAll('.app button')].filter(b=>!(b.getAttribute('aria-label')||[...b.childNodes].some(n=>n.nodeType==3?n.textContent.trim():!n.matches?.('[aria-hidden]')&&n.textContent.trim()))).length),0);
t('icons loaded',await ev(()=>{const s=document.createElement('span');s.className='i';document.body.append(s);s.style.width='auto';const bad=[...new Set([...document.querySelectorAll('.app .i')].map(x=>x.textContent))].filter(n=>{s.textContent=n;return s.getBoundingClientRect().width>26});s.remove();return bad}),[]);
t('errors',errs,[]);t('length',await ev(()=>phone.sc.scrollHeight),1994);
console.log(ok,'ok',ko,'ko');await b.close();
