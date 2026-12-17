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
const list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' et '+a.at(-1),WD=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
const de=n=>(/^[aeiouyéèhAEIOUYÉH]/.test(n)?'d’':'de ')+n;
const TODAY=new Date(2026,11,10),END=new Date(2027,0,4),DAYMS=864e5,HORIZON=12,INCOME=258000;

/* the app's own example: three automatic bills. f: every how many months; m: the month of a yearly one */
const S=(id,n,i,c,d,x={})=>({id,n,i,c,d,f:1,seen:c*5,since:'juillet',...x});
const start=()=>({subs:[S('tel','Téléphone','smartphone',1599,12),S('net','Netflix','subscriptions',1349,15),S('sto','Stockage en ligne','cloud',2999,20,{f:12,m:2,seen:0,since:null})],gone:[],rise:null});
const SCEN={today:start,
 many(){const s=start();s.subs.push(S('mus','Musique','music_note',1099,22),S('jou','Journal','newspaper',999,25),S('spo','Salle de sport','fitness_center',2990,7,{seen:2990*6}),S('liv','Livraison','local_shipping',6990,8,{f:12,m:9,seen:6990,since:'octobre'}),S('jeu','Jeux en ligne','sports_esports',7199,14,{f:12,m:1,seen:0,since:null}));return s},
 rise(){const s=start();s.rise={id:'net',c:1549,on:'le 15 novembre'};s.subs[1].seen+=200;return s},
 stop(){const s=SCEN.many();s.gone=[s.subs.find(x=>x.id=='mus')];s.subs=s.subs.filter(x=>x.id!='mus');s.subs.find(x=>x.id=='spo').last=1;return s},
 none(){return {subs:[],gone:[],rise:null}}};
// the next time it is taken, counting today
const next=x=>{for(let k=0;k<24;k++){const d=new Date(2026,11+k,x.d);if(d<TODAY||x.f==12&&d.getMonth()!=x.m)continue;return d}};
const days=d=>Math.round((d-TODAY)/DAYMS),date=d=>`${d.getDate()==1?'1er':d.getDate()} ${SHORT[d.getMonth()]}`;
const when=x=>{const d=next(x),n=days(d);return n==0?'aujourd’hui':n==1?'demain':n<7?`${WD[d.getDay()]}, dans ${n} jours`:date(d)};
// which of the next twelve budget months a payment falls in: December's runs from the 5th to 4 January
const bm=d=>(d.getFullYear()-2026)*12+d.getMonth()-11-(d.getDate()<5?1:0),falls=(x,k)=>x.f==1||(11+k)%12==(x.m+(x.d<5?11:0))%12,on=(x,k)=>falls(x,k)&&(!x.last||k<=bm(next(x)));
// other fixed bills of the plan, not counted here
const BILLS=[['Loyer','home',78000,5],['Électricité','bolt',6800,10]],flat=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(),known=n=>flat(n).length>3&&BILLS.find(b=>flat(b[0]).startsWith(flat(n)));
const yr=x=>x.f==1?x.c*12:x.c,live=s=>s.subs.filter(x=>!x.last);

