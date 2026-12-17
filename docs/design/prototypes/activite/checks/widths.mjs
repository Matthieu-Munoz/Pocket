import {open} from './open.mjs';
let ko=0;for(const w of [320,360,390,768,1024,1440]){const {b,p,errs}=await open({w,h:900}),bad=[];
 if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))bad.push('page');
 for(const k of ['today','line','search','twice','past','next','first'])for(const f of ['0',"phone.goto(1)","phone.act('open',phone.s.ops[4]?.id)","phone.act('search')"]){const r=await p.evaluate(([k,f])=>{phone.load(k);if(phone.s.ops.length)(0,eval)(f);const R=phone.el.getBoundingClientRect(),o=[];if(phone.sc.scrollWidth>phone.sc.clientWidth+1)o.push('scroll');phone.el.querySelectorAll('button,h4,h5,b,.nm,.lab').forEach(x=>{const r=x.getBoundingClientRect();if(!r.width||x.closest('[inert],.pg'))return;if(r.right>R.right+1||r.left<R.left-1)o.push('out '+x.textContent.slice(0,20));if(x.querySelector(':scope>.i:only-child'))return;if(x.scrollWidth>x.clientWidth+2&&getComputedStyle(x).display!='inline')o.push('cut '+x.className+' '+x.textContent.slice(0,20))});return [...new Set(o)]},[k,f]);if(r.length)bad.push(k+' '+f.slice(0,18)+': '+r.join('; '))}
 bad.push(...errs);console.log(w,bad.length?bad:'ok');ko+=bad.length;await b.close()}
process.exit(ko?1:0);
