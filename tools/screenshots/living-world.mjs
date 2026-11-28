import {chromium} from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const base=process.env.BASE ?? 'http://localhost:3001';
const out='docs/screenshots/living-world';fs.mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:path.join(os.homedir(),'.cache/ms-playwright/chromium-1234/chrome-linux64/chrome'),env:{...process.env,LD_LIBRARY_PATH:path.join(os.homedir(),'.cache/nexxus-chromium-libs/root/usr/lib/x86_64-linux-gnu')},args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try {
 const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(`${base}/login`);
 await page.fill('#email','dev@nexxus.local');await page.fill('#password','nexxus-dev-password');await page.click('button[type=submit]');
 await page.waitForURL(`${base}/`);await page.waitForSelector('canvas');
 await page.evaluate(()=>{window.__nexxusUI.setState({dock:[]});window.__nexxusUI.getState().setGraphics('low');});
 await page.getByRole('button',{name:'City overview',exact:true}).click();
 await page.waitForTimeout(20000);
 for(const [width,height] of [[1920,1080],[1366,768]]){
  await page.setViewportSize({width,height});
  await page.waitForTimeout(5000);
  await page.screenshot({path:`${out}/city-${width}x${height}.png`,animations:'disabled',timeout:60000});
 }
 await page.getByRole('button',{name:'Office view',exact:true}).click();await page.waitForTimeout(8000);
 await page.screenshot({path:`${out}/office-1366x768.png`,animations:'disabled',timeout:60000});
 const perf=await page.evaluate(()=>window.__nexxusPerf??null);
 fs.writeFileSync(`${out}/verification.json`,JSON.stringify({renderer:'Chromium SwiftShader (CPU; not real GPU acceptance)',errors,perf},null,2));
 console.log(JSON.stringify({screenshots:3,errors,perf}));
} finally {await browser.close();}
