{
const NB='\u00a0',NN='\u202f',$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const grp=n=>String(n).replace(/\B(?=(\d{3})+$)/g,NB);
const eur=c=>{const a=Math.abs(c),r=a%100;return (c<0?'−':'')+grp(Math.floor(a/100))+(r?','+String(r).padStart(2,'0'):'')+NB+'€'};
const ic=n=>`<span class="i" aria-hidden="true">${n}</span>`,calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE='cubic-bezier(.2,0,0,1)',OUT='cubic-bezier(.3,0,.8,.15)';
const big=c=>{const a=Math.abs(c),r=a%100;return `${grp(Math.floor(a/100))}<small>${r?','+String(r).padStart(2,'0'):''}${NB}€</small>`};
const cents=s=>Math.round(parseFloat(String(s).replace(/\s/g,'').replace(',','.')||0)*100)||0;
const LINES=[['loyer','Loyer','cottage','ardoise',78000],['courses','Courses','shopping_cart','menthe',32000],['sorties','Sorties','local_bar','abricot',10000],['voyage','Voyage','flight','mimosa',20000]];
const MON=['déc.','janv.','févr.','mars','avr.','mai','juin'],MONL=['décembre','janvier','février','mars','avril','mai','juin'];
const SAY=[
 ['Glisse ta paie dans la poche.',''],
 ['Colorie ce qui est prévu.','D’un trait, ligne par ligne.'],
 ['Tu achètes quelque chose ? Note-le.','Un montant, une ligne, c’est noté.'],
 ['Envie d’un achat ? Garde + appuyé.','Pour le tester avant.'],
 ['Et dans six mois ?','Parcours les mois, jusqu’en juin.'],
 ['À toi.','Quatre étapes, et cette poche est la tienne.']];

class App{
 constructor(el,wide){this.el=el;this.wide=wide;el.classList.toggle('wide',wide);this.view='tour';this.tour(0);
  el.addEventListener('keydown',e=>{if(e.key=='Escape'&&this.dlg){e.preventDefault();this.shut()}})}
 q(s){return $(s,this.el)} qa(s){return $$(s,this.el)}
 live(t){$('#live').textContent=t}
 run(k){this.shut(true);if(k=='setup')this.setup(0,true);else if(k=='home')this.home(true);else if(k=='disc')this.disc();else this.tour(+k)}

 /* ---------- figure ---------- */
 fig(to,now){const b=this.q('.big');if(!b)return;cancelAnimationFrame(this.raf);const from=this.shown??to;
  const put=v=>{this.shown=v;b.innerHTML=big(Math.round(v/100)*100===v?v:v);b.classList.toggle('long',Math.abs(v)>=1e5)};
  if(now||calm()||from===to)return put(to);const t0=performance.now(),d=420;
  const step=t=>{const k=Math.min(1,(t-t0)/d),e=1-(1-k)**3;put(k<1?Math.round((from+(to-from)*e)/100)*100:to);if(k<1)this.raf=requestAnimationFrame(step)};this.raf=requestAnimationFrame(step)}

 /* ---------- the tour ---------- */
 tour(a){this.view='tour';clearTimeout(this.tm);cancelAnimationFrame(this.raf);this.act=a;this.done=new Set(a>1?LINES.map(l=>l[0]):[]);this.sp={courses:a>2?2400:0,sorties:0};this.mo=0;this.shown=null;this.ok=false;
  this.el.innerHTML=`<div class="tour"><div class="tb"><button class="ib" data-a="back" aria-label="Geste précédent">${ic('arrow_back')}</button><div class="seg5" role="img"></div><button class="btn txt" data-a="skip">Passer</button></div>
  <div class="say"><h4 tabindex="-1"></h4><p></p></div>
  <div class="stage"><div class="mouth"></div><div class="front"><div class="lab"><span></span><small>un exemple</small></div><div class="body"></div></div><div class="below"></div></div><div class="foot"></div></div>`;
  this.q('.tb').onclick=e=>{const b=e.target.closest('[data-a]');if(!b)return;b.dataset.a=='back'?this.tour(this.act-1):this.setup(0,true)};
  this.paint()}
 rest(){return 200000-LINES.reduce((n,l)=>n+(this.done.has(l[0])?l[4]:0),0)-LINES.reduce((n,l)=>n+Math.max(0,(this.sp[l[0]]||0)-l[4]),0)}
 say(h,p){const t=this.q('.say h4'),s=this.q('.say p');const set=()=>{t.textContent=h.replace(/ ([?!:;])/g,NN+'$1');s.textContent=p.replace(/ ([?!;])/g,NN+'$1').replace(/ :/g,NB+':')};
  set();if(!calm())for(const x of[t,s])x.animate([{opacity:0},{opacity:1}],{duration:160,easing:'linear'});this.live(h+' '+p)}
 next(label='Continuer'){this.ok=true;this.q('.foot').innerHTML=`<button class="btn pri" data-n>${label}</button>`;const b=this.q('[data-n]');b.onclick=()=>this.go(this.act+1);if(this.kb)b.focus()}
 go(a){const out=a==2&&!calm()?this.qa('.bar[data-k=loyer],.bar[data-k=voyage]'):[];if(out.length&&!this.leaving){this.leaving=true;const at=this.act;Promise.all(out.map(x=>x.animate([{opacity:1},{opacity:0,transform:'translateY(-6px)'}],{duration:150,easing:OUT,fill:'forwards'}).finished)).catch(()=>{}).then(()=>{this.leaving=false;if(this.view=='tour'&&this.act==at&&out[0].isConnected)this.go2(a)});return}if(!this.leaving)this.go2(a)}
 go2(a){this.act=a;this.ok=false;this.paint(true);const t=this.q('.say h4');if(this.kb)t.focus({preventScroll:true})}
 paint(){const a=this.act,q=s=>this.q(s);this.say(...SAY[a]);
  q('.seg5').innerHTML=[0,1,2,3,4].map(i=>`<i class="${i<a?'ok':i==a?'now':''}"></i>`).join('');q('.seg5').setAttribute('aria-label',a<5?`Geste ${a+1} sur 5`:'5 gestes sur 5');q('.seg5').style.visibility=a>4?'hidden':'';
  q('[data-a=back]').hidden=!a;q('[data-a=skip]').style.visibility=a>4?'hidden':'';
  q('.foot').innerHTML='';const f=q('.front'),lab=q('.lab span');q('.lab small').style.visibility=a>4?'hidden':'';
  const pocket=(n,t)=>{lab.textContent=t;if(!q('.swipe'))q('.body').innerHTML=`<div class="fig"><span class="swipe"><b class="big n"></b></span></div>`;f.classList.toggle('dry',!n)};
  q('.mouth').classList.toggle('shut',a>0&&a<5);
  if(a==0){pocket(0,'Dans ta poche');this.fig(0,true);q('.below').innerHTML='';this.pay()}
  if(a==1){pocket(1,'Dans ta poche');q('.mouth').innerHTML='';this.fig(this.rest(),this.shown==null);this.plan()}
  if(a==2){pocket(1,'Reste à dépenser');this.fig(this.rest(),this.shown==null);this.bars();this.plus('Ajouter une dépense',()=>this.note(LINES.filter(l=>this.sp[l[0]]!=null),(c,k)=>this.noted(c,k)))}
  if(a==3){pocket(1,'Reste à dépenser');this.fig(this.rest(),this.shown==null);this.bars();this.plus('Tester un achat',()=>this.hold(true),true)}
  if(a==4){this.months()}
  if(a==5){q('.body').innerHTML='';pocket(1,'Dans ta poche');this.shown??=this.rest();this.fig(this.shown,true);q('.below').innerHTML='';requestAnimationFrame(()=>{f.classList.add('dry');this.fig(0)});
   q('.mouth').innerHTML='';q('.foot').innerHTML=`<button class="btn txt" data-l>Plus tard</button><button class="btn pri" data-n>Préparer mon mois</button>`;q('[data-n]').onclick=()=>this.setup(0,true);q('[data-l]').onclick=()=>this.home(false,true)}}

 /* 1. the pay slip */
 pay(){const m=this.q('.mouth');m.innerHTML=`<button class="pay" aria-label="Glisser le salaire dans la poche, 2${NB}000 euros">${ic('payments')}<span><b>Salaire</b><small>reçu le 5</small></span><strong class="n">2${NB}000${NB}€</strong></button>`;
  const p=$('.pay',m);let y0=null,dy=0,moved=false,gone=false;
  const into=()=>{if(gone)return;gone=true;const done=()=>{m.innerHTML='';m.classList.add('shut');this.q('.front').classList.remove('dry');this.fig(200000);this.say('2'+NB+'000 € dans ta poche.','Mais une partie est déjà prise.');this.next()};
   if(calm())return done();p.animate([{transform:`translateY(${dy}px)`},{transform:'translateY(176px)'}],{duration:190,easing:OUT,fill:'forwards'}).finished.then(done,()=>{})};
  p.onpointerdown=e=>{if(e.button||gone)return;y0=e.clientY;moved=false;p.setPointerCapture(e.pointerId)};
  p.onpointermove=e=>{if(y0==null)return;dy=Math.max(-6,Math.min(150,e.clientY-y0));if(Math.abs(dy)>5)moved=true;p.style.transform=`translateY(${dy}px)`};
  p.onpointerup=()=>{if(y0==null)return;y0=null;if(moved){if(dy>38)into();else this.home0(p,dy),dy=0}};
  p.onpointercancel=()=>{if(y0==null)return;y0=null;this.home0(p,dy);dy=0};
  p.onclick=e=>{this.kb=e.detail===0;if(!moved)into();moved=false}}
 home0(p,dy){p.style.transform='';if(!calm())p.animate([{transform:`translateY(${dy}px)`},{transform:'none'}],{duration:220,easing:EASE})}

 /* 2. colour in the plan */
 plan(){const b=this.q('.below');b.innerHTML=LINES.map(([k,n,i,c,v])=>`<button class="bar todo" data-k="${k}" style="--c:var(--${c})" aria-label="Prévoir ${n}, ${v/100} euros"><span class="mk" style="width:0"></span>${ic(i)}<span class="nm">${n}</span><span class="end n">${eur(v)}</span></button>`).join('');
  if(!calm())$$('.bar',b).forEach(x=>x.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:180,easing:EASE}));
  $$('.bar',b).forEach(el=>{const [k,n,,,v]=LINES.find(l=>l[0]==el.dataset.k),mk=$('.mk',el);let x0=null,f=0,moved=false;
   const base=()=>this.rest(),back=()=>{f=0;mk.style.width='0';this.fig(base())};
   const fill=()=>{if(this.done.has(k))return;this.done.add(k);el.classList.remove('todo','drag');mk.classList.add('full');mk.style.width='100%';el.setAttribute('aria-disabled','true');el.setAttribute('aria-label',`${n}, ${v/100} euros prévus`);this.fig(base());this.live(`${n}, prévu. Il reste ${base()/100} euros.`);
    if(this.done.size==4)this.tm=setTimeout(()=>{if(this.act!=1)return;this.q('.lab span').textContent='Reste à dépenser';this.say('600 € : ton reste à dépenser.','Tout ce qui est prévu en est déjà retiré.');this.next()},calm()?0:450)};
   el.onpointerdown=e=>{if(e.button||this.done.has(k))return;x0=e.clientX;moved=false;el.setPointerCapture(e.pointerId)};
   el.onpointermove=e=>{if(x0==null)return;if(!moved&&Math.abs(e.clientX-x0)<6)return;moved=true;el.classList.add('drag');const r=el.getBoundingClientRect();f=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));mk.style.width=f*100+'%';this.fig(Math.round((base()-v*f)/100)*100,true)};
   el.onpointerup=()=>{if(x0==null)return;x0=null;el.classList.remove('drag');if(moved)f>.33?fill():back()};
   el.onpointercancel=()=>{if(x0==null)return;x0=null;el.classList.remove('drag');back()};
   el.onclick=e=>{this.kb=e.detail===0;if(!moved)fill();moved=false}})}

 /* 3. and 4. lines and the + */
 bars(){const b=this.q('.below');b.innerHTML=LINES.filter(l=>this.sp[l[0]]!=null).map(([k,n,i,c,v])=>{const s=this.sp[k],over=s>v;return `<div class="bar ${over?'off':''}" data-k="${k}" style="--c:var(--${c})">${over?'<span class="hatch"></span>':`<span class="mk ${s?'':'full'}" style="width:${100*(1-s/v)}%"></span>`}${ic(i)}<span class="nm">${n}</span><span class="end n" data-e></span></div>`}).join('')}
 plus(label,fn,hold){const f=this.q('.foot');f.innerHTML=`<div class="addw">${hold?`<button class="alt" data-t tabindex="-1">${ic('shopping_bag')}Tester un achat</button>`:''}<button class="add" aria-label="${hold?'Ajouter une dépense':label}" ${hold?'aria-description="Flèche haut : tester un achat"':''}>${ic('add')}</button></div>`;
  const a=$('.add',f),w=$('.addw',f);if(!hold){a.onclick=e=>{this.kb=e.detail===0;fn()};return}
  let t,held=false;const alt=$('.alt',f),over=e=>{const r=alt.getBoundingClientRect();return e.clientX>r.left-8&&e.clientX<r.right+8&&e.clientY>r.top-8&&e.clientY<r.bottom+20};
  this.hold=()=>{w.classList.add('up');alt.tabIndex=0;alt.focus({preventScroll:true})};
  a.oncontextmenu=e=>e.preventDefault();a.onpointerdown=e=>{if(e.button)return;held=false;a.setPointerCapture(e.pointerId);t=setTimeout(()=>{held=true;this.hold()},350)};
  a.onpointermove=e=>held&&alt.classList.toggle('hot',over(e));a.onpointerup=e=>{clearTimeout(t);if(held&&over(e))this.test()};a.onpointercancel=()=>clearTimeout(t);
  if(this.wide)w.onpointerenter=e=>{if(e.pointerType=='mouse')w.classList.add('up'),alt.tabIndex=0};
  a.onclick=e=>{this.kb=e.detail===0;if(!held)this.hold()};a.onkeydown=e=>{if(e.key=='ArrowUp'){e.preventDefault();this.kb=true;this.hold()}};alt.onclick=e=>{this.kb=e.detail===0;this.test()}}
 noted(c,k){const l=LINES.find(x=>x[0]==k),bar=this.q(`.bar[data-k=${k}]`),before=this.sp[k];this.sp[k]+=c;const left=l[4]-this.sp[k];
  if(left<0){this.bars();this.q(`.bar[data-k=${k}] [data-e]`).textContent='dépassé'}else{const m=$('.mk',bar);m.classList.remove('full');m.getBoundingClientRect();m.style.width=100*left/l[4]+'%';$('[data-e]',bar).textContent='reste '+eur(left)}
  this.fig(this.rest());left<0?this.say('Un peu plus que prévu.',`Ton reste couvre les ${eur(-left)} en trop.`):this.say('Ta ligne raccourcit, ton reste ne bouge pas.','C’était prévu.');this.next()}

 /* sheets */
 sheet(h,html){const s=document.createElement('div');s.className='scrim';const d=document.createElement('dialog');d.setAttribute('aria-label',h);d.innerHTML=`<div class="dh"><h4>${h}</h4><button class="ib" data-x aria-label="Fermer">${ic('close')}</button></div>${html}`;
  this.back=document.activeElement;[...this.el.children].forEach(x=>x.inert=true);this.el.append(s,d);d.show();this.dlg=[s,d];s.onclick=()=>this.shut();$('[data-x]',d).onclick=()=>this.shut();
  if(!calm()){d.animate([{transform:'translateY(40px)',opacity:0},{transform:'none',opacity:1}],{duration:200,easing:EASE});s.animate([{opacity:0},{opacity:1}],{duration:150})}return d}
 shut(quiet){if(!this.dlg)return;this.dlg.forEach(x=>x.remove());this.dlg=null;[...this.el.children].forEach(x=>x.inert=false);if(!quiet)this.back?.focus?.({preventScroll:true})}
 pad(d,on){let v='';const show=$('[data-v]',d),put=()=>{show.textContent=v||'0';show.style.opacity=v?1:.4;on(cents(v))},hit=k=>{if(k=='<')v=v.slice(0,-1);else if(k==','){if(!v.includes(','))v=(v||'0')+','}else if(!/,\d\d$/.test(v)&&(v.includes(',')||v.replace(/^0/,'').length<4))v=(v=='0'?'':v)+k;put()};
  $('.keys',d).onclick=e=>{const b=e.target.closest('button');if(b)hit(b.dataset.k)};
  d.onkeydown=e=>{if(/^\d$/.test(e.key))hit(e.key);else if(e.key==','||e.key=='.')hit(',');else if(e.key=='Backspace')hit('<');else return;e.preventDefault()};put()}
 keys(){return `<div class="keys" role="group" aria-label="Clavier">${['1','2','3','4','5','6','7','8','9',',','0','<'].map(k=>`<button data-k="${k}" ${k=='<'?'aria-label="Effacer"':''}>${k=='<'?ic('backspace'):k}</button>`).join('')}</div>`}
 note(lines,cb){let c=0;const d=this.sheet('Dépense',`<div class="amtin n" aria-live="polite"><span data-v>0</span><span>€</span></div><p class="hint">Un montant, puis sa ligne.</p><div class="chips">${lines.map(l=>`<button data-l="${l[0]}" style="--c:var(--${l[3]})">${ic(l[2])}${esc(l[1])}</button>`).join('')}</div>${this.keys()}`);
  $('.keys',d).style.display='grid';this.pad(d,x=>{c=x});$('.keys button',d).focus({preventScroll:true});
  $('.chips',d).onclick=e=>{const b=e.target.closest('[data-l]');if(!b)return;if(!c){$('.hint',d).textContent='Indique d’abord un montant.';this.live('Indique d’abord un montant.');return}this.shut(true);cb(c,b.dataset.l)}}
 test(){const r=this.rest();this.q('.addw')?.classList.remove('up');const d=this.sheet('Tester un achat',`<div class="price"><b class="n" data-p></b></div><input type="range" id="${this.wide?'w':'p'}price" min="20" max="1200" step="10" value="120" aria-label="Prix"><p class="verd" aria-live="polite"></p><p class="hint" data-h></p><div class="pair"><button class="btn pri" data-ok>Compris</button></div>`);
  const i=$('input',d),ok=()=>{const v=i.value*100;i.style.setProperty('--v',(i.value-20)/11.8+'%');$('[data-p]',d).textContent=eur(v);i.setAttribute('aria-valuetext',i.value+' euros');
   $('.verd',d).textContent=v<=r?`Oui. Il te restera ${eur(r-v)}.`:`Pas d’un coup. En deux fois, oui.`;$('[data-h]',d).textContent=v<=r?'Fais glisser le prix.':`${eur(v/2)} en décembre, ${eur(v/2)} en janvier.`};
  i.oninput=ok;ok();i.focus({preventScroll:true});$('[data-ok]',d).onclick=()=>{this.shut(true);if(this.act==3&&this.view=='tour'){this.say('Tu sais avant d’acheter.','Un test n’enregistre rien.');this.next()}}}

 /* 5. the months */
 months(){const f=this.q('.front'),goal=140000;f.classList.remove('dry');cancelAnimationFrame(this.raf);this.shown=null;this.q('.lab span').innerHTML='De côté fin <span data-m>décembre</span>';
  this.q('.body').innerHTML=`<p style="padding:2px 20px 0"><b class="big n soft" style="font-size:48px;height:52px;line-height:52px;text-indent:-2px"></b></p><div class="cols7" role="slider" tabindex="0" aria-label="Mois" aria-valuemin="0" aria-valuemax="6">${MON.map((m,i)=>`<span><i style="height:${14+12*i}px"></i>${m}</span>`).join('')}</div>`;
  this.q('.below').innerHTML=`<div class="goal"><div class="gp"><i></i>${ic('flight')}</div><div><b>Voyage</b><small class="n" data-g></small></div></div>`;this.q('.goal i:first-child');
  const c=this.q('.cols7'),set=i=>{i=Math.max(0,Math.min(6,i));const first=this.mo!==i;this.mo=i;$$('span',c).forEach((s,j)=>{s.classList.toggle('upto',j<=i);s.classList.toggle('now7',j==i)});const v=20000*(i+1);this.q('.big').innerHTML=big(v);this.q('[data-m]').textContent=MONL[i];this.q('.gp i').style.transform=`scaleY(${v/goal})`;this.q('[data-g]').textContent=`${eur(v)} sur ${eur(goal)}`;c.setAttribute('aria-valuenow',i);c.setAttribute('aria-valuetext',`${MONL[i]}, ${v/100} euros de côté`);
   if(i==6&&!this.ok){this.say('En juin, le voyage est prêt.','200 € par mois, mis de côté avant de dépenser.');this.next()}};
  const at=e=>{const r=c.getBoundingClientRect();set(Math.floor((e.clientX-r.left)/r.width*7))};let on=false;
  c.onpointerdown=e=>{if(e.button)return;on=true;this.kb=false;c.setPointerCapture(e.pointerId);at(e)};c.onpointermove=e=>on&&at(e);c.onpointerup=c.onpointercancel=()=>on=false;
  c.onkeydown=e=>{const d={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1}[e.key];if(e.key=='End')set(6);else if(e.key=='Home')set(0);else if(d)set(this.mo+d);else return;this.kb=false;e.preventDefault()};this.mo=-1;set(0)}

 /* ---------- setup, four steps ---------- */
 setup(n,fresh){this.view='setup';if(fresh||!this.S)this.S={day:5,acc:[['Compte courant','account_balance','']],lines:[],off:new Set()};const S=this.S;this.n=n;
  const T=[['Quand commence ton mois ?','Le jour où ta paie arrive, en général.'],['Tes comptes aujourd’hui','Le solde affiché par ta banque maintenant.'],['Ton plan','Touche ce qui revient chaque mois. Un montant suffit.'],['Ce qui reste à venir ce mois-ci','Décoche ce qui est déjà passé sur ton compte.']][n];
  this.el.innerHTML=`<div class="pagey"><div class="tb"><button class="ib" data-a="b" aria-label="Étape précédente" ${n?'':'hidden'}>${ic('arrow_back')}</button><div class="seg5" role="img" aria-label="Étape ${n+1} sur 4">${[0,1,2,3].map(i=>`<i class="${i<n?'ok':i==n?'now':''}"></i>`).join('')}</div><button class="ib" data-a="x" aria-label="Terminer plus tard">${ic('close')}</button></div><div class="scroll-y"><h4 class="t1">${T[0].replace(' ?',NN+'?')}</h4><p class="help">${T[1]}</p><div data-c></div></div><div data-s></div><div class="foot"><button class="btn pri" data-n>${n==3?'Commencer':'Continuer'}</button></div></div>`;
  this.q('[data-a=b]').onclick=()=>this.setup(n-1);this.q('[data-a=x]').onclick=()=>this.home(false,true);this.q('[data-n]').onclick=()=>n==3?this.home(true):this.setup(n+1);
  const C=this.q('[data-c]'),Z=this.q('[data-s]');
  if(n==0){const draw=()=>{const o=[[1,'Le 1er du mois'],[5,'Le 5']],oth=S.day!=1&&S.day!=5;C.innerHTML=`<div class="rows" role="radiogroup" aria-label="Début du mois">${o.map(x=>`<button role="radio" aria-checked="${S.day==x[0]}" data-d="${x[0]}"><span class="rd"></span><span class="g">${x[1]}</span></button>`).join('')}<div style="padding-right:0"><button role="radio" aria-checked="${oth}" data-d="27" style="display:flex;align-items:center;gap:12px;flex:1;min-height:56px"><span class="rd"></span><span class="g">Un autre jour</span></button>${oth?`<select class="daysel" id="${this.wide?'w':'p'}day" aria-label="Jour">${[...Array(28)].map((_,i)=>`<option ${i+1==S.day?'selected':''}>${i+1}</option>`).join('')}</select>`:''}</div></div><p class="help" style="margin-top:14px">${S.day==1?'Ton mois de décembre ira du 1er au 31 décembre.':S.day==5?'Ton mois de décembre ira du 5 décembre au 4 janvier.':S.day>10?`Ton mois de décembre ira du ${S.day} novembre au ${S.day-1} décembre.`:`Ton mois de décembre ira du ${S.day} décembre au ${S.day-1==1?'1er':S.day-1} janvier.`}</p>`;$$('[data-d]',C).forEach(b=>b.onclick=()=>{S.day=+b.dataset.d;draw();$(`[data-d="${S.day}"]`,C)?.focus()});const y=$('.daysel',C);if(y)y.onchange=()=>{S.day=+y.value;draw();($('.daysel',C)||$(`[data-d="${S.day}"]`,C))?.focus()}};draw()}
  if(n==1){const add=[['Compte épargne','savings'],['Titres-restaurant','restaurant'],['Espèces','payments'],['Prêt','request_quote']];const draw=foc=>{C.innerHTML=`<div class="rows">${S.acc.map((a,i)=>`<div>${ic(a[1])}<label class="g" for="${this.wide?'w':'p'}a${i}">${a[0]}</label><span class="fld"><input id="${this.wide?'w':'p'}a${i}" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(a[2])}">€</span></div>`).join('')}</div><div class="pick">${add.filter(x=>!S.acc.some(a=>a[0]==x[0])).map(x=>`<button data-k="${x[0]}">${ic(x[1])}${x[0]}</button>`).join('')}</div>`;
    $$('input',C).forEach((x,i)=>x.oninput=()=>{x.value=x.value.replace(/[^\d,. ]/g,'');S.acc[i][2]=x.value});$$('[data-k]',C).forEach(b=>b.onclick=()=>{S.acc.push([b.dataset.k,add.find(x=>x[0]==b.dataset.k)[1],'']);draw(true)});if(foc)$$('input',C).pop().focus()};draw()}
  if(n==2){const U=[['Salaire','payments','olive',5,1],['Loyer','cottage','ardoise',5],['Courses','shopping_cart','menthe',0],['Électricité','bolt','ardoise',10],['Téléphone','smartphone','lilas',12],['Transport','directions_car','bleuet',0],['Sorties','local_bar','abricot',0],['Assurance','shield','ardoise',15],['Épargne','savings','mimosa',28]];
   const draw=fresh=>{const mx=Math.max(1,...S.lines.map(l=>l.c)),m=S.lines.reduce((t,l)=>t+(l.inc?l.c:-l.c),0);
    C.innerHTML=`<div class="lines">${S.lines.map(l=>`<button class="bar" data-e="${l.n}" style="--c:var(--${l.col})" aria-label="Modifier ${l.n}, ${l.c/100} euros"><span class="mk" style="width:${l.n==fresh&&!calm()?0:Math.max(12,100*l.c/mx)}%" data-w="${Math.max(12,100*l.c/mx)}"></span>${ic(l.i)}<span class="nm">${l.n}</span><span class="end n p">${eur(l.c)}${l.d?`<small style="font-size:14px;font-weight:400"> le ${l.d}</small>`:''}</span></button>`).join('')}</div><div class="pick">${U.filter(u=>!S.lines.some(l=>l.n==u[0])).map(u=>`<button data-u="${u[0]}">${ic(u[1])}${u[0]}</button>`).join('')}<button data-o>${ic('add')}Autre ligne</button></div><p class="hint" data-h></p>`;
    Z.innerHTML=`<div class="strip" aria-live="polite"><span>Marge prévue pour un mois</span><b class="n p">${S.lines.length?m<0?eur(-m)+' de trop':eur(m):'—'}</b></div>`;
    requestAnimationFrame(()=>$$('.mk',C).forEach(x=>x.style.width=x.dataset.w+'%'));
    const open=(u,ex)=>{let c=0,d=ex?.d??u[3];const D=this.sheet(u[0],`<div class="amtin n"><span data-v>0</span><span>€</span></div><div class="when">${d?`<button data-dd="-1" aria-label="Un jour plus tôt">${ic('remove')}</button><span aria-live="polite" data-day></span><button data-dd="1" aria-label="Un jour plus tard">${ic('add')}</button>`:'au fil du mois'}</div><div class="pair"><button class="btn pri" data-ok>Ajouter au plan</button></div>${this.keys()}`);$('.keys',D).style.display='grid';
      const day=()=>{const x=$('[data-day]',D);if(x)x.textContent=(u[4]?'reçu':u[0]=='Épargne'?'versé':'prélevé')+' le '+(d==1?'1er':d)};day();$$('[data-dd]',D).forEach(b=>b.onclick=()=>{d=(d-1+ +b.dataset.dd+31)%31+1;day()});this.pad(D,x=>{c=x;$('[data-ok]',D).disabled=!c});$('.keys button',D).focus({preventScroll:true});
      $('[data-ok]',D).onclick=()=>{this.shut(true);const l={n:u[0],i:u[1],col:u[2],d,c,inc:u[4]};if(ex)S.lines[S.lines.indexOf(ex)]=l;else S.lines.push(l);draw(u[0]);$(`[data-e="${u[0]}"]`,C)?.focus({preventScroll:true})}};
    $$('[data-u]',C).forEach(b=>b.onclick=()=>open(U.find(u=>u[0]==b.dataset.u)));$$('[data-e]',C).forEach(b=>b.onclick=()=>open(U.find(u=>u[0]==b.dataset.e),S.lines.find(l=>l.n==b.dataset.e)));$('[data-o]',C).onclick=()=>$('[data-h]',C).textContent='Dans l’app, l’éditeur du Plan s’ouvre ici.'};draw()}
  if(n==3){const draw=()=>{const bal=this.bal(),L=S.lines.filter(l=>!l.inc&&l.d>10),fil=S.lines.filter(l=>!l.d).reduce((t,l)=>t+l.c,0);
    C.innerHTML=`<div class="rows"><div><b class="g" style="font-weight:600">Sur tes comptes aujourd’hui</b><b class="n">${eur(bal)}</b></div>${L.map(l=>`<button role="checkbox" aria-checked="${!S.off.has(l.n)}" data-l="${l.n}"><span class="ck">${ic('check')}</span><span class="g">${l.n}, le ${l.d}</span><span class="n p">−${eur(l.c)}</span></button>`).join('')}${fil?`<div><span class="g">Dépenses au fil du mois, encore prévues</span><span class="n p">−${eur(fil)}</span></div>`:''}${L.length||fil?'':'<div><span class="g">Rien d’autre n’est prévu ce mois-ci.</span></div>'}</div>`;
    const r=this.left();Z.innerHTML=`<div class="strip ink" aria-live="polite"><span>${r<0?'Il manque':'Reste à dépenser aujourd’hui'}</span><b class="n">${eur(Math.abs(r))}</b></div>`;$$('[data-l]',C).forEach(b=>b.onclick=()=>{const k=b.dataset.l;S.off.has(k)?S.off.delete(k):S.off.add(k);draw();$(`[data-l="${k}"]`,C).focus()})};draw()}
  this.live(`Étape ${n+1} sur 4, ${T[0]}`)}
 bal(){return this.S.acc.filter(a=>!['Compte épargne','Prêt'].includes(a[0])).reduce((t,a)=>t+cents(a[2]),0)}
 left(){const S=this.S;return this.bal()-S.lines.filter(l=>!l.inc&&(l.d>10&&!S.off.has(l.n)||!l.d)).reduce((t,l)=>t+l.c,0)}

 /* ---------- Home, first day ---------- */
 home(ready,later){this.view='home';const S=this.S,own=ready&&S&&this.bal()>0,L=own?S.lines.filter(l=>!l.d&&!l.inc).map(l=>[l.n,l.n,l.i,l.col,l.c,0]):[['courses','Courses','shopping_cart','menthe',32000,0],['transport','Transport','directions_car','bleuet',9000,0],['sorties','Sorties','local_bar','abricot',10000,0]];let r=own?this.left():46000;
  const nav=[['home','Accueil'],['receipt_long','Activité'],['edit_note','Plan'],['account_balance_wallet','Comptes']];
  this.el.innerHTML=`<div class="pagey" style="position:relative"><div class="scroll-y"><div class="top"><div class="mh"><b>Décembre</b><small>5 déc. → 4 janv.</small></div><button class="ib" data-g aria-label="Réglages">${ic('settings')}</button></div>
  <div class="pk"><div class="slips"><div class="slip tip"><div><b>${later?'Prépare ton premier mois':'Ta dernière dépense'+NN+'?'}</b><span class="sub">${later?'Quatre étapes, à ton rythme.':'Note-la, tu l’as encore en tête.'}</span></div><button class="btn ton" data-f>${later?'Commencer':'Noter'}</button></div></div><div class="front ${later?'dry':r<0?'neg':''}"><div class="lab"><span>${r<0&&!later?'Il manque':'Reste à dépenser'}</span></div><div class="fig"><span class="swipe"><b class="big n"></b></span></div>${later?'':`<div class="pace"><span><b class="n">${eur(Math.max(0,Math.floor(r/26)))}</b><small>par jour</small></span><span><b class="n">${eur(Math.max(0,Math.floor(r*4/26)))}</b><small>jusqu’à dimanche</small></span></div>`}</div></div>
  ${later||!L.length?'':`<div class="sec"><header><h4>Dépenses au fil du mois</h4></header><div class="lines">${L.map(l=>`<div class="bar" data-k="${esc(l[0])}" style="--c:var(--${l[3]})"><span class="mk full" style="width:100%"></span>${ic(l[2])}<span class="nm">${esc(l[1])}</span></div>`).join('')}</div></div>`}</div>
  <div class="fade"></div><div class="dock"><div class="tabs">${nav.map((x,k)=>`<button ${k?`aria-label="${x[1]}" tabindex="-1"`:'class="on" aria-current="page"'}>${ic(x[0])}${k?'':x[1]}</button>`).join('')}</div><div class="addw"><button class="add" aria-label="Ajouter une dépense">${ic('add')}</button></div></div></div>`;
  this.shown=null;this.fig(later?0:Math.abs(r),true);this.q('[data-g]').onclick=()=>this.disc();
  const add=()=>L.length&&!later?this.note(L,(c,k)=>{const l=L.find(x=>x[0]==k);l[5]+=c;const m=$('.mk',this.q(`.bar[data-k="${CSS.escape(k)}"]`));m.classList.remove('full');m.style.width=Math.max(0,100*(1-l[5]/l[4]))+'%';const s=this.q('.slip');if(s){const end=()=>s.remove();calm()?end():s.animate([{transform:'none'},{transform:'translateY(100px)'}],{duration:150,easing:OUT,fill:'forwards'}).finished.then(end)}this.live('Dépense ajoutée')}):this.setup(0,!S);
  this.q('.add').onclick=add;this.q('[data-f]').onclick=()=>later?this.setup(0,!S):add()}

 /* ---------- Découvrir ---------- */
 disc(){this.view='disc';const D=[['Prévoir',[['edit_note','Les lignes de ton plan','ce qui revient chaque mois',1],['event_repeat','Un mois différent','change un montant pour un seul mois'],['subscriptions','Abonnements','leur total, et le prochain paiement'],['shield','Une facture par an','mise de côté un peu chaque mois'],['flight','Un projet','un prix, et le mois où tu peux']]],['Noter',[['add','Ajouter une dépense','un montant, une ligne',1],['shopping_bag','Tester un achat','avant de payer',1],['sell','Étiquettes','le total d’un voyage'],['search','Recherche','un nom, un montant, un mois']]],['Voir',[['account_balance','Le solde d’un jour','du doigt sur la courbe'],['calendar_month','À venir','les douze prochains mois',1],['bar_chart','Rapports','ce qui change d’un mois à l’autre']]],['Faire le point',[['checklist','Point de la semaine','deux minutes le dimanche'],['savings','Clôture','le reste va dans une poche, ou au mois suivant']]],['Garder',[['key','Tes 12 mots','la seule clé de ton budget'],['devices','Autres appareils','le même budget partout'],['download','Exporter','tout, quand tu veux']]]];
  this.el.innerHTML=`<div class="pagey"><div class="scroll-y disc"><div class="top"><button class="ib" data-b aria-label="Retour" style="margin-left:-12px">${ic('arrow_back')}</button><div class="mh"><b>Découvrir Pocket</b></div></div><button class="again">${ic('replay')}<span class="g"><b>Refaire le tour</b><small>cinq gestes, une minute</small></span></button><p class="help" style="margin:14px 4px 0">À l’encre, ce que tu as déjà essayé.</p>${D.map(g=>`<h5>${g[0]}</h5><div class="rows">${g[1].map(x=>`<button class="${x[3]?'':'not'}">${ic(x[0])}<span class="g"><b>${x[1]}</b><small>${x[2]}</small></span>${x[3]?'<span class="sr">, déjà essayé</span>':''}${ic('chevron_right')}</button>`).join('')}</div>`).join('')}</div></div>`;
  this.q('.again').onclick=()=>this.tour(0);this.q('[data-b]').onclick=()=>this.home(true)}
}
const apps=[new App($('#phone'),false),new App($('#desk'),true)];
$$('[data-go]').forEach(b=>b.onclick=()=>{apps.forEach(a=>a.run(b.dataset.go))});
$('#mini').innerHTML=[['Activité','Une couleur, une ligne','Touche la barre pour ne voir qu’elle.','Compris','Goes as soon as a colour is touched.'],['Plan','Un mois différent'+NN+'?','Change un montant pour ce mois seulement.','Voir','Second visit to Plan, not the first.'],['Comptes','Lis n’importe quel jour','Fais glisser le doigt sur la courbe.','Compris','Goes as soon as the line is dragged.'],['Comptes, with savings','Un projet en tête'+NN+'?','Une poche met l’argent de côté.','Créer','Only with a savings account and no pot. Replaces the setup step.'],['À venir','Et ton prochain projet'+NN+'?','Donne un prix, Pocket te dit quand.','Essayer','Opens <span lang="fr">Prévoir un projet</span>.'],['Rapports','Compare deux mois','Touche un mois pour le voir de près.','Compris','Once a first month is closed. Before that, there is nothing to compare.']].map(x=>`<div><h3 lang="fr">${x[0]}</h3><div class="app" lang="fr"><div class="slips"><div class="slip tip"><div><b>${x[1]}</b><span class="sub">${x[2]}</span></div><span class="btn ton">${x[3]}</span></div></div><div class="front"></div></div><p>${x[4]}</p></div>`).join('');
const fit=()=>{const w=$('.deskwrap').clientWidth;$('#desk').style.zoom=Math.max(.5,Math.min(1,w/1240))};const deskRO=new ResizeObserver(fit);deskRO.observe($('.deskwrap'));fit();
window.pocketTour=apps;
}
