{
const NB=' ',$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const grp=n=>String(n).replace(/\B(?=(\d{3})+$)/g,NB);
// money is integer cents
const eur=(c,full)=>{const a=Math.abs(c),e=Math.floor(a/100),r=a%100;return (c<0?'−':'')+grp(e)+(r||full?','+String(r).padStart(2,'0'):'')+NB+'€'};
const sgn=c=>(c>0?'+':'')+eur(c),sum=a=>a.reduce((x,y)=>x+y,0);
const ic=n=>`<span class="i" aria-hidden="true">${n}</span>`;
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE='cubic-bezier(.2,0,0,1)',OUT='cubic-bezier(.3,0,.8,.15)';
const DAY=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'],MON=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'],MS=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
// days count from today, 10 December 2026
const date=k=>new Date(2026,11,10+k),nth=d=>d.getDate()==1?'1er':d.getDate(),short=k=>{const d=date(k);return nth(d)+NB+MS[d.getMonth()]},long=k=>k==0?'Aujourd’hui':k==-1?'Hier':(t=>t[0].toUpperCase()+t.slice(1))(`${DAY[date(k).getDay()]} ${nth(date(k))} ${MON[date(k).getMonth()]}`);
const END=25,BACK=30;
// months count from December 2026
const mon=(i,y=1)=>{const m=(11+i)%12,yr=2026+Math.floor((11+i)/12);return MS[m]+(y?NB+yr:'')};

const start=()=>({
 day:[{id:'cc',n:'Compte courant',i:'account_balance',b:148235,ok:'29 nov.',home:1},{id:'tr',n:'Titres-resto',i:'restaurant',b:14350,ok:'5 déc.',home:1,c:'menthe',box:'menthebox'},{id:'es',n:'Espèces',i:'payments',b:4000,ok:'28 nov.',home:1,c:'olive',box:'olivebox'}],
 sav:[{id:'la',n:'Livret A',i:'savings',b:620000,ok:'15 nov.',home:0}],
 pots:[{id:'v',n:'Voyage',i:'flight',b:180000,goal:300000,by:6,m:20000,owed:18000},{id:'e',n:'Épargne générale',i:'savings',b:408000,m:10000},{id:'a',n:'Assurance auto',i:'directions_car',b:11668,goal:35000,by:7,m:2917,bill:1}],
 loans:[{id:'auto',n:'Prêt auto',left:324000,m:21600,from:1,total:48,day:10},{id:'etu',n:'Prêt étudiant',left:123500,m:9500,from:0,total:36,day:15}],
 next:{cc:[[0,'Électricité',-6800],[2,'Téléphone',-1599],[5,'Netflix',-1349],[5,'Prêt étudiant',-9500],[18,'Vers Assurance auto',-2917]],tr:[],es:[],cj:[]},
 rest:{cc:18710,tr:9070,es:0,cj:21000},
 past:{cc:[[0,'Prêt auto',-21600],[0,'Pharmacie',-740],[-1,'Cordonnerie',-1400],[-1,'Animaux',-1290],[-2,'Carburant',-5000],[-2,'Sorties',-3200],[-3,'Cadeaux',-4500],[-3,'Vers Voyage, reste de novembre',-12640],[-4,'Sorties',-4800],[-4,'Quincaillerie',-2110],[-5,'Salaire',240000],[-5,'Loyer',-78000],[-5,'Vers Voyage',-20000],[-5,'Vers Épargne',-10000],[-7,'Hors plan',-1200],[-9,'Billets de train',-18000],[-12,'Vers Assurance auto',-2917],[-13,'Carburant',-3600],[-18,'Cadeaux',-9000],[-19,'Retrait',-5000],[-22,'Sorties',-4850],[-25,'Prêt étudiant',-9500],[-25,'Netflix',-1349],[-27,'Animaux',-3890],[-28,'Téléphone',-1599]],
  tr:[[-1,'Courses',-2200],[-4,'Courses',-4230],[-5,'Titres-restaurant',18000],[-11,'Courses',-3150],[-18,'Courses',-3480],[-25,'Courses',-3620]],es:[[-12,'Marché',-1200],[-19,'Retrait',5000]],cj:[[-5,'Virement',40000],[-6,'Courses',-6240]],
  la:[[-3,'Reste de novembre, Voyage',12640],[-5,'Voyage',20000],[-5,'Épargne',10000],[-12,'Assurance auto',2917],[-25,'Ajustement de solde',312]],ld:[[-25,'Intérêts',180]],v:[[-3,'Reste de novembre',12640],[-5,'Depuis Compte courant',20000]],e:[[-5,'Depuis Compte courant',10000]],a:[[-12,'Depuis Compte courant',2917]]}});
const acc=(s,id)=>[...s.day,...s.sav].find(x=>x.id==id),pot=(s,id)=>s.pots.find(x=>x.id==id);
const SCEN={
 today:start,
 clear(){const s=start();back(s);return s},
 short(){const s=start();s.past.cc.splice(2,0,[-1,'Réparation voiture',-128000]);acc(s,'cc').b-=128000;return s},
 full(){const s=start();back(s);const v=pot(s,'v');v.b+=138000;acc(s,'la').b+=138000;return s},
 many(){const s=start();s.day.push({id:'cj',n:'Compte joint',i:'account_balance',b:81240,ok:'2 déc.',home:0,c:'bleuet',box:'bleubox'});s.sav.push({id:'ld',n:'LDDS',i:'savings',b:150000,ok:'15 nov.',home:0});return s},
 first(){const s=start();s.day=[s.day[0]];s.day[0].ok='';s.sav=[];s.pots=[];s.loans=[];s.past={cc:[]};s.next.cc=s.next.cc.filter(x=>!/Prêt|Assurance/.test(x[1]));return s}};
