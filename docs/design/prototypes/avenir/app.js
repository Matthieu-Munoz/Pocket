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
const MON=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'],MS=['janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'];
// budget months count from December 2026; each runs from the 5th to the 4th
const cal=m=>((11+m)%12+12)%12,year=m=>2026+Math.floor((11+m)/12),name=m=>MON[cal(m)],long=m=>name(m)+(m==12?NB+'2027':''),full=m=>name(m)+NB+year(m),days=m=>new Date(year(m),cal(m)+1,0).getDate(),de=m=>(/^[ao]/.test(name(m))?'d’':'de ')+name(m);
const LAST=12,BACK=-5,nth=d=>d==1?'1er':d,list=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' et '+a.at(-1);

// h: what really happened from July to November; now: so far in December
const L=(id,n,k,c,col,i,o={})=>({id,n,k,c,col,i,f:1,m0:0,d:5,...o});
const start=()=>({
 pots:{v:{n:'Voyage',b:162000},e:{n:'Épargne générale',b:408000},a:{n:'Assurance auto',b:11668}},
 off:[5200,8800,3700,4100,51205],offNow:4250,
 lines:[
 L('sal','Salaire','in',240000,'olive','payments',{now:240000}),L('tr','Titres-restaurant','in',18000,'olive','restaurant',{now:18000}),
 L('loyer','Loyer','fix',78000,'ardoise','home',{now:78000}),L('elec','Électricité','fix',6800,'ardoise','home',{d:10,h:[6610,6580,6800,6800,6940],now:0}),
 L('tel','Téléphone','fix',1599,'lilas','subscriptions',{d:12,now:0}),L('net','Netflix','fix',1349,'lilas','subscriptions',{d:15,now:0}),L('sto','Stockage en ligne','fix',2999,'lilas','subscriptions',{d:20,f:12,m0:3}),
 L('auto','Prêt auto','fix',21600,'ardoise','directions_car',{d:10,end:15,left:324000,now:21600}),L('etu','Prêt étudiant','fix',9500,'ardoise','school',{d:15,end:12,left:114000,now:0}),
 L('ass','Assurance auto','fix',35000,'bleuet','directions_car',{d:30,f:12,m0:7,pot:'a'}),
 L('courses','Courses','day',3500,'menthe','shopping_cart',{f:'w',h:[14600,15200,15800,13900,14130],now:6430}),L('carb','Carburant','day',8000,'bleuet','directions_car',{h:[7500,9200,7000,6800,7200],now:5000}),
 L('sort','Sorties','day',6000,'abricot','wine_bar',{h:[6600,7100,5200,5500,4850],now:8000}),L('coif','Coiffeur','day',2500,'lagon','content_cut',{h:[2500,0,2500,0,0],now:0}),
 L('cad','Cadeaux','day',12000,'pivoine','redeem',{carry:3000,h:[4000,2000,0,6500,9000],now:4500}),L('ani','Animaux','day',4000,'cacao','pets',{h:[3800,3600,4400,3900,3890],now:1290}),
 L('voy','Voyage','sav',20000,'mimosa','flight',{to:'v',end:6,now:20000}),L('epg','Épargne générale','sav',10000,'mimosa','savings',{to:'e',now:10000}),L('prov','Assurance auto','sav',2917,'mimosa','directions_car',{d:28,to:'a',now:0})]});
