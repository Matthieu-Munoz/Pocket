{
const NB='\u00a0',G={courses:'menthe',carburant:'bleuet',sorties:'abricot',coiffeur:'lagon',cadeaux:'pivoine',animaux:'cacao'};
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const grp=n=>String(n).replace(/\B(?=(\d{3})+$)/g,NB);
// money is integer cents
const eur=(c,full)=>{const a=Math.abs(c),e=Math.floor(a/100),r=a%100;return (c<0?'−':'')+grp(e)+(r||full?','+String(r).padStart(2,'0'):'')+NB+'€'};
const sgn=c=>(c>0?'+':'')+eur(c);
const ic=(n,s='')=>`<span class="i" aria-hidden="true"${s&&` style="${s}"`}>${n}</span>`;
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const DAY=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'],SH=['dim.','lun.','mar.','mer.','jeu.','ven.','sam.'];
const dateOf=i=>new Date(2026,11,5+i),TODAY=5;
const start=()=>({month:0,open:null,
 plan:55235,carry:[['Cadeaux, reporté de novembre',3000],['Novembre, modifié après clôture',-1200]],
 off:[['Quincaillerie',2110],['Cordonnerie',1400],['Pharmacie',740]],delta:0,extra:[],freed:[],jan:58235,feb:59735,
 lines:[
 {id:'courses',n:'Courses',i:'shopping_cart',plan:3500,spent:2200,mp:15500,ms:6430,a:'tr',h:[146,152,158,139,141.3],cap:155},
 {id:'carburant',n:'Carburant',i:'directions_car',plan:8000,spent:5000,a:'cc',h:[75,92,70,68,72],cap:80},
 {id:'sorties',n:'Sorties',i:'wine_bar',plan:6000,spent:8000,a:'cc',h:[66,71,52,55,48.5],cap:60},
 {id:'coiffeur',n:'Coiffeur',i:'content_cut',plan:2500,spent:0,a:'cc',h:[25,0,25,0,0],cap:25},
 {id:'cadeaux',n:'Cadeaux',i:'redeem',plan:15000,spent:4500,a:'cc',h:[40,20,0,65,90],cap:150},
 {id:'animaux',n:'Animaux',i:'pets',plan:4000,spent:1290,a:'cc',h:[38,36,44,39,38.9],cap:40}],
 due:[{id:'elec',n:'Électricité',c:6800,d:5,ask:1,i:'home',g:'ardoise'},{id:'tel',n:'Téléphone',c:1599,d:7,i:'subscriptions',g:'lilas'},{id:'net',n:'Netflix',c:1349,d:10,i:'subscriptions',g:'lilas'},{id:'etu',n:'Prêt étudiant',c:9500,d:10,i:'request_quote',g:'ardoise'},{id:'prov',n:'Provision assurance auto',c:2917,d:23,ask:1,i:'savings',g:'mimosa'}],
 todo:['elec','voyage'],acc:{cc:148235,tr:14350,es:4000},owed:18000,pots:{v:180000,e:408000,a:11668}});
const SCEN={
 today:start,
 clear(){const s=start();settle(s,7120);back(s);s.todo=[];return s},
 three(){const s=start();s.todo=['elec','voyage','point'];return s},
 short(){const s=start();s.off.push(['Réparation voiture',56000]);s.acc.cc-=56000;s.todo=['find','voyage'];settle(s,6800);return s},
 first(){const s=start();s.todo=['tip1','tip2','tip3'];return s},
 next(){const s=start();s.month=1;return s},
 past(){const s=start();s.month=-1;return s}};
function settle(s,c){const d=s.due.find(x=>x.id=='elec');s.delta+=c-d.c;s.acc.cc-=c;s.due=s.due.filter(x=>x!=d);s.todo=s.todo.filter(x=>x!='elec')}
function back(s){s.acc.cc+=s.owed;s.pots.v-=s.owed;s.owed=0;s.todo=s.todo.filter(x=>x!='voyage')}
const mleft=l=>l.mp!=null?l.mp-l.ms:l.plan-l.spent,left=l=>l.mp!=null?Math.min(l.plan-l.spent,mleft(l)):mleft(l);
const sum=a=>a.reduce((x,y)=>x+y,0),over=s=>sum(s.lines.map(l=>Math.max(0,-mleft(l))));
const reste=s=>s.plan+sum(s.carry.map(x=>x[1]))-sum(s.off.map(x=>x[1]))-over(s)-s.delta-sum(s.extra.map(x=>x[1]))+sum(s.freed.map(x=>x[1]));
const fore=(s,a)=>s.acc[a]+(a=='cc'?s.owed-sum(s.due.map(d=>d.c))-sum(s.extra.map(x=>x[1])):0)-sum(s.lines.filter(l=>l.a==a).map(l=>Math.max(0,mleft(l))));

// the same figure, split over the days left: 26 to 4 January, 4 to Sunday
const DAYS=26,WEEK=4,perDay=c=>c>0?Math.floor(c/DAYS):0,perWeek=c=>c>0?Math.floor(c*WEEK/DAYS):0;
const ACC={cc:['Compte courant','account_balance'],tr:['Titres-resto','restaurant'],es:['Espèces','payments']};
// current account, day by day: dated payments drop on their day, line budgets run down evenly
const path=s=>{const rest=sum(s.lines.filter(l=>l.a=='cc').map(l=>Math.max(0,mleft(l))))+sum(s.extra.map(x=>x[1]));let b=s.acc.cc;const p=[b];for(let d=TODAY;d<=30;d++){if(d==TODAY+1)b+=s.owed;b-=sum(s.due.filter(x=>x.d==d).map(x=>x.c));p.push(b-rest*(d-TODAY+1)/DAYS)}return p};

// what can wait in the pocket: title, detail, button, action, long text
const SLIP={
 elec:['Électricité',s=>eur((s.due.find(d=>d.id=='elec')||{c:0}).c)+' aujourd’hui','Valider','real'],
 voyage:['Reprendre 180'+NB+'€',()=>'de la poche Voyage','C’est fait','taken'],
 point:['Point de la semaine',()=>'3 dépenses à ranger','Commencer','point'],
 find:['Le mois est trop juste',()=>'Prends sur une autre ligne','Choisir','find'],
 tip1:['Voici ton reste',()=>'Tout ce qui est prévu en est déjà retiré.','Compris','tip',1],
 tip2:['La couleur, c’est ce qu’il reste',()=>'Touche une ligne pour voir combien.','Compris','tip',1],
 tip3:['Envie d’un achat ?',(s,w)=>w?'Survole Ajouter pour le tester avant.':'Garde + appuyé pour le tester avant.','Compris','tip',1]};
const EASE='cubic-bezier(.2,0,0,1)',OUT='cubic-bezier(.3,0,.8,.15)';

class App{
 constructor(el,wide){this.el=el;this.wide=wide;this.s=start();this.hist=null;this.pgi=0;this.w={};this.fig=null;
  el.classList.toggle('wide',wide);
  const nav=[['home','Accueil'],['receipt_long','Activité'],['edit_note','Plan'],['account_balance_wallet','Comptes']],badge='<span class="bdg" aria-hidden="true">1</span>',tab=(x,k)=>`<button data-a="nav" ${k?wide?'':`aria-label="${x[1]}${x[1]=='Comptes'?', 1 virement à faire':''}" title="${x[1]}"`:'class="on" aria-current="page"'}>${ic(x[0])}${wide||!k?x[1]:''}${x[1]=='Comptes'?badge:''}</button>`;
  const add=`<div class="addw"><button class="alt" data-a="test" tabindex="-1">${ic('shopping_bag')}Tester un achat</button><button class="add" data-a="add" ${wide?'':'aria-label="Ajouter une dépense"'} aria-description="Flèche haut : tester un achat">${ic('add')}${wide?'Ajouter':''}</button></div>`;
  el.innerHTML=(wide?`<nav class="side" aria-label="Navigation de Pocket"><div class="logo"><i></i>pocket<button class="ib" data-a="nav" aria-label="Masquer la barre latérale">${ic('left_panel_close')}</button></div>${add}${[...nav.slice(0,3),['calendar_view_month','À venir'],nav[3],['bar_chart','Rapports'],['autorenew','Abonnements']].map(tab).join('')}<div class="sp"></div><button data-a="nav">${ic('android')}App Android</button><button data-a="nav">${ic('settings')}Réglages</button></nav>`:'')
  +`<div class="scroll-y"><div class="page"></div></div>`+(wide?'':`<div class="fade"></div><div class="veil"></div><div class="dock"><nav class="tabs" aria-label="Navigation de Pocket">${nav.map(tab).join('')}</nav>${add}</div>`)
  +`<div class="live" aria-live="polite"></div>`;
  this.page=$('.page',el);this.live=$('.live',el);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(this.up&&!e.target.closest('.addw')){this.reveal(0);if(!wide)return}if(b&&!b.disabled)this.act(b.dataset.a,b.dataset.v,b)});
  el.addEventListener('input',e=>{if(e.target.matches('.amtin input')){e.target.value=e.target.value.replace('.',',').replace(/[^\d,]/g,'').replace(/(,\d{0,2}).*/,'$1').slice(0,8);this.sh.amt=e.target.value;this.out()}});
  el.addEventListener('keydown',e=>{if(e.key!='Escape')return;if(this.up){this.reveal(0);$('.add',el).focus()}else if(this.sh){e.preventDefault();this.close()}});
  if(!wide)$('.scroll-y',el).addEventListener('scroll',e=>$('.top',el)?.classList.toggle('cp',e.target.scrollTop>4),{passive:true});
  this.hold();this.render()}

 // the + button: tap adds; hold (touch), hover (mouse) or arrow up (keyboard) offers the test
 reveal(on){this.up=!!on;$('.addw',this.el).classList.toggle('up',this.up);$('.veil',this.el)?.classList.toggle('on',this.up);$('.alt',this.el).tabIndex=on?0:-1;$('.alt',this.el).classList.remove('hot')}
 hold(){const w=$('.addw',this.el),b=$('.add',w),a=$('.alt',w);let t,held,out;
  const over=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest('.alt')==a;
  b.addEventListener('pointerdown',e=>{held=0;clearTimeout(t);t=setTimeout(()=>{held=1;this.reveal(1);navigator.vibrate?.(12)},380)});
  b.addEventListener('pointermove',e=>{if(held)a.classList.toggle('hot',over(e))});
  b.addEventListener('pointerup',e=>{clearTimeout(t);if(held&&over(e))setTimeout(()=>this.act('test'))});
  b.addEventListener('pointercancel',()=>clearTimeout(t));
  b.addEventListener('contextmenu',e=>{e.preventDefault();this.reveal(1)});
  w.addEventListener('click',e=>{if(held&&e.target.closest('.add')){e.stopPropagation();held=0}},true);
  b.addEventListener('keydown',e=>{if(e.key=='ArrowUp'||e.key=='ArrowDown'){e.preventDefault();this.reveal(1);a.focus()}});
  w.addEventListener('pointerenter',e=>{if(e.pointerType=='mouse'){clearTimeout(out);out=setTimeout(()=>this.reveal(1),140)}});
  w.addEventListener('pointerleave',e=>{if(e.pointerType=='mouse'){clearTimeout(out);out=setTimeout(()=>this.reveal(0),260)}})}

 load(k){this.close();this.reveal(0);this.s=SCEN[k]();this.live.innerHTML='';this.w={};this.fig=null;this.pgi=0;$('.scroll-y',this.el).scrollTop=0;this.render()}
 commit(fn,msg){this.hist=JSON.stringify(this.s);fn(this.s);const t=this.s.todo;if(reste(this.s)>=0)this.s.todo=t.filter(x=>x!='find');else if(!t.includes('find'))this.s.todo=['find',...t];this.render();if(msg)this.snack(msg,1)}
 snack(t,undo){clearTimeout(this.t);this.live.innerHTML=`<div class="snack"><span>${t}</span>${undo?'<button data-a="undo">Annuler</button>':''}</div>`;if(!calm())$('.snack',this.live).animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:220,easing:EASE});this.t=setTimeout(()=>this.live.innerHTML='',7000)}

 pocket(){const s=this.s,m=s.month,r=m?(m>0?s.jan:12640):reste(s),td=m?[]:s.todo,tip=SLIP[td[0]]?.[4];
  const order=tip?[td[0]]:[...td].reverse(),a=Math.abs(r),label=m>0?'Reste prévu':m<0?'Il restait':r<0?'Il manque':'Reste à dépenser';
  const slips=order.map((k,i)=>{const t=SLIP[k];return i<order.length-1?`<button class="slip back" data-a="front" data-v="${k}"><b>${t[0]}</b></button>`:`<div class="slip ${tip?'tip':''}" data-s="${k}"><div><b>${t[0]}</b><span class="sub">${t[1](s,this.wide)}</span></div><button class="btn ton" data-a="${t[3]}" data-v="${k}">${t[2]}</button></div>`}).join('');
  const fig=`<span class="swipe"><span class="big ${a>=100000?'long':''}" data-fig="${a}">${this.figure(a)}</span>${m?'':ic('chevron_right')}</span>`;
  const pace=r>0&&m>=0?m?`<div class="pace"><span><b class="n p">${eur(Math.floor(r/31),1)}</b><small>par jour</small></span></div>`:`<button class="pace" data-a="pace" aria-haspopup="dialog"><span><b class="n">${eur(perDay(r),1)}</b><small>par jour</small></span><span><b class="n">${eur(perWeek(r),1)}</b><small>jusqu’à dimanche</small></span>${ic('chevron_right')}</button>`:'';
  const month=`<p class="lab">${label}</p>${m?`<div class="fig">${fig}</div>`:`<button class="fig" data-a="why" aria-haspopup="dialog" aria-label="${label}, ${eur(a,1)}. Voir le calcul">${fig}</button>`}${pace}${m<0?'<p class="sent">Partis dans la poche Voyage</p>':m?'':r<0?'<p class="sent">pour tenir ton plan jusqu’au 4 janvier</p>':r?'':'<p class="sent">Ton plan utilise tout le budget.</p>'}`;
  const acc=`<p class="lab labs">Comptes<span>aujourd’hui, puis au 4 janv.</span></p><div class="al">${['cc','tr','es'].map(x=>`<button data-a="acc" data-v="${x}" aria-haspopup="dialog" aria-label="${ACC[x][0]}, ${eur(s.acc[x],1)} aujourd’hui, ${eur(fore(s,x),1)} prévus au 4 janvier">${ic(ACC[x][1])}<span class="nm">${ACC[x][0]}</span><span class="v"><b class="n">${eur(s.acc[x],1)}</b><small><span class="n p">${eur(fore(s,x),1)}</span></small></span>${ic('chevron_right')}</button>`).join('')}</div>`;
  const body=m?month:`<div class="pg" tabindex="-1">${[month,acc].map((x,i)=>`<div ${i!=this.pgi?'inert':''}>${x}</div>`).join('')}</div><div class="dots" role="group" aria-label="Pages de la poche">${['Reste à dépenser','Comptes'].map((x,i)=>`<button data-a="pg" data-v="${i}" aria-label="${x}, page ${i+1} sur 2" ${i==this.pgi?'aria-current="page"':''}></button>`).join('')}</div>`;
  return `<div class="pk ${m>0?'next':m<0?'past':r<0?'neg':r?'':'zero'}">${td.length?`<div class="slips" role="group" aria-label="À faire, ${td.length}">${slips}</div>`:''}<div class="front">${body}</div></div>`}
 // the pager: swipe, dots, or arrow keys on a dot
 page2(i){this.pgi=i;$$('.pg>*',this.page).forEach((x,k)=>x.inert=k!=i);$$('.dots button',this.page).forEach((x,k)=>k==i?x.setAttribute('aria-current','page'):x.removeAttribute('aria-current'))}
 pager(){const b=$('.pg',this.page);if(!b)return;this.going=null;b.scrollTo({left:this.pgi*b.clientWidth,behavior:'instant'});
  b.addEventListener('scroll',()=>{if(this.going!=null){if(Math.abs(b.scrollLeft-this.going*b.clientWidth)<2)this.going=null;return}const i=Math.round(b.scrollLeft/b.clientWidth);if(i!=this.pgi)this.page2(i)},{passive:true});
  b.addEventListener('pointerdown',e=>{this.going=null;if(e.pointerType!='mouse')return;const x=e.clientX,up=u=>{window.removeEventListener('pointerup',up);const d=u.clientX-x;if(Math.abs(d)>50){this.drag=1;setTimeout(()=>this.drag=0);this.goto(Math.max(0,Math.min(1,this.pgi+(d<0?1:-1))))}};window.addEventListener('pointerup',up)});
  $('.dots',this.page).addEventListener('keydown',e=>{const d=e.key=='ArrowRight'?1:e.key=='ArrowLeft'?-1:0,i=this.pgi+d;if(!d||i<0||i>1)return;e.preventDefault();this.goto(i);$$('.dots button',this.page)[i].focus({preventScroll:true})})}
 goto(i){const b=$('.pg',this.page);if(!b)return;this.going=i;this.page2(i);b.scrollTo({left:i*b.clientWidth,behavior:calm()?'instant':'smooth'})}
 figure(a){return grp(Math.floor(a/100))+`<small>,${String(a%100).padStart(2,'0')} €</small>`}

 linesHTML(){const s=this.s,m=s.month;
  const L=m<0?[['courses',15000,14130],['carburant',8000,7200],['sorties',6000,4850],['coiffeur',2500,0],['cadeaux',12000,9000],['animaux',4000,3890]].map(([id,plan,spent])=>({...s.lines.find(l=>l.id==id),plan,spent,mp:null,ms:null})):m>0?start().lines.map(l=>({...l,spent:0,plan:l.mp??(l.id=='cadeaux'?12000:l.plan),mp:null,ms:null})):s.lines;
  const row=l=>{const f=left(l),ov=mleft(l)<0,op=s.open==l.id,pc=Math.max(0,Math.min(1,f/l.plan))*100,say=ov?eur(-f)+' de trop':eur(f);
   return `<li class="line ${op?'open':''}" style="--c:var(--${G[l.id]})"><button class="bar" data-a="open" data-v="${l.id}" aria-expanded="${op}" aria-label="${l.n}, ${ov?say:'reste '+say}">${ov?'<span class="hatch"></span>':f>0?`<span class="mk ${pc>99.5?'full':''}" data-w="${l.id}" style="width:${pc}%"></span>`:''}${ic(l.i)}<span class="nm">${l.n}</span>${ov?'<span class="end w">dépassé</span>':''}</button>${op?this.more(l,m):''}</li>`};
  const off=m<0?51205:m?0:sum(s.off.map(x=>x[1])),op=s.open=='off';
  return `<section class="sec"><header><h4>Dépenses au fil du mois</h4></header><ul class="lines">${L.map(row).join('')}${off?`<li class="line ${op?'open':''}"><button class="bar off" data-a="open" data-v="off" aria-expanded="${op}" aria-label="Hors plan, ${eur(off)}">${ic('more_horiz')}<span class="nm">Hors plan</span><span class="end w">${m?'':s.off.length+' dépense'+(s.off.length>1?'s':'')}</span></button>${op?`<div class="more"><div><p class="left"><b class="n">${eur(off)}</b> dépensés</p>${m?'':`<ul class="items" style="margin-top:6px">${s.off.map(x=>`<li><span>${esc(x[0])}</span><span class="n">${eur(x[1])}</span></li>`).join('')}</ul>`}</div></div>`:''}</li>`:''}</ul></section>`}
 more(l,m){const f=left(l),ov=mleft(l)<0,pl=`<span class="n p">${eur(l.plan)}</span>`;
  const top=m>0?`<p class="left"><b class="n p">${eur(l.plan)}</b> prévus</p>`:ov?`<p class="left"><b class="n">${eur(-f)}</b> de trop, <span class="n">${eur(l.spent)}</span> sur ${pl}</p>`:l.mp!=null?`<p class="left">Il reste <b class="n">${eur(f)}</b> jusqu’à dimanche</p>`:`<p class="left">Il ${m?'restait':'reste'} <b class="n">${eur(f)}</b> sur ${pl}</p>`;
  if(m)return `<div class="more"><div>${top}</div></div>`;
  const now=(l.ms??l.spent)/100,v=[...l.h,now],mx=Math.max(...v),av=Math.round(sum(l.h)/l.h.length),M=['juil.','août','sept.','oct.','nov.','déc.'];
  return `<div class="more"><div>${top}${l.mp!=null?`<p class="cap" style="margin-top:2px">et <span class="n">${eur(mleft(l))}</span> jusqu’au 4 janvier</p>`:''}<div class="hist" role="img" aria-label="${M.map((x,i)=>x+' '+v[i]+' euros').join(', ')}">${v.map((x,i)=>`<span class="${i==5?'now':''}"><span class="n" style="height:auto">${Math.round(x)}</span><i style="height:${x/mx*54}px"></i>${M[i]}</span>`).join('')}</div><p class="cap">D’habitude ${av}${NB}€ par mois</p><div class="acts">${ov?`<button class="btn ton" data-a="cover" data-v="${l.id}">Rattraper</button>`:''}<button class="btn ${ov?'txt':'ton'}" data-a="add">Ajouter</button><button class="btn txt" data-a="nav">Opérations</button></div></div></div>`}
 side(){const s=this.s;if(s.month)return '';let last=-1;
  const due=s.due.filter(d=>d.id!='elec'),days=[...new Set(due.map(d=>d.d))];
  const tix=days.map(d=>{const x=dateOf(d),L=due.filter(y=>y.d==d);return `<li class="day">${L.map((p,i)=>`<button class="tk" data-a="pay" data-v="${p.id}" style="--c:var(--${p.g})" aria-haspopup="dialog" aria-label="${p.n}, ${eur(p.c)}, ${DAY[x.getDay()]} ${x.getDate()}, ${p.ask?'à valider':'automatique'}"><span class="stub">${i?'':`<b>${x.getDate()}</b><small>${SH[x.getDay()]}</small>`}${ic(p.i)}</span><span class="tkb"><span>${p.n}</span><b class="n p">${eur(p.c)}</b><em>${ic(p.ask?'schedule':'bolt')}${p.ask?'à valider':'automatique'}</em></span></button>`).join('')}</li>`}).join('');
  const P=path(s),end=fore(s,'cc'),hi=Math.max(...P),lo=Math.min(...P),W=358,H=112,X=i=>i/(P.length-1)*W,Y=v=>6+(hi-v)/(hi-lo||1)*(H-46);let dn=`M0 ${Y(P[0]).toFixed(1)}`;P.slice(1).forEach((v,i)=>dn+=`H${X(i+1).toFixed(1)}V${Y(v).toFixed(1)}`);
  const small=(k,c,b)=>{const now=s.acc[k],f=fore(s,k);return `<button data-a="acc" data-v="${k}" aria-haspopup="dialog" style="--c:var(--${c});--b:var(--${b})"><span class="nm">${ic(ACC[k][1])}${ACC[k][0]}</span><b class="n p">${eur(f)}</b><span class="lv" aria-hidden="true"><i style="width:${Math.max(0,f)/now*100}%"></i></span></button>`};
  const pot=(n,i,v,g)=>`<button class="pot" data-a="nav" style="--f:${g?v/g*100:100}%"><span class="pb">${ic(i)}</span>${n}<b class="n">${eur(v)}</b><em>${g?'sur '+eur(g):'sans objectif'}</em></button>`;
  return `<div class="rt"><section class="sec"><header><h4>À venir</h4></header><ul class="tix">${tix}<li class="day"><button class="tk all" data-a="nav">${ic('calendar_view_month')}Voir les mois à venir</button></li></ul></section>
  <section class="sec"><header><h4>Comptes</h4><span class="as p">au 4 janvier</span></header><div class="ac"><button class="main" data-a="acc" data-v="cc" aria-haspopup="dialog" aria-label="Compte courant, ${eur(end)} prévus au 4 janvier"><span class="hd"><span class="nm">${ic('account_balance')}Compte courant</span><b class="n p">${eur(end,1)}</b></span><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${dn}V${H}H0Z" fill="light-dark(#3A47E7,#7A85FF)" opacity=".16"/><path d="${dn}" fill="none" stroke="light-dark(#3A47E7,#9AA2FF)" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><span class="from n" style="bottom:9px">aujourd’hui</span><span class="from n" style="bottom:9px;left:auto;right:14px">4 janv.</span></button>${small('tr','menthe','menthebox')}${small('es','olive','olivebox')}</div>
  <div class="pots" role="group" aria-label="Poches">${pot('Voyage','flight',s.pots.v,300000)}${pot('Épargne','savings',s.pots.e)}${pot('Assurance auto','directions_car',s.pots.a,35000)}</div></section></div>`}

 render(){const s=this.s,m=s.month,ae=document.activeElement,key=this.el.contains(ae)&&ae.dataset.a?`[data-a="${ae.dataset.a}"]${ae.dataset.v?`[data-v="${ae.dataset.v}"]`:''}`:null;
  const H=m>0?['Janvier','5 janv. → 4 févr.']:m<0?['Novembre','5 nov. → 4 déc.']:['Décembre','5 déc. → 4 janv.'];
  const st=$('.scroll-y',this.el).scrollTop;$('.tonow',this.el)?.remove();if(m&&!this.wide)$('.dock',this.el).insertAdjacentHTML('beforebegin',`<button class="tonow" data-a="now">${ic('undo')}Revenir à décembre</button>`);
  this.page.innerHTML=`<div class="top ${!this.wide&&st>4?'cp':''}"><button class="mh" data-a="months" aria-haspopup="dialog"><b class="${m>0?'p':''}" style="--r:100">${H[0]}</b><small>${H[1]}</small></button><div class="mk2"><button data-a="m" data-v="-1" aria-label="Mois précédent" ${m<0?'disabled':''}>${ic('chevron_left')}</button><button data-a="m" data-v="1" aria-label="Mois suivant" ${m>0?'disabled':''}>${ic('chevron_right')}</button></div>${this.wide?m?'<button class="btn txt" data-a="now">Revenir à décembre</button>':'':`<button class="ib" data-a="nav" aria-label="Réglages">${ic('settings')}</button>`}</div><div class="${m?'one':'cols'} ${m>0?'next':''}"><div>${this.pocket()}${this.linesHTML()}</div>${this.side()}</div>`;
  if(key&&!this.sh)$(key,this.page)?.focus({preventScroll:true});
  this.pager();
  const f=$('.big',this.page),to=+f.dataset.fig;if(this.fig!=null&&this.fig!=to&&!calm()){const from=this.fig,t0=performance.now(),id=this.run=Math.random();const st=t=>{if(this.run!=id||!f.isConnected)return;const k=Math.min(1,(t-t0)/450),q=1-(1-k)**3;f.innerHTML=this.figure(Math.round(from+(to-from)*q));if(k<1)requestAnimationFrame(st)};requestAnimationFrame(st)}this.fig=to;
  const w={};$$('[data-w]',this.page).forEach(x=>{const k=x.dataset.w,v=x.style.width;if(this.w[k]&&this.w[k]!=v&&!calm())x.animate([{width:this.w[k]},{width:v}],{duration:450,easing:EASE});w[k]=v});this.w=w}
 // a slip leaves by sliding down behind the pocket
 drop(k,fn){const x=$(`[data-s="${k}"]`,this.el);if(!x||calm())return fn();x.style.pointerEvents='none';x.animate([{transform:'none'},{transform:'translateY(100px)'}],{duration:150,easing:OUT,fill:'forwards'}).onfinish=fn}

 act(a,v,b){const s=this.s;if(this.drag)return;if(a=='pg')return this.goto(+v);if(this.up)this.reveal(0);
  if(a=='months')this.sheet({t:'months'});if(a=='pace')this.sheet({t:'pace'});if(a=='acc')this.sheet({t:'acc',v});if(a=='pay')this.sheet({t:'pay',v});
  if(a=='go'){this.close();if(+v!=s.month)this.act('m',+v-s.month)}
  if(a=='m'||a=='now'){const d=a=='now'?-s.month:+v;s.month=a=='now'?0:Math.max(-1,Math.min(1,s.month+d));s.open=null;this.w={};this.fig=null;this.render();if(!calm())this.page.animate([{opacity:0,transform:`translateX(${d*30}px)`},{opacity:1,transform:'none'}],{duration:220,easing:EASE})}
  if(a=='open'){const was=$('.line.open .more',this.page);s.open=s.open==v?null:v;const go=()=>{this.render();const x=$('.more',this.page);if(x&&!calm())x.animate([{height:0,opacity:0},{height:x.offsetHeight+'px',opacity:1}],{duration:193,easing:EASE})};if(was&&!s.open&&!calm())was.animate([{height:was.offsetHeight+'px',opacity:1},{height:0,opacity:0}],{duration:150,easing:EASE}).onfinish=go;else go()}
  if(a=='front'){s.todo=[v,...s.todo.filter(x=>x!=v)];this.render();const x=$('[data-s]',this.page);if(!calm())x.animate([{transform:'translateY(24px)'},{transform:'none'}],{duration:193,easing:EASE})}
  if(a=='tip')this.drop(v,()=>{s.todo.shift();if(!s.todo.length)s.todo=start().todo;this.render()});
  if(a=='find')this.sheet({t:'cover',v:'reste'});
  if(a=='real')this.sheet({t:'real',amt:'68'});
  if(a=='realok'){const c=this.cents();this.close();this.drop('elec',()=>this.commit(s=>settle(s,c),`Électricité validée, ${eur(c)}`))}
  if(a=='taken')this.drop('voyage',()=>this.commit(back,`180${NB}€ sur ton compte courant`));
  if(a=='point')this.drop('point',()=>this.commit(s=>s.todo=s.todo.filter(x=>x!='point'),'Le point de la semaine s’ouvrirait ici'));
  if(a=='undo'){this.s=JSON.parse(this.hist);this.live.innerHTML='';this.render()}
  if(a=='why')this.sheet({t:'why'});if(a=='test')this.sheet({t:'test',amt:'',how:s.month>0?2:0});if(a=='add')this.sheet({t:'add',amt:''});if(a=='cover')this.sheet({t:'cover',v});
  if(a=='x')this.close();
  if(a=='how'){this.sh.how=+v;this.out()}
  if(a=='key'){const i=$('.amtin input',this.el);let t=this.sh.amt;if(this.sh.fresh){t='';this.sh.fresh=0}t=v=='<'?t.slice(0,-1):v==','?(t.includes(',')?t:(t||'0')+','):(t+v).replace(/^0(?=\d)/,'').replace(/(,\d\d).*/,'$1').slice(0,8);this.sh.amt=i.value=t;this.out()}
  if(a=='log'){const c=this.cents(),l=s.lines.find(x=>x.id==v);this.close();this.commit(s=>{const q=s.lines.find(x=>x.id==v);if(q){q.spent+=c;if(q.ms!=null)q.ms+=c;s.acc[q.a]-=c}else{s.off.push(['Sans nom',c]);s.acc.cc-=c}},`${eur(c)} ${l?'dans '+l.n:'hors plan'}`)}
  if(a=='plan'||a=='bought'){const p=this.split();this.close();this.commit(s=>{if(p[0]){a=='plan'?s.extra.push(['Achat testé',p[0]]):(s.off.push(['Sans nom',p[0]]),s.acc.cc-=p[0])}s.jan-=p[1];s.feb-=p[2]},a=='bought'?`${eur(p[0])} hors plan`:p[0]?'Ajouté au plan':'Ajouté au plan de janvier')}
  if(a=='take'){const tgt=this.sh.v,need=this.need();let t=0;this.close();this.commit(s=>{const l=s.lines.find(x=>x.id==v),g=s.lines.find(x=>x.id==tgt);t=Math.min(need,mleft(l));l.plan-=t;if(l.mp!=null)l.mp-=t;if(g)g.plan+=t;else s.freed.push([l.n,t])},'');this.snack(`${eur(t)} pris sur ${s.lines.find(x=>x.id==v).n}`,1)}
  if(a=='nav'&&!b.classList.contains('on'))this.snack('Cet écran n’est pas encore redessiné')}

 cents(){const [e,c='']=(this.sh.amt||'0').split(',');return (+e||0)*100+ +(c.padEnd(2,'0')||0)}
 split(){const c=this.cents(),h=this.sh.how;if(h==1){const q=Math.floor(c/3);return [c-2*q,q,q]}return h==2?[0,c,0]:[c,0,0]}
 need(){const v=this.sh.v;return v=='reste'?-reste(this.s):-mleft(this.s.lines.find(x=>x.id==v))}
 sheet(o){this.close();this.sh={...o,ret:document.activeElement?.closest?.('.alt')?$('.add',this.el):document.activeElement,fresh:o.t=='real'};const d=document.createElement('dialog'),id='h'+(this.wide?'w':'p');d.setAttribute('aria-labelledby',id);d.tabIndex=-1;
  const T={months:'Choisir un mois',pace:'Ton rythme',acc:ACC[o.v]?.[0],pay:this.s.due.find(x=>x.id==o.v)?.n,why:'D’où vient ton reste',test:'Tester un achat',add:'Nouvelle dépense',real:'Montant de la facture',cover:o.v=='reste'?'Trouver '+eur(this.need()):'Rattraper '+eur(o.t=='cover'?this.need():0)}[o.t];
  const amt=o.amt!=null;
  d.innerHTML=`<div class="dh"><h4 id="${id}">${T}</h4><button class="ib" data-a="x" aria-label="Fermer">${ic('close')}</button></div>${amt?`<label class="amtin ${o.t=='test'?'pc':''}"><span class="sr">Montant en euros</span><input id="amt-${id}" inputmode="${this.wide?'decimal':'none'}" autocomplete="off" placeholder="0" size="3" value="${o.amt}"><span>€</span></label>`:''}<div class="outp"></div>${amt?`<div class="keys">${[1,2,3,4,5,6,7,8,9,',',0,'<'].map(k=>`<button data-a="key" data-v="${k}" ${k=='<'?'aria-label="Effacer"':''}>${k=='<'?ic('backspace'):k}</button>`).join('')}</div>`:''}`;
  const sc=document.createElement('div');sc.className='scrim';sc.dataset.a='x';this.el.append(sc,d);$$(':scope>:not(.scrim,dialog,.live)',this.el).forEach(x=>x.inert=true);this.out();d.show();(amt?$('input',d):d).focus({preventScroll:true});if(amt&&this.wide)$('input',d).select();
  if(!calm())d.animate(this.wide?[{opacity:0,scale:.96},{opacity:1,scale:1}]:[{transform:'translateY(60%)'},{transform:'none'}],{duration:280,easing:'cubic-bezier(.2,.9,.3,1)'})}
 close(){if(!this.sh)return;const r=this.sh.ret;this.sh=null;$$('dialog,.scrim',this.el).forEach(x=>x.remove());$$('[inert]',this.el).forEach(x=>x.inert=false);if(r?.isConnected)r.focus({preventScroll:true})}
 out(){const o=$('.outp',this.el),s=this.s,h=this.sh,c=h.amt!=null?this.cents():0,ae=document.activeElement,k=o.contains(ae)&&ae.dataset.v;
  if(h.t=='add')o.innerHTML=`<div class="chips">${s.lines.map(l=>`<button data-a="log" data-v="${l.id}" ${c?'':'disabled'} style="--c:var(--${G[l.id]})">${ic(l.i)}${l.n}</button>`).join('')}<button class="q" data-a="log" data-v="off" ${c?'':'disabled'}>${ic('more_horiz')}Hors plan</button><button class="q" data-a="nav">${ic('expand_more')}Autre chose</button></div>`;
  if(h.t=='real')o.innerHTML=`<p class="hint">${c&&c!=6800?`${eur(Math.abs(c-6800))} de ${c>6800?'plus':'moins'} que prévu`:''}</p><div class="pair"><button class="btn pri" data-a="realok" ${c?'':'disabled'}>Valider</button></div>`;
  if(h.t=='test'){const p=this.split(),b=[reste(s),s.jan,s.feb],f=b.map((x,i)=>x-p[i]),mx=Math.max(...b),bad=f.findIndex(x=>x<0),M=['Décembre','Janvier','Février'];
   const v=!c?'Combien coûte-t-il ?':bad<0?(h.how==2?'Oui, en janvier.':h.how==1?'Oui, en 3 fois.':'Oui, ça passe.'):h.how==0&&s.jan-c>=0?`Pas ce mois-ci, il manquerait ${eur(-f[0])}. En janvier, oui.`:h.how==0&&b.every(x=>x>=Math.ceil(c/3))?`Pas d’un coup, il manquerait ${eur(-f[0])}. En 3 fois, oui.`:`Non, il manquerait ${eur(-f[bad])} en ${M[bad].toLowerCase()}.`;
   o.innerHTML=`<div class="verd" aria-live="polite" ${c?'':'style="font-weight:400;font-size:16px;color:var(--pen)"'}>${v}</div><div class="seg">${['Maintenant','En 3 fois','En janvier'].map((x,i)=>`<button data-a="how" data-v="${i}" aria-pressed="${h.how==i}">${x}</button>`).join('')}</div>${M.map((x,i)=>`<div class="mon"><span>${x}</span><div class="bar2 ${f[i]<0?'bad':''}" style="width:${Math.max(0,b[i])/mx*100}%">${f[i]>0?`<i style="width:${f[i]/b[i]*100}%"></i>`:''}</div><b class="n p">${eur(f[i])}</b></div>`).join('')}<div class="pair"><button class="btn pri" data-a="plan" ${c?'':'disabled'}>Ajouter au plan</button>${h.how?'':`<button class="btn txt" data-a="bought" ${c?'':'disabled'}>C’est déjà acheté</button>`}</div>`}
  if(h.t=='why'){const ov=s.lines.filter(l=>mleft(l)<0),R=[['Marge prévue au départ',s.plan,[['Revenus',258000],['Factures et prêts',-118848],['Épargne',-32917],['Dépenses au fil du mois',-51000]],1],['Reporté de novembre',sum(s.carry.map(x=>x[1])),s.carry],['Hors plan',-sum(s.off.map(x=>x[1])),s.off.map(x=>[x[0],-x[1]])],['Dépassements',-over(s),ov.map(l=>[l.n,mleft(l)])],['Écart sur les factures',-s.delta,[['Électricité',-s.delta]]],['Repris sur tes lignes',sum(s.freed.map(x=>x[1])),s.freed],['Ajouté au plan',-sum(s.extra.map(x=>x[1])),s.extra.map(x=>[x[0],-x[1]])]].filter(x=>x[1]),r=reste(s);
   o.innerHTML=`<div class="calc">${R.map(x=>`<details><summary>${ic('expand_more')}<span>${x[0]}</span><b class="n ${x[3]?'p':''}">${x[3]?eur(x[1]):sgn(x[1])}</b></summary><ul>${x[2].map(y=>`<li><span>${esc(y[0])}</span><span class="n">${sgn(y[1])}</span></li>`).join('')}</ul></details>`).join('')}<div class="tot"><span>${r<0?'Il manque':'Reste à dépenser'}</span><b class="n">${eur(Math.abs(r),1)}</b></div></div><p class="cap">Un achat prévu ne le fait pas bouger. Tes comptes montrent plus, car ils gardent aussi l’argent des mois passés.</p>`}
  if(h.t=='cover'){const n=this.need();o.innerHTML=`<p class="cap" style="margin:0 0 12px">Sur quelle ligne les prendre ?</p><div class="lines">${s.lines.filter(l=>l.id!=h.v&&mleft(l)>0).sort((a,b)=>mleft(b)-mleft(a)).map(l=>{const f=mleft(l),pc=f/(l.mp??l.plan)*100;return `<button data-a="take" data-v="${l.id}" style="--c:var(--${G[l.id]})" class="bar"><span class="mk ${pc>99.5?'full':''}" style="width:${pc}%"></span>${ic(l.i)}<span class="nm">${l.n}</span><span class="end n">${eur(f)}</span></button>`}).join('')}</div>`}
  if(h.t=='months')o.innerHTML=`<ul class="mv">${[[-1,'Novembre','clôturé'],[0,'Décembre','en cours'],[1,'Janvier','à venir']].map(x=>`<li style="min-height:52px"><button data-a="go" data-v="${x[0]}" style="display:flex;justify-content:space-between;width:100%;height:52px;align-items:center" ${x[0]==s.month?'aria-current="true"':''}><span class="${x[0]>0?'p':''}" ${x[0]==s.month?'style="font-weight:650"':''}>${x[1]}</span><span style="color:var(--pen)">${x[2]}</span></button></li>`).join('')}</ul>`;
  if(h.t=='pace'){const r=reste(s),d=perDay(r),half=d>=1000?Math.round(d/1000)*500:Math.floor(d/2);o.innerHTML=`<p class="cap" style="margin:0 0 10px">Ce que tu peux dépenser en plus de ton plan, jour après jour.</p><ul class="mv"><li><span>Par jour, pendant ${DAYS} jours</span><b class="n">${eur(d,1)}</b></li><li><span>Jusqu’à dimanche, ${WEEK} jours</span><b class="n">${eur(perWeek(r),1)}</b></li></ul><h5 style="font-size:16px;font-weight:600;margin:18px 0 4px">Il te resterait le 4 janvier</h5>${[[0,r],[half,r-half*DAYS],[d,0]].map(x=>`<div class="pc3"><span>à <span class="n">${eur(x[0])}</span></span><div><i style="width:${Math.max(0,x[1])/r*100}%"></i></div><b class="n p">${eur(x[1])}</b></div>`).join('')}`}
  if(h.t=='acc'){const k=h.v,ls=s.lines.filter(l=>l.a==k&&mleft(l)>0),left=sum(ls.map(mleft)),D=k=='cc'?s.due:[],R=[...D.map(d=>[d.n,-d.c]),...(k=='cc'&&s.owed?[['À reprendre de la poche Voyage',s.owed]]:[]),...(left?[[k=='tr'?'Courses encore prévues':'Dépenses encore prévues',-left]]:[]),...(k=='cc'&&s.extra.length?[['Achats testés',-sum(s.extra.map(x=>x[1]))]]:[])];
   o.innerHTML=`<ul class="mv"><li class="e"><span>Aujourd’hui</span><b class="n">${eur(s.acc[k],1)}</b></li>${R.map(x=>`<li><span>${x[0]}</span><span class="n p">${sgn(x[1])}</span></li>`).join('')}<li class="e"><span>Prévu au 4 janvier</span><b class="n p">${eur(fore(s,k),1)}</b></li></ul><div class="pair"><button class="btn ton" data-a="nav">Voir les opérations</button></div>`}
  if(h.t=='pay'){const p=s.due.find(x=>x.id==h.v),x=dateOf(p.d);o.innerHTML=`<ul class="mv"><li class="e"><span>${DAY[x.getDay()]} ${x.getDate()} décembre</span><b class="n p">${eur(p.c)}</b></li><li><span>Compte courant</span><span>${p.ask?'à valider':'automatique'}</span></li></ul><div class="pair"><button class="btn ton" data-a="nav">Modifier</button><button class="btn txt" data-a="nav">Pas ce mois-ci</button></div>`}
  if(k)$(`[data-v="${k}"]`,o)?.focus({preventScroll:true})}
}
window.phone=new App($('#phone'),false);window.desk=new App($('#desk'),true);
$$('[data-scen]').forEach(b=>b.onclick=()=>{phone.load(b.dataset.scen);desk.load(b.dataset.scen);$$('[data-scen]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.scen==b.dataset.scen))});
$$('[data-try]').forEach(b=>b.onclick=e=>{e.stopPropagation();$('[data-scen=today]').click();$('#phone').scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'});const t=b.dataset.try;if(t=='hold')return phone.reveal(1);if(t=='acc')return phone.goto(1);if(t=='line')return phone.act('open','courses');phone.act(t)});
const fit=()=>{const w=$('.deskwrap').clientWidth;$('#desk').style.zoom=Math.max(.5,Math.min(1,w/1240))};const deskRO=new ResizeObserver(fit);deskRO.observe($('.deskwrap'));fit();
}
