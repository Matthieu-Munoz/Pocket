import {open} from './open.mjs';
const dark=process.argv[2]=='d',n=dark?'d':'l',D='';
const {b,p,errs}=await open({dark,h:1000});const ph=p.locator('#phone');
const S=async(i,k,f)=>{await p.evaluate(([k,f])=>{phone.load(k);(0,eval)(f||'0')},[k,f]);await p.waitForTimeout(130);await ph.screenshot({path:`${D}${n}_${i}.png`})};
await S('1','today');await S('2','today',"phone.act('open','net')");await S('3','today',"phone.act('try','net')");await S('4','today','phone.pick(3)');
await S('5','many');await S('6','many',"phone.act('try','jou');phone.act('try','spo')");await S('7','rise');await S('8','stop',"phone.sc.scrollTop=9999");
await S('a','none');await S('b','today',"phone.act('price','net')");await S('c','today',"phone.act('new')");await S('d','today',"phone.act('new');phone.act('every','12')");await S('e','today',"phone.act('open','sto')");await S('f','today',"phone.act('new');phone.sh.n='élec';document.querySelector('#phone [data-nm]').value='élec';phone.out()");await S('g','rise',"phone.act('rise');phone.act('open','net')");
await p.evaluate(()=>desk.load('many'));await p.locator('#desk').screenshot({path:`${D}${n}_k1.png`});await p.evaluate(()=>{desk.load('many');desk.act('try','net');desk.act('open','jou')});await p.locator('#desk').screenshot({path:`${D}${n}_k2.png`});
console.log(errs);await b.close();