const falls=(l,m)=>m>=(l.start??-99)&&m<=(l.end??999)&&(l.f==1||l.f=='w'||(l.f==0?m==l.m0:m>=0&&(m-l.m0)%l.f==0));
// a weekly amount becomes amount × days ÷ 7
const amt=(l,m)=>!falls(l,m)?0:(l.f=='w'?Math.round(l.c*days(m)/7):l.c)+(m==0&&l.carry||0);
const of=(s,k)=>s.lines.filter(l=>l.k==k&&!l.pot),tot=(s,m,k)=>sum(of(s,k).map(l=>amt(l,m))),marge=(s,m)=>tot(s,m,'in')-tot(s,m,'fix')-tot(s,m,'day')-tot(s,m,'sav');
const real=(l,m)=>m<0?l.h?l.h[m-BACK]:amt(l,m):l.now||0;
// pots at the end of a month: what they hold, plus what goes in, minus the bills they pay
const pot=(s,p,m)=>{let v=s.pots[p].b;for(let k=0;k<=m;k++){for(const l of s.lines){if(l.to==p)v+=amt(l,k)-(k?0:l.now||0);if(l.pot==p)v-=amt(l,k)}v=Math.max(0,v)}return v};
const aside=(s,m)=>sum(Object.keys(s.pots).map(p=>pot(s,p,m))),cum=(s,m)=>{let v=0;for(let k=1;k<=m;k++)v+=marge(s,k);return v};
const debt=(s,m)=>sum(s.lines.filter(l=>l.left).map(l=>Math.max(0,l.left-l.c*m)));
const firstShort=s=>{for(let m=1;m<=LAST;m++)if(marge(s,m)<0)return m;return null};
// what breaks the routine: [month, day, name, amount, word, line]
const changes=s=>{const R=[];for(let m=1;m<=LAST;m++){for(const l of s.lines){const v=amt(l,m);if(!v)continue;
 if(l.f===12||l.f===0)R.push({m,d:l.d,l,v:eur(v),w:l.pot?'avec sa poche':'une fois par an',t:l.n});
 else if(l.end==m&&!l.tmp)R.push({m,d:l.d,l,v:eur(v),w:'dernière fois',t:l.n,z:1})}}return R.sort((a,b)=>a.m-b.m||a.d-b.d)};
// set aside equal amounts from January; the earliest month that never empties a margin
const share=(a,k)=>Math.ceil(a/k),fits=(s,a,k)=>{const q=share(a,k);for(let m=1;m<=k;m++)if(marge(s,m)<q)return false;return true},soon=(s,a)=>{for(let k=1;k<=LAST;k++)if(fits(s,a,k))return k;return null};
const most=s=>{let b=0;for(let k=1;k<=LAST;k++)b=Math.max(b,k*Math.max(0,Math.min(...Array.from({length:k},(_,i)=>marge(s,i+1)))));return b};
const prepare=(s,o)=>{const id='p'+o.k+'-'+s.lines.length;s.pots[id]={n:o.n,b:0};const b=o.bill&&s.lines.find(l=>l.id==o.bill);if(b)b.pot=id;else s.lines.push(L(id,o.n,'fix',o.a,'lagon','shopping_bag',{f:0,m0:o.k,pot:id}));s.lines.push(L(id+'s',o.n,'sav',share(o.a,o.k),'mimosa',b?b.i:'shopping_bag',{to:id,start:1,end:o.k,tmp:1}))};
const SCEN={today:start,
 project(){const s=start();prepare(s,{n:'Canapé',a:120000,k:3});return s},
 short(){const s=start();s.lines.splice(9,0,L('tax','Taxe foncière','fix',64000,'ardoise','home',{d:15,f:12,m0:3}));return s},
 nopots(){const s=start();s.pots={};s.lines=s.lines.filter(l=>l.k!='sav');s.lines.find(l=>l.id=='ass').pot=undefined;return s},
 first(){const s=start();s.lines=[];s.pots={};s.off=[0,0,0,0,0];s.offNow=0;return s}};

