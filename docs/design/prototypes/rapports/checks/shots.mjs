import {open} from './open.mjs';
const dark=process.argv[2]=='d',n=dark?'d':'l',D='';
const {b,p,errs}=await open({dark,h:1000});const ph=p.locator('#phone');
const S=async(i,k,f)=>{await p.evaluate(([k,f])=>{phone.load(k);(0,eval)(f||'0')},[k,f]);await p.waitForTimeout(130);await ph.screenshot({path:`${D}${n}_${i}.png`})};
await S('1','today');await S('2','today','phone.pick(3)');await S('3','today',"phone.act('open','day');phone.sc.scrollTop=330");await S('4','today',"phone.act('hab','Achats ponctuels');phone.sc.scrollTop=9999");await S('5','today',"phone.act('plan','Achats ponctuels')");await S('6','today',"phone.pick(5);phone.act('open','day');phone.sc.scrollTop=200");
await S('7','open');await S('8','over','phone.pick(3)');await S('9','year');await S('a','first');await S('b','today',"phone.pick(4);phone.sc.scrollTop=9999");await S('c','today',"phone.act('open','sav');phone.sc.scrollTop=9999");
await p.evaluate(()=>desk.load('today'));await p.locator('#desk').screenshot({path:`${D}${n}_desk.png`});await p.evaluate(()=>desk.pick(2));await p.locator('#desk').screenshot({path:`${D}${n}_desk2.png`});
console.log(errs,await p.evaluate(()=>{phone.load('today');return phone.sc.scrollHeight}));await b.close();
