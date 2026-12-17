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

// the app's own example: what was planned (p) and what happened (r), from July to December
const six=v=>Array(6).fill(v),L=(id,n,k,i,col,p,r)=>({id,n,k,i,col,p:Array.isArray(p)?p:six(p),r:r||(Array.isArray(p)?[...p]:six(p))});
const start=()=>({m:[6,7,8,9,10,11],st:['ok','ok','ok','ok','ok','now'],inc:six(258000),
 sent:[14000,0,9500,23100,12640,0],late:{4:-1200},marge:58235,planned:{},
 lines:[L('loyer','Loyer','fix','home','ardoise',78000),L('elec','Électricité','fix','home','ardoise',6800,[6800,6800,6800,6800,7120,0]),L('auto','Prêt auto','fix','directions_car','ardoise',21600),L('etu','Prêt étudiant','fix','school','ardoise',9500,[9500,9500,9500,9500,9500,0]),L('tel','Téléphone','fix','subscriptions','lilas',1599,[1599,1599,1599,1599,1599,0]),L('net','Netflix','fix','subscriptions','lilas',1349,[1349,1349,1349,1349,1349,0]),
 L('courses','Courses','day','shopping_cart','menthe',[15500,15500,15000,15500,15000,15500],[15500,15500,15000,15500,14130,6430]),L('cad','Cadeaux','day','redeem','pivoine',[12000,12000,12000,12000,12000,15000],[12000,12000,12000,12000,9000,4500]),L('carb','Carburant','day','directions_car','bleuet',8000,[8000,8000,8000,8000,7200,5000]),L('sort','Sorties','day','wine_bar','abricot',6000,[6000,6000,6000,6000,4850,8000]),L('ani','Animaux','day','pets','cacao',4000,[4000,4000,4000,4000,3890,1290]),L('coif','Coiffeur','day','content_cut','lagon',2500,[2500,2500,2500,2500,0,0]),
 L('voy','Voyage','sav','flight','mimosa',20000),L('epg','Épargne générale','sav','savings','mimosa',10000),L('prov','Assurance auto','sav','directions_car','mimosa',[0,2917,2917,2917,2917,2917],[0,2917,2917,2917,2917,0])],
 // the totals are the app's; what was bought is invented, except in November and December
 off:[[['Réparation de la voiture',19972],['Concert',13800],['Valise',8990],['Pharmacie',1840],['Pressing',1650],['Parking',900]],
 [['Tente',15900],['Chaussures',13575],['Location de vélos',6200],['Pharmacie',2310],['Parking',1450]],
 [['Lave-linge',42900],['Manteau',13990],['Fournitures',5175],['Pharmacie',3120],['Pressing',1850],['Parking',1000]],
 [['Entretien de la chaudière',13400],['Dentiste',12000],['Livres',5195],['Pharmacie',1990],['Pressing',1700],['Parking',850]],
 [['Lunettes',26400],['Plombier',12765],['Réparation du vélo',8990],['Pressing',1850],['Parking',1200],['Pharmacie',1200]],
 [['Quincaillerie',2110],['Cordonnerie',1400],['Pharmacie',740]]]});