class App{
 constructor(el,wide){this.el=el;this.wide=wide;this.s=start();this.open=null;this.fold={};this.t=0;this.w={};
  el.classList.toggle('wide',wide);
  const nav=[['home','Accueil'],['receipt_long','Activité'],['edit_note','Plan'],['account_balance_wallet','Comptes']],cur=wide?'À venir':'Plan',tab=x=>{const on=x[1]==cur;return `<button data-a="nav" ${on?`class="on" ${wide?'aria-current="page"':'aria-current="true"'}`:wide?'':`aria-label="${x[1]}${x[1]=='Comptes'?', 1 virement à faire':''}"`}>${ic(x[0])}${wide||on?x[1]:''}${x[1]=='Comptes'?'<span class="bdg" aria-hidden="true">1</span>':''}</button>`};
  const add=`<div class="addw"><button class="add" data-a="like" ${wide?'':'aria-label="Ajouter une dépense"'}>${ic('add')}${wide?'Ajouter':''}</button></div>`;
  el.innerHTML=(wide?`<nav class="side" aria-label="Navigation de Pocket"><div class="logo"><i></i>pocket<button class="ib" data-a="nav" aria-label="Masquer la barre latérale">${ic('left_panel_close')}</button></div>${add}${[...nav.slice(0,3),['calendar_view_month','À venir'],nav[3],['bar_chart','Rapports'],['autorenew','Abonnements']].map(tab).join('')}<div class="sp"></div><button data-a="nav">${ic('android')}App Android</button><button data-a="nav">${ic('settings')}Réglages</button></nav>`:'')
  +`<div class="scroll-y"><div class="page"></div></div>`+(wide?'':`<div class="fade"></div><div class="dock"><nav class="tabs" aria-label="Navigation de Pocket">${nav.map(tab).join('')}</nav>${add}</div>`)+`<div class="live" aria-live="polite"></div>`;
  this.page=$('.page',el);this.live=$('.live',el);this.sc=$('.scroll-y',el);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled)this.act(b.dataset.a,b.dataset.v,b)});
  el.addEventListener('input',e=>{const t=e.target;if(t.matches('.amtin input')){t.value=t.value.replace('.',',').replace(/[^\d,]/g,'').replace(/(,\d{0,2}).*/,'$1').slice(0,8);this.sh.amt=t.value;this.sh.k=null;this.out()}if(t.dataset.k=='n')this.sh.n=t.value});
  el.addEventListener('keydown',e=>{if(e.key!='Escape')return;if(this.sh){e.preventDefault();this.close()}else if(this.m!=null)this.read(null)});
  if(!wide)this.sc.addEventListener('scroll',()=>$('.top',el)?.classList.toggle('cp',this.sc.scrollTop>4),{passive:true});
  this.render()}
 load(k){this.close();this.s=SCEN[k]();this.open=null;this.fold={};this.t=0;this.w={};this.fig=null;this.live.innerHTML='';this.sc.scrollTop=0;this.render()}
 commit(fn,msg){this.hist=JSON.stringify(this.s);fn(this.s);this.render();this.snack(msg,1)}
 snack(t,undo){clearTimeout(this.tm);this.live.innerHTML=`<div class="snack"><span>${esc(t)}</span>${undo?'<button data-a="undo">Annuler</button>':''}</div>`;if(!calm())$('.snack',this.live).animate([{opacity:0,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:220,easing:EASE});this.tm=setTimeout(()=>this.live.innerHTML='',7000)}

 figure(a){return grp(Math.floor(a/100))+`<small>,${String(a%100).padStart(2,'0')}${NB}€</small>`}
 slip(){const s=this.s,m=firstShort(s);if(m==null)return '';const b=this.heavy(m);return `<div class="slips"><div class="slip" data-s="short"><div><b>${cap(long(m))} est trop juste</b><span class="sub">Il manque ${eur(-marge(s,m))}</span></div><button class="btn ton" data-a="${b?'spread':'month'}" data-v="${m}">${b?'Préparer':'Voir'}</button></div></div>`}
 // the one bill that makes a month short, if spreading it is enough
 heavy(m){const s=this.s,b=s.lines.filter(l=>l.k=='fix'&&!l.pot&&(l.f==12||l.f===0)&&amt(l,m)).sort((x,y)=>y.c-x.c)[0];if(!b)return null;const t=structuredClone(s);t.lines.find(l=>l.id==b.id).pot='x';return fits(t,b.c,m)?b:null}
 // one column per month: what is put aside, then in yellow the margin that adds up above it
 pocket(){const s=this.s,S=[],C=[];for(let m=0;m<=LAST;m++){S.push(aside(s,m));C.push(Math.max(0,cum(s,m)))}const mx=Math.max(1,...S.map((v,i)=>v+C[i]));
  return `<div class="pk">${this.slip()}<div class="front pl year"><p class="lab"></p><p class="mar"></p><p class="plus"></p>
  <div class="cols13" role="slider" tabindex="0" aria-label="Mois par mois" aria-valuemin="0" aria-valuemax="${LAST}">${S.map((v,m)=>`<span><i class="mg" data-h="c${m}" style="height:${C[m]/mx*100}%"></i><i data-h="s${m}" style="height:${v/mx*100}%"></i></span>`).join('')}</div><div class="ax"><span aria-hidden="true">décembre</span><span aria-hidden="true">${full(LAST)}</span><span class="what"></span></div></div></div>`}
 read(m){const p=$('.front',this.page);if(!p)return;const s=this.s,k=m??LAST,none=!Object.keys(s.pots).length,v=none?cum(s,k):aside(s,k),c=cum(s,k);this.m=m;p.classList.toggle('rd',m!=null);
  $('.lab',p).textContent=none?`Marge d’ici ${long(k)}`:`De côté fin ${long(k)}`;const f=$('.mar',p);f.innerHTML=this.figure(Math.max(0,v));
  $('.plus',p).innerHTML=none?'si tu ne dépenses rien de plus':k?`<i></i><b>${c<0?'0'+NB+'€':eur(c)}</b> de marge d’ici là`:'ce mois-ci';
  $$('.cols13 span',p).forEach((x,i)=>x.classList.toggle('on',i==m));const ch=changes(s).filter(x=>x.m==m);$('.what',p).textContent=m==null?'':ch.length?ch.map(x=>x.t+(x.z?' s’arrête':`, ${x.w}`)).join(' et '):k?`Marge ${de(k)} : ${eur(marge(s,k))}`:'';
  const r=$('.cols13',p);r.setAttribute('aria-valuenow',k);r.setAttribute('aria-valuetext',`${full(k)}, ${none?'':eur(v)+' de côté, '}${eur(c)} de marge`);if(this.wide)this.pick(m??0)}

 tickets(){const C=changes(this.s);if(!C.length)return '';return `<section class="sec"><header><h4>Ce qui change</h4></header><ul class="tix">${C.map(x=>`<li class="day"><button class="tk" data-a="month" data-v="${x.m}" style="--c:var(--${x.l.col})" aria-label="${esc(x.t)}, ${x.v}, le ${nth(x.d)} ${full(x.m)}, ${x.w}"><span class="stub"><b>${nth(x.d)}</b><small>${MS[cal(x.m)]}</small>${ic(x.l.i)}</span><span class="tkb"><span>${esc(x.t)}</span><b class="n p">${x.v}</b><em>${x.w}</em></span></button></li>`).join('')}</ul></section>`}

 months(){const s=this.s,M=Array.from({length:LAST},(_,i)=>i+1),V=M.map(m=>marge(s,m)),mx=Math.max(1,...V),lo=V.indexOf(Math.min(...V))+1,C=changes(s);
  return `<section class="sec mth"><header class="shd"><h4>Mois après mois</h4>${V[lo-1]<0?'':`<span>le plus serré : ${name(lo)}</span>`}</header><ul class="lines">${M.map(m=>{const v=V[m-1],op=this.open==m,w=list(C.filter(x=>x.m==m).map(x=>x.t+(x.z?' s’arrête':''))),h=v<0?'':w;
   return `<li class="line ${op?'open':''}" data-m="${m}"><button class="bar ${v<0?'off':''}" data-a="open" data-v="${m}" aria-expanded="${op}" aria-label="${full(m)}, ${v<0?`il manque ${eur(-v)}`:`marge prévue ${eur(v)}`}${h?', '+esc(h):''}">${v<0?'<span class="hatch"></span>':`<span class="mk ${v>=mx?'full':''}" data-w="m${m}" style="width:${v/mx*100}%"></span>`}<span class="nm">${cap(name(m))}${h?`<small>${esc(h)}</small>`:''}</span><span class="end n p">${v<0?`manque ${eur(-v)}`:eur(v)}</span></button>${op?this.more(m):''}</li>`}).join('')}</ul></section>`}
 more(m){const s=this.s,row=(t,v,sg)=>v?`<li><span>${t}</span><b class="n p">${sg}${eur(v)}</b></li>`:'',a=aside(s,m),d=debt(s,m),B=s.lines.filter(l=>l.pot&&amt(l,m));
  return `<div class="more"><div><ul class="mv">${row('Revenus',tot(s,m,'in'),'+')}${row('Dépenses à date fixe',tot(s,m,'fix'),'−')}${row('Dépenses au fil du mois',tot(s,m,'day'),'−')}${row('Épargne',tot(s,m,'sav'),'−')}</ul>${B.map(l=>`<p class="cap">${esc(l.n)}, ${eur(amt(l,m))}, est payé par sa poche.</p>`).join('')}${a||d?`<p class="cap">À la fin du mois : ${[a?`<b>${eur(a)}</b> de côté`:'',d?`<b>${eur(d)}</b> à rembourser`:s.lines.some(l=>l.left)?'plus rien à rembourser':''].filter(Boolean).join(', ')}.</p>`:''}<div class="acts"><button class="btn ton" data-a="nav">Ouvrir le plan ${de(m)}</button></div></div></div>`}

 // the year, line by line: colour for what happened, pale for what is planned
 rows(){const s=this.s,one=l=>({id:l.id,n:l.n,i:l.i,col:l.col,p:m=>amt(l,m),r:m=>real(l,m)}),grpd=(id,n,i,col,k)=>{const ls=s.lines.filter(l=>l.k==k),cn=ls.filter(l=>!l.pot);return ls.length?[{id,n,i,col,kids:ls.length>1?ls.map(one):null,p:m=>sum(cn.map(l=>amt(l,m))),r:m=>sum(cn.map(l=>real(l,m)))}]:[]};
  const off={id:'off',n:'Hors plan',i:'more_horiz',col:'penline',p:()=>0,r:m=>m<0?s.off[m-BACK]:s.offNow};
  return [...grpd('in','Revenus','payments','olive','in'),...grpd('fix','À date fixe','event_repeat','ardoise','fix'),...of(s,'day').map(one),off,...grpd('sav','Épargne','savings','mimosa','sav')]}
 strip(r){const V=[];for(let m=BACK;m<=LAST;m++)V.push([r.p(m),m<=0?r.r(m):0,m]);const mx=Math.max(1,...V.map(x=>Math.max(x[0]*(x[2]>=0),x[1])));
  return `<span class="st" aria-hidden="true">${V.map(([p,v,m])=>m<0?`<i class="re" style="height:${v/mx*100}%"></i>`:m?`<i style="height:${p/mx*100}%"></i>`:`<i style="height:${Math.max(p,v)/mx*100}%;--d:${v/Math.max(p,v,1)*100}%" class="nw"></i>`).join('')}</span>`}
 line(r,kid){const op=this.fold[r.id],t=`${ic(r.i)}<span class="nm">${esc(r.n)}</span>`;return `<li class="yl ${kid?'kid':''}" data-r="${r.id}" style="--c:var(--${r.col})">${r.kids?`<button class="yn" data-a="fold" data-v="${r.id}" aria-expanded="${!!op}">${t}${ic('expand_more')}</button>`:`<span class="yn">${t}</span>`}${this.strip(r)}<span class="ya"></span></li>${op&&r.kids?r.kids.map(k=>this.line(k,1)).join(''):''}`}
 byline(){const n=LAST-BACK+1;return `<section class="sec yr"><header class="shd"><h4>Ligne par ligne</h4><b class="ym"></b></header><div class="yb"><ul>${this.rows().map(r=>this.line(r)).join('')}</ul><div class="scrub" role="slider" tabindex="0" aria-label="Mois affiché" aria-valuemin="${BACK}" aria-valuemax="${LAST}" style="--n:${n}"><i></i></div></div><div class="yx" aria-hidden="true"><span>juil. 2026</span><span>déc. 2027</span></div></section>`}
 pick(m){const box=$('.yr',this.page);if(!box)return;this.t=m;$('.ym',box).textContent=m==0?'Décembre, en cours':cap(full(m));$('.ym',box).classList.toggle('p',m>0);const sc=$('.scrub',box);$('i',sc).style.left=(m-BACK)/(LAST-BACK+1)*100+'%';sc.setAttribute('aria-valuenow',m);sc.setAttribute('aria-valuetext',m==0?'décembre, en cours':full(m));
  const all=this.rows().flatMap(r=>[r,...(r.kids||[])]);$$('.yl',box).forEach(x=>{const r=all.find(y=>y.id==x.dataset.r&&(!x.classList.contains('kid')||!y.kids)),p=r.p(m),v=r.r(m),a=$('.ya',x);a.innerHTML=m>0?p?`<b class="n p">${eur(p)}</b>`:'<b class="no">·</b>':v||p?`<b class="n">${eur(v)}</b>${p&&p!=v?`<small class="p">sur ${eur(p)}</small>`:''}`:'<b class="no">·</b>'})}

 // hover, drag, tap or arrow keys; a tap holds the month, a second one lets go
 slide(el,a,b,get,set,rest){if(!el)return;const at=e=>{const r=el.getBoundingClientRect();return Math.max(a,Math.min(b,Math.floor((e.clientX-r.left)/r.width*(b-a+1))+a))},ms=e=>e.pointerType=='mouse';let x=null,on=0;
  el.addEventListener('pointerdown',e=>{if(ms(e))set(at(e));else{x=e.clientX;on=0}});
  el.addEventListener('pointermove',e=>{if(ms(e))set(at(e));else if(x!=null&&(on||Math.abs(e.clientX-x)>6)){on=1;set(at(e))}});
  el.addEventListener('pointerup',e=>{if(ms(e)||x==null)return;const n=at(e);set(on?n:n==get()?rest:n);x=null});
  el.addEventListener('pointercancel',()=>{x=null});el.addEventListener('pointerleave',e=>{if(ms(e))set(rest)});
  el.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(d||e.key=='Home'||e.key=='End'){e.preventDefault();set(d?Math.max(a,Math.min(b,(get()??b)+d)):e.key=='Home'?a:b)}})}

 render(){const s=this.s,ae=document.activeElement,key=this.el.contains(ae)&&ae.dataset.a?`[data-a="${ae.dataset.a}"]${ae.dataset.v?`[data-v="${ae.dataset.v}"]`:''}`:null,st=this.sc.scrollTop,tx=$('.tix',this.page)?.scrollLeft,none=!s.lines.length;
  const top=`<div class="top av ${!this.wide&&st>4?'cp':''}">${this.wide?'':`<button class="ib" data-a="nav" aria-label="Retour au plan">${ic('arrow_back')}</button>`}<h4>À venir</h4>${none?'':`<button class="btn ton newl" data-a="project" aria-haspopup="dialog" aria-label="Prévoir un projet">${ic('add')}<span>Projet</span></button>`}</div>`;
  const nil=`<div class="nil"><p>Rien de prévu pour l’instant</p><button class="btn ton" data-a="nav">Ouvrir le plan</button></div>`;
  this.page.innerHTML=top+(none?nil:this.wide?`<div class="cols"><div>${this.pocket()}${this.months()}</div><div class="rt">${this.tickets()}${this.byline()}</div></div>`:`${this.pocket()}${this.tickets()}${this.months()}${this.byline()}`);
  if(tx)$('.tix',this.page).scrollLeft=tx;this.m=null;if(!none){this.read(null);this.pick(this.t);this.slide($('.cols13',this.page),0,LAST,()=>this.m,m=>this.read(m),null);this.slide($('.scrub',this.page),BACK,LAST,()=>this.t,m=>this.pick(m),0)}
  if(key&&!this.sh)$(key,this.page)?.focus({preventScroll:true});this.anim()}
 anim(){const w={};for(const [q,p] of [['w','width'],['h','height']])$$(`[data-${q}]`,this.page).forEach(x=>{const k=q+x.dataset[q],v=x.style[p];if(this.w[k]&&this.w[k]!=v&&!calm())x.animate([{[p]:this.w[k]},{[p]:v}],{duration:450,easing:EASE});w[k]=v});this.w=w}

 act(a,v){const s=this.s;
  if(a=='open'){const was=this.open;this.open=was==v?null:+v;this.render();const x=$(`.line[data-m="${v}"] .more`,this.page);if(x&&!calm())x.animate([{height:0,opacity:0},{height:x.offsetHeight+'px',opacity:1}],{duration:193,easing:EASE})}
  if(a=='month'){this.open=+v;this.render();const x=$(`.line[data-m="${v}"]`,this.page),z=this.zoom||1;this.sc.scrollTo({top:this.sc.scrollTop+(x.getBoundingClientRect().top-this.sc.getBoundingClientRect().top)/z-(this.wide?24:78),behavior:calm()?'auto':'smooth'});$('.bar',x).focus({preventScroll:true})}
  if(a=='fold'){this.fold[v]=!this.fold[v];const st=this.t;this.render();this.pick(st);if(this.fold[v]&&!calm())$$('.yl.kid',this.page).forEach(x=>x.animate([{opacity:0},{opacity:1}],{duration:180,easing:EASE}))}
  if(a=='project')this.sheet({t:'project',amt:'',n:'',k:null});if(a=='spread')this.sheet({t:'spread',m:+v});
  if(a=='key'){const i=$('.amtin input',this.el);let t=this.sh.amt;t=v=='<'?t.slice(0,-1):v==','?(t.includes(',')?t:(t||'0')+','):(t+v).replace(/^0(?=\d)/,'').replace(/(,\d\d).*/,'$1').slice(0,8);this.sh.amt=i.value=t;this.sh.k=null;this.out()}
  if(a=='later'||a=='sooner'){this.sh.k+=a=='later'?1:-1;this.out();const b=$(`[data-a=${a}]`,this.el);(b.disabled?$(`[data-a=${a=='later'?'sooner':'later'}]`,this.el):b).focus({preventScroll:true})}
  if(a=='add'){const o={n:this.sh.n.trim()||'Projet',a:cents(this.sh.amt),k:this.sh.k};this.close();this.open=null;this.sc.scrollTo({top:0});this.commit(s=>prepare(s,o),`${o.n}, ${eur(share(o.a,o.k))} par mois dès janvier`)}
  if(a=='doit'){const m=this.sh.m,b=this.heavy(m);this.close();const fn=()=>this.commit(s=>prepare(s,{n:b.n,a:b.c,k:m,bill:b.id}),`${b.n}, ${eur(share(b.c,m))} par mois dès janvier`),x=$('[data-s]',this.page);if(x&&!calm())x.animate([{transform:'none'},{transform:'translateY(100px)'}],{duration:150,easing:OUT,fill:'forwards'}).onfinish=fn;else fn()}
  if(a=='undo'){this.s=JSON.parse(this.hist);this.live.innerHTML='';this.render()}
  if(a=='x')this.close();if(a=='like')this.snack('S’ouvre comme sur l’accueil');if(a=='nav')this.snack('Pas dans ce prototype')}
 sheet(o){this.close();this.sh={...o,ret:document.activeElement};const d=document.createElement('dialog'),id='h'+(this.wide?'w':'p'),pr=o.t=='project';d.setAttribute('aria-labelledby',id);d.tabIndex=-1;
  d.innerHTML=`<div class="dh"><h4 id="${id}">${pr?'Prévoir un projet':`Préparer ${esc(this.heavy(o.m).n)}`}</h4><button class="ib" data-a="x" aria-label="Fermer">${ic('close')}</button></div>${pr?`<label class="amtin"><span class="sr">Prix en euros</span><input inputmode="${this.wide?'decimal':'none'}" autocomplete="off" placeholder="0" size="3" value=""><span>€</span></label>`:''}<div class="outp"></div>${pr?`<label class="pick pn"><span>Nom</span><input data-k="n" placeholder="Canapé" autocomplete="off" maxlength="30"></label><div class="pair"><button class="btn pri" data-a="add" disabled>Ajouter au plan</button></div><div class="keys">${[1,2,3,4,5,6,7,8,9,',',0,'<'].map(k=>`<button data-a="key" data-v="${k}" ${k=='<'?'aria-label="Effacer"':''}>${k=='<'?ic('backspace'):k}</button>`).join('')}</div>`:''}`;
  const sc=document.createElement('div');sc.className='scrim';sc.dataset.a='x';this.el.append(sc,d);$$(':scope>:not(.scrim,dialog,.live)',this.el).forEach(x=>x.inert=true);this.out();d.show();(pr?$('input',d):d).focus({preventScroll:true});
  if(!calm())d.animate(this.wide?[{opacity:0,scale:.96},{opacity:1,scale:1}]:[{transform:'translateY(60%)'},{transform:'none'}],{duration:280,easing:'cubic-bezier(.2,.9,.3,1)'})}
 out(){const o=$('.outp',this.el),s=this.s,h=this.sh;$('.amtin',this.el)?.classList.toggle('lg',(h.amt||'').length>5);
  if(h.t=='spread'){const b=this.heavy(h.m),q=share(b.c,h.m),t=structuredClone(s);prepare(t,{n:b.n,a:b.c,k:h.m,bill:b.id});const M=Array.from({length:h.m},(_,i)=>i+1);o.innerHTML=`<p class="lead2"><b>${eur(q)} par mois</b> de janvier à ${name(h.m)}, au lieu de ${eur(b.c)} d’un coup.</p><ul class="mv">${M.map(m=>`<li><span>Marge ${de(m)}</span><b class="n p">${eur(marge(t,m))}</b></li>`).join('')}</ul><div class="pair"><button class="btn pri" data-a="doit">Étaler</button><button class="btn txt" data-a="x">Plus tard</button></div>`;return}
  const a=cents(h.amt),k0=a?soon(s,a):null,ok=a&&k0;$('[data-a=add]',this.el).disabled=!ok;
  if(!a){o.innerHTML='<p class="verd">Combien ça coûte ?</p>';return}if(!k0){o.innerHTML=`<p class="verd">Trop pour les douze prochains mois. Tes marges vont jusqu’à ${eur(Math.floor(most(s)/100)*100)}.</p>`;return}
  h.k=Math.max(k0,h.k??k0);const q=share(a,h.k),left=Math.min(...Array.from({length:h.k},(_,i)=>marge(s,i+1)))-q;
  o.innerHTML=`<div class="step"><span><small>${h.k==k0?'Au plus tôt':'Prêt'}</small><b aria-live="polite">en ${long(h.k)}</b></span><button data-a="sooner" aria-label="Plus tôt" ${h.k<=k0?'disabled':''}>${ic('chevron_left')}</button><button data-a="later" aria-label="Plus tard" ${h.k>=LAST?'disabled':''}>${ic('chevron_right')}</button></div><p class="lead2"><b>${eur(q)} par mois</b> dès janvier. Il te restera au moins ${eur(left)} de marge.</p>`}
 close(){if(!this.sh)return;const r=this.sh.ret;this.sh=null;$$('dialog,.scrim',this.el).forEach(x=>x.remove());$$('[inert]',this.el).forEach(x=>x.inert=false);if(r?.isConnected)r.focus({preventScroll:true})}
}
window.phone=new App($('#phone'),false);window.desk=new App($('#desk'),true);
$$('[data-scen]').forEach(b=>b.onclick=()=>{phone.load(b.dataset.scen);desk.load(b.dataset.scen);$$('[data-scen]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.scen==b.dataset.scen))});
$$('[data-try]').forEach(b=>b.onclick=e=>{e.stopPropagation();$('[data-scen=today]').click();$('#phone').scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'});const t=b.dataset.try;
 if(t=='read')return phone.read(6);if(t=='open')return phone.act('month',3);if(t=='project')return phone.act('project');if(t=='lines'){phone.sc.scrollTop=9999;phone.pick(-1)}});
const fit=()=>{const w=$('.deskwrap').clientWidth;desk.zoom=$('#desk').style.zoom=Math.max(.5,Math.min(1,w/1240))};const deskRO=new ResizeObserver(fit);deskRO.observe($('.deskwrap'));fit();
}
