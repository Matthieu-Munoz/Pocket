import {open} from './open.mjs';
const dark=process.argv[2]=='d',n=dark?'d':'l',D='';
const {b,p,errs}=await open({dark,h:1000});
const ph=p.locator('#phone'),snap=k=>ph.screenshot({path:`${D}${n}_${k}.png`});
await snap('1');
await p.evaluate(()=>phone.sc.scrollTop=9999);await p.waitForTimeout(150);await snap('2');
await p.evaluate(()=>{phone.act('open','auto');phone.act('plus','5000');phone.sc.scrollTop=9999});await p.waitForTimeout(350);await snap('3');
await p.evaluate(()=>{phone.load('today');phone.read(-5)});await snap('4');
await p.evaluate(()=>{phone.load('today');phone.go('v')});await snap('5');
await p.evaluate(()=>{phone.act('m+');phone.act('m+');phone.act('m+')});await snap('6');
await p.evaluate(()=>{phone.load('today');phone.go('cc')});await snap('7');
for(const [i,k] of [['8','short'],['9','full'],['a','many'],['b','first']]){await p.evaluate(k=>{phone.load(k);if(k=='full')phone.sc.scrollTop=300;if(k=='many')phone.sc.scrollTop=300},k);await p.waitForTimeout(120);await snap(i)}
await p.evaluate(()=>{phone.load('today');phone.act('sort')});await snap('c');
await p.evaluate(()=>{phone.load('short');phone.act('cover')});await snap('d');
await p.evaluate(()=>{phone.load('today');phone.act('fix','cc')});await snap('e');
await p.evaluate(()=>phone.load('today'));await p.locator('#phone .top [data-a=menu]').click();await snap('f');
await p.locator('#desk').screenshot({path:`${D}${n}_desk.png`});
await p.evaluate(()=>{desk.act('sel','v')});await p.locator('#desk').screenshot({path:`${D}${n}_desk2.png`});
console.log(errs);await b.close();