const of=(s,k)=>s.lines.filter(l=>l.k==k),offs=(s,i)=>sum(s.off[i].map(o=>o[1])),closed=s=>s.m.map((_,i)=>i).filter(i=>s.st[i]=='ok');
const real=(s,k,i)=>k=='off'?offs(s,i):sum(of(s,k).map(l=>l.r[i]))+(k=='sav'?s.sent[i]:0),plan=(s,k,i)=>sum(of(s,k).map(l=>l.p[i]));
const spent=(s,i)=>real(s,'fix',i)+real(s,'day',i)+real(s,'off',i),saved=(s,i)=>real(s,'sav',i),kept=(s,i)=>s.inc[i]-spent(s,i)-saved(s,i);
const marge=(s,i)=>s.inc[i]-plan(s,'fix',i)-plan(s,'day',i)-plan(s,'sav',i);
// what comes back outside the plan: the same name in at least three months out of five
const habits=s=>{const C=closed(s),H={},one=[];for(const i of C)for(const [n,v] of s.off[i])(H[n]??=[]).push([i,v]);const R=[];for(const [n,x] of Object.entries(H)){const k=new Set(x.map(y=>y[0])).size;if(k>=3&&k>=C.length*.6)R.push({n,x:x.map(([i,v])=>[i,n,v]),k});else x.forEach(([i,v])=>one.push([i,n,v]))}
 const per=h=>({...h,v:sum(h.x.map(y=>y[2]))/Math.max(1,C.length)});return [...(one.length>=3?[per({n:'Achats ponctuels',one:1,x:one})]:[]),...R.map(per).sort((a,b)=>b.v-a.v)]};
const round=h=>{const q=h.one?1000:500;return Math.max(q,Math.ceil(h.v/q)*q)};
const SCEN={today:start,
 open(){const s=start();s.st[4]='end';s.sent[4]=0;return s},
 over(){const s=start();s.off[3].unshift(['Vétérinaire',29100]);s.sent[3]=0;return s},
 year(){const s=start(),o=[['Opticien',31200],['Ordinateur',34900],['Billets d’avion',41200],['Perceuse',12900],['Canapé',38900],['Vélo',27900]];s.m=[0,1,2,3,4,5,...s.m];s.st=[...Array(6).fill('ok'),...s.st];s.inc=[...six(258000),...s.inc];s.late={10:-1200};for(const l of s.lines){const v=l.id=='prov'?0:l.p[0];l.p=[...six(v),...l.p];l.r=[...six(v),...l.r]}s.off=[...o.map((x,i)=>[x,['Pharmacie',1800+i*130],['Parking',900+i*50]]),...s.off];s.sent=[...six(0),...s.sent];for(let i=0;i<6;i++)s.sent[i]=kept(s,i);return s},
 first(){const s=start();s.st=['now'];return s}};