function back(s){const v=pot(s,'v');if(!v?.owed)return;v.b-=v.owed;acc(s,'la').b-=v.owed;acc(s,'cc').b+=v.owed;s.past.cc.unshift([0,'Depuis Voyage',v.owed]);s.past.v.unshift([0,'Billets de train',-v.owed]);v.owed=0}
const owed=s=>sum(s.pots.map(p=>p.owed||0)),free=(s,a)=>acc(s,a).b-sum(s.pots.map(p=>p.b));
// what an account holds on each day: real before today, planned after
const coming=(s,id)=>[...s.next[id]||[],...(id=='cc'&&owed(s)?[[1,'Repris de Voyage',owed(s)]]:[])].sort((a,b)=>a[0]-b[0]);
const at=(s,id,k)=>{const b=acc(s,id).b;return k<=0?b-sum((s.past[id]||[]).filter(x=>x[0]>k).map(x=>x[2])):b+sum(coming(s,id).filter(x=>x[0]<=k).map(x=>x[2]))-Math.round((s.rest[id]||0)*k/END)};
const fore=(s,id)=>at(s,id,END),low=s=>{for(let k=1;k<=END;k++)if(at(s,'cc',k)<0)return k};
const ahead=p=>p.b-(p.owed||0)+(p.by||6)*p.m+(p.bill?p.m:0),miss=p=>p.goal?Math.max(0,p.goal-ahead(p)):0;
const pays=(l,plus=0)=>Math.ceil(l.left/(l.m+plus)),last=(l,plus)=>l.from+pays(l,plus)-1;
const need=p=>Math.ceil((p.goal-p.b+(p.owed||0))/(p.by||6)/100)*100;
const potSub=p=>!p.goal?`+${eur(p.m)} par mois`:p.b>=p.goal?'objectif atteint':`sur ${eur(p.goal)}`;
const potLine=p=>!p.goal?`+${eur(p.m)} par mois`:p.b>=p.goal?'objectif atteint':miss(p)?`il manquera ${eur(miss(p))} en ${mon(p.by,0)}`:p.bill?`prête en ${mon(p.by,0).replace('juil.','juillet')}`:`prêt en ${mon(p.by,0)}`;

