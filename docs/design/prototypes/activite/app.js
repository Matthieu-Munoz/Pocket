{
const NB=' ',$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const grp=n=>String(n).replace(/\B(?=(\d{3})+$)/g,NB);
// money is integer cents
const eur=(c,full)=>{const a=Math.abs(c),e=Math.floor(a/100),r=a%100;return (c<0?'−':'')+grp(e)+(r||full?','+String(r).padStart(2,'0'):'')+NB+'€'};
const plain=c=>eur(c).replace(/[^\d,]/g,''),cents=t=>{const [e,c='']=String(t||'0').replace(/[^\d,]/g,'').split(',');return (+e||0)*100+ +(c.padEnd(2,'0').slice(0,2)||0)};
const sum=a=>a.reduce((x,y)=>x+y,0),cap=t=>t[0].toUpperCase()+t.slice(1),pl=(n,t)=>`${n} ${t}${n>1?'s':''}`;
const ic=n=>`<span class="i" aria-hidden="true">${n}</span>`;
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE='cubic-bezier(.2,0,0,1)',OUT='cubic-bezier(.3,0,.8,.15)';
const DAY=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'],MON=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'],MS=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
// days count from today, Thursday 10 December 2026; a budget month runs from the 5th to the 4th
const date=k=>new Date(2026,11,10+k),nth=d=>d.getDate()==1?'1er':d.getDate(),long=k=>`${DAY[date(k).getDay()]} ${nth(date(k))} ${MON[date(k).getMonth()]}`,when=k=>k==0?'Aujourd’hui':k==-1?'Hier':cap(long(k)),short=k=>nth(date(k))+NB+MS[date(k).getMonth()];
const HEAD={'-1':['Novembre','5 nov. → 4 déc.'],0:['Décembre','5 déc. → 4 janv.'],1:['Janvier','5 janv. → 4 févr.']},monthOf=o=>o.per??(o.d<-5?-1:o.d<=25?0:1);
const norm=t=>t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[  ]/g,' ');

// name, icon, colour, what the plan holds for November and December
const LINE={courses:['Courses','shopping_cart','menthe',[15000,15500]],carburant:['Carburant','directions_car','bleuet',[8000,8000]],sorties:['Sorties','wine_bar','abricot',[6000,6000]],coiffeur:['Coiffeur','content_cut','lagon',[2500,2500]],cadeaux:['Cadeaux','redeem','pivoine',[12000,15000]],animaux:['Animaux','pets','cacao',[4000,4000]],
 loyer:['Loyer','home','ardoise'],elec:['Électricité','home','ardoise'],tel:['Téléphone','subscriptions','lilas'],net:['Netflix','subscriptions','lilas'],auto:['Prêt auto','directions_car','ardoise'],etu:['Prêt étudiant','school','ardoise'],
 sal:['Salaire','payments','olive'],tr:['Titres-restaurant','restaurant','olive'],
 v:['Vers Voyage','flight','mimosa'],e:['Vers Épargne générale','savings','mimosa'],a:['Vers Assurance auto','directions_car','mimosa'],r:['Retrait','payments','mimosa']};
const DAYL=['courses','carburant','sorties','coiffeur','cadeaux','animaux'],FIX=['loyer','elec','tel','net','auto','etu'],INC=['sal','tr'],KIND={fix:'Factures et prêts',in:'Revenus',mv:'Virements'},KI={fix:'event_repeat',in:'payments',mv:'swap_horiz'};
const ACC={cc:'Compte courant',tr:'Titres-resto',es:'Espèces'},TAGS=['Anniversaire Léa','Week-end à Nantes'];
const O=(d,l,c,o={})=>({d,l,c,k:DAYL.includes(l)||!l?'day':FIX.includes(l)?'fix':INC.includes(l)?'in':'mv',a:l=='courses'||l=='tr'?'tr':'cc',...o});
const start=()=>({month:0,ops:[
 O(0,'animaux',1290,{n:'Croquettes',at:'12:40'}),O(0,'auto',21600,{auto:1}),
 O(-1,'sorties',3800,{n:'Ciné avec Léa',at:'19:00'}),O(-1,'carburant',5000,{at:'18:02'}),O(-1,null,740,{n:'Pharmacie',at:'12:15'}),
 O(-2,'sorties',4200,{n:'Resto',tag:TAGS[0],at:'21:14'}),O(-2,'courses',2200,{at:'18:40'}),
 O(-3,'v',12640,{n2:'le reste de novembre'}),
 O(-4,'cadeaux',4500,{at:'16:20'}),O(-4,'courses',4230,{at:'11:05'}),O(-4,null,2110,{n:'Quincaillerie',at:'10:30'}),O(-4,null,1400,{n:'Cordonnerie',at:'10:12'}),
 O(-5,'loyer',78000,{auto:1}),O(-5,'v',20000),O(-5,'e',10000),O(-5,'sal',240000,{at:'09:00'}),O(-5,'tr',18000,{at:'09:01'}),
 O(-7,null,1200,{n:'Parking',late:1,at:'20:10'}),O(-9,null,18000,{n:'Billets de train',pot:'Voyage',tag:TAGS[1],at:'13:30'}),
 O(-11,'courses',3150),O(-12,'courses',1200,{n:'Marché',a:'es'}),O(-12,'a',2917),O(-13,'carburant',3600),O(-18,'cadeaux',9000,{n:'Cadeau pour Léa'}),O(-18,'courses',3480),O(-19,'r',5000,{n2:'vers Espèces'}),O(-22,'sorties',4850,{n:'Concert'}),
 O(-25,'etu',9500,{auto:1}),O(-25,'net',1349,{auto:1}),O(-25,'courses',3620),O(-27,'animaux',3890,{n:'Vétérinaire'}),O(-28,'tel',1599,{auto:1}),O(-30,'elec',6940),O(-30,'auto',21600,{auto:1}),
 O(-32,null,26400,{n:'Lunettes'}),O(-32,'courses',2680),O(-33,null,12765,{n:'Plombier'}),O(-34,'carburant',3600),O(-34,null,8990,{n:'Réparation du vélo'}),O(-35,null,1850,{n:'Pressing'}),
 O(-35,'loyer',78000,{auto:1}),O(-35,'v',20000),O(-35,'e',10000),O(-35,'sal',240000),O(-35,'tr',18000)].map((o,i)=>({...o,id:'o'+i}))});
