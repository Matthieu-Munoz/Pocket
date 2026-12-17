{
const NB=' ',$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const grp=n=>String(n).replace(/\B(?=(\d{3})+$)/g,NB);
// money is integer cents
const eur=(c,full)=>{const a=Math.abs(c),e=Math.floor(a/100),r=a%100;return (c<0?'−':'')+grp(e)+(r||full?','+String(r).padStart(2,'0'):'')+NB+'€'};
const plain=c=>eur(c).replace(/[^\d,]/g,''),cents=t=>{const [e,c='']=String(t||'0').replace(/[^\d,]/g,'').split(',');return (+e||0)*100+ +(c.padEnd(2,'0').slice(0,2)||0)};
const sum=a=>a.reduce((x,y)=>x+y,0),cap=t=>t[0].toUpperCase()+t.slice(1);
const ic=n=>`<span class="i" aria-hidden="true">${n}</span>`;
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE='cubic-bezier(.2,0,0,1)',OUT='cubic-bezier(.3,0,.8,.15)';
const MON=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'],MS=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
// budget months count from December 2026; each runs from the 5th to the 4th
const cal=m=>((11+m)%12+12)%12,year=m=>2026+Math.floor((11+m)/12),name=m=>MON[cal(m)],long=m=>name(m)+(year(m)>2027||m==12?NB+year(m):''),days=m=>new Date(year(m),cal(m)+1,0).getDate(),of=m=>(/^[ao]/.test(name(m))?'d’':'de ')+name(m);
const LAST=12,nth=d=>d==1?'1er':d;
const BAND={in:'Revenus',fix:'Dépenses à date fixe',day:'Dépenses au fil du mois',sav:'Épargne'};
const ACC={cc:'Compte courant',tr:'Titres-resto',es:'Espèces'};
const GROUPS={Revenus:['olive','payments','in'],Logement:['ardoise','home','fix'],Abonnements:['lilas','subscriptions','fix'],Prêts:['ardoise','request_quote','fix'],Courses:['menthe','shopping_cart','day'],Transport:['bleuet','directions_car','day'],Sorties:['abricot','wine_bar','day'],Santé:['lagon','content_cut','day'],Cadeaux:['pivoine','redeem','day'],Animaux:['cacao','pets','day'],Épargne:['mimosa','savings','sav']};

const L=(id,n,k,g,c,o={})=>({id,n,k,g,s:[[-99,c]],f:1,m0:0,d:5,auto:0,ac:'cc',...o});
const start=()=>({month:0,
 pots:{v:{n:'Voyage',b:162000,goal:300000,by:6},e:{n:'Épargne générale',b:408000},a:{n:'Assurance auto',b:11668,goal:35000,by:7,bill:1}},
 lines:[
 L('sal','Salaire','in','Revenus',240000),L('tr','Titres-restaurant','in','Revenus',18000,{ac:'tr',i:'restaurant'}),
 L('loyer','Loyer','fix','Logement',78000,{auto:1}),L('elec','Électricité','fix','Logement',6800,{d:10}),
 L('tel','Téléphone','fix','Abonnements',1599,{d:12,auto:1,sub:1}),L('net','Netflix','fix','Abonnements',1349,{d:15,auto:1,sub:1}),L('sto','Stockage en ligne','fix','Abonnements',2999,{d:20,auto:1,sub:1,f:12,m0:3}),
 L('auto','Prêt auto','fix','Prêts',21600,{d:10,auto:1,end:15,i:'directions_car',left:324000}),L('etu','Prêt étudiant','fix','Prêts',9500,{d:15,auto:1,end:12,i:'school',left:123500}),
 L('ass','Assurance auto','fix','Transport',35000,{d:30,auto:1,f:12,m0:7,pot:'a'}),
 L('courses','Courses','day','Courses',3500,{f:'w',ac:'tr',h:[146,152,158,139,141.3]}),L('carb','Carburant','day','Transport',8000,{h:[75,92,70,68,72]}),L('sort','Sorties','day','Sorties',6000,{h:[66,71,52,55,48.5]}),
 L('coif','Coiffeur','day','Santé',2500,{h:[25,0,25,0,0]}),L('cad','Cadeaux','day','Cadeaux',12000,{roll:1,carry:{0:3000},h:[40,20,0,65,90]}),L('ani','Animaux','day','Animaux',4000,{h:[38,36,44,39,38.9]}),
 L('voy','Voyage','sav','Épargne',20000,{to:'v',i:'flight'}),L('epg','Épargne générale','sav','Épargne',10000,{to:'e'}),L('prov','Assurance auto','sav','Épargne',2917,{d:28,to:'a',i:'directions_car'})]});
const add=(s,after,...x)=>s.lines.splice(s.lines.findIndex(l=>l.id==after)+1,0,...x);
const SCEN={
 today:start,
 over(){const s=start();add(s,'elec',L('cre','Crèche','fix','Enfants',64000,{d:8,auto:1}));return s},
 july(){const s=start();s.month=7;return s},
 past(){const s=start();s.month=-1;return s},
 busy(){const s=start();s.lines.find(l=>l.id=='loyer').s[0][1]=69000;s.lines.find(l=>l.id=='epg').s[0][1]=5000;
  add(s,'elec',L('eau','Eau','fix','Logement',2400,{d:18}),L('box','Box internet','fix','Logement',2999,{d:20,auto:1}),L('hab','Assurance habitation','fix','Logement',1450,{d:6,auto:1}));
  add(s,'net',L('mus','Musique','fix','Abonnements',1099,{d:22,auto:1,sub:1}),L('jou','Journal','fix','Abonnements',999,{d:25,auto:1,sub:1}),L('spo','Salle de sport','fix','Abonnements',2990,{d:7,auto:1,sub:1}));
  add(s,'ani',L('vet','Vêtements','day','Vêtements',5000,{i:'shopping_bag',col:'lilas'}));return s},
 first(){const s=start();s.lines=[];s.pots={};return s}};

const base=(l,m)=>l.s.filter(x=>x[0]<=m).at(-1)?.[1]??l.s[0][1];
const falls=(l,m)=>m>=(l.start??-99)&&m<=(l.end??999)&&(l.f==1||l.f=='w'||(l.f==0?m==l.m0:(m-l.m0)%l.f==0));
// what a line plans for a month; a weekly amount becomes amount × days ÷ 7
const amt=(l,m)=>!falls(l,m)?0:l.ov?.[m]??(l.f=='w'?Math.round(base(l,m)*days(m)/7):base(l,m))+(l.carry?.[m]||0);
const tot=(s,m,k)=>sum(s.lines.filter(l=>l.k==k&&!l.pot).map(l=>amt(l,m))),marge=(s,m)=>tot(s,m,'in')-tot(s,m,'fix')-tot(s,m,'day')-tot(s,m,'sav');
const col=l=>`var(--${l.col||GROUPS[l.g]?.[0]||'cacao'})`,icon=l=>l.i||GROUPS[l.g]?.[1]||'category';
const firstShort=s=>{for(let m=Math.max(0,s.month);m<=LAST;m++)if(marge(s,m)<0)return m;return null};
const hint=(l,m)=>l.pot?'avec sa poche':l.carry?.[m]&&l.ov?.[m]==null?`dont ${eur(l.carry[m])} reportés`:l.f=='w'?`${eur(base(l,m))} par semaine`:l.n2?`${l.n2-(l.end-m)} sur ${l.n2}`:l.k=='day'?'':`le ${nth(l.d)}`;
const ready=(s,l,c)=>{const p=s.pots[l.to];return p?p.b+(p.by||6)*c+(p.bill?c:0):0};
const FREQ=[[1,'Tous les mois'],['w','Chaque semaine'],[2,'Tous les 2 mois'],[3,'Tous les 3 mois'],[6,'Tous les 6 mois'],[12,'Tous les ans'],[0,'Une seule fois']];
const ON={in:'Reçu le',fix:'Prélevé le',sav:'Versé le'};

class App{
 constructor(el,wide){this.el=el;this.wide=wide;this.s=start();this.sel=null;this.w={};this.fg={};
  el.classList.toggle('wide',wide);
  const nav=[['home','Accueil'],['receipt_long','Activité'],['edit_note','Plan'],['account_balance_wallet','Comptes']],tab=x=>{const on=x[1]=='Plan';return `<button data-a="${x[1]=='Abonnements'?'subs':'nav'}" ${on?'class="on" aria-current="page"':wide?'':`aria-label="${x[1]}${x[1]=='Comptes'?', 1 virement à faire':''}"`}>${ic(x[0])}${wide||on?x[1]:''}${x[1]=='Comptes'?'<span class="bdg" aria-hidden="true">1</span>':''}</button>`};
  const add=`<div class="addw"><button class="add" data-a="like" ${wide?'':'aria-label="Ajouter une dépense"'}>${ic('add')}${wide?'Ajouter':''}</button></div>`;
  el.innerHTML=(wide?`<nav class="side" aria-label="Navigation de Pocket"><div class="logo"><i></i>pocket<button class="ib" data-a="nav" aria-label="Masquer la barre latérale">${ic('left_panel_close')}</button></div>${add}${[...nav.slice(0,3),['calendar_view_month','À venir'],nav[3],['bar_chart','Rapports'],['autorenew','Abonnements']].map(tab).join('')}<div class="sp"></div><button data-a="nav">${ic('android')}App Android</button><button data-a="nav">${ic('settings')}Réglages</button></nav>`:'')
  +`<div class="scroll-y"><div class="page"></div></div>`+(wide?'':`<div class="fade"></div><div class="dock"><nav class="tabs" aria-label="Navigation de Pocket">${nav.map(tab).join('')}</nav>${add}</div>`)+`<div class="live" aria-live="polite"></div>`;
  this.page=$('.page',el);this.live=$('.live',el);this.sc=$('.scroll-y',el);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(this.pop&&!e.target.closest('.pop')){this.unpop();if(b?.dataset.a=='menu')return}if(b&&!b.disabled)this.act(b.dataset.a,b.dataset.v,b)});
  el.addEventListener('input',e=>{const t=e.target;if(t.dataset.k&&t.tagName=='INPUT'){if(t.dataset.k=='c')t.value=t.value.replace('.',',').replace(/[^\d,]/g,'').replace(/(,\d{0,2}).*/,'$1').slice(0,8);this.d[t.dataset.k]=t.value;this.live2()}});
  el.addEventListener('change',e=>{const t=e.target;if(t.matches('select[data-k]')){const v=t.value;this.d[t.dataset.k]=v===''?null:/^-?\d+$/.test(v)?+v:v;if(t.dataset.k=='k'){const g=Object.entries(GROUPS).find(x=>x[1][2]==v)[0];this.d.g=g;if(v!='day'&&this.d.f=='w')this.d.f=1}this.render()}});
  el.addEventListener('keydown',e=>{if(e.key=='Escape'){if(this.pop){const r=this.pop;this.unpop();r.focus()}else if(this.sh){e.preventDefault();this.close()}else if(this.sel&&!this.dirty())this.act('back')}if(e.key=='Enter'&&e.target.matches('input[data-k]')&&!$('.tray .pri',el)?.disabled)this.act('save')});
  if(!wide)this.sc.addEventListener('scroll',()=>$('.top',el)?.classList.toggle('cp',this.sc.scrollTop>4),{passive:true});
  this.render()}
 load(k){this.close();this.unpop();this.s=SCEN[k]();this.sel=this.d=null;this.w={};this.fig=null;this.fg={};this.live.innerHTML='';this.sc.scrollTop=0;this.render()}
 commit(fn,msg){this.hist=JSON.stringify(this.s);fn(this.s);this.render();this.snack(msg,1)}
 snack(t,undo){clearTimeout(this.t);this.live.innerHTML=`<div class="snack"><span>${esc(t)}</span>${undo?'<button data-a="undo">Annuler</button>':''}</div>`;if(!calm())$('.snack',this.live).animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:220,easing:EASE});this.t=setTimeout(()=>this.live.innerHTML='',7000)}
 get line(){return this.s.lines.find(l=>l.id==this.sel)}
 // changes to a closed month count from the current one
 get from(){return Math.max(0,this.s.month)}

 // the budget as it would be with the change being made
 view(){return this.d&&this.valid()&&this.dirty()?this.apply(structuredClone(this.s)):this.s}
 fields(l){return {n:l.n,c:plain(base(l,this.from)+(l.f==1&&l.ov?.[this.from]!=null?l.ov[this.from]-base(l,this.from):0)),k:l.k,g:l.g,f:l.f,m0:l.f==1||l.f=='w'?this.from:this.next(l),d:l.d,auto:l.auto?1:0,ac:l.ac,to:l.to||null,pot:l.pot||null,sub:l.sub?1:0,roll:l.roll?1:0,start:l.start??null,end:l.end??null}}
 next(l){for(let m=this.from;m<=LAST+12;m++)if(falls(l,m))return m;return this.from}
 blank(k){const g={in:'Revenus',fix:'Logement',day:'Courses',sav:'Épargne',split:'Prêts',prov:'Transport'}[k];return {n:'',c:'',k,g,f:k=='prov'?12:1,m0:k=='prov'?Math.min(LAST,this.from+6):this.from,d:5,auto:k=='fix'||k=='split'?1:0,ac:'cc',to:k=='sav'?Object.keys(this.s.pots)[0]||null:null,pot:null,sub:0,roll:0,start:null,end:null,times:3}}
 dirty(){return this.d&&JSON.stringify(this.d)!=this.was}
 valid(){const d=this.d;return d&&cents(d.c)>0&&(d.end==null||d.start==null||d.end>=d.start)}
 apply(s){const d=this.d,m=this.from,c=cents(d.c),nw=this.sel.startsWith?.('new-');
  const put=l=>{Object.assign(l,{n:d.n.trim()||'Sans nom',k:d.k,g:d.g,d:d.d,auto:d.auto,ac:d.ac,to:d.to,pot:d.pot,sub:d.sub,roll:d.roll,start:d.start??undefined,end:d.end??undefined,f:d.f,m0:d.f==1||d.f=='w'?0:d.m0});return l};
  if(!nw){const l=s.lines.find(x=>x.id==this.sel),was=this.fields(l),f=d.f!=l.f;put(l);if(c!=cents(was.c)||f){if(this.only&&!f&&(d.f==1||d.f=='w'))(l.ov??={})[m]=(d.f=='w'?Math.round(c*days(m)/7):c)+(l.carry?.[m]||0);else{if(l.ov)delete l.ov[m];l.s=[...l.s.filter(x=>x[0]<m),[m,c]]}}return s}
  const id='x'+s.lines.length+'-'+c,at=(k,x)=>{const i=s.lines.findLastIndex(l=>l.g==x.g&&l.k==k),j=s.lines.findLastIndex(l=>l.k==k);s.lines.splice((i<0?j<0?s.lines.length:j:i)+1,0,x)};
  if(d.k=='split'){const n=d.times,q=Math.ceil(c/n),last=c-q*(n-1),l=put(L(id,d.n,'fix',d.g,q));Object.assign(l,{k:'fix',f:1,m0:0,start:d.m0,end:d.m0+n-1,n2:n,i:'shopping_bag'});if(last!=q)l.ov={[d.m0+n-1]:last};at('fix',l);return s}
  if(d.k=='prov'){const q=this.aside(),p='p'+id;s.pots[p]={n:d.n||'Sans nom',b:0,goal:c,by:d.m0,bill:1};at('fix',Object.assign(put(L(id,d.n,'fix',d.g,c)),{k:'fix',f:12,m0:d.m0,auto:1,pot:p}));at('sav',L(id+'s',d.n||'Sans nom','sav','Épargne',q,{to:p,start:m,d:5}));return s}
  const l=put(L(id,d.n,d.k,d.g,c));if(d.f==1||d.f=='w')l.start=d.start??m;at(d.k,l);return s}
 // what to put aside each month so the bill is ready on time, rounded up to the cent
 aside(){const n=Math.max(1,this.d.m0-this.from+1);return Math.ceil(cents(this.d.c)/n)}

 slips(s){const m=s.month<0?null:firstShort(s);if(m==null||!s.lines.length)return '';const now=m==s.month;
  return `<div class="slips"><div class="slip" data-s="short"><div><b>${now?'Le plan est trop juste':`${cap(name(m))} est trop juste`}</b><span class="sub">${now?'Prends sur une autre ligne':`Il manque ${eur(-marge(s,m))}`}</span></div><button class="btn ton" data-a="${now?'cover':'go'}" data-v="${m}">${now?'Choisir':'Voir'}</button></div></div>`}
 figure(a){return grp(Math.floor(a/100))+`<small>,${String(a%100).padStart(2,'0')}${NB}€</small>`}
 // the month's income, split into what it pays for; yellow is what is left
 pocket(s){const m=s.month,r=marge(s,m),inn=tot(s,m,'in'),out=['fix','day','sav'].map(k=>[k,tot(s,m,k)]),all=Math.max(inn,sum(out.map(x=>x[1]))),a=Math.abs(r),none=!all;
  const pc=v=>v/all*100,NM={fix:'À date<br>fixe',day:'Au fil<br>du mois',sav:'Épargne'};
  const split=none?`<p class="sent">Commence par ce que tu gagnes.</p>`:`<div class="split ${r<0&&inn?'ov':''}" ${r<0?`style="--in:${pc(inn)}%"`:''}>${out.filter(x=>x[1]).map(([k,v])=>`<button class="sg s${k}" data-a="jump" data-v="${k}" data-w="s-${k}" style="width:${pc(v)}%" aria-label="${BAND[k]}, ${eur(v)}, ${Math.round(v/(inn||v)*100)}${NB}% de tes revenus"><i></i><span class="${pc(v)<13&&k!='sav'?'tight':''}">${pc(v)>34?BAND[k].replace('Dépenses à','À').replace('Dépenses au','Au'):NM[k]}</span></button>`).join('')}${r>0?`<span class="sg left" data-w="s-left" style="width:${pc(r)}%"><i></i><span>${pc(r)>14?'Marge':''}</span></span>`:''}${r<0&&inn?'<span class="lim"><b>tes revenus</b></span>':''}</div>`;
  return `<div class="pk ${m>0?'next':m<0?'past':''}">${this.slips(s)}<div class="front pl"><p class="lab">${r<0?'Il manque':'Marge prévue'}</p><p class="mar ${a>=1000000?'long':''}" data-fig="${a}">${this.figure(a)}</p>${split}</div></div>`}

 bar(s,l,m,mx,j=''){const v=amt(l,m),h=hint(l,m),on=this.sel==l.id;return `<button class="bar ${j} ${l.pot?'paid':''}" style="--c:${col(l)}" data-a="line" data-v="${l.id}" ${on&&this.wide?'aria-current="true"':''} aria-label="${esc(l.n)}, ${eur(v)} prévus${h?', '+h:''}">${l.pot?'':`<span class="mk ${v>=mx?'full':''}" data-w="${l.id}" style="width:${v/mx*100}%"></span>`}${ic(icon(l))}<span class="nm">${esc(l.n)}${h?`<small>${h}</small>`:''}</span><span class="end n p">${eur(v)}</span></button>`}
 band(s,k){const m=s.month,ls=s.lines.filter(l=>l.k==k&&amt(l,m)),t=tot(s,m,k),ttl={in:'Ce que tu gagnes',fix:'Loyer, factures, prêts',day:'Courses, sorties, essence',sav:'Ce que tu mets de côté'}[k];
  if(!ls.length&&m<0)return '';
  if(!ls.length)return `<section class="sec" data-b="${k}"><header class="shd"><h4>${BAND[k]}</h4></header><button class="bar none" data-a="new" data-v="${k}">${ic('add')}<span class="nm">${ttl}</span></button></section>`;
  // a long section folds its groups of three lines or more
  const G=[];for(const l of ls){const g=G.find(x=>x.g==l.g);g?g.l.push(l):G.push({g:l.g,l:[l]})}
  const fold=ls.length>8,tv=g=>sum(g.l.filter(l=>!l.pot).map(l=>amt(l,m))),isF=g=>fold&&g.l.length>2,mx=Math.max(1,...G.map(g=>isF(g)?tv(g):Math.max(...g.l.map(l=>amt(l,m)))));
  const out=G.map(g=>{if(!isF(g))return `<li class="clus">${g.l.map(l=>this.bar(s,l,m,mx)).join('')}</li>`;const op=this.fg[g.g],v=tv(g);
   return `<li class="clus"><button class="bar" style="--c:${col(g.l[0])}" data-a="fold" data-v="${esc(g.g)}" aria-expanded="${!!op}" aria-label="${g.g}, ${g.l.length} lignes, ${eur(v)} prévus"><span class="mk ${v>=mx?'full':''}" style="width:${v/mx*100}%"></span>${ic(GROUPS[g.g]?.[1]||'category')}<span class="nm">${g.g}<small>${g.l.length} lignes</small></span><span class="end n p">${eur(v)}</span>${ic('expand_more')}</button>${op?`<div class="in2">${g.l.map(l=>this.bar(s,l,m,v)).join('')}</div>`:''}</li>`});
  return `<section class="sec" data-b="${k}"><header class="shd"><h4>${BAND[k]}</h4><b class="p">${eur(t)}</b></header><ul class="lines">${out.join('')}</ul></section>`}

 // month after month: the margin of each, then only what differs from a usual month
 ahead(s){const M=Array.from({length:LAST+1},(_,m)=>marge(s,m)),mx=Math.max(1,...M),bad=M.findIndex(x=>x<0),lo=Math.min(...M);
  const li=M.indexOf(lo),say=bad>=0?`Il manque ${eur(-M[bad])} en ${long(bad)}`:`${cap(long(li))} est le mois le plus serré${li==s.month?'':`, ${eur(lo)}`}`;this.say=say;
  const ch=[];for(let m=Math.max(1,s.month+1);m<=LAST;m++)for(const l of s.lines){const v=amt(l,m);if(v&&(l.f>1||l.f===0))ch.push([m,l,l.n,l.pot?'avec sa poche':'',(l.pot?'':l.k=='in'?'+':'−')+eur(v)]);else if(l.start==m&&v)ch.push([m,l,l.n,l.n2?`${l.n2} paiements`:'commence',(l.k=='in'?'+':'−')+eur(v)]);else if(l.ov?.[m]!=null&&falls(l,m)&&!l.n2)ch.push([m,l,l.n,'montant différent',eur(v)]);if(l.end==m&&v)ch.push([m,l,l.n,'dernier paiement',eur(v)])}
  return `<p class="saym" aria-live="off">${say}</p><div class="months" role="group" aria-label="Marge prévue, mois par mois">${M.map((v,m)=>`<button data-a="go" data-v="${m}" ${m==s.month?'aria-current="true"':''} data-say="${cap(long(m))} : ${eur(v)}" aria-label="${cap(long(m))}, ${eur(v)} de marge"><span><i class="${v<0?'bad':''}" data-h="${m}" style="height:${Math.max(3,Math.max(0,v)/mx*100)}%"></i></span>${name(m)[0].toUpperCase()}</button>`).join('')}</div>
  ${ch.length?`<h5>Ce qui change</h5><ul class="mv pcl chg">${ch.slice(0,8).map((x,i)=>`<li ${i&&ch[i-1][0]==x[0]?'class="same"':''}><button data-a="line" data-v="${x[1].id}"><time>${i&&ch[i-1][0]==x[0]?'':MS[cal(x[0])]}</time><span>${esc(x[2])}${x[3]?`<small>${x[3]}</small>`:''}</span><b class="n p">${x[4]}</b></button></li>`).join('')}</ul>`:''}`}

 over(s){const m=s.month,first=!s.lines.length;return `${this.pocket(s)}${['in','fix','day','sav'].map(k=>this.band(s,k)).join('')}${this.wide||first?'':`<section class="sec"><button class="shd" data-a="nav" aria-label="Mois après mois. Ouvrir À venir"><h4>Mois après mois</h4>${ic('chevron_right')}</button>${this.ahead(s)}</section><div class="ends"><button class="srow" data-a="subs">${ic('autorenew')}<span>Abonnements</span>${ic('chevron_right')}</button><button class="srow" data-a="nav">${ic('inventory_2')}<span>Lignes archivées</span>${ic('chevron_right')}</button></div>`}`}

 head(t,menu){return this.wide?`<div class="dt"><h4 tabindex="-1">${esc(t)}</h4>${menu?`<button class="ib" data-a="menu" data-v="line" aria-label="Plus d’actions" aria-haspopup="menu">${ic('more_vert')}</button>`:''}<button class="ib" data-a="back" aria-label="Fermer">${ic('close')}</button></div>`:`<div class="top dtop"><button class="ib" data-a="back" aria-label="Retour au plan">${ic('arrow_back')}</button><h4 tabindex="-1">${esc(t)}</h4>${menu?`<button class="ib" data-a="menu" data-v="line" aria-label="Plus d’actions" aria-haspopup="menu">${ic('more_vert')}</button>`:''}</div>`}
 pick(k,t,opts){const v=this.d[k];return `<label class="pick"><span>${t}</span><select data-k="${k}">${opts.map(o=>`<option value="${o[0]??''}" ${(o[0]??'')===(v??'')?'selected':''}>${esc(o[1])}</option>`).join('')}</select>${ic('expand_more')}</label>`}
 detail(){const s=this.s,id=this.sel;
  if(!id)return `<div class="dt"><h4>Mois après mois</h4></div>${s.lines.length?this.ahead(this.view()):'<p class="cap">Ils apparaîtront avec ta première ligne.</p>'}`;
  if(id=='subs')return this.subs();
  const d=this.d,nw=id.startsWith('new-'),l=this.line,m=this.from,k=d.k,sp=k=='split',pr=k=='prov',T={in:'Nouveau revenu',fix:'Nouvelle dépense à date fixe',day:'Nouvelle dépense au fil du mois',sav:'Nouvelle épargne',split:'Achat en plusieurs fois',prov:'Nouvelle provision'};
  const months=(a,b)=>Array.from({length:b-a+1},(_,i)=>[a+i,cap(MON[cal(a+i)])+NB+year(a+i)]),D=Array.from({length:31},(_,i)=>[i+1,'le '+nth(i+1)]),rec=d.f==1||d.f=='w',yn=[[0,'Non'],[1,'Oui']];
  const gs=[...new Set([...Object.keys(GROUPS),...s.lines.map(x=>x.g)])].filter(g=>{const b=GROUPS[g]?.[2]||'fix';return g==d.g||(k=='sav'||k=='in'?b==k:b!='sav'&&b!='in')}).map(g=>{const G=s.lines.filter(x=>x.g==g&&!x.pot&&amt(x,s.month)),v=G.length>1?sum(G.map(x=>amt(x,s.month))):0;return [g,g+(v?`, ${eur(v)}`:'')]});
  const nm=`<label class="pick"><span>Nom</span><input data-k="n" value="${esc(d.n)}" placeholder="${{in:'Salaire',fix:'Loyer',day:'Courses',sav:'Vacances',split:'Ordinateur',prov:'Assurance auto'}[k]}" autocomplete="off" maxlength="40"></label>`;
  const main=sp?this.pick('times','Payé en',Array.from({length:11},(_,i)=>[i+2,`${i+2} fois`]))+this.pick('m0','À partir de',months(m,LAST)):pr?this.pick('m0','À payer en',months(m+1,LAST)):this.pick('f','Quand',FREQ.filter(f=>f[0]!='w'||k=='day'))+(rec?'':this.pick('m0',d.f==0?'En':'Prochain',months(m,LAST+(d.m0>LAST?12:0))));
  const when=k=='day'?'':this.pick('d',ON[k]||'Prélevé le',D);
  const more=sp||pr?'':`<details class="opt" ${this.opt?'open':''}><summary>Plus d’options${ic('expand_more')}</summary>${nw?'':nm}${k=='sav'?'':this.pick('ac','Compte',Object.entries(ACC))}${this.pick('start','Début',[[null,nw?'Dès maintenant':'Déjà commencé'],...months(m+1,LAST)])}${this.pick('end','Fin',[[null,'Sans fin'],...months(m,24)])}${k=='fix'?this.pick('sub','Abonnement',yn)+this.pick('pot','Payée par',[[null,'Le compte'],...Object.entries(s.pots).map(p=>[p[0],'La poche '+p[1].n])]):''}${k=='day'?this.pick('roll','Reporter le reste',yn):''}${this.pick('k','Genre',[['in','Revenu'],['fix','Dépense à date fixe'],['day','Dépense au fil du mois'],['sav','Épargne']])}</details>`;
  return `${this.head(nw?T[k]:l.n,!nw)}<div class="ed"><label class="amtl"><span class="sr">Montant en euros</span><input class="p" data-k="c" inputmode="decimal" autocomplete="off" placeholder="0" size="1" value="${d.c}"><span class="p" aria-hidden="true">€</span></label>${nw?'':`<div class="mk2"><button data-a="less" aria-label="Diminuer">${ic('remove')}</button><button data-a="plus" aria-label="Augmenter">${ic('add')}</button></div>`}</div><div class="lv2">${this.note()}</div>
  <div class="picks">${nw?nm:''}${main}${when}${!sp&&!pr&&(k=='fix'||k=='in'||k=='sav')?this.pick('auto','Noté',[[1,'Tout seul, le jour prévu'],[0,'Quand je valide']]):''}${k=='sav'?this.pick('to','Dans la poche',[...Object.entries(s.pots).map(p=>[p[0],p[1].n]),...(Object.keys(s.pots).length?[]:[[null,'Nouvelle poche']])]):this.pick('g','Groupe',gs)}</div>${more}<div class="tray" hidden></div>`}
 // one sentence says what the amount means; it follows every change
 note(){const s=this.s,d=this.d,l=this.line,m=this.from,c=cents(d.c),per={1:'par mois',w:'par semaine',2:'tous les 2 mois',3:'tous les 3 mois',6:'tous les 6 mois',12:'par an',0:`en ${name(d.m0)}`}[d.f];
  if(d.k=='split'){if(!c)return '<p>au total</p>';const n=d.times,q=Math.ceil(c/n),z=c-q*(n-1);return `<p>au total, soit <b>${n} fois ${eur(q)}</b>${z!=q?` (la dernière, ${eur(z)})`:''}, jusqu’en ${long(d.m0+n-1)}</p>`}
  if(d.k=='prov')return c?`<p>à payer en ${name(d.m0)}. Mets de côté <b>${eur(this.aside())} par mois</b> et elle sera prête.</p>`:'<p>la facture à préparer</p>';
  const v=l&&this.dirty()&&this.valid()?amt(this.view().lines.find(x=>x.id==l.id),m):l?amt(l,m):0,car=l?.carry?.[m];let o=`<p>${per}${d.f=='w'&&c?`, soit ${eur(l?v:Math.round(c*days(m)/7))} en ${name(m)}`:car?`, et ${eur(car)} reportés de ${name(m-1)}`:''}</p>`;
  if(l?.left&&c)o+=`<p class="cap">Encore ${eur(l.left)} à rembourser, jusqu’en ${long(l.end)}</p>`;
  if(d.k=='sav'&&s.pots[d.to]?.goal&&c){const p=s.pots[d.to],x=ready(s,{to:d.to},c),need=Math.ceil((p.goal-p.b)/(p.by+(p.bill?1:0))/100)*100;o+=`<p class="cap row"><span>${x>=p.goal?`${p.bill?'Prête':'Objectif atteint'} en ${name(p.by)}`:`${eur(x)} en ${name(p.by)}, sur ${eur(p.goal)}`}</span>${x<p.goal?`<button class="btn txt" data-a="set" data-v="${plain(need)}">Viser ${eur(p.goal)}</button>`:''}</p>`}
  if(l?.h){const pl=(v||0)/100,V=[...l.h,pl],mx=Math.max(...V,1),av=Math.round(sum(l.h)/l.h.length),sug=d.f=='w'?Math.round(sum(l.h)/l.h.length/30.4*7):av,reg=l.h.filter(x=>x).length>3&&!l.roll,far=reg&&Math.abs(sug-c/100)/(c/100||1)>.05,ML=['juil.','août','sept.','oct.','nov.','prévu'];
   o+=`<div class="hist" role="img" aria-label="Dépensé : ${l.h.map((x,i)=>ML[i]+' '+Math.round(x)+' euros').join(', ')}. Prévu : ${Math.round(pl)} euros" style="--c:${col(l)}">${V.map((x,i)=>`<span class="${i==5?'plan':''}"><span class="n ${i==5?'p':''}">${Math.round(x)}</span><i style="height:${x/mx*54}px"></i>${ML[i]}</span>`).join('')}</div><p class="cap row"><span>${reg?`Tu dépenses ${av}${NB}€ par mois`:`${eur(Math.round(sum(l.h)*100))} en 5 mois`}</span>${far?`<button class="btn txt" data-a="set" data-v="${sug}">Prévoir ${sug}${NB}€</button>`:''}</p>`}
  return o}
 tray(){const t=$('.tray',this.el);if(!t)return;const nw=this.sel.startsWith('new-'),di=this.dirty(),d=this.d;t.hidden=!nw&&!di;if(t.hidden)return;
  const ok=this.valid(),v=this.view(),m=Math.max(0,this.s.month),show=d.k=='split'||d.f==0?Math.max(m,d.m0):m,a=marge(this.s,show),b=marge(v,show),l=this.line,seg=l&&ok&&cents(d.c)!=cents(this.fields(l).c)&&d.f==l.f&&(d.f==1||d.f=='w');
  const key=document.activeElement?.dataset?.v;
  t.innerHTML=`${seg?`<div class="seg" role="group" aria-label="À partir de quand">${[[0,'Dès '+name(m)],[1,cap(name(m))+' seulement']].map(x=>`<button data-a="only" data-v="${x[0]}" aria-pressed="${!!this.only==!!x[0]}">${x[1]}</button>`).join('')}</div>`:''}${this.wide||!ok?'':`<p class="eff" aria-live="polite"><span>Marge ${of(show)}</span><b class="${b<0?'ng':''}">${eur(b,1)}</b></p>`}<div class="acts"><button class="btn pri" data-a="save" ${ok?'':'disabled'}>${nw?'Ajouter au plan':'Enregistrer'}</button><button class="btn txt" data-a="back" data-v="drop">Annuler</button></div>`;
  if(seg&&key&&this.was2=='only')$(`[data-a=only][data-v="${key}"]`,t)?.focus({preventScroll:true})}
 // typing updates the sentence, the tray and (on a computer) the plan beside it, never the field
 live2(){$('.lv2',this.el).innerHTML=this.note();this.tray();if(this.wide)this.left()}
 subs(){const s=this.s,L=s.lines.filter(l=>l.sub),yr=sum(L.map(l=>base(l,0)*(l.f==1?12:12/l.f))),N=L.map(l=>{for(let m=0;m<=24;m++)if(falls(l,m)){const x=new Date(year(m),cal(m)+(l.d<5?1:0),l.d);if(x>=new Date(2026,11,10))return [x,l]}}).filter(Boolean).sort((a,b)=>a[0]-b[0]);
  return `${this.head('Abonnements')}<p class="dbig p">${this.figure(Math.round(yr/12))}</p><p class="cap" style="margin:0">par mois en moyenne, ${eur(yr)} par an</p><h5>Prochains paiements</h5><ul class="mv pcl chg">${N.map(([x,l])=>`<li><button data-a="line" data-v="${l.id}"><time>${nth(x.getDate())}${NB}${MS[x.getMonth()]}</time><span>${esc(l.n)}${l.f==12?'<small>une fois par an</small>':''}</span><b class="n p">${eur(base(l,0))}</b></button></li>`).join('')}</ul>`}

 left(){const v=this.view(),box=$('.lf',this.page);box.innerHTML=this.over(v);this.anim()}
 render(){const s=this.s,m=s.month,ae=document.activeElement,key=this.el.contains(ae)?ae.dataset.a?`[data-a="${ae.dataset.a}"]${ae.dataset.v?`[data-v="${ae.dataset.v}"]`:''}`:ae.dataset.k?`[data-k="${ae.dataset.k}"]`:null:null,st=this.sc.scrollTop;
  this.opt=$('.opt',this.page)?.open&&this.optFor==this.sel;this.optFor=this.sel;
  const d=!this.wide&&this.sel;this.el.classList.toggle('in-detail',!!d);
  $('.tonow',this.el)?.remove();if(m&&!this.wide&&!d)$('.dock',this.el).insertAdjacentHTML('beforebegin',`<button class="tonow" data-a="go" data-v="0">${ic('undo')}Revenir à décembre</button>`);
  const top=`<div class="top ${!this.wide&&st>4?'cp':''}"><button class="mh" data-a="months" aria-haspopup="dialog" aria-label="Plan, ${long(m)}. Choisir un mois"><b class="${m>0?'p':''}" style="--r:100">${cap(name(m))}</b><small>5 ${MS[cal(m)]} → 4 ${MS[cal(m+1)]}${m>0?NB+year(m+1):''}</small></button><div class="mk2"><button data-a="go" data-v="${m-1}" aria-label="Mois précédent" ${m<0?'disabled':''}>${ic('chevron_left')}</button><button data-a="go" data-v="${m+1}" aria-label="Mois suivant" ${m>=LAST?'disabled':''}>${ic('chevron_right')}</button></div>${this.wide&&m?'<button class="btn txt" data-a="go" data-v="0">Revenir à décembre</button>':''}<button class="btn ton newl" data-a="menu" data-v="add" aria-haspopup="menu" aria-label="Ajouter une ligne au plan">${ic('add')}<span>Ligne</span></button></div>`;
  this.page.innerHTML=this.wide?`${top}<div class="cols ${m>0?'next':''}"><div class="lf">${this.over(this.view())}</div><aside class="pane" aria-label="Détail">${this.detail()}</aside></div>`:d?this.detail():top+`<div class="${m>0?'next':''}">${this.over(s)}</div>`;
  this.tray();if(key&&!this.sh)$(key,this.page)?.focus({preventScroll:true});this.hover();this.anim()}
 hover(){const p=$('.saym',this.page);if(!p)return;$$('.months button',this.page).forEach(b=>{const on=()=>p.textContent=b.dataset.say,off=()=>p.textContent=this.say;b.addEventListener('pointerenter',e=>e.pointerType=='mouse'&&on());b.addEventListener('pointerleave',off);b.addEventListener('focus',()=>b.matches(':focus-visible')&&on());b.addEventListener('blur',off)})}
 anim(){const f=$('.mar',this.page);if(f){const to=+f.dataset.fig;if(this.fig!=null&&this.fig!=to&&!calm()){const from=this.fig,t0=performance.now(),id=this.run=Math.random(),st=t=>{if(this.run!=id||!f.isConnected)return;const k=Math.min(1,Math.max(0,(t-t0)/450)),q=1-(1-k)**3;f.innerHTML=this.figure(Math.round(from+(to-from)*q));if(k<1)requestAnimationFrame(st)};requestAnimationFrame(st)}this.fig=to}
  const w={...this.w};$$('[data-w]',this.page).forEach(x=>{const k=x.dataset.w,v=x.style.width;if(this.w[k]&&this.w[k]!=v&&!calm())x.animate([{width:this.w[k]},{width:v}],{duration:450,easing:EASE});w[k]=v});this.w=w}

 go(id,d){const from=this.sel;if(!this.wide&&!from)this.keep=this.sc.scrollTop;this.via=from=='subs'&&id&&id!='subs'?'subs':null;this.sel=id;this.only=0;this.d=d||(id&&id!='subs'?this.fields(this.line):null);this.was=JSON.stringify(this.d);if(!this.wide)this.sc.scrollTop=0;this.render();if(!id&&!this.wide)this.sc.scrollTop=this.keep||0;
  const p=this.wide?$('.pane',this.page):this.page;if(this.wide)$('.pane',this.page).scrollTop=0;if(!calm())p.animate([{opacity:0,transform:`translateX(${this.wide?0:id?30:-30}px)`},{opacity:1,transform:'none'}],{duration:this.wide?150:220,easing:EASE});
  if(d)$('.amtl input',this.page).focus({preventScroll:true});else if(id)$('.dt h4,.dtop h4',this.page)?.focus({preventScroll:true});else if(from)$(`[data-v="${from}"]`,this.page)?.focus({preventScroll:true})}
 act(a,v,b){const s=this.s;this.was2=a;if(a!='menu')this.unpop();
  if(a=='line'){if(this.wide&&this.sel==v)return;this.go(v)}
  if(a=='subs'&&this.sel!='subs')this.go('subs');
  if(a=='new'){if(!this.wide||this.sel!='new-'+v)this.go('new-'+v,this.blank(v))}
  if(a=='back'){if(v=='drop'&&!this.sel.startsWith('new-')){this.d=this.fields(this.line);this.only=0;this.render();$('.dt h4,.dtop h4',this.page).focus({preventScroll:true})}else this.go(this.via||null)}
  if(a=='less'||a=='plus'){const c=cents(this.d.c),st=c>=50000?1000:c>=10000?500:c>2000?100:50,n=a=='plus'?Math.floor(c/st)*st+st:Math.max(0,Math.ceil(c/st)*st-st);this.d.c=plain(n);$('.amtl input',this.page).value=this.d.c;this.live2()}
  if(a=='set'){this.d.c=v;$('.amtl input',this.page).value=v;this.live2();$('.tray .pri',this.page).focus({preventScroll:true})}
  if(a=='only'){this.only=+v;this.live2()}
  if(a=='save'){if(!this.valid())return;const nw=this.sel.startsWith('new-'),d=this.d,n=d.n.trim()||this.line?.n||'Sans nom',next=this.apply(structuredClone(s)),msg=nw?`${n} ajouté au plan`:this.only?`${n}, ${eur(cents(d.c))} en ${name(this.from)} seulement`:`${n} enregistré`,id=this.sel,via=this.via;
   this.hist=JSON.stringify(s);this.s=next;this.only=0;
   if(nw||!this.wide)this.go(nw?null:via||null);else{this.d=this.fields(this.line);this.was=JSON.stringify(this.d);this.render()}
   this.snack(msg,1);if(!this.wide&&!nw)this.mark(id)}
  if(a=='undo'){this.s=JSON.parse(this.hist);this.live.innerHTML='';if(this.sel&&this.sel!='subs'){if(this.line){this.d=this.fields(this.line);this.was=JSON.stringify(this.d)}else{this.sel=this.d=null}}this.render()}
  if(a=='arch'){const l=this.line;this.hist=JSON.stringify(s);s.lines=s.lines.filter(x=>x!=l);this.go(null);this.snack(`${l.n} archivé`,1)}
  if(a=='fold'){this.fg[v]=!this.fg[v];this.render();const x=$(`[data-v="${v}"]+.in2`,this.page);if(x&&!calm())x.animate([{height:0,opacity:0},{height:x.offsetHeight+'px',opacity:1}],{duration:193,easing:EASE})}
  if(a=='go'){const n=Math.max(-1,Math.min(LAST,+v)),d=Math.sign(n-s.month);this.close();if(!d)return;const far=b?.closest('.months');s.month=n;if(this.sel&&this.sel!='subs'&&this.line){this.d=this.fields(this.line);this.was=JSON.stringify(this.d)}if(!far&&!this.wide||far&&!this.wide)this.sc.scrollTop=0;this.render();const x=this.wide?$('.lf',this.page):this.page;if(!calm())x.animate([{opacity:0,transform:`translateX(${d*30}px)`},{opacity:1,transform:'none'}],{duration:220,easing:EASE})}
  if(a=='jump'){const x=$(`[data-b="${v}"]`,this.page);if(x)this.sc.scrollTo({top:this.sc.scrollTop+x.getBoundingClientRect().top/(this.zoom||1)-this.sc.getBoundingClientRect().top/(this.zoom||1)-(this.wide?16:66),behavior:calm()?'auto':'smooth'})}
  if(a=='months')this.sheet({t:'months'});if(a=='cover')this.sheet({t:'cover'});
  if(a=='take'){const m=this.from,need=-marge(s,m),l=s.lines.find(x=>x.id==v),t=Math.min(need,amt(l,m));this.close();const x=$('[data-s=short]',this.page),fn=()=>this.commit(s=>{const l=s.lines.find(x=>x.id==v),c=amt(l,m)-(l.carry?.[m]||0)-t;if(l.ov)delete l.ov[m];l.s=[...l.s.filter(x=>x[0]<m),[m,Math.max(0,l.f=='w'?Math.floor(c*7/days(m)):c)]]},`${eur(t)} pris sur ${l.n}, dès ${name(m)}`);if(x&&!calm()&&t==need)x.animate([{transform:'none'},{transform:'translateY(100px)'}],{duration:150,easing:OUT,fill:'forwards'}).onfinish=fn;else fn()}
  if(a=='menu')this.menu(b,v);if(a=='x')this.close();
  if(a=='form')this.snack('Le formulaire actuel s’ouvre ici');
  if(a=='like')this.snack('S’ouvre comme sur l’accueil');
  if(a=='nav'&&!b.classList.contains('on'))this.snack('Pas dans ce prototype')}
 mark(id){const x=$(`.bar[data-v="${id}"]`,this.page);if(x&&!calm())x.animate([{boxShadow:'0 0 0 3px var(--act)'},{boxShadow:'0 0 0 3px transparent'}],{duration:900,easing:'ease-in'})}
 unpop(){if(!this.pop)return;this.pop.removeAttribute('aria-expanded');$('.pop',this.el)?.remove();this.pop=null}
 menu(b,v){if(this.pop){this.unpop();return}const I={add:[['payments','Revenu','new','in'],['event_repeat','Dépense à date fixe','new','fix'],['shopping_cart','Dépense au fil du mois','new','day'],['savings','Épargne','new','sav'],['call_split','Achat en plusieurs fois','new','split'],['umbrella','Provision pour une facture','new','prov'],['category','Groupes','form','']],line:[['inventory_2','Archiver','arch',''],['delete','Supprimer','arch','']]}[v];
  const m=document.createElement('div');m.className='pop';m.setAttribute('role','menu');m.innerHTML=I.map((x,i)=>`<button role="menuitem" data-a="${x[2]}" data-v="${x[3]}" ${v=='add'&&i==6?'class="apart"':''}>${ic(x[0])}${x[1]}</button>`).join('');b.after(m);b.setAttribute('aria-expanded','true');this.pop=b;$('button',m).focus({preventScroll:true});
  m.addEventListener('keydown',e=>{const B=$$('button',m),i=B.indexOf(document.activeElement),d={ArrowDown:1,ArrowUp:-1}[e.key];if(d){e.preventDefault();B[(i+d+B.length)%B.length].focus()}})}
 sheet(o){this.close();this.sh={...o,ret:document.activeElement};const d=document.createElement('dialog'),id='h'+(this.wide?'w':'p'),s=this.s,m=this.from;d.setAttribute('aria-labelledby',id);d.tabIndex=-1;
  let T,H;if(o.t=='months'){T='Choisir un mois';H=`<ul class="mv ml">${Array.from({length:LAST+2},(_,i)=>i-1).map(x=>`<li><button data-a="go" data-v="${x}" ${x==s.month?'aria-current="true"':''}><span>${cap(long(x))}</span>${s.lines.length?`<span class="n p">${eur(marge(s,x),1)}</span>`:''}</button></li>`).join('')}</ul>`}
  else{const need=-marge(s,m),R=s.lines.filter(l=>(l.k=='day'||l.k=='sav')&&amt(l,m)).sort((a,b)=>amt(b,m)-amt(a,m)),mx=amt(R[0],m);T=`Trouver ${eur(need)}`;H=`<p class="cap" style="margin:0 0 12px">Sur quelle ligne les prendre, chaque mois ?</p><div class="lines">${R.map(l=>{const v=amt(l,m);return `<button data-a="take" data-v="${l.id}" style="--c:${col(l)}" class="bar"><span class="mk ${v==mx?'full':''}" style="width:${v/mx*100}%"></span>${ic(icon(l))}<span class="nm">${esc(l.n)}</span><span class="end n p">${eur(v)}</span></button>`}).join('')}</div>`}
  d.innerHTML=`<div class="dh"><h4 id="${id}">${T}</h4><button class="ib" data-a="x" aria-label="Fermer">${ic('close')}</button></div>${H}`;
  const sc=document.createElement('div');sc.className='scrim';sc.dataset.a='x';this.el.append(sc,d);$$(':scope>:not(.scrim,dialog,.live)',this.el).forEach(x=>x.inert=true);d.show();d.focus({preventScroll:true});
  if(!calm())d.animate(this.wide?[{opacity:0,scale:.96},{opacity:1,scale:1}]:[{transform:'translateY(60%)'},{transform:'none'}],{duration:280,easing:'cubic-bezier(.2,.9,.3,1)'})}
 close(){if(!this.sh)return;const r=this.sh.ret;this.sh=null;$$('dialog,.scrim',this.el).forEach(x=>x.remove());$$('[inert]',this.el).forEach(x=>x.inert=false);if(r?.isConnected)r.focus({preventScroll:true})}
}
window.phone=new App($('#phone'),false);window.desk=new App($('#desk'),true);
$$('[data-scen]').forEach(b=>b.onclick=()=>{phone.load(b.dataset.scen);desk.load(b.dataset.scen);$$('[data-scen]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.scen==b.dataset.scen))});
$$('[data-try]').forEach(b=>b.onclick=e=>{e.stopPropagation();$('[data-scen=today]').click();$('#phone').scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'});const t=b.dataset.try;
 if(t=='line')return phone.act('line','carb');if(t=='months'){const x=$('.months',phone.page);phone.sc.scrollTop=x.offsetTop-300;return}phone.act('new',t)});
const fit=()=>{const w=$('.deskwrap').clientWidth;desk.zoom=$('#desk').style.zoom=Math.max(.5,Math.min(1,w/1240))};const deskRO=new ResizeObserver(fit);deskRO.observe($('.deskwrap'));fit();
}
