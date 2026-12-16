import {open} from './open.mjs';
const {b,p,errs}=await open({s:1,dark:process.argv[2]=='d'});const ph=p.locator('#phone');const snap=n=>ph.screenshot({path:`s_${n}.png`});
const ev=async(n,f)=>{await p.evaluate(f);await p.waitForTimeout(80);await snap(n)};
await snap('today');for(const k of ['clear','three','short','next','past','first']){await p.evaluate(k=>phone.load(k),k);await snap(k)}
await ev('end',()=>{phone.load('today');phone.el.querySelector('.scroll-y').scrollTop=9999});
await ev('hold',()=>{phone.load('today');phone.reveal(1)});await ev('open',()=>{phone.reveal(0);phone.act('open','courses')});
for(const [n,o] of [['pace',{t:'pace'}],['acc',{t:'acc',v:'cc'}],['pay',{t:'pay',v:'net'}],['months',{t:'months'}]]){await p.evaluate(o=>{phone.load('today');phone.sheet(o)},o);await p.waitForTimeout(60);await snap(n)}
await p.evaluate(()=>{phone.close();desk.load('today')});await p.locator('#desk').screenshot({path:'dk.png'});
console.log(errs);await b.close();