const SCEN={
 today:start,
 line(){const s=start();s.f='sorties';return s},
 search(){const s=start();s.q='léa';return s},
 twice(){const s=start();const i=s.ops.findIndex(o=>o.l=='carburant');s.ops.splice(i,0,{...s.ops[i],id:'twin',at:'21:40'});s.twin=[s.ops[i+1].id,'twin'];return s},
 past(){const s=start();s.month=-1;return s},
 next(){const s=start();s.month=1;return s},
 first(){const s=start();s.ops=[];return s}};

const nm=o=>o.n||(o.l?LINE[o.l][0]:'Sans nom'),col=o=>o.l?`var(--${LINE[o.l][2]})`:'transparent',icon=o=>o.l?LINE[o.l][1]:'more_horiz';
// what counts as spent: not a transfer, not income, not what a pot paid for
const counts=o=>(o.k=='day'||o.k=='fix')&&!o.pot,spent=(s,m)=>s.ops.filter(o=>o.k=='day'&&!o.pot&&monthOf(o)==m),of=(L,l)=>sum(L.filter(o=>o.l==l).map(o=>o.c));
// Home's figure, so that a correction shows what it does to the month
const reste=s=>{const L=spent(s,0);return 57035-of(L,null)-sum(DAYL.map(l=>Math.max(0,of(L,l)-LINE[l][3][1])))};
const sub=o=>[o.n&&o.l?LINE[o.l][0]:'',!o.l?'hors plan':'',o.n2||'',o.pot?`avec la poche ${o.pot}`:'',o.tag||'',o.auto?'automatique':'',o.late?'ajoutée après la clôture':'',o.k=='day'&&o.a!=(o.l=='courses'?'tr':'cc')?ACC[o.a].toLowerCase():''].filter(Boolean).join(', ');
const hay=o=>norm([nm(o),sub(o),ACC[o.a],o.l?LINE[o.l][0]:'',HEAD[monthOf(o)][0],plain(o.c),eur(o.c,1)].join(' | '));
const find=(s,q)=>{const w=norm(q.trim()).replace('.',',').split(/\s+/);return s.ops.filter(o=>{const h=hay(o);return w.every(x=>/^\d/.test(x)?h.split(/[ |]+/).some(y=>y.startsWith(x)):h.includes(x))})};

