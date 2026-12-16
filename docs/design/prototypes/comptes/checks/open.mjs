import {createRequire} from 'module';
const r=createRequire(new URL('../../../../../apps/web/package.json',import.meta.url));
export const {chromium}=r('@playwright/test');
export async function open(o={}){const b=await chromium.launch({channel:'chrome'});const p=await b.newPage({viewport:{width:o.w||1440,height:o.h||1000},deviceScaleFactor:o.s||1,colorScheme:o.dark?'dark':'light',reducedMotion:o.rm===false?'no-preference':'reduce'});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()=='error'&&errs.push(m.text()));await p.goto(`http://localhost:${process.env.PORT||8932}/index.html`);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(400);return {b,p,errs}}
