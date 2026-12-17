import {open} from './open.mjs';
const dark=process.argv[2]=='d',n=dark?'d':'l',D='';
const {b,p,errs}=await open({dark,h:1000});const ph=p.locator('#phone');
const S=async(i,k,f)=>{await p.evaluate(([k,f])=>{phone.load(k);(0,eval)(f||'0')},[k,f]);await p.waitForTimeout(130);await ph.screenshot({path:`${D}${n}_${i}.png`})};
await S('1','today');await S('2','today','phone.read(6)');await S('3','today',"phone.act('month',3)");await S('4','today','phone.sc.scrollTop=9999');await S('5','today',"phone.act('fold','fix');phone.sc.scrollTop=9999;phone.pick(-1)");await S('6','today',"phone.act('project')");
await S('7','today',"phone.act('project');for(const k of '1200')phone.act('key',k)");await S('8','project');await S('9','project',"phone.act('month',3)");await S('a','short');await S('b','short',"phone.act('spread',3)");await S('c','short',"phone.act('month',3)");
await S('d','nopots');await S('e','first');await S('f','today',"phone.act('project');for(const k of '9000')phone.act('key',k)");
await p.evaluate(()=>desk.load('today'));await p.locator('#desk').screenshot({path:`${D}${n}_desk.png`});await p.evaluate(()=>{desk.read(7)});await p.locator('#desk').screenshot({path:`${D}${n}_desk2.png`});
console.log(errs, await p.evaluate(()=>[phone.sc.scrollHeight]));await b.close();
