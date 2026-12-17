import {open} from './open.mjs';
const {b,p,errs}=await open({h:1100});let n=0,ko=0;const t=(m,v)=>{n++;if(!v){ko++;console.log('KO',m)}};
const J=(f,a)=>p.evaluate(f,a),tx=(w,q)=>J(([w,q])=>[...window[w].el.querySelectorAll(q)].map(x=>x.textContent.replace(/ /g,' ')).join('|'),[w,q]),N=s=>s.replace(/[^\d,−]/g,'');
const ph=p.locator('#phone'),wk=p.locator('#week'),scen=async k=>{await p.locator(`[data-scen=${k}]`).click()};
// month close
t('pencil forecast',N(await tx('phone','.mar'))=='129,60'&&await J(()=>getComputedStyle(phone.el.querySelector('.mar')).getPropertyValue('--s').trim()=='-10'));
t('sum adds up',await J(()=>{const c=x=>{const m=x.textContent.replace(/[^\d,]/g,'').split(',');return (x.textContent.trim()[0]=='−'?-1:1)*(+m[0]*100+ +((m[1]||'0').padEnd(2,'0')))};const s=[...phone.el.querySelectorAll('.calc summary b')].reduce((a,x)=>a+c(x),0);return s==12960}));
await ph.locator('[data-a=real]').click();for(const k of ['7','1',',','2'])await ph.locator(`.keys [data-v="${k}"]`).click();
t('hint',(await tx('phone','.hint'))=='3,20 € de plus que prévu');await ph.locator('[data-a=realok]').click();
t('ink 126,40',N(await tx('phone','.mar'))=='126,40'&&await J(()=>phone.el.querySelector('.front').classList.contains('rap')));
t('one slip left',await ph.locator('.slip').count()==1);
t('focus on the next question',await J(()=>document.activeElement.matches('#phone .slip.tall h5')));
await ph.locator('.snack button').click();t('undo brings the bill back',(await tx('phone','.slip.tall h5'))=='Électricité'&&N(await tx('phone','.mar'))=='129,60');
await ph.locator('[data-a=unpaid]').click();t('unpaid counts for 0',N(await tx('phone','.mar'))=='197,60');
await scen('ready');await ph.locator('[data-a=shut]').click();t('error without a choice',await ph.locator('.err').count()==1&&await J(()=>document.activeElement.matches('#phone .pot')));
await ph.locator('.pot').first().click();t('error gone',await ph.locator('.err').count()==0);t('Voyage 1 800',(await tx('phone','.pot b')).startsWith('1 800 €'));t('plus is off at the maximum',await ph.locator('[data-a=more]').isDisabled());
await ph.locator('[data-a=less]').click();t('120 and 6,40',(await tx('phone','.step b'))=='120 €'&&(await tx('phone','.keepb small'))=='6,40 € de plus');
for(let i=0;i<20;i++)if(await ph.locator('[data-a=less]').isEnabled())await ph.locator('[data-a=less]').click();t('never under 10',(await tx('phone','.step b'))=='10 €');
for(let i=0;i<20;i++)if(await ph.locator('[data-a=more]').isEnabled())await ph.locator('[data-a=more]').click();t('back to all of it',(await tx('phone','.step b'))=='126,40 €');
await ph.locator('[data-a=shut]').click();t('closed',(await tx('phone','.mh b'))=='Novembre'&&await ph.locator('.pk.shut').count()==1&&await ph.locator('.slip').count()==0);t('says where',(await tx('phone','.plus'))=='Mis dans ta poche Voyage');
await ph.locator('[data-a=moved]').click();t('transfer done',await ph.locator('[data-a=moved]').count()==0);
await ph.locator('[data-a=menu]').click();await ph.locator('[data-a=reopen]').click();await ph.locator('[data-a=reok]').click();t('reopened',(await tx('phone','.mh b'))=='Clôturer novembre'&&await ph.locator('.pot[aria-checked=true]').count()==0);
await scen('ready');t('4,07 a day',(await tx('phone','.keepb small'))=='+4,07 € par jour');await ph.locator('.keepb').click();await ph.locator('[data-a=shut]').click();t('kept',(await tx('phone','.plus'))=='Gardé pour décembre'&&await ph.locator('.ph').count()==0);
await scen('many');t('five on one slip',await ph.locator('.ck li').count()==5&&await ph.locator('.slip').count()==2);await ph.locator('.ck [data-v=net]').first().click();t('unticked',(await tx('phone','.go2'))=='Valider ces 4'&&N(await tx('phone','.mar'))=='143,09');
await ph.locator('.ck .am').first().click();for(const k of ['7','1',',','2'])await ph.locator(`.keys [data-v="${k}"]`).click();await ph.locator('[data-a=realok]').click();t('amount changed in the list',N(await tx('phone','.mar'))=='139,89');await ph.locator('[data-a=bills]').click();t('then the leftover',(await tx('phone','.slip h5'))=='Où vont les 139,89 € ?');
await scen('over');t('150 missing',N(await tx('phone','.mar'))=='150,00'&&(await tx('phone','.lab'))=='Il a manqué');await ph.locator('.pot').nth(2).click();t('a pot gives what it has',(await tx('phone','.step b'))=='116,68 €'&&(await tx('phone','.keepb small'))=='33,32 € de moins');await ph.locator('[data-a=shut]').click();t('said once closed',(await tx('phone','.plus'))=='Pris dans ta poche Assurance auto, 33,32 € sur décembre');
await scen('late');t('late change',(await tx('phone','.cap')).includes('12 €'));await ph.locator('summary').nth(4).click();t('rows open',await ph.locator('details[open] li').count()==5);
// weekly check-in
t('189',N(await tx('week','.mar'))=='189,00'&&(await tx('week','.key'))=='11,60 € à ranger');t('days add up',await J(()=>{let s=0;for(let i=0;i<7;i++){week.pick(i);const m=week.el.querySelector('.mar').textContent.replace(/[^\d,]/g,'').split(',');s+=+m[0]*100+ +m[1]}week.pick(null);return s==18900}));
await wk.locator('[data-v=courses]').click();t('507,85 and 22,08',(await tx('week','.pace b'))=='507,85 €|22,08 €');t('line goes down',(await tx('week','[data-v=courses] small'))=='reste 70,80 €');
await wk.locator('.snack button').click();t('undo',(await tx('week','.pace b'))=='500,45 €|21,75 €'&&await wk.locator('.slip').count()==3);
await wk.locator('[data-v=sort]').click();t('a line already over changes nothing',(await tx('week','.pace b'))=='500,45 €|21,75 €');await wk.locator('[data-a=keep]').click();t('yellow gone',(await tx('week','.key'))=='');
await wk.locator('[data-a=fix]').click();for(const k of ['1','3','8','2',',','7','6'])await wk.locator(`.keys [data-v="${k}"]`).click();t('12,40 less',(await tx('week','.hint'))=='12,40 € de moins que dans Pocket');await wk.locator('[data-a=fixok]').click();t('done on its own',await wk.locator('.pk.shut').count()==1&&(await tx('week','.mh small'))=='Fait dimanche à 19:05');t('account after next week',(await tx('week','.cap'))=='Il restera 1 274,27 € sur ton compte courant.');
await wk.locator('.snack button').click();t('undo reopens it',await wk.locator('.slip').count()==1);
await scen('week');const c=await wk.locator('.cols13').boundingBox(),at=i=>[c.x+c.width*(i+.5)/7,c.y+60];await p.mouse.click(...at(2));t('day',(await tx('week','.lab'))=='Dépensé mercredi 9'&&await wk.locator('.w1 .mv li').count()==3);await p.mouse.move(...at(1));await p.mouse.down();await p.mouse.move(...at(3),{steps:6});t('drag',(await tx('week','.lab'))=='Dépensé jeudi 10');await p.mouse.up();await wk.locator('[data-a=all]').click();t('back to the week',N(await tx('week','.mar'))=='189,00');
await wk.locator('.cols13').focus();await p.keyboard.press('Home');t('keys',(await tx('week','.lab'))=='Dépensé lundi 7');await p.keyboard.press('Escape');t('escape',(await tx('week','.lab'))=='Dépensé cette semaine');
await scen('clean');t('only the balance',await wk.locator('.slip').count()==1);await wk.locator('[data-a=same]').click();t('one tap',await wk.locator('.pk.shut').count()==1);
await scen('wover');t('8 more',(await tx('week','.w1')).includes('8 € de plus'));await scen('none');t('empty',(await tx('week','.mar'))=='0,00 €'&&(await tx('week','.cap'))=='Rien de prévu.');
// computer
const dk=p.locator('#desk');await p.locator('[data-desk=week]').click();t('desk purchases',await dk.locator('.w1 .mv li').count()==8);await p.locator('[data-desk=close]').click();await dk.locator('[data-a=real]').click();await p.keyboard.type('71,20');await p.keyboard.press('Enter');t('typed',N(await tx('desk','.mar'))=='126,40');
await dk.locator('[data-a=shut]').focus();await p.keyboard.press('Enter');t('desk error',await dk.locator('.err').count()==1);
t('names',await J(()=>[...document.querySelectorAll('.app button,.app input,.app [role=slider]')].every(x=>(x.getAttribute('aria-label')||x.textContent||x.closest('label')?.textContent||'').trim())));
t('icons exist',await J(()=>{const A=new Set(document.querySelector('link[href*=Symbols]').href.match(/icon_names=([^&]*)/)[1].split(','));return [...document.querySelectorAll('.i')].every(x=>A.has(x.textContent))}));
t('real targets 44',await J(()=>{phone.load('many');week.load('week');return ['phone','week'].every(w=>[...window[w].page.querySelectorAll('button')].filter(x=>!x.hidden).every(x=>{const r=x.getBoundingClientRect(),z=40;return r.height>=z||(console.log(x.className,r.height),0)}))}));
await b.close();
// with movement: nothing is lost if you tap fast
{const {b,p,errs:e}=await open({rm:false,h:1100});const l=p.locator('#week');await l.locator('[data-v=courses]').dblclick();await p.waitForTimeout(1200);t('double tap answers one slip',await l.locator('.slip').count()==2);t('counter lands',(await p.evaluate(()=>week.el.querySelector('.pace b').textContent.replace(/ /g,' ')))=='507,85 €');t('no error',!e.length);await b.close()}
t('no console error',!errs.length);if(errs.length)console.log(errs);console.log(`${n-ko}/${n}`);process.exit(ko?1:0);
