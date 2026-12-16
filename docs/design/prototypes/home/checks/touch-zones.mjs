import {open} from './open.mjs';
const {b,p}=await open({h:1000});
console.log(JSON.stringify(await p.evaluate(()=>{phone.load('today');const f=phone.el.querySelector('.front').getBoundingClientRect(),m={};
for(let y=f.top+1;y<f.bottom;y+=2)for(let x=f.left+1;x<f.right;x+=2){const e=document.elementFromPoint(x,y);if(!phone.el.querySelector('.front').contains(e))continue;const z=e.closest('button'),k=z?z.dataset.a+(z.dataset.v||''):'none';const q=m[k]??=[1e9,1e9,0,0,0];q[0]=Math.min(q[0],x);q[1]=Math.min(q[1],y);q[2]=Math.max(q[2],x);q[3]=Math.max(q[3],y);q[4]++}
return Object.fromEntries(Object.entries(m).map(([k,q])=>[k,{w:Math.round(q[2]-q[0]),h:Math.round(q[3]-q[1]),x:Math.round(q[0]-f.left),y:Math.round(q[1]-f.top)}]))}),null,0));
const r=await p.locator('#phone .front').boundingBox();
for(const [n,x,y] of [['figure',60,90],['pace',200,180],['courant',60,245],['titres',190,245],['especes',300,245],['empty right of figure',345,90],['lip',180,300]]){await p.mouse.click(r.x+x,r.y+y);await p.waitForTimeout(80);console.log(n,'→',await p.locator('#phone dialog h4').textContent({timeout:150}).catch(()=>'nothing'));await p.keyboard.press('Escape')}
console.log(await p.evaluate(()=>{const o=[];for(const [a,v] of [['cc','Compte courant'],['tr',''],['es','']]){phone.act('acc',a);o.push(phone.el.querySelector('dialog .outp').innerText.replace(/\n+/g,' | '));phone.close()}return o}));
// sums of the account sheet
await b.close();
for(const w of [320,360]){const o=await open({w,h:900});await o.p.locator('#phone').screenshot({path:`w${w}.png`});await o.b.close()}