class App{
 constructor(el,wide){this.el=el;this.wide=wide;this.s=start();this.i=null;this.open=wide?'day':null;this.w={};
  el.classList.toggle('wide',wide);
  const nav=[['home','Accueil'],['receipt_long','Activité'],['edit_note','Plan'],['account_balance_wallet','Comptes']],cur=wide?'Rapports':'Plan',tab=x=>{const on=x[1]==cur;return `<button data-a="nav" ${on?`class="on" ${wide?'aria-current="page"':'aria-current="true"'}`:wide?'':`aria-label="${x[1]}${x[1]=='Comptes'?', 1 virement à faire':''}"`}>${ic(x[0])}${wide||on?x[1]:''}${x[1]=='Comptes'?'<span class="bdg" aria-hidden="true">1</span>':''}</button>`};
  const add=`<div class="addw"><button class="add" data-a="like" ${wide?'':'aria-label="Ajouter une dépense"'}>${ic('add')}${wide?'Ajouter':''}</button></div>`;
  el.innerHTML=(wide?`<nav class="side" aria-label="Navigation de Pocket"><div class="logo"><i></i>pocket<button class="ib" data-a="nav" aria-label="Masquer la barre latérale">${ic('left_panel_close')}</button></div>${add}${[...nav.slice(0,3),['calendar_view_month','À venir'],nav[3],['bar_chart','Rapports'],['autorenew','Abonnements']].map(tab).join('')}<div class="sp"></div><button data-a="nav">${ic('android')}App Android</button><button data-a="nav">${ic('settings')}Réglages</button></nav>`:'')
  +`<div class="scroll-y"><div class="page"></div></div>`+(wide?'':`<div class="fade"></div><div class="dock"><nav class="tabs" aria-label="Navigation de Pocket">${nav.map(tab).join('')}</nav>${add}</div>`)+`<div class="live" aria-live="polite"></div>`;
  this.page=$('.page',el);this.live=$('.live',el);this.sc=$('.scroll-y',el);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled)this.act(b.dataset.a,b.dataset.v,b)});
  el.addEventListener('keydown',e=>{if(e.key!='Escape')return;if(this.sh){e.preventDefault();this.close()}else if(this.i!=null)this.pick(null)});
  if(!wide)this.sc.addEventListener('scroll',()=>$('.top',el)?.classList.toggle('cp',this.sc.scrollTop>4),{passive:true});
  this.render()}
 load(k){this.close();this.s=SCEN[k]();this.i=null;this.open=this.wide?'day':null;this.hab=null;this.w={};this.live.innerHTML='';this.sc.scrollTop=0;this.render()}
 snack(t,undo){clearTimeout(this.tm);this.live.innerHTML=`<div class="snack"><span>${esc(t)}</span>${undo?'<button data-a="undo">Annuler</button>':''}</div>`;if(!calm())$('.snack',this.live).animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:220,easing:EASE});this.tm=setTimeout(()=>this.live.innerHTML='',7000)}
 nm(i){return MON[this.s.m[i]]}

 figure(a){return grp(Math.floor(a/100))+`<small>,${String(a%100).padStart(2,'0')}${NB}€</small>`}
 // one column per month: the planned savings in white, then in yellow what the month had left
 pocket(){const s=this.s,N=s.m.map((_,i)=>i),mx=Math.max(1,...N.map(i=>Math.max(saved(s,i),s.st[i]=='ok'?0:plan(s,'sav',i)))),end=s.st.indexOf('end'),few=N.length<8;
  const slip=end<0?'':`<div class="slips"><div class="slip" data-s="end"><div><b>${cap(this.nm(end))} est à clôturer</b><span class="sub">Il comptera ensuite ici</span></div><button class="btn ton" data-a="nav">Clôturer</button></div></div>`;
  return `<div class="pk">${slip}<div class="front pl rap"><p class="lab"></p><button class="ib clr" data-a="all" aria-label="Revenir à tous les mois">${ic('close')}</button><p class="mar"></p><p class="plus"></p>
  <div class="cols13 mo" role="slider" tabindex="0" aria-label="Mois" aria-valuemin="0" aria-valuemax="${N.length}">${N.map(i=>{const v=saved(s,i)-s.sent[i],g=s.st[i]=='ok'?0:Math.max(0,plan(s,'sav',i)-v);return `<span><em>${g?`<i class="gh" style="height:${g/mx*100}%"></i>`:''}${s.sent[i]?`<i class="mg" data-h="c${i}" style="height:${s.sent[i]/mx*100}%"></i>`:''}<i data-h="s${i}" style="height:${v/mx*100}%"></i></em><small>${few?SHORT[s.m[i]]:INI[s.m[i]]}</small></span>`}).join('')}</div><p class="key"></p></div></div>`}
 head(){const s=this.s,p=$('.front',this.page);if(!p)return;const C=closed(s),i=this.i,r=$('.cols13',p);p.classList.toggle('rd',i!=null);$$('.cols13 span',p).forEach((x,k)=>x.classList.toggle('on',k==i));$('.clr',p).hidden=i==null;
  const v=i==null?sum(C.map(k=>saved(s,k))):saved(s,i),inc=i==null?sum(C.map(k=>s.inc[k])):s.inc[i],left=i==null?sum(C.map(k=>s.sent[k])):s.sent[i],pc=Math.round(v/inc*100),best=C.length>2&&C.every(k=>k==i||saved(s,k)<saved(s,i));
  $('.lab',p).textContent=i==null?`Épargné ${de(this.nm(C[0]))} à ${this.nm(C.at(-1))}`:`Épargné en ${this.nm(i)}`;$('.mar',p).innerHTML=this.figure(v);
  $('.plus',p).textContent=i==null?`${eur(avg(C.map(k=>saved(s,k)),C.length))} par mois, ${pc}${NB}% de tes revenus`:s.st[i]!='ok'?`${s.st[i]=='now'?'En cours':'Pas encore clôturé'}, ${eur(plan(s,'sav',i))} prévus`:`${pc}${NB}% de tes revenus${best?', ton meilleur mois':''}`;
  $('.key',p).innerHTML=left?`<i></i>dont ${eur(left)} ${i==null?'de restes du mois':'de reste du mois'}`:'';
  r.setAttribute('aria-valuenow',i==null?s.m.length:i);r.setAttribute('aria-valuetext',i==null?`tous les mois clôturés, ${eur(v)} épargnés`:`${this.nm(i)}, ${eur(v)} épargnés`)}

 // the same four bars for the whole period, per month, or for one month
 where(){const s=this.s,C=closed(s),i=this.i,S=i==null?C:[i],n=S.length,val=k=>i==null?avg(C.map(x=>real(s,k,x)),n):real(s,k,i),use=k=>avg(C.map(x=>real(s,k,x)),C.length);
  const B=[['fix','À date fixe','event_repeat','ardoise'],['day','Au fil du mois','shopping_cart','menthe'],['off','Hors plan','more_horiz','neu'],['sav','Épargné','savings','mimosa']].map(b=>({k:b[0],n:b[1],i:b[2],c:b[3],v:val(b[0])})).sort((a,b)=>use(b.k)-use(a.k)),mx=Math.max(1,...B.map(b=>b.v)),inc=i==null?avg(C.map(x=>s.inc[x]),n):s.inc[i];
  const sp=sum(S.map(x=>spent(s,x))),k=sum(S.map(x=>kept(s,x))),nx=this.nm(S.at(-1)+1>=s.m.length?S.at(-1):S.at(-1)+1),done=S.every(x=>s.st[x]=='ok'),prev=i>0&&kept(s,i-1)>0&&k<0;
  const foot=[`${eur(i==null?Math.round(sp/n/100)*100:sp)} dépensés${i==null?' par mois':done?'':' jusqu’ici'}`,!done||!k?'':k>0?`${eur(k)} gardés pour ${nx}`:prev?`${eur(-k)} venaient ${de(this.nm(i-1))}`:`${eur(-k)} de plus que tes revenus`].filter(Boolean).join(', ');
  return `<section class="sec wh"><header class="shd"><h4>Où sont passés tes ${eur(inc)}</h4>${i==null?'<span>par mois</span>':''}</header><ul class="lines">${B.map(b=>{const op=this.open==b.k,u=use(b.k),far=i!=null&&done&&Math.abs(b.v-u)>u*.1;return `<li class="line ${op?'open':''}" data-k="${b.k}" style="--c:${b.c=='neu'?'light-dark(#BDBCCB,#5A5B70)':`var(--${b.c})`}"><button class="bar" data-a="open" data-v="${b.k}" aria-expanded="${op}" aria-label="${b.n}, ${eur(b.v)}${i==null?' par mois':''}${far?`, d’habitude ${eur(u)}`:''}"><span class="mk ${b.v>=mx?'full':''}" data-w="${b.k}" style="width:${b.v/mx*100}%"></span>${ic(b.i)}<span class="nm">${b.n}${far?`<small>d’habitude ${eur(u)}</small>`:''}</span><span class="end n">${eur(b.v)}</span></button>${op?this.more(b.k):''}</li>`}).join('')}</ul><p class="cap">${foot}.</p></section>`}
 more(k){const s=this.s,i=this.i,C=closed(s),R=k=='off'?[{n:'Hors plan',p:s.m.map(()=>0),r:s.m.map((_,x)=>offs(s,x)),c:'light-dark(#757685,#A9AABB)'}]:of(s,k).map(l=>({...l,c:`var(--${l.col})`}));if(k=='sav')R.push({n:'Restes du mois',p:s.m.map(()=>0),r:s.sent,c:'var(--hi)'});
  const row=l=>{const mx=Math.max(1,...l.r,...l.p),v=i==null?avg(C.map(x=>l.r[x]),C.length):l.r[i],p=i==null?avg(C.map(x=>l.p[x]),C.length):l.p[i];return `<li class="yl" style="--c:${l.c}"><span class="yn"><span class="nm">${esc(l.n)}</span></span><span class="st" aria-hidden="true">${l.r.map((r,x)=>`<i class="${i!=null&&x!=i?'dm':''}" style="height:${Math.max(r,s.st[x]=='now'?l.p[x]:0)/mx*100}%;--d:${s.st[x]=='now'?r/Math.max(r,l.p[x],1)*100:100}%"></i>`).join('')}</span><span class="ya"><b class="n">${eur(v)}</b>${p&&p!=v?`<small class="p">sur ${eur(p)}</small>`:''}</span></li>`};
  return `<div class="more"><div><div class="yb"><ul>${R.map(row).join('')}</ul></div><div class="acts"><button class="btn ton" data-a="nav">${i==null?'Voir les opérations':`Voir ${this.nm(i)} dans Activité`}</button></div></div></div>`}

 // all months: what comes back; one month: what was bought
 unplanned(){const s=this.s,i=this.i,C=closed(s);if(i!=null){const O=[...s.off[i]].sort((a,b)=>b[1]-a[1]),T=O.slice(0,4),r=O.length-4;if(!O.length)return '';return `<section class="sec un"><header class="shd"><h4>Pas prévu en ${this.nm(i)}</h4></header><ul class="mv">${T.map(o=>`<li><span>${esc(o[0])}</span><b class="n">${eur(o[1])}</b></li>`).join('')}${r>0?`<li><span>${r} autre${r>1?'s':''}</span><b class="n">${eur(sum(O.slice(4).map(o=>o[1])))}</b></li>`:''}</ul>${s.late[i]?`<p class="cap">Dont ${eur(-s.late[i])} ajoutés après la clôture.</p>`:''}</section>`}
  const H=habits(s),mx=Math.max(1,...H.map(h=>h.v)),pc=Math.round(sum(C.map(x=>offs(s,x)))/sum(C.map(x=>marge(s,x)))*100);if(!H.length)return '';
  return `<section class="sec un"><header class="shd"><h4>Ce qui n’était pas prévu</h4><span>par mois</span></header><p class="lead2">${pc>100?'Plus que toute ta marge y passe.':`<b>${pc}${NB}% de ta marge</b> y passe.`}</p><ul class="lines">${H.map(h=>{const op=this.hab==h.n,pl=s.planned[h.n];return `<li class="line ${op?'open':''}" data-k="${esc(h.n)}" style="--c:light-dark(#BDBCCB,#5A5B70)"><button class="bar" data-a="hab" data-v="${esc(h.n)}" aria-expanded="${op}"><span class="mk ${h.v>=mx?'full':''}" data-w="h${esc(h.n)}" style="width:${h.v/mx*100}%"></span><span class="nm">${esc(h.n)}<small>${h.one?`${h.x.length} en ${C.length} mois`:`${h.k} mois sur ${C.length}`}</small></span><span class="end n">${eur(Math.round(h.v/100)*100)}</span></button>${op?`<div class="more"><div><ul class="mv">${[...h.x].sort((a,b)=>h.one?b[2]-a[2]:b[0]-a[0]).slice(0,5).map(([x,n,v])=>`<li><span>${h.one?`${esc(n)} <small>${this.nm(x)}</small>`:cap(this.nm(x))}</span><b class="n">${eur(v)}</b></li>`).join('')}</ul><div class="acts">${pl?`<p class="cap">${eur(pl)} par mois dans ton plan dès janvier.</p>`:`<button class="btn ton" data-a="plan" data-v="${esc(h.n)}" aria-haspopup="dialog">Prévoir ${eur(round(h))} par mois</button>`}</div></div></div>`:''}</li>`}).join('')}</ul></section>`}

 // drag, tap or arrow keys; a second tap on the same month goes back to all of them
 slide(el){if(!el)return;const n=this.s.m.length,at=e=>{const r=el.getBoundingClientRect();return Math.max(0,Math.min(n-1,Math.floor((e.clientX-r.left)/r.width*n)))};let x=null,on=0,was=null;
  el.addEventListener('pointerdown',e=>{if(e.button)return;x=e.clientX;on=0;was=this.i;try{el.setPointerCapture(e.pointerId)}catch{}});
  el.addEventListener('pointermove',e=>{if(x==null||!(on||Math.abs(e.clientX-x)>6))return;on=1;const i=at(e);if(i!=this.i)this.pick(i)});
  el.addEventListener('pointerup',e=>{if(x==null)return;x=null;const i=at(e);if(!on)this.pick(i==was?null:i)});el.addEventListener('pointercancel',()=>{x=null});
  el.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(!d&&e.key!='Home'&&e.key!='End')return;e.preventDefault();const c=this.i??n,t=d?c+d:e.key=='Home'?0:n;this.pick(t>=n?null:Math.max(0,t))})}
 // only what is under the pocket is drawn again, so a drag is never cut
 pick(i){this.i=i;this.head();this.below()}
 below(){const a=$('.w1',this.page),b=$('.w2',this.page);if(!a)return;a.innerHTML=this.where();b.innerHTML=this.unplanned();this.anim()}

 render(){const s=this.s,ae=document.activeElement,key=this.el.contains(ae)&&ae.dataset.a?`[data-a="${ae.dataset.a}"]${ae.dataset.v?`[data-v="${ae.dataset.v}"]`:''}`:null,st=this.sc.scrollTop,none=!closed(s).length;
  const top=`<div class="top av ${!this.wide&&st>4?'cp':''}">${this.wide?'':`<button class="ib" data-a="nav" aria-label="Retour au plan">${ic('arrow_back')}</button>`}<h4>Rapports</h4></div>`,nil=`<div class="nil"><p>Ton premier rapport arrive quand tu clôtures décembre</p><button class="btn ton" data-a="nav">Voir le mois en cours</button></div>`;
  this.page.innerHTML=top+(none?nil:this.wide?`<div class="cols"><div>${this.pocket()}<div class="w2"></div></div><div class="rt"><div class="w1"></div></div></div>`:`${this.pocket()}<div class="w1"></div><div class="w2"></div>`);
  if(!none){this.head();this.below();this.slide($('.cols13',this.page))}if(key&&!this.sh)$(key,this.page)?.focus({preventScroll:true})}
 anim(){const w={};for(const [q,p] of [['w','width'],['h','height']])$$(`[data-${q}]`,this.page).forEach(x=>{const k=q+x.dataset[q],v=x.style[p];if(this.w[k]&&this.w[k]!=v&&!calm())x.animate([{[p]:this.w[k]},{[p]:v}],{duration:450,easing:EASE});w[k]=v});this.w={...this.w,...w}}
 unfold(sel){const x=$(sel+' .more',this.page);if(x&&!calm())x.animate([{height:0,opacity:0},{height:x.offsetHeight+'px',opacity:1}],{duration:193,easing:EASE})}
 back(a,v){$$(`[data-a="${a}"]`,this.page).find(x=>x.dataset.v==v)?.focus({preventScroll:true})}

 act(a,v){const s=this.s;
  if(a=='all'){this.pick(null);$('.cols13',this.page).focus({preventScroll:true})}
  if(a=='open'){this.open=this.open==v?null:v;this.below();this.back(a,v);this.unfold('.wh')}
  if(a=='hab'){this.hab=this.hab==v?null:v;this.below();this.back(a,v);this.unfold('.un')}
  if(a=='plan')this.sheet(habits(s).find(h=>h.n==v));
  if(a=='less'||a=='plusone'){this.sh.v+=(a=='less'?-1:1)*this.sh.q;this.out();const b=$(`[data-a=${a}]`,this.el);(b.disabled?$(`[data-a=${a=='less'?'plusone':'less'}]`,this.el):b).focus({preventScroll:true})}
  if(a=='add'){const {h,v:c}=this.sh;this.close();this.hist=JSON.stringify(s);s.planned[h.n]=c;s.marge-=c;this.below();this.back('hab',h.n);this.snack(`${h.one?'Imprévus':h.n}, ${eur(c)} par mois dès janvier`,1)}
  if(a=='undo'){this.s=JSON.parse(this.hist);this.live.innerHTML='';this.below()}
  if(a=='x')this.close();if(a=='like')this.snack('S’ouvre comme sur l’accueil');if(a=='nav')this.snack('Pas dans ce prototype')}
 sheet(h){this.close();this.sh={h,v:round(h),q:h.one?1000:500,ret:document.activeElement};const d=document.createElement('dialog'),id='h'+(this.wide?'w':'p');d.setAttribute('aria-labelledby',id);d.tabIndex=-1;
  d.innerHTML=`<div class="dh"><h4 id="${id}">${h.one?'Prévoir les imprévus':`Prévoir ${esc(h.n)}`}</h4><button class="ib" data-a="x" aria-label="Fermer">${ic('close')}</button></div><div class="outp"></div><div class="pair"><button class="btn pri" data-a="add">Ajouter au plan</button><button class="btn txt" data-a="x">Plus tard</button></div>`;
  const sc=document.createElement('div');sc.className='scrim';sc.dataset.a='x';this.el.append(sc,d);$$(':scope>:not(.scrim,dialog,.live)',this.el).forEach(x=>x.inert=true);this.out();d.show();d.focus({preventScroll:true});
  if(!calm())d.animate(this.wide?[{opacity:0,scale:.96},{opacity:1,scale:1}]:[{transform:'translateY(60%)'},{transform:'none'}],{duration:280,easing:'cubic-bezier(.2,.9,.3,1)'})}
 out(){const {v,q}=this.sh,m=this.s.marge;$('.outp',this.el).innerHTML=`<div class="step"><span><small>Par mois, dès janvier</small><b class="n p" aria-live="polite">${eur(v)}</b></span><button data-a="less" aria-label="Moins" ${v<=q?'disabled':''}>${ic('remove')}</button><button data-a="plusone" aria-label="Plus" ${v+q>m?'disabled':''}>${ic('add')}</button></div><p class="lead2">Ta marge prévue passe de ${eur(m)} à <b>${eur(m-v)}</b>.</p>`}
 close(){if(!this.sh)return;const r=this.sh.ret;this.sh=null;$$('dialog,.scrim',this.el).forEach(x=>x.remove());$$('[inert]',this.el).forEach(x=>x.inert=false);if(r?.isConnected)r.focus({preventScroll:true})}
}
window.phone=new App($('#phone'),false);window.desk=new App($('#desk'),true);
$$('[data-scen]').forEach(b=>b.onclick=()=>{phone.load(b.dataset.scen);desk.load(b.dataset.scen);$$('[data-scen]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.scen==b.dataset.scen))});
$$('[data-try]').forEach(b=>b.onclick=e=>{e.stopPropagation();$('[data-scen=today]').click();$('#phone').scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'});const t=b.dataset.try;
 if(t=='month')return phone.pick(3);if(t=='line')return phone.act('open','day');phone.act('hab','Achats ponctuels');phone.sc.scrollTop=9999;if(t=='plan')phone.act('plan','Achats ponctuels')});
const fit=()=>{const w=$('.deskwrap').clientWidth;desk.zoom=$('#desk').style.zoom=Math.max(.5,Math.min(1,w/1240))};const deskRO=new ResizeObserver(fit);deskRO.observe($('.deskwrap'));fit();
}