class App{
 constructor(el,wide){this.el=el;this.wide=wide;this.s=start();this.sel=null;this.q=null;this.f=null;this.pgi=0;this.w={};
  el.classList.toggle('wide',wide);
  const nav=[['home','Accueil'],['receipt_long','Activité'],['edit_note','Plan'],['account_balance_wallet','Comptes']],tab=x=>{const on=x[1]=='Activité';return `<button data-a="nav" ${on?'class="on" aria-current="page"':wide?'':`aria-label="${x[1]}${x[1]=='Comptes'?', 1 virement à faire':''}"`}>${ic(x[0])}${wide||on?x[1]:''}${x[1]=='Comptes'?'<span class="bdg" aria-hidden="true">1</span>':''}</button>`};
  const add=`<div class="addw"><button class="add" data-a="like" ${wide?'':'aria-label="Ajouter une dépense"'}>${ic('add')}${wide?'Ajouter':''}</button></div>`;
  el.innerHTML=(wide?`<nav class="side" aria-label="Navigation de Pocket"><div class="logo"><i></i>pocket<button class="ib" data-a="nav" aria-label="Masquer la barre latérale">${ic('left_panel_close')}</button></div>${add}${[...nav.slice(0,3),['calendar_view_month','À venir'],nav[3],['bar_chart','Rapports'],['autorenew','Abonnements']].map(tab).join('')}<div class="sp"></div><button data-a="nav">${ic('android')}App Android</button><button data-a="nav">${ic('settings')}Réglages</button></nav>`:'')
  +`<div class="scroll-y"><div class="page"></div></div>`+(wide?'':`<div class="fade"></div><div class="dock"><nav class="tabs" aria-label="Navigation de Pocket">${nav.map(tab).join('')}</nav>${add}</div>`)+`<div class="live" aria-live="polite"></div>`;
  this.page=$('.page',el);this.live=$('.live',el);this.sc=$('.scroll-y',el);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(this.pop&&!e.target.closest('.pop')){this.unpop();if(b?.dataset.a=='menu')return}if(b&&!b.disabled&&!this.drag)this.act(b.dataset.a,b.dataset.v,b)});
  el.addEventListener('input',e=>{const t=e.target;if(t.matches('.find input')){this.q=t.value;this.body();return}if(t.dataset.k=='c'||t.matches('.amtin input'))t.value=t.value.replace('.',',').replace(/[^\d,]/g,'').replace(/(,\d{0,2}).*/,'$1').slice(0,8);if(t.matches('.amtin input')){this.sh.amt=t.value;this.out()}else if(t.dataset.k){this.d[t.dataset.k]=t.value;this.note();this.tray()}});
  el.addEventListener('change',e=>{const t=e.target;if(t.matches('select[data-k]')){const v=t.value;this.d[t.dataset.k]=v===''?null:/^-?\d+$/.test(v)?+v:v;this.note();this.tray()}});
  el.addEventListener('keydown',e=>{if(e.key=='Escape'){if(this.pop){const r=this.pop;this.unpop();r.focus()}else if(this.sh){e.preventDefault();this.close()}else if(this.sel)this.act('back');else if(this.q!=null||this.f)this.act('clear')}if(e.key=='Enter'&&e.target.matches('input[data-k]')&&this.dirty())this.act('save')});
  if(!wide)this.sc.addEventListener('scroll',()=>$('.top',el)?.classList.toggle('cp',this.sc.scrollTop>4),{passive:true});
  this.swipe();this.render()}
 load(k){this.close();this.unpop();this.s=SCEN[k]();this.sel=this.d=null;this.q=this.s.q??null;this.f=this.s.f??null;this.pgi=0;this.fig=null;this.w={};this.live.innerHTML='';this.sc.scrollTop=0;this.render()}
 commit(fn,msg){this.hist=JSON.stringify(this.s);fn(this.s);this.render();this.snack(msg,1)}
 snack(t,undo){clearTimeout(this.t);this.live.innerHTML=`<div class="snack"><span>${esc(t)}</span>${undo?'<button data-a="undo">Annuler</button>':''}</div>`;if(!calm())$('.snack',this.live).animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:220,easing:EASE});this.t=setTimeout(()=>this.live.innerHTML='',7000)}
 get op(){return this.s.ops.find(o=>o.id==this.sel)}

 // the list, and the pocket above it, always hold the same operations
 list(){const s=this.s,L=this.q?.trim()?find(s,this.q):s.ops.filter(o=>monthOf(o)==s.month&&(!this.f||(this.f=='off'?o.k=='day'&&!o.l:KIND[this.f]?o.k==this.f:o.l==this.f)));return L.sort((a,b)=>b.d-a.d)}
 figure(a){return grp(Math.floor(a/100))+`<small>,${String(a%100).padStart(2,'0')}${NB}€</small>`}
 split(D,f){const by=[...DAYL,null].map(l=>[l,of(D,l)]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]),all=sum(by.map(x=>x[1]));if(!all)return '';
  return `<div class="split lines2" role="group" aria-label="Par ligne">${by.map(([l,v])=>{const k=l||'off',p=v/all*100,n=l?LINE[l][0]:'Hors plan';return `<button class="sg ${l?'':'hp'} ${f&&f!=k?'dim':''}" style="--f:${l?`var(--${LINE[l][2]})`:'#ffffff3d'};width:${p}%" data-w="${k}" data-a="line" data-v="${k}" aria-pressed="${f==k}" aria-label="${n}, ${eur(v,1)}, ${Math.round(p)}${NB}%"><i>${p>9?ic(l?LINE[l][1]:'more_horiz'):''}</i></button>`}).join('')}</div>`}
 pocket(L){const s=this.s,m=s.month,D=spent(s,m),q=this.q?.trim(),f=this.f,cls=q?'':m>0?'next':m<0?'past':'';
  const big=c=>`<p class="mar real ${c>=1000000?'long':''}" data-fig="${c}">${this.figure(c)}</p>`,x=`<button class="ib clr" data-a="clear" aria-label="Tout afficher">${ic('close')}</button>`;
  if((m>0||!s.ops.length)&&!q)return '';
  if(q){const C=L.filter(counts),t=C.length?C:L;if(!L.length)return '';return `<div class="pk"><div class="front pl act"><p class="lab">${pl(L.length,'opération')}${C.length&&C.length<L.length?`, dont ${pl(C.length,'dépense')}`:''}</p>${big(sum(t.map(o=>o.c)))}${this.split(L.filter(o=>o.k=='day'&&!o.pot))||'<div class="gap"></div>'}</div></div>`}
  if(f&&KIND[f]){return `<div class="pk ${cls}"><div class="front pl act"><p class="lab">${KIND[f]}</p>${x}${big(sum(L.map(o=>o.c)))}<p class="sent">${pl(L.length,'opération')}</p><div class="gap"></div></div></div>`}
  if(f){const l=LINE[f],p=l?.[3][m+1],v=sum(L.filter(counts).map(o=>o.c));return `<div class="pk ${cls}"><div class="front pl act"><p class="lab">${l?l[0]:'Hors plan'}${p?`<span class="lab2">${v>p?`${eur(v-p)} de trop`:`${m?'il restait':'il reste'} ${eur(p-v)}`}</span>`:''}</p>${x}${big(v)}${this.split(D,f)}</div></div>`}
  const one=`<p class="lab">Dépensé au fil du mois</p>${big(sum(D.map(o=>o.c)))}${this.split(D)||'<div class="gap"></div>'}`;
  const row=k=>{const v=sum(s.ops.filter(o=>o.k==k&&monthOf(o)==m).map(o=>o.c));return v?`<button data-a="line" data-v="${k}">${ic(KI[k])}<span class="nm">${KIND[k]}</span><b class="n">${k=='in'?'+':''}${eur(v)}</b>${ic('chevron_right')}</button>`:''};
  const two=`<p class="lab">Entrées et sorties</p><div class="al">${['in','fix','mv'].map(row).join('')}</div>`;
  return `<div class="pk ${cls}">${this.slip()}<div class="front pl act paged"><div class="pg" tabindex="-1">${[one,two].map((x,i)=>`<div ${i!=this.pgi?'inert':''}>${x}</div>`).join('')}</div><div class="dots" role="group" aria-label="Pages de la poche">${['Dépensé au fil du mois','Entrées et sorties'].map((x,i)=>`<button data-a="pg" data-v="${i}" aria-label="${x}, page ${i+1} sur 2" ${i==this.pgi?'aria-current="page"':''}></button>`).join('')}</div></div></div>`}
 slip(){const t=this.s.twin;if(!t||this.s.month)return '';const o=this.s.ops.find(x=>x.id==t[0]);return `<div class="slips"><div class="slip" data-s="twin"><div><b>Noté deux fois ?</b><span class="sub">${nm(o)}, ${eur(o.c)} ${when(o.d).toLowerCase()}</span></div><button class="btn ton" data-a="twin">Voir</button></div></div>`}

 mark(t){const q=this.q?.trim();if(!q||/^\d/.test(q))return esc(t);const n=norm(t);for(const w of norm(q).split(/\s+/)){const i=n.indexOf(w);if(w&&i>=0&&n.length==t.length)return esc(t.slice(0,i))+`<mark>${esc(t.slice(i,i+w.length))}</mark>`+esc(t.slice(i+w.length))}return esc(t)}
 row(o){const t=sub(o);return `<li><button class="op" data-a="open" data-v="${o.id}" ${this.wide&&this.sel==o.id?'aria-current="true"':''} style="--c:${col(o)}"><span class="tl ${o.l?'':'hp'}">${ic(icon(o))}</span><span class="nm">${this.mark(nm(o))}${t?`<small>${this.mark(t)}</small>`:''}</span><b class="n ${counts(o)||o.k=='in'?'':'soft'}">${o.k=='in'?'+':''}${eur(o.c,1)}</b></button></li>`}
 // a day says its total only when it adds something to the amounts below
 days(L){let h='',m=null;for(const d of [...new Set(L.map(o=>o.d))]){const T=L.filter(o=>o.d==d),C=T.filter(counts),mm=monthOf(T[0]);if(this.q?.trim()&&mm!=m){m=mm;h+=`<h4 class="mth">${this.mark(HEAD[m][0])}</h4>`}h+=`<section class="dy"><header><h5>${when(d)}</h5>${C.length>1?`<span class="n">${eur(sum(C.map(o=>o.c)),1)}</span>`:''}</header><ul class="ops">${T.map(o=>this.row(o)).join('')}</ul></section>`}return h}
 // before typing: what is worth looking for, across every month
 ideas(){const chip=(t,i,c)=>`<button data-a="idea" data-v="${esc(t)}" ${c?`style="--c:var(--${c})"`:'class="q"'}>${ic(i)}${t}</button>`;return `<section class="sec ideas"><h5>Étiquettes</h5><div class="chips one">${TAGS.map(t=>chip(t,'sell')).join('')}</div><h5>Lignes</h5><div class="chips">${DAYL.map(l=>chip(LINE[l][0],LINE[l][1],LINE[l][2])).join('')}</div><h5>Comptes</h5><div class="chips">${chip('Titres-resto','restaurant')}${chip('Espèces','payments')}</div></section>`}
 main(){const s=this.s,L=this.list();if(this.q!=null&&!this.q.trim()&&!this.wide)return this.ideas();
  if(this.q?.trim()&&!L.length)return `<div class="nil"><p>Aucune opération pour « ${esc(this.q.trim())} »</p><button class="btn ton" data-a="clear">Effacer la recherche</button></div>`;
  if(!L.length&&!this.f)return `${this.pocket(L)}<div class="nil"><p>Rien ce mois-ci pour l’instant</p>${s.month>0?'<button class="btn ton" data-a="nav">Voir le plan de janvier</button>':'<button class="btn ton" data-a="like">Ajouter une dépense</button>'}</div>`;
  return this.pocket(L)+this.days(L)}

 pick(k,t,opts){const v=this.d[k];return `<label class="pick"><span>${t}</span><select data-k="${k}">${opts.map(o=>`<option value="${o[0]??''}" ${(o[0]??'')===(v??'')?'selected':''}>${esc(o[1])}</option>`).join('')}</select>${ic('expand_more')}</label>`}
 fields(o){return {n:o.n||'',c:plain(o.c),l:o.l,d:o.d,a:o.a,tag:o.tag||null,per:monthOf(o),pot:o.pot||null}}
 dirty(){return this.d&&JSON.stringify(this.d)!=this.was}
 apply(s){const o=s.ops.find(x=>x.id==this.sel),d=this.d,own={...o,per:undefined,d:d.d};Object.assign(o,{n:d.n.trim()||undefined,c:cents(d.c),l:d.l,d:d.d,a:d.a,tag:d.tag||undefined,pot:d.pot||undefined,per:d.per==monthOf(own)?undefined:d.per});return s}
 detail(){const o=this.op;if(!o)return this.where();const d=this.d,t=nm(o),D=Array.from({length:41},(_,i)=>[-i,cap(i<2?when(-i):long(-i))]),ln=L=>L.map(l=>[l,LINE[l][0]]);
  const menu=`<button class="ib" data-a="menu" aria-label="Plus d’actions" aria-haspopup="menu">${ic('more_vert')}</button>`,head=this.wide?`<div class="dt"><h4 tabindex="-1">${esc(t)}</h4>${menu}<button class="ib" data-a="back" aria-label="Fermer">${ic('close')}</button></div>`:`<div class="top dtop"><button class="ib" data-a="back" aria-label="Retour à l’activité">${ic('arrow_back')}</button><h4 tabindex="-1">${esc(t)}</h4>${menu}</div>`;
  const nom=`<label class="pick"><span>Nom</span><input data-k="n" value="${esc(d.n)}" placeholder="${o.l?'Facultatif':'Pharmacie'}" autocomplete="off" maxlength="40"></label>`;
  const how=o.auto?`Notée toute seule le ${short(o.d)}`:o.at?`Ajoutée le ${short(o.late?-2:o.d)} à ${o.at}`:`Ajoutée le ${short(o.d)}`;
  return `${head}<div class="ed"><label class="amtl"><span class="sr">Montant en euros</span><input data-k="c" inputmode="decimal" autocomplete="off" size="1" value="${d.c}"><span class="eu" aria-hidden="true">€</span></label></div><div class="lv2"></div>
  <div class="picks">${nom}${o.k=='day'&&!(this.put0=!o.l&&monthOf(o)>=0)?this.pick('l','Ligne',[...ln(DAYL),[null,'Hors plan']]):o.k=='fix'?this.pick('l','Ligne',ln(FIX)):o.k=='in'?this.pick('l','Ligne',ln(INC)):''}${this.pick('d','Date',D)}${this.pick('a',o.k=='mv'?'Depuis':'Compte',Object.entries(ACC))}${o.k=='day'?this.pick('tag','Étiquette',[[null,'Aucune'],...TAGS.map(t=>[t,t])]):''}</div>
  ${o.k=='mv'?'':`<details class="opt"><summary>Plus d’options${ic('expand_more')}</summary>${this.pick('per','Compte pour',[[-1,'Novembre'],[0,'Décembre'],[1,'Janvier']])}${o.k=='day'?this.pick('pot','Payée avec',[[null,'Le compte'],['Voyage','La poche Voyage'],['Épargne générale','La poche Épargne générale']]):''}</details>`}<p class="cap how">${how}</p><div class="tray" hidden></div>`}
 // what this operation does to its line; an unplanned one offers the lines, one tap away
 note(){const b=$('.lv2',this.page);if(!b)return;const o=this.op,d=this.d,m=d.per;let h='';
  if(m<0)h+='<p>Novembre est clôturé. Une différence comptera en décembre.</p>';
  if(o.k=='day'&&!d.pot){const s=this.apply(structuredClone(this.s)),v=of(spent(s,m),d.l);if(d.l){const p=LINE[d.l][3][m+1]??LINE[d.l][3][1];if(m>=0)h+=`<p>${LINE[d.l][0]} : ${v>p?`<b>${eur(v-p)}</b> de trop sur ${eur(p)}`:`il reste <b>${eur(p-v)}</b> sur ${eur(p)}`}</p>`}else if(m>=0)h+=`<p>Hors plan. Dans quelle ligne la ranger ?</p>`}
  if(this.put0)h+=`<div class="chips lnk">${DAYL.map(l=>`<button data-a="put" data-v="${l}" aria-pressed="${d.l==l}" style="--c:var(--${LINE[l][2]})">${ic(LINE[l][1])}${LINE[l][0]}</button>`).join('')}</div>`;
  if(o.k=='mv')h+=`<p>${o.l=='r'?'D’un compte à l’autre':'De ton compte à ton épargne'}, ce n’est pas une dépense.</p>`;b.innerHTML=h;b.hidden=!h}
 tray(){const t=$('.tray',this.page);if(!t)return;t.hidden=!this.dirty();if(t.hidden)return;const ok=cents(this.d.c)>0,a=reste(this.s),b=ok?reste(this.apply(structuredClone(this.s))):a;
  t.innerHTML=`${b!=a?`<p class="eff" aria-live="polite"><span>${b<0?'Il manquerait':'Reste à dépenser'}</span><b>${eur(Math.abs(b),1)}</b></p>`:''}<div class="acts"><button class="btn pri" data-a="save" ${ok?'':'disabled'}>Enregistrer</button><button class="btn txt" data-a="drop">Annuler</button></div>`}
 // on a computer, the month by line stands beside the list until an operation is chosen
 where(){const s=this.s,m=s.month,D=spent(s,m),B=(L,k)=>{const r=L.map(l=>[l,k=='fix'?of(s.ops.filter(o=>o.k=='fix'&&monthOf(o)==m),l):of(D,l)]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]),mx=r[0]?.[1];return r.length?`<ul class="lines">${r.map(([l,v])=>{const key=l||'off';return `<li><button class="bar" data-a="line" data-v="${key}" ${this.f==key?'aria-current="true"':''} style="--c:${l?`var(--${LINE[l][2]})`:'var(--penline)'}" aria-label="${l?LINE[l][0]:'Hors plan'}, ${eur(v,1)}"><span class="mk ${v==mx?'full':''} ${l?'':'hp'}" data-w="b-${key}" style="width:${v/mx*100}%"></span>${ic(l?LINE[l][1]:'more_horiz')}<span class="nm">${l?LINE[l][0]:'Hors plan'}</span><span class="end n">${eur(v,1)}</span></button></li>`}).join('')}</ul>`:''};
  if(m>0||!s.ops.length)return `<div class="dt"><h4>Où va l’argent</h4></div><p class="cap">Les lignes apparaîtront avec ta première dépense.</p>`;
  return `<div class="dt"><h4>Où va l’argent</h4></div><h5 class="hh">Au fil du mois</h5>${B([...DAYL,null])}<h5 class="hh">À date fixe</h5>${B(FIX,'fix')}`}

 top(){const s=this.s,m=s.month,st=this.sc.scrollTop,H=HEAD[m],q=this.q!=null,fld=`<label class="find"><span class="sr">Rechercher une opération</span>${ic('search')}<input type="search" enterkeyhint="search" autocomplete="off" placeholder="${this.wide?'Rechercher une opération':'Léa, 42, novembre…'}" value="${esc(this.q||'')}">${this.q?`<button class="ib" data-a="wipe" aria-label="Effacer">${ic('close')}</button>`:''}</label>`;
  if(q&&!this.wide)return `<div class="top srch ${st>4?'cp':''}"><button class="ib" data-a="clear" aria-label="Fermer la recherche">${ic('arrow_back')}</button>${fld}</div>`;
  return `<div class="top ${!this.wide&&st>4?'cp':''}"><button class="mh" data-a="months" aria-haspopup="dialog" aria-label="Activité, ${H[0]}. Choisir un mois"><b style="--r:100">${q?'Tous les mois':H[0]}</b><small>${q?'recherche':H[1]}</small></button>${this.wide?fld:''}<div class="mk2"><button data-a="m" data-v="-1" aria-label="Mois précédent" ${m<0||q?'disabled':''}>${ic('chevron_left')}</button><button data-a="m" data-v="1" aria-label="Mois suivant" ${m>0||q?'disabled':''}>${ic('chevron_right')}</button></div>${this.wide?'':`<button class="ib" data-a="search" aria-label="Rechercher une opération">${ic('search')}</button>`}</div>`}
 // typing changes the list and the pocket, never the field
 body(){const b=$('.lf',this.page);b.innerHTML=this.main();const f=$('.find',this.page),x=$('.ib',f);if(this.q&&!x)f.insertAdjacentHTML('beforeend',`<button class="ib" data-a="wipe" aria-label="Effacer">${ic('close')}</button>`);else if(!this.q&&x)x.remove();if(this.wide){const h=$('.mh b',this.page);h.textContent=this.q?.trim()?'Tous les mois':HEAD[this.s.month][0];if(!this.q)this.q=null}this.pager();this.anim()}
 render(){const s=this.s,m=s.month,ae=document.activeElement,key=this.el.contains(ae)?ae.dataset.a?`[data-a="${ae.dataset.a}"]${ae.dataset.v?`[data-v="${ae.dataset.v}"]`:''}`:ae.matches('.find input')?'.find input':null:null;
  const d=!this.wide&&this.sel;this.el.classList.toggle('in-detail',!!d);this.el.classList.toggle('in-find',!this.wide&&this.q!=null&&!d);
  $('.tonow',this.el)?.remove();if(m&&!this.wide&&!d&&this.q==null)$('.dock',this.el).insertAdjacentHTML('beforebegin',`<button class="tonow" data-a="now">${ic('undo')}Revenir à décembre</button>`);
  this.page.innerHTML=this.wide?`${this.top()}<div class="cols"><div class="lf">${this.main()}</div><aside class="pane" aria-label="Détail">${this.detail()}</aside></div>`:d?this.detail():`${this.top()}<div class="lf">${this.main()}</div>`;
  this.note();this.tray();if(key&&!this.sh)$(key,this.page)?.focus({preventScroll:true});this.pager();this.anim()}
 anim(){const f=$('.mar',this.page);if(f){const to=+f.dataset.fig;if(this.fig!=null&&this.fig!=to&&!calm()){const from=this.fig,t0=performance.now(),id=this.run=Math.random(),st=t=>{if(this.run!=id||!f.isConnected)return;const k=Math.min(1,Math.max(0,(t-t0)/450)),q=1-(1-k)**3;f.innerHTML=this.figure(Math.round(from+(to-from)*q));if(k<1)requestAnimationFrame(st)};requestAnimationFrame(st)}this.fig=to}
  const w={};$$('[data-w]',this.page).forEach(x=>{const k=x.dataset.w,v=x.style.width;if(this.w[k]&&this.w[k]!=v&&!calm())x.animate([{width:this.w[k]},{width:v}],{duration:450,easing:EASE});w[k]=v});this.w={...this.w,...w}}
 // Home's pager: swipe, dots, or arrow keys on a dot
 page2(i){this.pgi=i;$$('.pg>*',this.page).forEach((x,k)=>x.inert=k!=i);$$('.dots button',this.page).forEach((x,k)=>k==i?x.setAttribute('aria-current','page'):x.removeAttribute('aria-current'))}
 pager(){const b=$('.pg',this.page);if(!b)return;this.going=null;b.scrollTo({left:this.pgi*b.clientWidth,behavior:'instant'});
  b.addEventListener('scroll',()=>{if(this.going!=null){if(Math.abs(b.scrollLeft-this.going*b.clientWidth)<2)this.going=null;return}const i=Math.round(b.scrollLeft/b.clientWidth);if(i!=this.pgi)this.page2(i)},{passive:true});
  b.addEventListener('pointerdown',e=>{this.going=null;if(e.pointerType!='mouse')return;const x=e.clientX,up=u=>{window.removeEventListener('pointerup',up);const d=u.clientX-x;if(Math.abs(d)>50){this.drag=1;setTimeout(()=>this.drag=0);this.goto(Math.max(0,Math.min(1,this.pgi+(d<0?1:-1))))}};window.addEventListener('pointerup',up)});
  $('.dots',this.page).addEventListener('keydown',e=>{const d=e.key=='ArrowRight'?1:e.key=='ArrowLeft'?-1:0,i=this.pgi+d;if(!d||i<0||i>1)return;e.preventDefault();this.goto(i);$$('.dots button',this.page)[i].focus({preventScroll:true})})}
 goto(i){const b=$('.pg',this.page);if(!b)return;this.going=i;this.page2(i);b.scrollTo({left:i*b.clientWidth,behavior:calm()?'instant':'smooth'})}
 // swipe a row to the left to delete it, as today
 swipe(){let r=null,x0,y0,dx=0,on=0;const li=()=>r?.parentNode;this.page.addEventListener('pointerdown',e=>{r=e.target.closest('.op');x0=e.clientX;y0=e.clientY;dx=on=0});
  this.page.addEventListener('pointermove',e=>{if(!r)return;dx=Math.min(0,e.clientX-x0);if(!on&&dx<-8&&Math.abs(dx)>Math.abs(e.clientY-y0)){on=1;r.setPointerCapture?.(e.pointerId);li().classList.add('sw')}if(on){r.style.transform=`translateX(${dx}px)`;li().classList.toggle('go',dx<-96)}});
  const end=e=>{if(r&&on){const t=r,l=li(),id=t.dataset.v,del=dx<-96&&e.type=='pointerup';this.drag=1;setTimeout(()=>this.drag=0);if(del){const fn=()=>this.del(id);calm()?fn():t.animate([{transform:`translateX(${dx}px)`},{transform:'translateX(-110%)'}],{duration:150,easing:OUT,fill:'forwards'}).onfinish=fn}else{t.style.transform='';if(!calm())t.animate([{transform:`translateX(${dx}px)`},{transform:'none'}],{duration:193,easing:EASE});l.classList.remove('sw','go')}}r=null;on=0};
  this.page.addEventListener('pointerup',end);this.page.addEventListener('pointercancel',end)}
 del(id){const o=this.s.ops.find(x=>x.id==id);this.hist=JSON.stringify(this.s);this.s.ops=this.s.ops.filter(x=>x!=o);if(this.s.twin?.includes(id))this.s.twin=null;if(this.sel==id){this.sel=null;this.d=null;if(!this.wide){this.render();this.sc.scrollTop=this.keep||0}}this.render();this.snack({day:'Dépense supprimée',fix:'Dépense supprimée',in:'Revenu supprimé',mv:'Virement supprimé'}[o.k],1)}

 go(id){const from=this.sel;if(!this.wide&&!from)this.keep=this.sc.scrollTop;this.sel=id;this.d=id?this.fields(this.op):null;this.was=JSON.stringify(this.d);const st=this.sc.scrollTop;if(!this.wide)this.sc.scrollTop=0;this.render();if(!this.wide&&!id&&this.keep>4){const h=$('.top',this.page);h.style.transition='none';h.classList.add('cp')}this.sc.scrollTop=this.wide?st:id?0:this.keep||0;
  const p=this.wide?$('.pane',this.page):this.page;if(!calm())p.animate([{opacity:0,transform:`translateX(${this.wide?0:id?30:-30}px)`},{opacity:1,transform:'none'}],{duration:this.wide?150:220,easing:EASE});
  (id?$('.dt h4,.dtop h4',this.page):$(`.op[data-v="${from}"]`,this.page))?.focus({preventScroll:true})}
 act(a,v,b){const s=this.s;if(a=='pg')return this.goto(+v);if(a!='menu')this.unpop();
  if(a=='open'&&this.sel!=v)this.go(v);if(a=='back')this.go(null);
  if(a=='line'){this.f=this.f==v?null:v;this.q=null;if(this.wide&&this.sel&&!b.closest('.pane'))this.sel=this.d=null;this.render();this.sc.scrollTop=0;this.fadeList()}
  if(a=='clear'){const was=this.q!=null;this.q=null;this.f=null;this.sc.scrollTop=0;this.render();if(was&&!this.wide)$('[data-a=search]',this.page)?.focus({preventScroll:true})}
  if(a=='search'){this.q='';this.f=null;this.sc.scrollTop=0;this.render();$('.find input',this.page).focus({preventScroll:true})}
  if(a=='wipe'){this.q=this.wide?null:'';this.render();$('.find input',this.page).focus({preventScroll:true})}
  if(a=='idea'){this.q=v;this.render();this.sc.scrollTop=0}
  if(a=='m'||a=='now'||a=='go'){const n=a=='now'?0:a=='go'?+v:Math.max(-1,Math.min(1,s.month+ +v)),d=n-s.month;this.close();this.q=null;this.f=null;if(d){s.month=n;this.pgi=0;if(this.wide)this.sel=this.d=null;this.fig=null;this.w={};this.sc.scrollTop=0;this.render();const x=$('.lf',this.page);if(!calm())x.animate([{opacity:0,transform:`translateX(${Math.sign(d)*30}px)`},{opacity:1,transform:'none'}],{duration:220,easing:EASE})}}
  if(a=='put'){this.d.l=this.d.l==v?null:v;this.note();this.tray();$(`[data-a=put][data-v=${v}]`,this.page)?.focus({preventScroll:true})}
  if(a=='drop'){this.d=this.fields(this.op);this.render();$('.dt h4,.dtop h4',this.page).focus({preventScroll:true})}
  if(a=='save'){if(!(cents(this.d.c)>0))return;this.hist=JSON.stringify(s);const id=this.sel,o=this.op,l=this.d.l,msg=o.l!=l?l?`Dépense rangée dans ${LINE[l][0]}`:'Dépense hors plan':'Modification enregistrée';this.apply(s);if(this.wide){this.d=this.fields(this.op);this.was=JSON.stringify(this.d);this.render()}else{this.go(null);const x=$(`.op[data-v="${id}"]`,this.page);if(x&&!calm())x.animate([{background:'var(--actbox)'},{background:'transparent'}],{duration:900,easing:'ease-in'})}this.snack(msg,1)}
  if(a=='undo'){this.s=JSON.parse(this.hist);this.live.innerHTML='';if(this.sel){if(this.op){this.d=this.fields(this.op);this.was=JSON.stringify(this.d)}else this.sel=this.d=null}this.render()}
  if(a=='rm')this.del(this.sel);
  if(a=='again'){const o=this.op;if(this.wide)this.sel=this.d=null;else this.go(null);this.sc.scrollTop=0;this.commit(s=>{s.month=0;s.ops.unshift({...o,id:'n'+s.ops.length,d:0,per:undefined,auto:0,late:0,tag:undefined,at:'14:05'})},`${nm(o)}, ${eur(o.c)} aujourd’hui`)}
  if(a=='part')this.sheet({t:'part',amt:''});
  if(a=='partok'){const c=cents(this.sh.amt),id=this.sel;this.close();this.hist=JSON.stringify(s);const i=s.ops.findIndex(o=>o.id==id),o=s.ops[i],l=v=='off'?null:v;s.ops.splice(i+1,0,{...o,id:'p'+s.ops.length,c,l,n:o.n||LINE[o.l][0],k:'day'});o.c-=c;this.go(null);this.snack(`${eur(c)} ${l?'dans '+LINE[l][0]:'hors plan'}`,1)}
  if(a=='twin')this.sheet({t:'twin'});
  if(a=='twindel'){this.close();this.drop(()=>this.del('twin'))}
  if(a=='keep2'){this.close();this.drop(()=>this.commit(s=>s.twin=null,'Les deux sont gardés'))}
  if(a=='months')this.sheet({t:'months'});
  if(a=='key'){const i=$('.amtin input',this.el);let t=this.sh.amt;t=v=='<'?t.slice(0,-1):v==','?(t.includes(',')?t:(t||'0')+','):(t+v).replace(/^0(?=\d)/,'').replace(/(,\d\d).*/,'$1').slice(0,8);this.sh.amt=i.value=t;this.out()}
  if(a=='menu')this.menu(b);if(a=='x')this.close();
  if(a=='like')this.snack('S’ouvre comme sur l’accueil');
  if(a=='nav'&&!b.classList.contains('on'))this.snack('Pas dans ce prototype')}
 fadeList(){if(!calm())$$('.dy',this.page).slice(0,6).forEach(x=>x.animate([{opacity:0},{opacity:1}],{duration:180,easing:EASE}))}
 drop(fn){const x=$('[data-s]',this.page);if(!x||calm())return fn();x.animate([{transform:'none'},{transform:'translateY(100px)'}],{duration:150,easing:OUT,fill:'forwards'}).onfinish=fn}
 unpop(){if(!this.pop)return;this.pop.removeAttribute('aria-expanded');$('.pop',this.el)?.remove();this.pop=null}
 menu(b){if(this.pop){this.unpop();return}const o=this.op,I=[...(o.k=='day'?[['replay','Refaire aujourd’hui','again'],['call_split','Séparer une partie','part']]:[]),['delete','Supprimer','rm']];
  const m=document.createElement('div');m.className='pop';m.setAttribute('role','menu');m.innerHTML=I.map(x=>`<button role="menuitem" data-a="${x[2]}">${ic(x[0])}${x[1]}</button>`).join('');b.after(m);b.setAttribute('aria-expanded','true');this.pop=b;$('button',m).focus({preventScroll:true});
  m.addEventListener('keydown',e=>{const B=$$('button',m),i=B.indexOf(document.activeElement),d={ArrowDown:1,ArrowUp:-1}[e.key];if(d){e.preventDefault();B[(i+d+B.length)%B.length].focus()}})}
 sheet(o){this.close();this.sh={...o,ret:document.activeElement};const d=document.createElement('dialog'),id='h'+(this.wide?'w':'p'),s=this.s,amt=o.amt!=null;d.setAttribute('aria-labelledby',id);d.tabIndex=-1;
  const T={months:'Choisir un mois',twin:'Noté deux fois ?',part:'Séparer une partie'}[o.t];
  d.innerHTML=`<div class="dh"><h4 id="${id}">${T}</h4><button class="ib" data-a="x" aria-label="Fermer">${ic('close')}</button></div>${amt?`<label class="amtin"><span class="sr">Montant en euros</span><input inputmode="${this.wide?'decimal':'none'}" autocomplete="off" placeholder="0" size="3" value=""><span>€</span></label>`:''}<div class="outp"></div>${amt?`<div class="keys">${[1,2,3,4,5,6,7,8,9,',',0,'<'].map(k=>`<button data-a="key" data-v="${k}" ${k=='<'?'aria-label="Effacer"':''}>${k=='<'?ic('backspace'):k}</button>`).join('')}</div>`:''}`;
  const sc=document.createElement('div');sc.className='scrim';sc.dataset.a='x';this.el.append(sc,d);$$(':scope>:not(.scrim,dialog,.live)',this.el).forEach(x=>x.inert=true);this.out();d.show();(amt?$('input',d):d).focus({preventScroll:true});
  if(!calm())d.animate(this.wide?[{opacity:0,scale:.96},{opacity:1,scale:1}]:[{transform:'translateY(60%)'},{transform:'none'}],{duration:280,easing:'cubic-bezier(.2,.9,.3,1)'})}
 out(){const o=$('.outp',this.el),s=this.s,t=this.sh.t;
  if(t=='months')o.innerHTML=`<ul class="mv ml">${[0,-1].map(m=>`<li><button data-a="go" data-v="${m}" ${m==s.month?'aria-current="true"':''}><span>${HEAD[m][0]}</span><span class="n">${eur(sum(spent(s,m).map(x=>x.c)),1)}</span></button></li>`).join('')}</ul><p class="cap">Dépensé au fil du mois</p>`;
  if(t=='twin'){const [a,b]=s.twin.map(i=>s.ops.find(x=>x.id==i));o.innerHTML=`<ul class="mv">${[[a,'sur le téléphone'],[b,'sur l’ordinateur']].map(([x,w])=>`<li style="min-height:52px"><span>${nm(x)}<small class="sm">à ${x.at}, ${w}</small></span><b class="n">${eur(x.c,1)}</b></li>`).join('')}</ul><div class="pair"><button class="btn pri" data-a="twindel">Supprimer le deuxième</button><button class="btn txt" data-a="keep2">Garder les deux</button></div>`}
  if(t=='part'){const p=this.op,c=cents(this.sh.amt),ok=c>0&&c<p.c;o.innerHTML=`<p class="hint">${c>=p.c?`Moins de ${eur(p.c)}`:ok?`${eur(p.c-c)} restent dans ${p.l?LINE[p.l][0]:'hors plan'}`:`sur ${eur(p.c)}`}</p><div class="chips">${DAYL.filter(l=>l!=p.l).map(l=>`<button data-a="partok" data-v="${l}" ${ok?'':'disabled'} style="--c:var(--${LINE[l][2]})">${ic(LINE[l][1])}${LINE[l][0]}</button>`).join('')}${p.l?`<button class="q" data-a="partok" data-v="off" ${ok?'':'disabled'}>${ic('more_horiz')}Hors plan</button>`:''}</div>`}}
 close(){if(!this.sh)return;const r=this.sh.ret;this.sh=null;$$('dialog,.scrim',this.el).forEach(x=>x.remove());$$('[inert]',this.el).forEach(x=>{if(!x.closest('.pg'))x.inert=false});if(r?.isConnected)r.focus({preventScroll:true})}
}
window.phone=new App($('#phone'),false);window.desk=new App($('#desk'),true);
$$('[data-scen]').forEach(b=>b.onclick=()=>{phone.load(b.dataset.scen);desk.load(b.dataset.scen);$$('[data-scen]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.scen==b.dataset.scen))});
$$('[data-try]').forEach(b=>b.onclick=e=>{e.stopPropagation();$('[data-scen=today]').click();$('#phone').scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'});const t=b.dataset.try;
 if(t=='color')return phone.act('line','courses');if(t=='page')return phone.goto(1);if(t=='sort')return phone.act('open',phone.s.ops.find(o=>o.n=='Pharmacie').id);if(t=='find')return phone.act('search')});
const fit=()=>{const w=$('.deskwrap').clientWidth;$('#desk').style.zoom=Math.max(.5,Math.min(1,w/1240))};const deskRO=new ResizeObserver(fit);deskRO.observe($('.deskwrap'));fit();
}