class App{
 constructor(el,wide){this.el=el;this.wide=wide;this.w={};this.n={};this.i=null;this.open=null;this.off=new Set();
  el.classList.toggle('wide',wide);
  const nav=[['home','Accueil'],['receipt_long','Activité'],['edit_note','Plan'],['account_balance_wallet','Comptes']],cur=wide?'Abonnements':'Plan',tab=x=>{const on=x[1]==cur;return `<button data-a="nav" ${on?`class="on" ${wide?'aria-current="page"':'aria-current="true"'}`:wide?'':`aria-label="${x[1]}${x[1]=='Comptes'?', 1 virement à faire':''}"`}>${ic(x[0])}${wide||on?x[1]:''}${x[1]=='Comptes'?'<span class="bdg" aria-hidden="true">1</span>':''}</button>`};
  const add=`<div class="addw"><button class="add" data-a="like" ${wide?'':'aria-label="Ajouter une dépense"'}>${ic('add')}${wide?'Ajouter':''}</button></div>`;
  el.innerHTML=(wide?`<nav class="side" aria-label="Navigation de Pocket"><div class="logo"><i></i>pocket<button class="ib" data-a="nav" aria-label="Masquer la barre latérale">${ic('left_panel_close')}</button></div>${add}${[...nav.slice(0,3),['calendar_view_month','À venir'],nav[3],['bar_chart','Rapports'],['autorenew','Abonnements']].map(tab).join('')}<div class="sp"></div><button data-a="nav">${ic('android')}App Android</button><button data-a="nav">${ic('settings')}Réglages</button></nav>`:'')
  +`<div class="scroll-y"><div class="page"></div></div>`+(wide?'':`<div class="fade"></div><div class="dock"><nav class="tabs" aria-label="Navigation de Pocket">${nav.map(tab).join('')}</nav>${add}</div>`)+`<div class="live" aria-live="polite"></div>`;
  this.page=$('.page',el);this.live=$('.live',el);this.sc=$('.scroll-y',el);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled)this.act(b.dataset.a,b.dataset.v,b)});
  el.addEventListener('change',e=>{const k=e.target.dataset?.k;if(k=='warn'){this.s.subs.find(x=>x.id==this.open).warn=e.target.value}else if(k){this.sh[k]=+e.target.value;this.out()}});
  el.addEventListener('input',e=>{if(e.target.matches('.amtin input')){this.sh.amt=e.target.value;this.out()}if(e.target.matches('[data-nm]')){this.sh.n=e.target.value;this.out()}});
  el.addEventListener('keydown',e=>{if(e.key=='Enter'&&e.target.matches('dialog input'))$('dialog .pri',el)?.click();if(e.key!='Escape')return;if(this.sh){e.preventDefault();this.close()}else if(this.off.size)this.act('keep');else if(this.i!=null)this.pick(null)});
  if(!wide)this.sc.addEventListener('scroll',()=>$('.top',el)?.classList.toggle('cp',this.sc.scrollTop>4),{passive:true});
  this.load('today')}
 load(k){this.close();this.s=SCEN[k]();this.i=null;this.open=null;this.off=new Set();this.how=0;this.w={};this.n={};this.live.innerHTML='';this.sc.scrollTop=0;this.render()}
 snack(t,undo){clearTimeout(this.tm);this.live.innerHTML=`<div class="snack"><span>${esc(t)}</span>${undo?'<button data-a="undo">Annuler</button>':''}</div>`;if(!calm())$('.snack',this.live).animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:220,easing:EASE});this.tm=setTimeout(()=>this.live.innerHTML='',7000)}
 figure(a){return grp(Math.floor(a/100))+`<small>,${String(a%100).padStart(2,'0')}${NB}€</small>`}
 get tried(){return live(this.s).filter(x=>this.off.has(x.id))}

 /* the pocket: what they cost, then each of the next twelve months */
 cols(){const s=this.s,K=Array.from({length:HORIZON},(_,k)=>k);return K.map(k=>{const L=[...s.subs.filter(x=>on(x,k)),...s.gone.filter(x=>falls(x,k)&&k<bm(next(x)))],y=L.filter(x=>this.off.has(x.id)&&k>=bm(next(x))+this.how);return {k,L,v:sum(L.map(x=>x.c)),y:sum(y.map(x=>x.c))}})}
 pocket(){const s=this.s,C=this.cols(),mx=Math.max(1,...C.map(c=>c.v)),r=s.rise;
  const slip=r?`<div class="slips"><div class="slip" data-s="rise"><div><b>${s.subs.find(x=>x.id==r.id).n} a augmenté</b><span class="sub">${eur(r.c)} ${r.on}</span></div><button class="btn ton" data-a="rise">Mettre à jour</button></div></div>`:'';
  return `<div class="pk">${slip}<div class="front pl"><p class="lab"></p><button class="ib clr" data-a="all" aria-label="Revenir à tous les mois">${ic('close')}</button><p class="mar"></p><p class="plus"></p><div class="cols13 mo" role="slider" tabindex="0" aria-label="Mois" aria-valuemin="0" aria-valuemax="${HORIZON}">${C.map(c=>`<span><em>${c.y?`<i class="mg" data-h="y${c.k}" style="height:${c.y/mx*100}%"></i>`:''}<i data-h="m${c.k}" style="height:${Math.max(1.5,(c.v-c.y)/mx*100)}%"></i></em><small>${INI[(11+c.k)%12]}</small></span>`).join('')}</div></div></div>`}
 head(){const s=this.s,p=$('.front',this.page);if(!p)return;const i=this.i,C=this.cols(),T=this.tried,all=sum(live(s).map(yr)),cut=sum(T.map(yr)),r=$('.cols13',p);p.classList.toggle('rd',i!=null);$$('.cols13 span',p).forEach((x,k)=>x.classList.toggle('on',k==i));$('.clr',p).hidden=i==null;
  const v=i==null?Math.round((all-cut)/12):C[i].v-C[i].y,yl=i==null?null:C[i].L.filter(x=>x.f==12),less=i==null?cut:C[i].y;
  $('.lab',p).textContent=i!=null?`Prélevé en ${MON[(11+i)%12]}${i?' 2027':''}`:T.length?`Par mois, sans ${T.length>2||list(T.map(x=>x.n)).length>24?`ces ${T.length}`:list(T.map(x=>x.n))}`:'Par mois en moyenne';
  const m=$('.mar',p),from=this.n.f;this.n.f=v;if(from==null||from==v||calm()||this.quick)m.innerHTML=this.figure(v);else{const t0=performance.now(),id=this.run=Math.random();const st=t=>{if(this.run!=id||!m.isConnected)return;const q=Math.min(1,Math.max(0,(t-t0)/350));m.innerHTML=this.figure(Math.round(from+(v-from)*(1-(1-q)**3)));if(q<1)requestAnimationFrame(st)};requestAnimationFrame(st)}
  $('.plus',p).innerHTML=T.length&&(i==null||less)?`<i class="less"></i>${eur(less)} en moins${i==null?' par an':''}`:i!=null?(yl.length?`dont ${esc(list(yl.map(x=>x.n)))}, une fois par an`:C[i].L.length>1?C[i].L.length+' paiements':C[i].L.length?'1 paiement':'Rien à payer'):`${eur(all-cut)} par an, ${((all-cut)/INCOME/12*100).toFixed(1).replace('.',',').replace(',0','')}${NB}% de tes revenus`;
  r.setAttribute('aria-valuenow',i??HORIZON);r.setAttribute('aria-valuetext',`${i==null?'moyenne par mois':MON[(11+i)%12]}, ${eur(v)}`)}
 slide(el){if(!el)return;const n=HORIZON,at=e=>{const r=el.getBoundingClientRect();return Math.max(0,Math.min(n-1,Math.floor((e.clientX-r.left)/r.width*n)))};let x=null,on=0,was=null;
  el.addEventListener('pointerdown',e=>{if(e.button)return;x=e.clientX;on=0;was=this.i;try{el.setPointerCapture(e.pointerId)}catch{}});
  el.addEventListener('pointermove',e=>{if(x==null||!(on||Math.abs(e.clientX-x)>6))return;on=1;const i=at(e);if(i!=this.i)this.pick(i)});
  el.addEventListener('pointerup',e=>{if(x==null)return;x=null;const i=at(e);if(!on)this.pick(i==was?null:i)});el.addEventListener('pointercancel',()=>{x=null});
  el.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(!d&&e.key!='Home'&&e.key!='End')return;e.preventDefault();const c=this.i??(d>0?-1:n),t=d?c+d:e.key=='Home'?0:n-1;this.pick(t>=n||t<0?null:t)})}
 pick(i){this.i=i;this.quick=1;this.head();this.quick=0}

 /* Home's bars, by next payment: the length is what a year of it costs */
 lines(){const s=this.s,L=[...s.subs].sort((a,b)=>next(a)-next(b)),mx=Math.max(1,...L.map(yr)),now=L.filter(x=>next(x)<=END),late=L.filter(x=>next(x)>END);
  const bar=x=>{const op=this.open==x.id,t=this.off.has(x.id),w=(x.last?x.c:yr(x))/mx*100;return `<li class="line ${op?'open':''}" data-k="${x.id}" style="--c:var(--lilas)"><button class="bar ${t?'tried':''}" data-a="open" data-v="${x.id}" aria-expanded="${op}" aria-label="${esc(x.n)}, ${eur(x.c)}${x.f==12?' par an':''}, ${when(x)}${t?', mis de côté':''}"><span class="mk ${w>=100?'full':''}" data-w="${x.id}" style="width:${w}%"></span>${ic(x.i)}<span class="nm">${esc(x.n)}<small>${x.last?`dernier paiement, ${date(next(x))}`:when(x)}</small></span><span class="end n p">${eur(x.c)}${x.f==12?'<small>/an</small>':''}</span></button>${op?this.more(x):''}</li>`};
  const sec=(t,A,b)=>A.length?`<section class="sec"><header class="shd"><h4>${t}</h4>${b?`<b class="n p">${eur(sum(A.filter(x=>this.how||!this.off.has(x.id)).map(x=>x.c)))}</b>`:''}</header><ul class="lines">${A.map(bar).join('')}</ul></section>`:'';
  return sec('D’ici au 4 janvier',now,1)+sec('Plus tard',late,0)}
 gone(){const s=this.s;return (s.gone.length?`<section class="sec"><header class="shd"><h4>Arrêtés</h4></header><ul class="mv gone">${s.gone.map(x=>`<li><span>${esc(x.n)}<small>${eur(yr(x))} par an</small></span><button class="btn txt" data-a="back" data-v="${x.id}">Reprendre</button></li>`).join('')}</ul></section>`:'')}
 more(x){const t=this.off.has(x.id),y=x.f==12;return `<div class="more"><div>${y?`<p class="left"><b>${eur(Math.round(x.c/12))}</b> par mois en moyenne</p>`:`<p class="left"><b>${eur(yr(x))}</b> par an</p>`}${x.seen?`<p class="cap">${eur(x.seen)} payés ${y?'en':'depuis'} ${x.since}</p>`:''}${x.was?`<p class="cap">Passé de ${eur(x.was)} à ${eur(x.c)}</p>`:''}${y&&!x.last?`<label class="pick"><span>Me prévenir</span><select data-k="warn">${['Non','1 semaine avant','1 mois avant'].map(o=>`<option ${o==(x.warn||'Non')?'selected':''}>${o}</option>`).join('')}</select>${ic('expand_more')}</label>`:''}<div class="acts">${x.last?`<button class="btn ton" data-a="resume" data-v="${x.id}">Le garder</button>`:`<button class="btn ton" data-a="try" data-v="${x.id}" aria-pressed="${t}">${t?'Le garder':'Tester sans'}</button><button class="btn txt" data-a="price" data-v="${x.id}" aria-haspopup="dialog">Autre prix</button>`}<button class="btn txt" data-a="nav">Modifier</button></div></div></div>`}
 // Plan's tray: what stopping them means, and when
 tray(){const T=this.tried;if(!T.length)return '';const one=T.length==1,nx=next(T[0]),C=sum(T.map(x=>x.c));return `<div class="tray"><div class="seg" role="group" aria-label="Quand"><button data-a="how" data-v="0" aria-pressed="${!this.how}">Dès maintenant</button><button data-a="how" data-v="1" aria-pressed="${!!this.how}">${one?`Après le ${date(nx)}`:'Après le prochain'}</button></div><p class="cap">Pense à ${one?'le':'les'} résilier de ton côté.</p><div class="acts"><button class="btn pri" data-a="stop">Arrêter ${one?esc(T[0].n):`ces ${T.length}`}</button><button class="btn txt" data-a="keep">${one?'Le garder':'Tout garder'}</button></div></div>`}

 render(){const s=this.s,ae=document.activeElement,key=this.el.contains(ae)&&ae.dataset.a?`[data-a="${ae.dataset.a}"]${ae.dataset.v?`[data-v="${ae.dataset.v}"]`:''}`:null,st=this.sc.scrollTop,none=!s.subs.length&&!s.gone.length;
  this.el.classList.toggle('in-tray',!this.wide&&this.tried.length>0);
  const top=`<div class="top av ${!this.wide&&st>4?'cp':''}">${this.wide?'':`<button class="ib" data-a="nav" aria-label="Retour au plan">${ic('arrow_back')}</button>`}<h4>Abonnements</h4>${none?'':`<button class="btn ton newl" data-a="new" aria-label="Nouvel abonnement" aria-haspopup="dialog">${ic('add')}<span>Nouveau</span></button>`}</div>`;
  const nil=`<div class="nil"><p>Ce qui revient tout seul, avec sa prochaine date et son prix sur un an</p><button class="btn pri" data-a="new" aria-haspopup="dialog">Ajouter un abonnement</button></div>`;
  this.page.innerHTML=top+(none?nil:this.wide?`<div class="cols"><div>${this.pocket()}${this.tray()}${this.gone()}</div><div class="rt">${this.lines()}</div></div>`:`${this.pocket()}${this.lines()}${this.gone()}${this.tray()}`);
  if(!none){this.head();this.slide($('.cols13',this.page))}if(key&&!this.sh)$(key,this.page)?.focus({preventScroll:true});this.anim()}
 anim(){const w={};for(const [q,p] of [['w','width'],['h','height']])$$(`[data-${q}]`,this.page).forEach(x=>{const k=q+x.dataset[q],v=x.style[p];if(this.w[k]&&this.w[k]!=v&&!calm())x.animate([{[p]:this.w[k]},{[p]:v}],{duration:450,easing:EASE});w[k]=v});this.w=w}
 commit(fn,msg){this.hist=JSON.stringify(this.s);fn(this.s);this.render();this.snack(msg,1)}

 act(a,v){const s=this.s,x=s.subs.find(q=>q.id==v);
  if(a=='all'){this.pick(null);$('.cols13',this.page).focus({preventScroll:true})}
  if(a=='open'){this.open=this.open==v?null:v;this.render();const m=$('.more',this.page);if(m&&!this.wide){const R=m.getBoundingClientRect(),E=this.el.getBoundingClientRect(),over=R.bottom-(E.bottom-(this.off.size?200:112));if(over>0)this.sc.scrollTop+=over}if(m&&!calm())m.animate([{height:0,opacity:0},{height:m.offsetHeight+'px',opacity:1}],{duration:193,easing:EASE})}
  if(a=='try'){const had=this.off.size;this.off.has(v)?this.off.delete(v):this.off.add(v);this.open=null;if(!had&&!this.wide)this.sc.scrollTop=0;if(!this.off.size)this.how=0;this.render();$(`[data-k="${v}"] .bar`,this.page)?.focus({preventScroll:true});const t=$('.tray',this.page);if(t&&!had&&!calm())t.animate([{transform:'translateY(60%)',opacity:0},{transform:'none',opacity:1}],{duration:280,easing:EASE})}
  if(a=='keep'){this.off=new Set();this.how=0;this.render()}if(a=='how'){this.how=+v;this.render()}
  if(a=='stop'){const T=this.tried,how=this.how,ids=T.map(q=>q.id);this.off=new Set();this.open=null;this.how=0;this.commit(s=>{if(how)s.subs.forEach(q=>{if(ids.includes(q.id))q.last=1});else{s.gone.push(...s.subs.filter(q=>ids.includes(q.id)));s.subs=s.subs.filter(q=>!ids.includes(q.id))}},how?`${T.length==1?`${T[0].n} s’arrête après le ${date(next(T[0]))}`:`${T.length} abonnements s’arrêtent après le prochain paiement`}`:`${T.length==1?`${T[0].n} arrêté`:`${T.length} abonnements arrêtés`}, ${eur(sum(T.map(yr)))} de moins par an`);$('.top h4',this.page).scrollIntoView?.({block:'nearest'});this.sc.scrollTop=0}
  if(a=='resume')this.commit(s=>{delete s.subs.find(q=>q.id==v).last},`${x.n} continue`);
  if(a=='back'){const g=s.gone.find(q=>q.id==v);this.commit(s=>{s.gone=s.gone.filter(q=>q.id!=v);s.subs.push({...g,last:undefined})},`${g.n} reprend ${when(g)}`)}
  if(a=='rise'){const r=s.rise,q=s.subs.find(q=>q.id==r.id),go=()=>this.commit(s=>{const z=s.subs.find(q=>q.id==r.id);z.was=z.c;z.c=r.c;s.rise=null},`${q.n} à ${eur(r.c)}, ${eur((r.c-q.c)*12)} de plus par an`),e=$('[data-s]',this.page);if(calm())go();else e.animate([{transform:'none'},{transform:'translateY(100px)'}],{duration:150,easing:OUT,fill:'forwards'}).onfinish=go}
  if(a=='price')this.sheet({t:'price',v,amt:String(x.c/100).replace('.',',')});
  if(a=='priceok'){const c=cents(this.sh.amt),id=this.sh.v;if(!c)return;this.close();const q=s.subs.find(y=>y.id==id),d=c*(q.f==1?12:1)-yr(q);this.commit(s=>{const z=s.subs.find(y=>y.id==id);z.was=z.c;z.c=c;if(s.rise?.id==id)s.rise=null},`${q.n} à ${eur(c)}${d?`, ${eur(Math.abs(d))} de ${d>0?'plus':'moins'} par an`:''}`)}
  if(a=='new')this.sheet({t:'new',amt:'',n:'',f:1,d:15,m:11});
  if(a=='every'){this.sh.f=+v;this.out()}
  if(a=='newok'){const h=this.sh,c=cents(h.amt),n=h.n.trim();if(!c||!n){h.err=1;return this.out()}this.close();const id='n'+Date.now();this.open=id;this.commit(s=>s.subs.push(S(id,n,'autorenew',c,h.d,{f:h.f,m:h.m,seen:0,since:null})),`${n} ajouté à ton plan`)}
  if(a=='count'){const [n,i,c,d]=known(this.sh.n);this.close();const id='b'+d;this.open=id;this.commit(s=>s.subs.push(S(id,n,i,c,d)),`${n} compte maintenant ici`)}
  if(a=='undo'){this.s=JSON.parse(this.hist);this.live.innerHTML='';this.render()}
  if(a=='key'){const h=this.sh,i=$('.amtin input',this.el);let t=h.fresh&&v!='<'?'':i.value;h.fresh=0;if(v=='<')t=t.slice(0,-1);else if(v==','){if(!t.includes(','))t=(t||'0')+','}else if(!/,\d\d$/.test(t)&&t.replace(/\D/g,'').length<6)t=t=='0'?v:t+v;i.value=h.amt=t;this.out()}
  if(a=='x')this.close();if(a=='like')this.snack('S’ouvre comme sur l’accueil');if(a=='nav')this.snack('Pas dans ce prototype')}
 sheet(h){const ret=document.activeElement;this.close();this.sh={...h,ret,fresh:h.t=='price'};const d=document.createElement('dialog'),id='h'+(this.wide?'w':'p'),q=this.s.subs.find(x=>x.id==h.v);d.setAttribute('aria-labelledby',id);d.tabIndex=-1;
  d.innerHTML=`<div class="dh"><h4 id="${id}">${q?`Nouveau prix ${de(esc(q.n))}`:'Nouvel abonnement'}</h4><button class="ib" data-a="x" aria-label="Fermer">${ic('close')}</button></div><label class="amtin lg pc"><span class="sr">Montant en euros</span><input inputmode="${this.wide?'decimal':'none'}" autocomplete="off" placeholder="0" size="3" value="${h.amt}"><span>€</span></label>${q?'':`<div class="picks"><label class="pick"><span>Nom</span><input data-nm autocomplete="off" placeholder="Musique, sport…" maxlength="28"></label><div class="pk2"></div></div>`}<div class="outp"></div><div class="keys">${[1,2,3,4,5,6,7,8,9,',',0,'<'].map(k=>`<button data-a="key" data-v="${k}" ${k=='<'?'aria-label="Effacer"':''}>${k=='<'?ic('backspace'):k}</button>`).join('')}</div>`;
  const sc=document.createElement('div');sc.className='scrim';sc.dataset.a='x';this.el.append(sc,d);$$(':scope>:not(.scrim,dialog,.live)',this.el).forEach(x=>x.inert=true);this.out();d.show();const i=$('input',d);if(this.wide){i.focus({preventScroll:true});i.select()}else d.focus({preventScroll:true});
  if(!calm())d.animate(this.wide?[{opacity:0,scale:.96},{opacity:1,scale:1}]:[{transform:'translateY(60%)'},{transform:'none'}],{duration:280,easing:'cubic-bezier(.2,.9,.3,1)'})}
 out(){const h=this.sh,s=this.s,o=$('.outp',this.el),c=cents(h.amt),q=s.subs.find(x=>x.id==h.v);
  if(q){const d=c-q.c,y=d*(q.f==1?12:1);o.innerHTML=`<p class="hint">${!c?'':d?`Dès le ${date(next(q))}, ${eur(Math.abs(y))} de ${d>0?'plus':'moins'} par an`:'Le prix actuel'}</p><div class="pair"><button class="btn pri" data-a="priceok" ${c&&d?'':'disabled'}>Changer le prix</button></div>`;return}
  const p=$('.pk2',this.el),ae=document.activeElement,k=p.contains(ae)&&(ae.dataset.k||ae.dataset.v);p.innerHTML=`<div class="seg" role="group" aria-label="Fréquence"><button data-a="every" data-v="1" aria-pressed="${h.f==1}">Tous les mois</button><button data-a="every" data-v="12" aria-pressed="${h.f==12}">Tous les ans</button></div><div class="two2d"><label class="pick"><span>Le</span><select data-k="d" aria-label="Jour">${Array.from({length:28},(_,i)=>`<option value="${i+1}" ${h.d==i+1?'selected':''}>${i?i+1:'1er'}</option>`).join('')}</select>${ic('expand_more')}</label>${h.f==12?`<label class="pick"><select data-k="m" aria-label="Mois">${MON.map((m,i)=>`<option value="${i}" ${h.m==i?'selected':''}>${m}</option>`).join('')}</select>${ic('expand_more')}</label>`:''}</div>`;if(k)($(`[data-k="${k}"]`,p)||$(`[data-v="${k}"]`,p))?.focus();
  const dup=known(h.n),has=dup&&s.subs.some(x=>x.n==dup[0]);p.inert=!!dup;p.style.opacity=dup?.4:'';if(dup){o.innerHTML=`<p class="hint">${has?`${dup[0]} est déjà dans la liste`:`Déjà dans ton plan, ${eur(dup[2])} le ${dup[3]}`}</p><div class="pair"><button class="btn pri" data-a="count" ${has?'disabled':''}>L’ajouter ici</button></div>`;return}
  const miss=h.err&&(!c?'Il manque le montant':!h.n.trim()?'Il manque le nom':'');o.innerHTML=`<p class="hint" ${miss?'role="alert"':''}>${miss||(c?h.f==1?`${eur(c*12)} par an`:`${eur(Math.round(c/12))} par mois en moyenne`:'')}</p><div class="pair"><button class="btn pri" data-a="newok">Ajouter au plan</button></div>`}
 close(){if(!this.sh)return;const r=this.sh.ret;this.sh=null;$$('dialog,.scrim',this.el).forEach(x=>x.remove());$$('[inert]',this.el).forEach(x=>x.inert=false);if(r?.isConnected)r.focus({preventScroll:true})}
}
window.phone=new App($('#phone'),false);window.desk=new App($('#desk'),true);
$$('[data-scen]').forEach(b=>b.onclick=()=>{phone.load(b.dataset.scen);desk.load(b.dataset.scen);$$('[data-scen]').forEach(x=>x.setAttribute('aria-pressed',x==b))});
$$('[data-try]').forEach(b=>b.onclick=()=>{const t=b.dataset.try;$(`[data-scen=${t=='two'?'many':'today'}]`).click();$('#phone').scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'});
 if(t=='month')phone.pick(3);if(t=='without')phone.act('try','net');if(t=='two'){phone.act('try','jou');phone.act('try','spo')}if(t=='price'){phone.act('open','net');phone.act('price','net')}if(t=='new')phone.act('new')});
const fit=()=>{const w=$('.deskwrap').clientWidth;desk.zoom=$('#desk').style.zoom=Math.max(.5,Math.min(1,w/1240))};const deskRO=new ResizeObserver(fit);deskRO.observe($('.deskwrap'));fit();
}
