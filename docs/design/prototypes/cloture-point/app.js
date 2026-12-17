{
const NB='\u00a0',$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const grp=n=>String(n).replace(/\B(?=(\d{3})+$)/g,NB);
// money is integer cents
const eur=(c,full)=>{const a=Math.abs(c),e=Math.floor(a/100),r=a%100;return (c<0?'−':'')+grp(e)+(r||full?','+String(r).padStart(2,'0'):'')+NB+'€'};
const cents=t=>{const [e,c='']=String(t||'0').replace(/[^\d,]/g,'').split(',');return (+e||0)*100+ +(c.padEnd(2,'0').slice(0,2)||0)};
const sum=a=>a.reduce((x,y)=>x+y,0),cap=t=>t[0].toUpperCase()+t.slice(1);
const ic=n=>`<span class="i" aria-hidden="true">${n}</span>`;
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE='cubic-bezier(.2,0,0,1)',OUT='cubic-bezier(.3,0,.8,.15)';
const MON=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const INI='JFMAMJJASOND',SHORT=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
const de=n=>(/^[ao]/.test(n)?'d’':'de ')+n,list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' et '+a.at(-1),avg=(a,n)=>Math.round(sum(a)/Math.max(1,n)/100)*100;
const sgn=c=>(c<0?'− ':'+ ')+eur(Math.abs(c)),DAY=['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'];
const DIM=23,DEC=31; // days left on 13 December, and days in December's budget month

/* ---------- the month's close: November, opened on 5 December ---------- */
const L=(id,n,k,i,col,p,r,x={})=>({id,n,k,i,col,p,r:r??p,...x});
const month=()=>({kind:'close',inc:[['Salaire',240000],['Titres-restaurant',18000]],ask:['elec'],skip:[],carry:3000,to:null,put:0,done:false,moved:false,late:0,
 lines:[L('loyer','Loyer','fix','home','ardoise',78000),L('elec','Électricité','fix','home','ardoise',6800,6800,{d:'le 10 novembre'}),L('auto','Prêt auto','fix','directions_car','ardoise',21600),L('etu','Prêt étudiant','fix','school','ardoise',9500,9500,{d:'le 15 novembre'}),L('tel','Téléphone','fix','subscriptions','lilas',1599,1599,{d:'le 12 novembre'}),L('net','Netflix','fix','subscriptions','lilas',1349,1349,{d:'le 15 novembre'}),
 L('courses','Courses','day','shopping_cart','menthe',15000,14130),L('cad','Cadeaux','day','redeem','pivoine',12000,9000),L('carb','Carburant','day','directions_car','bleuet',8000,7200),L('sort','Sorties','day','wine_bar','abricot',6000,4850),L('ani','Animaux','day','pets','cacao',4000,3890),L('coif','Coiffeur','day','content_cut','lagon',2500,0),
 L('voy','Voyage','sav','flight','mimosa',20000),L('epg','Épargne générale','sav','savings','mimosa',10000),L('prov','Assurance auto','sav','directions_car','mimosa',2917,2917,{d:'le 28 novembre'})],
 off:[['Lunettes',26400],['Plombier',12765],['Réparation du vélo',8990],['Pressing',1850],['Parking',1200]],
 pots:[{id:'v',n:'Voyage',i:'flight',b:167360,goal:300000},{id:'e',n:'Épargne générale',i:'savings',b:408000},{id:'a',n:'Assurance auto',i:'directions_car',b:11668,goal:35000}]});
const P=l=>l.no?0:l.p,R=l=>l.no?0:l.r,tot=(s,k,f=R)=>sum(s.lines.filter(l=>l.k==k).map(f)),inn=s=>sum(s.inc.map(x=>x[1])),off=s=>sum(s.off.map(x=>x[1]));
const left=s=>inn(s)-tot(s,'fix')-tot(s,'day')-tot(s,'sav')-off(s)-s.carry,marge=s=>inn(s)-tot(s,'fix',P)-tot(s,'day',P)-tot(s,'sav',P);
const line=(s,id)=>s.lines.find(l=>l.id==id);

/* ---------- the weekly check-in: 7 to 13 December, opened on Sunday evening ---------- */
const B=(id,n,c,d,l,x={})=>({id,n,c,d,l,...x});
const weekly=()=>({kind:'week',done:false,reste:50045,bal:139516,ok:0,
 buys:[B('resto','Resto',4200,1,'sort'),B('c1','Courses',2200,1,'courses'),B('cine','Ciné',3800,2,'sort'),B('carb','Carburant',5000,2,'carb'),B('pharma','Pharmacie',740,2,null,{ask:1}),B('croq','Croquettes',1290,3,'ani'),B('c2','Courses',1250,4,'courses'),B('boul','Boulangerie',420,5,null,{ask:1,how:'en espèces'})],
 lines:[['courses','Courses','shopping_cart','menthe',7820],['sort','Sorties','wine_bar','abricot',-2000],['carb','Carburant','directions_car','bleuet',3000],['cad','Cadeaux','redeem','pivoine',10500],['ani','Animaux','pets','cacao',2710],['coif','Coiffeur','content_cut','lagon',2500]],
 wk:3500,bank:['bal'],next:[['Netflix',1349,'subscriptions','lilas'],['Prêt étudiant',9500,'school','ardoise']]});
const spentOn=(s,d)=>sum(s.buys.filter(b=>d==null||b.d==d).map(b=>b.c)),toSort=s=>s.buys.filter(b=>b.ask);

const SCEN={close:month,
 many(){const s=month();s.ask=['elec','tel','net','etu','prov'];return s},
 ready(){const s=month();s.ask=[];line(s,'elec').r=7120;return s},
 over(){const s=SCEN.ready();s.off.unshift(['Vétérinaire',27640]);return s},
 late(){const s=SCEN.ready();Object.assign(s,{done:true,to:'v',put:12640,moved:true,late:1200});return s},
 week:weekly,
 clean(){const s=weekly();s.buys=s.buys.filter(b=>!b.ask);s.reste+=1160;return s},
 wover(){const s=weekly();s.buys.find(b=>b.id=='c2').c=2100;s.lines[0][4]-=850;s.bal-=850;return s},
 none(){const s=weekly();s.buys=[];s.reste=50045;s.next=[];return s},
 done(){const s=weekly();s.buys.forEach(b=>{b.ask=0});s.bank=[];s.ok=1;s.done=true;return s}};

class App{
 constructor(el,wide,k){this.el=el;this.wide=wide;this.w={};this.n={};this.i=null;this.cal=new Set();
  el.classList.toggle('wide',wide);el.classList.add('in-detail');
  const nav=[['home','Accueil'],['receipt_long','Activité'],['edit_note','Plan'],['calendar_view_month','À venir'],['account_balance_wallet','Comptes'],['bar_chart','Rapports'],['autorenew','Abonnements']];
  el.innerHTML=(wide?`<nav class="side" aria-label="Navigation de Pocket"><div class="logo"><i></i>pocket<button class="ib" data-a="nav" aria-label="Masquer la barre latérale">${ic('left_panel_close')}</button></div><div class="addw"><button class="add" data-a="nav">${ic('add')}Ajouter</button></div>${nav.map(x=>`<button data-a="nav" ${x[1]=='Accueil'?'class="on" aria-current="true"':''}>${ic(x[0])}${x[1]}</button>`).join('')}<div class="sp"></div><button data-a="nav">${ic('android')}App Android</button><button data-a="nav">${ic('settings')}Réglages</button></nav>`:'')+`<div class="scroll-y"><div class="page"></div></div><div class="live" aria-live="polite"></div>`;
  this.page=$('.page',el);this.live=$('.live',el);this.sc=$('.scroll-y',el);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(this.pop&&!e.target.closest('.pop')&&b?.dataset.a!='menu')this.unpop();if(b&&!b.disabled&&!this.busy)this.act(b.dataset.a,b.dataset.v,b)});
  el.addEventListener('toggle',e=>{const k=e.target.dataset?.c;if(k)e.target.open?this.cal.add(k):this.cal.delete(k)},true);
  el.addEventListener('input',e=>{if(e.target.matches('.amtin input')){this.sh.amt=e.target.value;this.out()}});
  el.addEventListener('keydown',e=>{if(e.key=='Enter'&&e.target.matches('.amtin input'))$('dialog .pri',el)?.click();if(e.key!='Escape')return;if(this.sh){e.preventDefault();this.close()}else if(this.pop){const r=$('[data-a=menu]',el);this.unpop();r.focus()}else if(this.i!=null)this.pick(null)});
  if(!wide)this.sc.addEventListener('scroll',()=>$('.top',el)?.classList.toggle('cp',this.sc.scrollTop>4),{passive:true});
  this.load(k)}
 load(k){this.busy=0;this.close();this.unpop();this.s=SCEN[k]();this.i=null;this.w={};this.n={};this.cal=new Set(this.wide?['day']:[]);this.err=0;this.live.innerHTML='';this.sc.scrollTop=0;this.render()}
 snack(t,undo){clearTimeout(this.tm);this.live.innerHTML=`<div class="snack"><span>${esc(t)}</span>${undo?'<button data-a="undo">Annuler</button>':''}</div>`;if(!calm())$('.snack',this.live).animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:220,easing:EASE});this.tm=setTimeout(()=>this.live.innerHTML='',7000)}
 figure(a){return grp(Math.floor(a/100))+`<small>,${String(a%100).padStart(2,'0')}${NB}€</small>`}

 /* what is left to do, in order: the last one stands in front */
 todo(){const s=this.s;if(s.done)return [];if(s.kind=='week')return [...toSort(s).map(b=>b.id),...s.bank];return [...(s.ask.length>1?['bills']:s.ask),'left']}
 name(k){const s=this.s;if(k=='bal')return 'Compte courant';if(k=='left')return left(s)<0?'Ce qui manque':left(s)?'Le reste du mois':'Clôturer';if(k=='bills')return `${s.ask.length} à confirmer`;return s.kind=='week'?s.buys.find(b=>b.id==k).n:line(s,k).n}
 slips(){const T=this.todo();if(!T.length)return '';const f=T[0];return `<div class="slips">${T.slice(1,4).reverse().map(k=>`<div class="slip back"><b>${esc(this.name(k))}</b></div>`).join('')}<div class="slip tall" data-s="${f}" role="group" aria-labelledby="t${this.wide?'w':''}${this.s.kind}">${this.body(f)}</div></div>`}
 body(k){const s=this.s,T=(t,r='')=>`<div class="st1"><h5 id="t${this.wide?'w':''}${s.kind}" tabindex="-1">${t}</h5>${r}</div>`;
  if(k=='bal')return `${T('Ta banque affiche ce solde ?')}<p class="sub">Compte courant, dans Pocket</p><p class="dbig">${this.figure(s.bal)}</p><div class="go2"><button class="btn pri" data-a="same">Oui</button><button class="btn ton" data-a="fix" aria-haspopup="dialog">Non, corriger</button></div><button class="btn txt later" data-a="later">Plus tard</button>`;
  if(s.kind=='week'){const b=s.buys.find(x=>x.id==k);return `${T(esc(b.n),`<b class="n">${eur(b.c)}</b>`)}<p class="sub">${cap(DAY[b.d])} ${7+b.d}${b.how?', '+b.how:''}, pas dans ton plan</p><div class="chips" role="group" aria-label="Ranger dans">${s.lines.map(l=>`<button data-a="file" data-v="${l[0]}" style="--c:var(--${l[3]})">${ic(l[2])}<span>${l[1]}<small>${l[4]>0?`<span>reste </span>${eur(l[4])}`:'dépassé'}</small></span></button>`).join('')}</div><button class="btn txt later" data-a="keep">Laisser hors plan</button>`}
  if(k=='bills'){const n=s.ask.length-s.skip.length;return `${T('Tu as bien payé ça ?')}<p class="sub">Décoche ce qui n’est pas passé</p><ul class="mv ck">${s.ask.map(id=>{const l=line(s,id),on=!s.skip.includes(id);return `<li class="${on?'':'offd'}"><button data-a="tick" data-v="${id}" role="checkbox" aria-checked="${on}">${ic(on?'check_circle':'radio_button_unchecked')}<span>${l.n}</span></button><button class="am" data-a="real" data-v="${id}" aria-haspopup="dialog" aria-label="${l.n}, ${eur(l.r)}, changer le montant"><b class="n ${l.r==l.p?'p':''}">${eur(l.r)}</b></button></li>`}).join('')}</ul><div class="go2"><button class="btn pri" data-a="bills">${n?n==s.ask.length?`Valider les ${n}`:`Valider ${n==1?'celui-là':`ces ${n}`}`:'Rien n’est passé'}</button></div>`}
  if(k=='left')return this.share(T);
  const l=line(s,k);return `${T(l.n)}<p class="sub">Prévue ${l.d}, à confirmer</p><p class="dbig p">${this.figure(l.p)}</p><div class="go2"><button class="btn pri" data-a="paid" data-v="${k}">Valider ${eur(l.p)}</button><button class="btn ton" data-a="real" data-v="${k}" aria-haspopup="dialog">Autre montant</button></div><button class="btn txt later" data-a="unpaid" data-v="${k}">Pas payée en novembre</button>`}
 // where the leftover goes: the pots fill up (or go down) before you decide
 share(T){const s=this.s,v=left(s),a=Math.abs(v),neg=v<0;if(!v)return `${T('Il ne reste rien à répartir')}<div class="go2"><button class="btn pri" data-a="shut">Clôturer novembre</button></div>`;
  const pot=p=>{const on=s.to==p.id,q=on?s.put*(neg?-1:1):0,g=p.goal||Math.max(p.b,p.b+q),f=x=>Math.min(1,Math.max(0,x/g))*100;return `<button class="pot" data-a="to" data-v="${p.id}" role="radio" aria-checked="${on}" aria-label="${p.n}, ${eur(p.b+q,1)}"><span class="pb">${`<i class="fu" data-h="u${p.id}" style="height:${f(Math.max(p.b,p.b+q))}%"></i>`}<i class="fl" data-h="f${p.id}" style="height:${f(Math.min(p.b,p.b+q))}%"></i>${ic(p.i)}</span><span>${p.n}</span><b class="n" data-n="b${p.id}" data-c="${p.b+q}">${eur(p.b+q)}</b><em>${p.goal?`sur ${eur(p.goal)}`:''}</em></button>`};
  const rest=a-s.put,max=this.max(s.to);
  return `${T(neg?`Où prendre les ${eur(a)} ?`:`Où vont les ${eur(a)} ?`)}<div role="radiogroup" aria-label="${neg?'Où prendre ce qui manque':'Où va le reste'}"><div class="pots">${s.pots.map(pot).join('')}</div><button class="keepb" data-a="to" data-v="dec" role="radio" aria-checked="${s.to=='dec'}"><span>En décembre</span><small>${s.to&&s.to!='dec'&&rest?`${eur(rest)} ${neg?'de moins':'de plus'}`:`${neg?'−':'+'}${eur(Math.floor(a/DEC))} par jour`}</small></button></div>${s.to&&s.to!='dec'?`<div class="step"><span>${s.pots.find(p=>p.id==s.to).n}</span><button data-a="less" aria-label="Moins" ${s.put<=1000?'disabled':''}>${ic('remove')}</button><b class="n">${eur(s.put)}</b><button data-a="more" aria-label="Plus" ${s.put>=max?'disabled':''}>${ic('add')}</button></div>`:''}${this.err?'<p class="err" role="alert">Choisis d’abord une poche ou décembre</p>':''}<div class="go2"><button class="btn pri" data-a="shut">Clôturer novembre</button></div>`}
 max(id){const s=this.s,v=left(s),p=s.pots.find(x=>x.id==id);return v<0&&p?Math.min(-v,p.b):Math.abs(v)}

 /* the pocket: the one figure, and where it comes from */
 pocket(){const s=this.s;return `<div class="pk ${s.done?'shut':''} ${this.todo().length?'':'alone'}">${this.slips()}<div class="front pl ${s.kind=='week'||!s.ask.length?'rap':''}">${s.kind=='week'?this.wkp():this.mop()}</div></div>`}
 mop(){const s=this.s,v=left(s),a=Math.abs(v),M=marge(s),out=[['fix',tot(s,'fix')],['day',tot(s,'day')+s.carry],['off',off(s)],['sav',tot(s,'sav')]],all=Math.max(inn(s),sum(out.map(x=>x[1]))),pc=x=>x/all*100,NM={fix:'À date fixe',day:'Au fil<br>du mois',sav:'Épargne',off:'Hors<br>plan'},p=s.pots.find(x=>x.id==s.to),rest=a-s.put;
  const where=!s.done?`sur ${eur(M)} de marge prévue`:!v?'Tout a servi':p?`${v<0?'Pris dans':'Mis dans'} ta poche ${p.n}${rest?`, ${eur(rest)} ${v<0?'sur':'pour'} décembre`:''}`:v<0?'À rattraper en décembre':'Gardé pour décembre';
  return `<p class="lab">${v<0?'Il a manqué':s.ask.length?'Il devrait rester':'Reste de novembre'}</p><p class="mar" data-f="${a}">${this.figure(a)}</p><p class="plus">${where}</p><div class="split ${v<0?'ov':''}" ${v<0?`style="--in:${pc(inn(s))}%"`:''} role="img" aria-label="${out.map(([k,x])=>`${NM[k].replace('<br>',' ')} ${eur(x)}`).join(', ')}, sur ${eur(inn(s))} de revenus">${out.map(([k,x])=>`<span class="sg s${k}" data-w="${k}" style="width:${pc(x)}%"><i></i><span>${NM[k]}</span></span>`).join('')}${v>0?`<span class="sg left" data-w="left" style="width:${pc(v)}%"><i></i></span>`:''}${v<0?'<span class="lim"><b>tes revenus</b></span>':''}</div>`}
 wkp(){const s=this.s,N=[0,1,2,3,4,5,6],mx=Math.max(1,...N.map(d=>spentOn(s,d)));
  return `<p class="lab"></p><button class="ib clr" data-a="all" aria-label="Revenir à la semaine">${ic('close')}</button><p class="mar"></p><div class="cols13 mo wk" role="slider" tabindex="0" aria-label="Jour" aria-valuemin="0" aria-valuemax="7">${N.map(d=>{const y=sum(s.buys.filter(b=>b.d==d&&b.ask).map(b=>b.c)),v=spentOn(s,d)-y,h=x=>`max(${x/mx*100}%,${x?4:0}px)`;return `<span><em>${y?`<i class="mg" style="height:${h(y)}"></i>`:''}${v?`<i style="height:${h(v)}"></i>`:y?'':'<i class="nul"></i>'}</em><small>${DAY[d].slice(0,3)}.</small></span>`}).join('')}</div><p class="key"></p><div class="pace"><span><b class="n" data-n="r" data-c="${s.reste}">${eur(s.reste,1)}</b><small>reste à dépenser</small></span><span><b class="n" data-n="j" data-c="${Math.floor(s.reste/DIM)}">${eur(Math.floor(s.reste/DIM),1)}</b><small>par jour</small></span></div>`}
 head(){const s=this.s,p=$('.front',this.page),i=this.i;if(s.kind!='week')return;p.classList.toggle('rd',i!=null);$$('.cols13 span',p).forEach((x,k)=>x.classList.toggle('on',k==i));$('.clr',p).hidden=i==null;const v=spentOn(s,i),y=sum(toSort(s).map(b=>b.c)),r=$('.cols13',p);
  $('.lab',p).textContent=i==null?'Dépensé cette semaine':`Dépensé ${DAY[i]} ${7+i}`;$('.mar',p).innerHTML=this.figure(v);$('.key',p).innerHTML=y?`<i></i>${eur(y)} à ranger`:'';
  r.setAttribute('aria-valuenow',i??7);r.setAttribute('aria-valuetext',`${i==null?'toute la semaine':DAY[i]}, ${eur(v)}`)}
 slide(el){if(!el)return;const n=7,at=e=>{const r=el.getBoundingClientRect();return Math.max(0,Math.min(n-1,Math.floor((e.clientX-r.left)/r.width*n)))};let x=null,on=0,was=null;
  el.addEventListener('pointerdown',e=>{if(e.button)return;x=e.clientX;on=0;was=this.i;try{el.setPointerCapture(e.pointerId)}catch{}});
  el.addEventListener('pointermove',e=>{if(x==null||!(on||Math.abs(e.clientX-x)>6))return;on=1;const i=at(e);if(i!=this.i)this.pick(i)});
  el.addEventListener('pointerup',e=>{if(x==null)return;x=null;const i=at(e);if(!on)this.pick(i==was?null:i)});el.addEventListener('pointercancel',()=>{x=null});
  el.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(!d&&e.key!='Home'&&e.key!='End')return;e.preventDefault();const c=this.i??n,t=d?c+d:e.key=='Home'?0:n;this.pick(t>=n?null:Math.max(0,t))})}
 pick(i){this.i=i;this.head();$('.w1',this.page).innerHTML=this.bought()}

 /* under the pocket: the month as one sum, or the week and the next one */
 sum1(){const s=this.s,v=left(s),K=[['fix','À date fixe'],['day','Au fil du mois'],['sav','Épargne']],small=l=>l.no?'pas ce mois-ci':l.id=='cad'&&s.carry?`${eur(s.carry)} passent en décembre`:'',row=(n,c,x='',p='')=>`<li><span>${esc(n)}${x?`<small>${x}</small>`:''}</span><span class="n">${p?`<small class="p">sur ${eur(p)}</small>`:''}${eur(c)}</span></li>`;
  const D=(k,n,t,b,pen)=>`<details data-c="${k}" ${this.cal.has(k)?'open':''}><summary>${ic('expand_more')}<span>${n}</span><b class="n ${pen?'p':''}">${sgn(t)}</b></summary><ul>${b}</ul></details>`;
  return `<section class="sec"><header class="shd"><h4>Novembre en détail</h4></header><div class="calc">${D('in','Revenus',inn(s),s.inc.map(x=>row(...x)).join(''))}${K.map(([k,n])=>D(k,n,-tot(s,k),s.lines.filter(l=>l.k==k).map(l=>row(l.n,R(l),s.ask.includes(l.id)?'à confirmer':small(l),R(l)!=P(l)?P(l):0)).join(''),s.lines.some(l=>l.k==k&&s.ask.includes(l.id)))).join('')}${D('off','Hors plan',-off(s),s.off.map(x=>row(...x)).join(''))}${s.carry?D('rep','Reporté sur décembre',-s.carry,row('Cadeaux',s.carry)):''}<div class="tot"><span>${v<0?'Il a manqué':'Reste de novembre'}</span><b class="n ${s.ask.length?'p':''}">${eur(Math.abs(v),1)}</b></div></div>${s.late?`<p class="cap">Pharmacie, ${eur(s.late)}, ajoutée le 8 décembre : comptée en décembre.</p>`:''}</section>`}
 sent(){const s=this.s,p=s.pots.find(x=>x.id==s.to);if(!s.done||!p||!s.put)return '';const neg=left(s)<0,b=p.b+s.put*(neg?-1:1),g=p.goal||b;return `<section class="sec"><div class="ph"><span class="pb xl"><i class="fl" style="height:${Math.min(1,b/g)*100}%"></i>${ic(p.i)}</span><div><b>${eur(b)}</b><span>${p.n}${p.goal?`, sur ${eur(p.goal)}`:''}</span></div></div>${s.moved?'':`<div class="loose"><span><b>${eur(s.put)}</b> à virer ${neg?'sur ton compte':'dans la poche'}</span><button class="btn ton" data-a="moved">C’est fait</button></div>`}</section>`}
 bought(){const s=this.s,i=this.i,W=s.buys.filter(b=>b.l=='courses'),w=sum(W.map(b=>b.c)),l=s.wk-w;
  if(i!=null||this.wide){const O=s.buys.filter(b=>i==null||b.d==i);const nm=b=>b.ask?'à ranger':b.l==null?'hors plan':(s.lines.find(x=>x[0]==b.l)||[])[1];
   const list=O.length?`<ul class="mv">${O.map(b=>`<li><span>${b.n}${nm(b)!=b.n?` <small>${nm(b)}</small>`:''}</span>${i==null?`<small class="dy">${DAY[b.d]}</small>`:''}<b class="n">${eur(b.c)}</b></li>`).join('')}</ul>`:'<p class="cap">Rien dépensé.</p>';if(i!=null)return `<section class="sec"><header class="shd"><h4>${cap(DAY[i])} ${7+i} décembre</h4></header>${list}</section>`;return this.wbar(w,l)+(O.length?`<section class="sec"><header class="shd"><h4>Tes achats</h4></header>${list}</section>`:'')}
  return this.wbar(w,l)}
 wbar(w,l){const s=this.s;return `<section class="sec"><header class="shd"><h4>Budget de la semaine</h4></header><ul class="lines"><li class="line" style="--c:var(--menthe)"><div class="bar ${l<=0?'off':''}">${l>0?`<span class="mk ${l>=s.wk?'full':''}" data-w="wk" style="width:${l/s.wk*100}%"></span>`:'<span class="hatch"></span>'}${ic('shopping_cart')}<span class="nm">Courses${w?`<small>${eur(w)} sur ${eur(s.wk)}</small>`:''}</span><span class="end n">${l<0?`${eur(-l)} de plus`:`reste ${eur(l)}`}</span></div></li></ul></section>`}
 nextw(){const s=this.s,t=sum(s.next.map(x=>x[1]));return `<section class="sec"><header class="shd"><h4>La semaine prochaine</h4>${t?`<b class="n p">${eur(t)}</b>`:''}</header>${t?`<ul class="tix"><li class="day">${s.next.map(x=>`<div class="tk"><span class="stub" style="--c:var(--${x[3]})"><b>15</b><small>mar.</small>${ic(x[2])}</span><span class="tkb"><span>${x[0]}</span><b class="n p">${eur(x[1])}</b><em>automatique</em></span></div>`).join('')}</li></ul><p class="cap">Il restera ${eur(s.bal-t)} sur ton compte courant.</p>`:'<p class="cap">Rien de prévu.</p>'}</section>`}

 render(){const s=this.s,w=s.kind=='week',ae=document.activeElement,key=this.el.contains(ae)&&ae.dataset.a?`[data-a="${ae.dataset.a}"]${ae.dataset.v?`[data-v="${ae.dataset.v}"]`:''}`:null,st=this.sc.scrollTop,old=$('.front',this.page)?.getBoundingClientRect().top;
  const H=w?['Point de la semaine',s.done?'Fait dimanche à 19:05':'Du 7 au 13 décembre']:s.done?['Novembre','Clôturé le 5 décembre']:['Clôturer novembre','Du 5 novembre au 4 décembre'];
  const top=`<div class="top rit ${!this.wide&&st>4?'cp':''}">${this.wide?'':`<button class="ib" data-a="leave" aria-label="${s.done?'Retour':'Fermer'}">${ic(s.done?'arrow_back':'close')}</button>`}<div class="mh"><b role="heading" aria-level="4">${H[0]}</b><small>${H[1]}</small></div>${s.done&&!w?`<button class="ib" data-a="menu" aria-label="Plus d’actions" aria-expanded="false">${ic('more_horiz')}</button>`:''}</div>`;
  const below=w?`<div class="w1"></div>${this.nextw()}`:this.sent()+this.sum1();
  this.page.innerHTML=top+(this.wide?`<div class="cols"><div>${this.pocket()}</div><div class="rt">${below}</div></div>`:`${this.pocket()}<div class="und">${below}</div>`);
  if(w){this.head();$('.w1',this.page).innerHTML=this.bought();this.slide($('.cols13',this.page))}
  if(key&&!this.sh)$(key,this.page)?.focus({preventScroll:true});this.anim(old)}
 anim(old){if(!calm()&&old!=null){const f=$('.front',this.page),d=old-f.getBoundingClientRect().top;if(Math.abs(d)>2)for(const x of [f,$('.und',this.page)])x?.animate([{transform:`translateY(${d}px)`},{transform:'none'}],{duration:350,easing:EASE})}
  const w={};for(const [q,p] of [['w','width'],['h','height']])$$(`[data-${q}]`,this.page).forEach(x=>{const k=q+x.dataset[q],v=x.style[p];if(this.w[k]&&this.w[k]!=v&&!calm())x.animate([{[p]:this.w[k]},{[p]:v}],{duration:450,easing:EASE});w[k]=v});this.w=w;
  // figures that changed count up to their new value
  const n={},M=$('.mar[data-f]',this.page),go=(x,k,to,f)=>{const from=this.n[k];n[k]=to;if(from==null||from==to||calm())return;const t0=performance.now();const st=t=>{if(!x.isConnected)return;const q=Math.min(1,Math.max(0,(t-t0)/450)),e=1-(1-q)**3;x.innerHTML=f(Math.round(from+(to-from)*e));if(q<1)requestAnimationFrame(st)};requestAnimationFrame(st)};
  if(M)go(M,'f',+M.dataset.f,x=>this.figure(x));$$('[data-n]',this.page).forEach(x=>go(x,x.dataset.n,+x.dataset.c,v=>eur(v,x.closest('.pace')?1:0)));this.n=n}

 /* a slip drops into the pocket, then the pocket takes its place */
 drop(fn,say){const x=$('.slip.tall',this.page),end=()=>{this.busy=0;this.hist=JSON.stringify(this.s);fn(this.s);const was=this.s.done;if(this.s.kind=='week'&&!was&&!this.todo().length)this.s.done=true;this.render();this.sc.scrollTo({top:0,behavior:calm()?'auto':'smooth'});const shut=this.s.done&&!was;
   ($('.slip.tall h5',this.page)||$('.mh b',this.page)).focus?.({preventScroll:true});if(shut&&!calm())$('.pk',this.page).animate([{transform:'scaleX(0)'},{transform:'none'}],{duration:300,delay:250,easing:EASE,fill:'backwards',pseudoElement:'::before'});
   const nx=$('.slip.tall',this.page);if(nx&&!calm())nx.animate([{transform:'translateY(28px)'},{transform:'none'}],{duration:300,easing:EASE});if(say)this.snack(say,1)};
  if(!x||calm())return end();this.busy=1;x.animate([{transform:'none'},{transform:`translateY(${x.offsetHeight}px)`}],{duration:260,easing:OUT,fill:'forwards'}).onfinish=end}
 act(a,v){const s=this.s,f=this.todo()[0];
  if(a=='file'){const l=s.lines.find(x=>x[0]==v);this.drop(s=>{const b=s.buys.find(x=>x.id==f),q=s.lines.find(x=>x[0]==v),was=Math.min(0,q[4]);b.ask=0;b.l=v;q[4]-=b.c;s.reste+=b.c+Math.min(0,q[4])-was},`${this.name(f)} dans ${l[1]}`)}
  if(a=='keep')this.drop(s=>{s.buys.find(x=>x.id==f).ask=0},`${this.name(f)} reste hors plan`);
  if(a=='same')this.drop(s=>{s.bank=[];s.ok=1},'Solde vérifié');if(a=='later')this.drop(s=>{s.bank=[]});
  if(a=='fix')this.sheet({t:'fix',amt:''});if(a=='fixok'){const c=cents(this.sh.amt),d=c-s.bal;this.close();this.drop(s=>{s.bal=c;s.bank=[];s.ok=1},d?`Solde corrigé de ${eur(Math.abs(d))}`:'Solde vérifié')}
  if(a=='tick'){s.skip=s.skip.includes(v)?s.skip.filter(x=>x!=v):[...s.skip,v];s.ask.forEach(id=>line(s,id).no=s.skip.includes(id));this.render()}
  if(a=='bills')this.drop(s=>{s.ask=[];s.skip=[]});
  if(a=='paid')this.drop(s=>{s.ask=[]},`${line(s,v).n}, ${eur(line(s,v).p)}`);if(a=='unpaid')this.drop(s=>{line(s,v).no=true;s.ask=[]},`${line(s,v).n}, pas en novembre`);
  if(a=='real')this.sheet({t:'real',v,amt:String(line(s,v).r/100).replace('.',',')});
  if(a=='realok'){const c=cents(this.sh.amt),id=this.sh.v;if(!c)return;this.close();if(s.ask.length>1){line(s,id).r=c;line(s,id).no=false;s.skip=s.skip.filter(x=>x!=id);this.render()}else this.drop(s=>{line(s,id).r=c;s.ask=[]},`${line(s,id).n}, ${eur(c)}`)}
  if(a=='to'){s.to=v;s.put=v=='dec'?0:this.max(v);this.err=0;this.render()}
  if(a=='less'||a=='more'){const m=this.max(s.to);s.put=a=='less'?Math.max(1000,Math.ceil(s.put/1000)*1000-1000):Math.min(m,Math.floor(s.put/1000)*1000+1000);this.render();const b=$(`[data-a=${a}]`,this.page);(b.disabled?$(`[data-a=${a=='less'?'more':'less'}]`,this.page):b).focus({preventScroll:true})}
  if(a=='shut'){if(left(s)&&!s.to){this.err=1;this.render();return $('.pot',this.page).focus({preventScroll:true})}this.drop(s=>{s.done=true},s.put?`Novembre clôturé, ${eur(s.put)} à virer`:'Novembre clôturé')}
  if(a=='moved'){s.moved=true;this.render();this.snack(`${eur(s.put)} ${left(s)<0?'sur ton compte courant':'dans ta poche '+s.pots.find(p=>p.id==s.to).n}`)}
  if(a=='undo'){this.s=JSON.parse(this.hist);this.live.innerHTML='';this.n={};this.render();$('.slip.tall h5',this.page)?.focus({preventScroll:true})}
  if(a=='all'){this.pick(null);$('.cols13',this.page).focus({preventScroll:true})}
  if(a=='menu'){if(this.pop)return this.unpop();this.pop=document.createElement('div');this.pop.className='pop';this.pop.innerHTML=`<button data-a="reopen">${ic('lock_open')}Rouvrir novembre</button>`;$('.top',this.page).append(this.pop);$('[data-a=menu]',this.page).setAttribute('aria-expanded','true');$('button',this.pop).focus()}
  if(a=='reopen'){this.unpop();this.sheet({t:'reopen'})}if(a=='reok'){this.close();Object.assign(s,{done:false,to:null,put:0,moved:false});if(s.late){s.off.push(['Pharmacie',s.late]);s.late=0}this.n={};this.render();$('.slip.tall h5',this.page).focus({preventScroll:true})}
  if(a=='key'){const h=this.sh,i=$('.amtin input',this.el);let t=h.fresh&&v!='<'?'':i.value;h.fresh=0;if(v=='<')t=t.slice(0,-1);else if(v==','){if(!t.includes(','))t=(t||'0')+','}else if(!/,\d\d$/.test(t)&&t.replace(/\D/g,'').length<8)t=t=='0'?v:t+v;i.value=h.amt=t;this.out()}
  if(a=='x')this.close();if(a=='nav')this.snack('Pas dans ce prototype');if(a=='leave')this.snack(s.done?'Retour à l’accueil':'Retour à l’accueil, ce qui est fait est gardé')}
 unpop(){this.pop?.remove();this.pop=null;$('[data-a=menu]',this.el)?.setAttribute('aria-expanded','false')}
 sheet(h){const ret=document.activeElement;this.close();this.sh={...h,ret,fresh:h.t=='real'};const d=document.createElement('dialog'),id='h'+(this.wide?'w':'p')+this.s.kind,amt=h.amt!=null,T={fix:'Ta banque affiche',real:`${h.v?line(this.s,h.v).n:''}, payée`,reopen:'Rouvrir novembre ?'}[h.t];d.setAttribute('aria-labelledby',id);d.tabIndex=-1;
  if(h.t=='real')d.dataset.k=1;d.innerHTML=`<div class="dh"><h4 id="${id}">${h.t=='real'?`Montant payé, ${line(this.s,h.v).n}`:T}</h4><button class="ib" data-a="x" aria-label="Fermer">${ic('close')}</button></div>${amt?`<label class="amtin lg"><span class="sr">Montant en euros</span><input inputmode="${this.wide?'decimal':'none'}" autocomplete="off" placeholder="0" size="3" value="${h.amt}"><span>€</span></label>`:''}<div class="outp"></div>${amt?`<div class="keys">${[1,2,3,4,5,6,7,8,9,',',0,'<'].map(k=>`<button data-a="key" data-v="${k}" ${k=='<'?'aria-label="Effacer"':''}>${k=='<'?ic('backspace'):k}</button>`).join('')}</div>`:''}`;
  const sc=document.createElement('div');sc.className='scrim';sc.dataset.a='x';this.el.append(sc,d);$$(':scope>:not(.scrim,dialog,.live)',this.el).forEach(x=>x.inert=true);this.out();d.show();const i=$('input',d);if(i&&this.wide){i.focus({preventScroll:true});i.select()}else d.focus({preventScroll:true});
  if(!calm())d.animate(this.wide?[{opacity:0,scale:.96},{opacity:1,scale:1}]:[{transform:'translateY(60%)'},{transform:'none'}],{duration:280,easing:'cubic-bezier(.2,.9,.3,1)'})}
 out(){const h=this.sh,s=this.s,o=$('.outp',this.el),c=cents(h.amt);
  if(h.t=='fix'){const d=c-s.bal;o.innerHTML=`<p class="hint">${!h.amt?`Dans Pocket : ${eur(s.bal)}`:d?`${eur(Math.abs(d))} de ${d<0?'moins':'plus'} que dans Pocket`:'Le même que dans Pocket'}</p><div class="pair"><button class="btn pri" data-a="fixok" ${h.amt?'':'disabled'}>Corriger le solde</button></div>`}
  if(h.t=='real'){const p=line(s,h.v).p,d=c-p;o.innerHTML=`<p class="hint">${c&&d?`${eur(Math.abs(d))} de ${d>0?'plus':'moins'} que prévu`:''}</p><div class="pair"><button class="btn pri" data-a="realok" ${c?'':'disabled'}>Valider</button></div>`}
  if(h.t=='reopen')o.innerHTML=`<p class="lead2">${s.put&&!s.moved?`Le virement de ${eur(s.put)} est annulé et le reste est recalculé.`:'Le reste est recalculé.'}</p><div class="pair"><button class="btn pri" data-a="reok">Rouvrir</button><button class="btn txt" data-a="x">Annuler</button></div>`}
 close(){if(!this.sh)return;const r=this.sh.ret;this.sh=null;$$('dialog,.scrim',this.el).forEach(x=>x.remove());$$('[inert]',this.el).forEach(x=>x.inert=false);if(r?.isConnected)r.focus({preventScroll:true})}
}
window.phone=new App($('#phone'),false,'close');window.week=new App($('#week'),false,'week');window.desk=new App($('#desk'),true,'close');
const press=(q,b)=>$$(q).forEach(x=>x.setAttribute('aria-pressed',x==b));
$$('[data-scen]').forEach(b=>b.onclick=()=>{(b.closest('[data-for=week]')?week:phone).load(b.dataset.scen);press(`[data-for=${b.closest('[data-for]').dataset.for}] [data-scen]`,b)});
$$('[data-desk]').forEach(b=>b.onclick=()=>{desk.load(b.dataset.desk);press('[data-desk]',b)});
const fit=()=>{const w=$('.deskwrap').clientWidth;desk.zoom=$('#desk').style.zoom=Math.max(.5,Math.min(1,w/1240))};const deskRO=new ResizeObserver(fit);deskRO.observe($('.deskwrap'));fit();
}