class App{
 constructor(el,wide){this.el=el;this.wide=wide;this.s=start();this.sel=wide?'cc':null;
  el.classList.toggle('wide',wide);
  const nav=[['home','Accueil'],['receipt_long','Activité'],['edit_note','Plan'],['account_balance_wallet','Comptes']],tab=x=>{const on=x[1]=='Comptes';return `<button data-a="nav" ${on?'class="on" aria-current="page"':wide?'':`aria-label="${x[1]}"`}>${ic(x[0])}${wide||on?x[1]:''}${on?'<span class="bdg" aria-hidden="true">1</span>':''}</button>`};
  const add=`<div class="addw"><button class="add" data-a="like" ${wide?'':'aria-label="Ajouter une dépense"'}>${ic('add')}${wide?'Ajouter':''}</button></div>`;
  el.innerHTML=(wide?`<nav class="side" aria-label="Navigation de Pocket"><div class="logo"><i></i>pocket<button class="ib" data-a="nav" aria-label="Masquer la barre latérale">${ic('left_panel_close')}</button></div>${add}${[...nav.slice(0,3),['calendar_view_month','À venir'],nav[3],['bar_chart','Rapports'],['autorenew','Abonnements']].map(tab).join('')}<div class="sp"></div><button data-a="nav">${ic('android')}App Android</button><button data-a="nav">${ic('settings')}Réglages</button></nav>`:'')
  +`<div class="scroll-y"><div class="page"></div></div>`+(wide?'':`<div class="fade"></div><div class="dock"><nav class="tabs" aria-label="Navigation de Pocket">${nav.map(tab).join('')}</nav>${add}</div>`)+`<div class="live" aria-live="polite"></div>`;
  this.page=$('.page',el);this.live=$('.live',el);this.sc=$('.scroll-y',el);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(this.pop&&!e.target.closest('.pop')){this.unpop();if(b?.dataset.a=='menu')return}if(b&&!b.disabled)this.act(b.dataset.a,b.dataset.v,b)});
  el.addEventListener('input',e=>{if(e.target.matches('.amtin input')){e.target.value=e.target.value.replace('.',',').replace(/[^\d,]/g,'').replace(/(,\d{0,2}).*/,'$1').slice(0,9);this.sh.amt=e.target.value;this.out()}});
  el.addEventListener('change',e=>{if(e.target.matches('select')){this.sh[e.target.dataset.k]=e.target.value;this.out()}});
  el.addEventListener('keydown',e=>{if(e.key=='Escape'){if(this.pop){const r=this.pop;this.unpop();r.focus()}else if(this.sh){e.preventDefault();this.close()}else if(this.k)this.read(0)}});
  if(!wide)this.sc.addEventListener('scroll',()=>$('.top',el)?.classList.toggle('cp',this.sc.scrollTop>4),{passive:true});
  this.render()}
 load(k){this.close();this.unpop();this.s=SCEN[k]();this.sel=this.wide?'cc':null;this.open=null;this.plus=0;this.draft=null;this.live.innerHTML='';this.sc.scrollTop=0;this.render()}
 commit(fn,msg){this.hist=JSON.stringify(this.s);fn(this.s);this.render();this.snack(msg,1)}
 snack(t,undo){clearTimeout(this.t);this.live.innerHTML=`<div class="snack"><span>${t}</span>${undo?'<button data-a="undo">Annuler</button>':''}</div>`;if(!calm())$('.snack',this.live).animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:220,easing:EASE});this.t=setTimeout(()=>this.live.innerHTML='',7000)}

 slips(){const s=this.s,k=low(s),L=[];
  if(owed(s))L.push(['voyage',`Reprendre ${eur(owed(s))}`,'de la poche Voyage','C’est fait','taken']);
  if(k)L.push(['low','Compte courant trop juste',`à partir du ${short(k)}`,s.pots.length?'Virer':'Voir',s.pots.length?'cover':'sel']);
  const first=L.findIndex(x=>x[0]==this.front);if(first>=0)L.push(...L.splice(first,1));
  return L.length?`<div class="slips" role="group" aria-label="À faire, ${L.length}">${L.map((x,i)=>i<L.length-1?`<button class="slip back" data-a="front" data-v="${x[0]}"><b>${x[1]}</b></button>`:`<div class="slip" data-s="${x[0]}"><button class="tx" data-a="${x[0]=='voyage'?'tv':'sel'}" data-v="cc" aria-haspopup="${x[0]=='voyage'?'dialog':'false'}"><b>${x[1]}</b><span class="sub">${x[2]}</span></button><button class="btn ton" data-a="${x[4]}" data-v="cc">${x[3]}</button></div>`).join('')}</div>`:''}

 // the current account's path: ink up to today, pencil after
 chart(){const s=this.s,from=s.past.cc.length?-BACK:0,W=358,H=from<0?116:64,x0=from<0?0:65,P=[];for(let k=from;k<=END;k++)P.push(at(s,'cc',k));
  const hi=Math.max(...P),lo=Math.min(0,...P),X=k=>x0+(k-from)/(END-from)*(W-x0),y0=from<0?10:34,Y=v=>y0+(hi-v)/(hi-lo)*(H-y0-4),pt=k=>P[k-from];this.geo={from,X,Y,W,H,x0};
  const line=(a,b)=>{let d=`M${X(a).toFixed(1)} ${Y(pt(a)).toFixed(1)}`;for(let k=a+1;k<=b;k++)d+=`H${X(k).toFixed(1)}V${Y(pt(k)).toFixed(1)}`;return d};
  const real=line(from,0),plan=line(0,END),g='g'+(this.wide?'w':'p'),px=k=>X(k)/W*100+'%',top=Math.min(...P.slice(-from+9).map(Y));
  return `<div class="chart" style="height:${H}px" role="slider" tabindex="0" aria-label="Compte courant, jour par jour" aria-valuemin="${from}" aria-valuemax="${END}" aria-valuenow="0" aria-valuetext="Aujourd’hui, ${eur(pt(0),1)}"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>${from<0?`<path d="${real}V${H}H0Z" fill="url(#${g})"/><path d="${real}" class="ln"/>`:''}${lo<0?`<path d="M${X(0)} ${Y(0)}H${W}" stroke="#fff" stroke-opacity=".45" vector-effect="non-scaling-stroke"/>`:''}<path d="${plan}" class="ln pl"/></svg>
  <i class="dot" style="left:${px(0)};top:${Y(pt(0))}px"></i><i class="cur" hidden></i><span class="endv n p" style="top:${Math.max(0,top-27)}px">${eur(pt(END),1)}</span></div>
  <div class="ax"><span aria-hidden="true">${from<0?short(from):''}</span><span class="td" aria-hidden="true" style="left:${px(0)}">aujourd’hui</span><span aria-hidden="true">${short(END)}</span><span class="what"></span></div>`}
 read(k){const g=this.geo,s=this.s,c=$('.chart',this.page);if(!c)return;k=Math.max(g.from,Math.min(END,k));this.k=k;const v=at(s,'cc',k),ops=k<=0?s.past.cc.filter(x=>x[0]==k):coming(s,'cc').filter(x=>x[0]==k||k==1&&!x[0]),cur=$('.cur',c);
  cur.hidden=!k;cur.style.left=g.X(k)/g.W*100+'%';cur.style.top=g.Y(v)+'px';$('.front',this.page).classList.toggle('rd',!!k);
  $('.who',this.page).textContent=k?long(k):acc(s,'cc').n;const big=$('.bal',this.page);big.innerHTML=this.fig(v);big.classList.toggle('p',k>0);
  $('.what',this.page).textContent=!k?'':ops.length?ops.slice(0,2).map(x=>x[1]+' '+sgn(x[2])).join(', ')+(ops.length>2?` et ${ops.length-2} de plus`:''):k>0?'Dépenses du plan':'Aucun mouvement';
  c.setAttribute('aria-valuenow',k);c.setAttribute('aria-valuetext',`${long(k)}, ${k>0?'prévu ':''}${eur(v,1)}`)}
 fig(c){return (c<0?'−':'')+grp(Math.floor(Math.abs(c)/100))+`<small>,${String(Math.abs(c)%100).padStart(2,'0')}${NB}€</small>`}
 wire(){const c=$('.chart',this.page);if(!c)return;const k=e=>{const r=c.getBoundingClientRect(),g=this.geo;return Math.round(((e.clientX-r.left)/r.width*g.W-g.x0)/(g.W-g.x0)*(END-g.from)+g.from)},ms=e=>e.pointerType=='mouse';let x=null,on=0;
  c.addEventListener('pointerdown',e=>{if(ms(e))this.read(k(e));else{x=e.clientX;on=0}});
  c.addEventListener('pointermove',e=>{if(ms(e))this.read(k(e));else if(x!=null&&(on||Math.abs(e.clientX-x)>6)){on=1;this.read(k(e))}});
  c.addEventListener('pointerup',e=>{if(ms(e)||x==null)return;const n=k(e);this.read(on||n==this.k?0:n);x=null});
  c.addEventListener('pointercancel',()=>{x=null;this.read(0)});c.addEventListener('pointerleave',e=>{if(ms(e))this.read(0)});
  c.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,PageUp:7,PageDown:-7}[e.key];if(d||e.key=='Home'||e.key=='End'){e.preventDefault();this.read(d?(this.k||0)+d:e.key=='Home'?this.geo.from:END)}});
  c.addEventListener('blur',()=>this.read(0))}

 shape(p,cls=''){const f=p.goal?Math.min(1,p.b/p.goal)*100:100,a=cls&&p.goal?Math.min(100,ahead(p)/p.goal*100):0;return `<span class="pb ${cls} ${p.goal&&p.b>=p.goal?'done':''}">${a>f?`<i class="fu" style="height:${a}%"></i>`:''}<i class="fl" style="height:${f}%"></i>${ic(p.i)}</span>`}
 over(){const s=this.s,sel=this.wide?this.sel:null,on=id=>sel==id?'aria-current="true"':'',chev=ic('chevron_right');
  const rest=s.sav.length&&s.pots.length?free(s,'la'):0,one=s.sav.length==1?s.sav[0]:null;
  const day=`<div class="pk">${this.slips()}<div class="front ${s.day.length>1?'':'solo'}"><button class="hb" data-a="sel" data-v="cc" ${on('cc')} aria-label="Compte courant, ${eur(acc(s,'cc').b,1)}. Ouvrir le compte"><span class="who">Compte courant</span><span class="bal">${this.fig(acc(s,'cc').b)}</span>${chev}</button>${this.chart()}${s.day.length>1?`<div class="al">${s.day.slice(1).map(a=>`<button data-a="sel" data-v="${a.id}" ${on(a.id)}>${ic(a.i)}<span class="nm">${a.n}</span><b class="n">${eur(a.b,1)}</b>${chev}</button>`).join('')}</div><p class="all"><b>${eur(sum(s.day.map(a=>a.b)),1)}</b> en tout</p>`:''}</div></div>`;
  const tile=p=>`<button class="pot" data-a="sel" data-v="${p.id}" ${on(p.id)} aria-label="Poche ${p.n}, ${eur(p.b,1)}, ${potSub(p)}">${this.shape(p)}<span>${p.n}</span><b>${eur(p.b)}</b><em>${potSub(p)}</em></button>`;
  const hd=(t,v,x)=>x?`<button class="shd" data-a="sel" data-v="${x.id}" ${on(x.id)} aria-label="${t}, ${x.n}, ${v}. Ouvrir"><h4>${t}</h4><span>${x.n}</span><b>${v}</b>${chev}</button>`:`<header class="shd"><h4>${t}</h4><b>${v}</b></header>`;
  const pots=s.pots.length?`<div class="pots">${s.pots.map(tile).join('')}</div>${rest>0?`<div class="loose"><span><b>${eur(rest)}</b> sans poche</span><button class="btn ton" data-a="sort">Répartir</button></div>`:''}`:'';
  const sav=s.sav.length?`<section class="sec">${hd('Épargne',eur(sum(s.sav.map(a=>a.b))),one)}${one?pots:s.sav.map(a=>`<button class="srow" data-a="sel" data-v="${a.id}" ${on(a.id)}>${ic(a.i)}<span>${a.n}</span><b class="n">${eur(a.b,1)}</b>${chev}</button>${a.id=='la'?pots:''}`).join('')}</section>`
   :`<section class="sec"><header class="shd"><h4>Épargne</h4></header><button class="empty" data-a="form"><span class="pb none">${ic('add')}</span><span><b>Créer une poche</b>Mets de côté, projet par projet.</span></button></section>`;
  const loan=l=>{const op=this.open==l.id,pl=op?this.plus||0:0,n=pays(l,pl);return `<li class="line ${op?'open':''}" style="--c:var(--ardoise)"><button class="bar" data-a="open" data-v="${l.id}" aria-expanded="${op}" aria-label="${l.n}, reste ${eur(l.left)}, fini en ${mon(last(l))}"><span class="mk" style="width:${100-l.left/(l.total*l.m)*100}%"></span>${ic(l.id=='auto'?'directions_car':'school')}<span class="nm">${l.n}</span><span class="end w">${mon(last(l))}</span></button>${op?`<div class="more"><div><p class="left">Il reste <b>${eur(l.left)}</b> à rembourser</p><p class="q">Et si tu payais chaque mois</p><div class="seg" role="group" aria-label="Montant par mois">${[0,5000,10000].map(x=>`<button data-a="plus" data-v="${x}" aria-pressed="${pl==x}">${eur(l.m+x)}</button>`).join('')}</div><p class="res" aria-live="polite">Fini en <b>${mon(last(l,pl))}</b>${pl?`, ${pays(l)-n} mois plus tôt`:`, après ${n} paiements`}</p><div class="acts"><button class="btn ton" data-a="form">Corriger le reste</button><button class="btn txt" data-a="nav">Paiements</button></div></div></div>`:''}</li>`};
  const loans=s.loans.length?`<section class="sec">${hd('Prêts',eur(sum(s.loans.map(l=>l.left))))}<ul class="lines">${s.loans.map(loan).join('')}</ul></section>`:'';
  return day+sav+loans}

 // one layout for what is coming and what is done: day, name, amount
 rows(L,plan){const w=k=>k==0?'aujourd’hui':k==-1?'hier':short(k);return L.map((x,i)=>`<li ${i&&L[i-1][0]===x[0]?'class="same"':''}><time>${x[0]==null||i&&L[i-1][0]===x[0]?'':w(x[0])}</time><span>${x[1]}</span><b class="n ${plan?'p':''}">${sgn(x[2])}</b></li>`).join('')}
 hist2(id){const L=this.s.past[id]||[];return L.length?`<h5>Passé</h5><ul class="mv pcl">${this.rows(L.slice(0,10))}</ul>${L.length>10?'<button class="btn txt all2" data-a="nav">Voir tout</button>':''}`:'<h5>Passé</h5><p class="cap" style="margin:0">Tes opérations s’afficheront ici.</p>'}
 detail(){const s=this.s,id=this.sel,p=pot(s,id),a=p||acc(s,id);
  const head=this.wide?`<div class="dt"><h4 tabindex="-1">${a.n}</h4><button class="ib" data-a="menu" data-v="${p?'pot':'acc'}" aria-label="Plus d’actions" aria-haspopup="menu">${ic('more_vert')}</button></div>`:`<div class="top dtop"><button class="ib" data-a="back" aria-label="Retour aux comptes">${ic('arrow_back')}</button><h4 tabindex="-1">${a.n}</h4><button class="ib" data-a="menu" data-v="${p?'pot':'acc'}" aria-label="Plus d’actions" aria-haspopup="menu">${ic('more_vert')}</button></div>`;
  if(p){const m=this.draft??p.m,q={...p,m},ms=miss(q),done=p.goal&&p.b>=p.goal,by=mon(p.by||6,0).replace('juil.','juillet'),diff=m-p.m,nd=ms&&need(p);
   const say=done?'Objectif atteint':p.goal&&!ms?`<b>${eur(p.goal)}</b> en ${by}, objectif atteint`:`<b>${eur(ahead(q))}</b> en ${by}`;
   return `${head}<div class="ph">${this.shape(q,'xl')}<div><b>${eur(p.b)}</b>${p.goal?`<span>sur ${eur(p.goal)}</span>`:''}${p.owed?`<span>dont ${eur(p.owed)} à reprendre</span>`:''}</div></div>
   <div class="step"><span>Chaque mois</span><button data-a="m-" aria-label="10 € de moins" ${m<1000?'disabled':''}>${ic('remove')}</button><b class="n p" aria-live="polite">${eur(m)}</b><button data-a="m+" aria-label="10 € de plus">${ic('add')}</button></div>
   <div class="say"><p aria-live="polite">${say}</p>${!diff&&nd?`<button class="btn txt" data-a="aim">Viser ${eur(p.goal)}</button>`:''}</div>${diff?`<p class="cap" style="margin:0">${eur(Math.abs(diff))} de ${diff>0?'moins':'plus'} à dépenser par mois, dès janvier</p><div class="acts"><button class="btn pri" data-a="keep">Garder ${eur(m)}</button><button class="btn txt" data-a="drop">Annuler</button></div>`:`<div class="acts"><button class="btn ton" data-a="like">Payer avec cette poche</button></div>`}${this.hist2(id)}`}
  const day=s.day.includes(a),R=day?coming(s,id):[],rest=s.rest[id]||0;
  const bd=!day&&id=='la'&&s.pots.length?`<h5>Dans ce livret</h5><ul class="mv">${s.pots.map(x=>`<li><button data-a="sel" data-v="${x.id}"><span>${x.n}</span><b class="n">${eur(x.b,1)}</b></button></li>`).join('')}${free(s,id)>0?`<li><button data-a="sort"><span>Sans poche</span><b class="n">${eur(free(s,id),1)}</b></button></li>`:''}</ul>`:'';
  return `${head}<p class="dbig">${this.fig(a.b)}</p>${a.ok?`<p class="cap" style="margin:0">vérifié ${a.ok=='aujourd’hui'?a.ok:'le '+a.ok}</p>`:''}<div class="acts"><button class="btn ton" data-a="fix" data-v="${id}">Corriger le solde</button>${id=='tr'?'':`<button class="btn txt" data-a="move" data-v="${id}">Virement</button>`}</div>${bd}
  ${R.length||rest?`<h5 class="two"><span>D’ici au 4 janvier</span><b class="p">${eur(fore(s,id),1)}</b></h5><ul class="mv pcl">${this.rows([...R,...(rest?[[null,id=='tr'?'Courses prévues':'Dépenses du plan',-rest]]:[])],1)}</ul>`:''}${this.hist2(id)}`}

 render(){const ae=document.activeElement,key=this.el.contains(ae)&&ae.dataset.a?`[data-a="${ae.dataset.a}"]${ae.dataset.v?`[data-v="${ae.dataset.v}"]`:''}`:null,st=this.sc.scrollTop;
  const top=`<div class="top ${!this.wide&&st>4?'cp':''}"><div class="mh"><b>Comptes</b><small>Soldes au 10 déc.</small></div><button class="btn ton" data-a="menu" data-v="add" aria-haspopup="menu">${ic('add')}Ajouter${ic('expand_more')}</button></div>`;
  const d=!this.wide&&this.sel;this.el.classList.toggle('in-detail',!!d);this.k=0;
  this.page.innerHTML=this.wide?`${top}<div class="cols"><div class="lf">${this.over()}</div><aside class="pane" aria-label="Détail">${this.detail()}</aside></div>`:d?this.detail():top+this.over();
  $('.bdg',this.el).hidden=!owed(this.s);this.wire();
  if(key&&!this.sh)$(key,this.page)?.focus({preventScroll:true})}
 grow(fn,sel){const w=$(sel,this.page)?.getBoundingClientRect().width;fn();const x=$(sel,this.page);if(x&&w&&!calm()){const n=x.getBoundingClientRect().width;if(n!=w)x.animate([{width:w+'px'},{width:n+'px'}],{duration:300,easing:EASE})}}
 go(id){const from=this.sel,d=this.wide?0:id?1:-1;if(!this.wide&&!from&&id)this.keep=this.sc.scrollTop;this.sel=id;this.draft=null;const prev=this.via;this.via=id&&from&&!this.wide?from:null;this.sc.scrollTop=0;this.render();if(!id)this.sc.scrollTop=this.keep||0;const p=this.wide?$('.pane',this.page):this.page;
  if(!calm())p.animate([{opacity:0,transform:`translateX(${d*30}px)`},{opacity:1,transform:'none'}],{duration:this.wide?150:220,easing:EASE});
  if(!this.wide)(id?$('.dtop h4',this.page):$(`[data-v="${from}"]`,this.page))?.focus({preventScroll:true})}
 drop(k,fn){const x=$(`[data-s="${k}"]`,this.el);if(!x||calm())return fn();x.style.pointerEvents='none';x.animate([{transform:'none'},{transform:'translateY(100px)'}],{duration:150,easing:OUT,fill:'forwards'}).onfinish=fn}

 act(a,v,b){const s=this.s;if(!['menu'].includes(a))this.unpop();
  if(a=='sel'){if(this.sh)this.close();if(this.wide){if(v!=this.sel){const st=this.sc.scrollTop;this.go(v);this.sc.scrollTop=st}}else this.go(v)}
  if(a=='back')this.go(this.via||null);
  if(a=='open'){const was=$('.line.open .more',this.page);this.plus=0;this.open=this.open==v?null:v;const go=()=>{this.render();const x=$('.more',this.page);if(x&&!calm())x.animate([{height:0,opacity:0},{height:x.offsetHeight+'px',opacity:1}],{duration:193,easing:EASE})};if(was&&!this.open&&!calm())was.animate([{height:was.offsetHeight+'px',opacity:1},{height:0,opacity:0}],{duration:150,easing:EASE}).onfinish=go;else go()}
  if(a=='plus')this.grow(()=>{this.plus=+v;this.render()},'.none-such');
  if(a=='m+'||a=='m-'){const p=pot(s,this.sel),c=this.draft??p.m;this.draft=Math.max(0,a=='m+'?Math.floor(c/1000)*1000+1000:Math.ceil(c/1000)*1000-1000);this.render()}
  if(a=='aim'){this.draft=need(pot(s,this.sel));this.render();$('[data-a=keep]',this.page).focus({preventScroll:true})}
  if(a=='drop'){this.draft=null;this.render();$('[data-a="m+"]',this.page).focus()}
  if(a=='keep'){const m=this.draft,id=this.sel;this.draft=null;this.commit(s=>pot(s,id).m=m,`${eur(m)} par mois dès janvier`)}
  if(a=='front'){this.front=v;this.render();const x=$('[data-s]',this.page);if(!calm())x.animate([{transform:'translateY(24px)'},{transform:'none'}],{duration:193,easing:EASE})}
  if(a=='taken'){const c=owed(s);this.close();this.drop('voyage',()=>this.commit(back,`${eur(c)} sur ton compte courant`))}
  if(a=='ignore'){this.close();this.drop('voyage',()=>this.commit(s=>pot(s,'v').owed=0,'Virement ignoré. Les billets de train comptent en décembre.'))}
  if(a=='tv')this.sheet({t:'tv'});
  if(a=='cover'){const m=-Math.min(...Array.from({length:END},(_,k)=>at(s,'cc',k+1)));this.sheet({t:'move',from:'e',to:'cc',amt:String(Math.ceil(m/5000)*50)})}
  if(a=='move')this.sheet({t:'move',from:s.sav.find(x=>x.id==v)?'free':v,to:v=='cc'?(s.pots[0]?'v':'cc'):'cc',amt:''});
  if(a=='fix')this.sheet({t:'fix',v,amt:eur(acc(s,v).b,1).replace(/[^\d,]/g,'')});
  if(a=='sort')this.sheet({t:'sort',amt:eur(free(s,'la'),1).replace(/[^\d,]/g,'')});
  if(a=='fixok'){const c=this.cents(),v=this.sh.v;this.close();this.commit(s=>{const x=acc(s,v),d=c-x.b;x.b=c;x.ok='aujourd’hui';if(d)(s.past[v]??=[]).unshift([0,'Ajustement de solde',d])},c==acc(s,v).b?'Solde vérifié':`Solde corrigé, ajustement de ${sgn(c-acc(s,v).b)}`)}
  if(a=='sortok'){const c=this.cents();this.close();this.commit(s=>{pot(s,v).b+=c;(s.past[v]??=[]).unshift([0,'Rangé depuis le livret',c])},`${eur(c)} dans ${pot(s,v).n}`)}
  if(a=='moveok'){const c=this.cents(),{from,to}=this.sh;this.close();this.commit(s=>{for(const [id,x] of [[from,-c],[to,c]]){const p=pot(s,id);if(p)p.b+=x;const A=p||id=='free'?acc(s,'la'):acc(s,id);A.b+=x;if(id!='free')(s.past[id]??=[]).unshift([0,x<0?'Vers '+this.name(to):'Depuis '+this.name(from),x])}},`${eur(c)} vers ${this.name(to)}`)}
  if(a=='undo'){this.s=JSON.parse(this.hist);this.live.innerHTML='';this.render()}
  if(a=='star'){const x=acc(s,this.sel);this.commit(s=>{acc(s,x.id).home^=1},x.home?'Retiré de l’accueil':'Ajouté à l’accueil')}
  if(a=='menu')this.menu(b,v);if(a=='x')this.close();
  if(a=='key'){const i=$('.amtin input',this.el);let t=this.sh.amt;if(this.sh.fresh){t='';this.sh.fresh=0}t=v=='<'?t.slice(0,-1):v==','?(t.includes(',')?t:(t||'0')+','):(t+v).replace(/^0(?=\d)/,'').replace(/(,\d\d).*/,'$1').slice(0,9);this.sh.amt=i.value=t;this.out()}
  if(a=='form')this.snack('Le formulaire actuel s’ouvre ici');
  if(a=='like')this.snack('S’ouvre comme sur l’accueil');
  if(a=='nav'&&!b.classList.contains('on'))this.snack('Pas dans ce prototype')}
 name(id){return id=='free'?'Livret A':(pot(this.s,id)||acc(this.s,id)).n}
 cents(){const [e,c='']=(this.sh.amt||'0').split(',');return (+e||0)*100+ +(c.padEnd(2,'0')||0)}
 unpop(){if(!this.pop)return;this.pop.removeAttribute('aria-expanded');$('.pop',this.el)?.remove();this.pop=null}
 menu(b,v){if(this.pop){this.unpop();return}const a=acc(this.s,this.sel),I={add:[['account_balance','Un compte','form'],['savings','Une poche','form'],['request_quote','Un prêt','form']],pot:[['swap_horiz','Virement','move'],['edit_note','Modifier','form'],['inventory_2','Archiver','form']],acc:[...(a&&a.id!='cc'?[[a.home?'check_box':'check_box_outline_blank','Visible à l’accueil','star']]:[]),['edit_note','Modifier','form'],['inventory_2','Archiver','form']]}[v];
  const m=document.createElement('div');m.className='pop';m.setAttribute('role','menu');m.innerHTML=I.map(x=>`<button role="menuitem" data-a="${x[2]}" data-v="${this.sel||''}">${ic(x[0])}${x[1]}</button>`).join('');b.after(m);b.setAttribute('aria-expanded','true');this.pop=b;$('button',m).focus({preventScroll:true});
  m.addEventListener('keydown',e=>{const B=$$('button',m),i=B.indexOf(document.activeElement),d={ArrowDown:1,ArrowUp:-1}[e.key];if(d){e.preventDefault();B[(i+d+B.length)%B.length].focus()}})}

 sheet(o){this.close();this.sh={...o,ret:document.activeElement,fresh:!!o.amt};const d=document.createElement('dialog'),id='h'+(this.wide?'w':'p');d.setAttribute('aria-labelledby',id);d.tabIndex=-1;const amt=o.amt!=null;
  const T={tv:'De Voyage à Compte courant',fix:'Solde à ta banque',sort:'Ranger dans une poche',move:'Virement'}[o.t];
  d.innerHTML=`<div class="dh"><h4 id="${id}">${T}</h4><button class="ib" data-a="x" aria-label="Fermer">${ic('close')}</button></div>${amt?`<label class="amtin"><span class="sr">Montant en euros</span><input id="amt-${id}" inputmode="${this.wide?'decimal':'none'}" autocomplete="off" placeholder="0" size="3" value="${o.amt}"><span>€</span></label>`:''}<div class="outp"></div>${amt?`<div class="keys">${[1,2,3,4,5,6,7,8,9,',',0,'<'].map(k=>`<button data-a="key" data-v="${k}" ${k=='<'?'aria-label="Effacer"':''}>${k=='<'?ic('backspace'):k}</button>`).join('')}</div>`:''}`;
  const sc=document.createElement('div');sc.className='scrim';sc.dataset.a='x';this.el.append(sc,d);$$(':scope>:not(.scrim,dialog,.live)',this.el).forEach(x=>x.inert=true);this.out();d.show();(amt?$('input',d):d).focus({preventScroll:true});if(amt&&this.wide)$('input',d).select();
  if(!calm())d.animate(this.wide?[{opacity:0,scale:.96},{opacity:1,scale:1}]:[{transform:'translateY(60%)'},{transform:'none'}],{duration:280,easing:'cubic-bezier(.2,.9,.3,1)'})}
 close(){if(!this.sh)return;const r=this.sh.ret;this.sh=null;$$('dialog,.scrim',this.el).forEach(x=>x.remove());$$('[inert]',this.el).forEach(x=>x.inert=false);if(r?.isConnected)r.focus({preventScroll:true})}
 out(){$('.amtin',this.el)?.classList.toggle('lg',(this.sh.amt||'').length>6);const o=$('.outp',this.el),s=this.s,h=this.sh,c=h.amt!=null?this.cents():0,ae=document.activeElement,k=o.contains(ae)&&ae.id;
  if(h.t=='tv')o.innerHTML=`<ul class="mv"><li class="e"><span>Billets de train</span><b class="n p">${eur(owed(s))}</b></li><li><span>Payés avec la poche</span><span>le 1er décembre</span></li></ul><div class="pair"><button class="btn pri" data-a="taken">C’est fait</button><button class="btn txt" data-a="ignore">Ignorer</button></div>`;
  if(h.t=='fix'){const d=c-acc(s,h.v).b;o.innerHTML=`<p class="hint">${d?`Ajustement de ${sgn(d)}, hors budget`:'Le même que dans Pocket'}</p><div class="pair"><button class="btn pri" data-a="fixok">${d?'Corriger le solde':'C’est le bon'}</button></div>`}
  if(h.t=='sort'){const f=free(s,'la');o.innerHTML=`<p class="hint">${c>f?`Il n’y a que ${eur(f)} à ranger`:'Rien à faire à ta banque'}</p><div class="chips" style="--c:var(--mimosa)">${s.pots.map(p=>`<button data-a="sortok" data-v="${p.id}" ${c&&c<=f?'':'disabled'}>${ic(p.i)}${p.n}</button>`).join('')}</div>`}
  if(h.t=='move'){const L=[...s.day.filter(a=>a.id!='tr').map(a=>[a.id,a.n]),...s.pots.map(p=>[p.id,'Poche '+p.n]),...(s.sav.length&&free(s,'la')>0?[['free','Livret A, sans poche']]:[])],n=this.wide?'w':'p',box=(k,t)=>`<label class="pick"><span>${t}</span><select id="${k}-${n}" data-k="${k}">${L.map(x=>`<option value="${x[0]}" ${h[k]==x[0]?'selected':''}>${x[1]}</option>`).join('')}</select>${ic('expand_more')}</label>`,has=h.from=='free'?free(s,'la'):(pot(s,h.from)||acc(s,h.from)).b,bad=h.from==h.to?'Choisis deux endroits différents':c>has?`Il n’y a que ${eur(has)}`:'';
   o.innerHTML=`${box('from','De')}${box('to','Vers')}<p class="hint" aria-live="polite">${bad||(c&&h.to=='cc'?`Compte courant au 4 janvier : ${eur(fore(s,'cc')+c)}`:'')}</p><div class="pair"><button class="btn pri" data-a="moveok" ${c&&!bad?'':'disabled'}>Noter le virement</button></div>`}
  if(k)$('#'+k,o)?.focus({preventScroll:true})}
}
window.phone=new App($('#phone'),false);window.desk=new App($('#desk'),true);
$$('[data-scen]').forEach(b=>b.onclick=()=>{phone.load(b.dataset.scen);desk.load(b.dataset.scen);$$('[data-scen]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.scen==b.dataset.scen))});
$$('[data-try]').forEach(b=>b.onclick=e=>{e.stopPropagation();$('[data-scen=today]').click();$('#phone').scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'});const t=b.dataset.try;
 if(t=='path')return phone.read(-5);if(t=='pot')return phone.go('v');if(t=='sort')return phone.act('sort');if(t=='loan'){phone.act('open','auto');phone.sc.scrollTop=9999}});
const fit=()=>{const w=$('.deskwrap').clientWidth;$('#desk').style.zoom=Math.max(.5,Math.min(1,w/1240))};const deskRO=new ResizeObserver(fit);deskRO.observe($('.deskwrap'));fit();
}
