import {open} from './open.mjs';
let ko=0;
for(const w of [320,360,390,768,1024,1440]){const {b,p,errs}=await open({w,h:900}),bad=[];
 const page=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 for(const k of ['today','over','july','past','busy','first'])bad.push(...await p.evaluate(k=>{phone.load(k);const P=document.querySelector('#phone'),r=P.getBoundingClientRect();return [...P.querySelectorAll('.page *')].filter(x=>{const q=x.getBoundingClientRect();return q.width&&q.right>r.right+1}).map(x=>k+' '+x.tagName+'.'+x.className).slice(0,3)},k));
 const ok=page<=0&&!bad.length&&!errs.length;if(!ok)ko++;console.log(w,ok?'ok':'KO',page,bad,errs);await b.close()}
console.log(ko?ko+' ko':'all widths ok');
