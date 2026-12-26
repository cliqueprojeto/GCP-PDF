import {_electron as electron} from 'playwright-core';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {rm,mkdir,readFile,writeFile} from 'node:fs/promises';
/** Editing on a phone-size screen with real touch events: the page must stay still while hints, the text sheet
 * and the keyboard come and go. Uses the desktop build dressed as the phone one (same interface and styles), so
 * the system's own keyboard and web view are not covered. Needs the PDF of smoke-text-frame.mjs.
 * Usage: node scripts/smoke-phone.mjs */
const require=createRequire(import.meta.url),profile=resolve('.cache/phone-profile'),file=resolve('.cache/caixa-de-texto.pdf');await mkdir('evidence/ui',{recursive:true});await rm(profile,{recursive:true,force:true});
const env={...process.env,GCP_PDF_TEST_MODE:'1',GCP_PDF_DATA_DIR:profile};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({executablePath:require('electron'),args:[resolve('.')],cwd:resolve('.'),env,timeout:60000}),errors=[];let failed=0;
const check=(name,ok,detail)=>{if(!ok)failed++;console.log(ok?'✔':'✖',name,ok?'':JSON.stringify(detail));};
try{
 const page=await app.firstWindow();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);await page.waitForFunction(()=>!!window.gcp);
 const cdp=await page.context().newCDPSession(page),size=async height=>{for(let i=0;i<20;i++){await cdp.send('Emulation.setDeviceMetricsOverride',{width:390,height,deviceScaleFactor:2,mobile:true});await page.waitForTimeout(150);if(await page.evaluate(h=>innerWidth===390&&innerHeight===h,height))return;}throw new Error('tela de celular não aplicada');};
 await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
 await page.addInitScript(()=>{const mark=()=>document.documentElement?.classList.add('mobile','phone');mark();new MutationObserver(mark).observe(document,{childList:true});});
 await page.reload();await page.waitForFunction(()=>!!window.gcp);await page.addStyleTag({content:await readFile('src/mobile/mobile.css','utf8')});
 await page.waitForTimeout(1500);await size(800);await page.waitForTimeout(400);await size(800);await page.evaluate(p=>window.gcp.openFiles([p]),file);await page.waitForSelector('.page-sheet:not(.loading)');await page.waitForTimeout(2600);
 for(let i=0;i<4&&await page.locator('.modal-backdrop').count();i++){await page.keyboard.press('Escape');await page.waitForTimeout(400);}
 check('usa o desenho de celular',await page.locator('.application.compact').count()===1);
 // Captured through the same emulation: Playwright's own screenshot drops it for a moment.
 const shot=async path=>writeFile(path,Buffer.from((await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true}).catch(()=>({data:''}))).data,'base64'));
 const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
 const tap=async(x,y)=>{await touch('touchStart',x,y);await page.waitForTimeout(40);await touch('touchEnd');await page.waitForTimeout(500);};
 const tapOn=async l=>{const b=await l.boundingBox();await tap(b.x+b.width/2,b.y+b.height/2);};
 const sheet=page.locator('.page-sheet[data-page="1"]'),at=async()=>{const b=await sheet.boundingBox();return [b.x,b.y,b.width].map(v=>Math.round(v*10)/10);},same=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1);
 const state=async()=>(await page.evaluate(()=>window.gcp.getWorkspace())).documents[0];
 const texts=async()=>{const d=await state();return (await page.evaluate(([id,pg])=>window.gcp.getSourceObjects(id,pg),[d.id,d.pages[0].id])).paragraphs;};
 const find=async t=>(await texts()).find(p=>p.text.includes(t)),box=async t=>{const p=await find(t),b=sheet.locator(`[data-source="text:${p.index}"]`);await b.waitFor();return b.boundingBox();};
 const settled=async from=>{for(let i=0;i<80&&((await state()).revision<=from||await page.locator('.page-busy').count());i++)await page.waitForTimeout(100);await page.waitForTimeout(400);};
 await tapOn(page.locator('.ribbon-tabs button',{hasText:'Editar'}).first());await page.locator('.source-box.text').first().waitFor();await page.waitForTimeout(500);
 const home=await at(),hint=page.locator('.tool-hint');
 check('a página abre inteira na largura da tela',home[0]>=0&&home[0]+home[2]<=391,home);
 await shot('evidence/ui/phone-1-dica.png');
 const h=await hint.boundingBox().catch(()=>null),bar=await page.locator('.toolbar').boundingBox();
 check('a dica flutua acima das ferramentas, sem cobri-las',!!h&&h.y+h.height<=bar.y+1&&h.x>=0&&h.x+h.width<=390,{h,bar});
 let b=await box('O contrato');await tap(b.x+30,b.y+6);
 await shot('evidence/ui/phone-2-texto.png');
 const area=page.locator('.m-text-fields textarea').first(),open=await area.count();check('um toque abre o texto para editar',open===1);
 check('abrir o texto não mexe a página',same(home,await at()),{home,now:await at()});
 if(open){
  await size(500);await page.evaluate(()=>document.documentElement.classList.add('keyboard-open'));await tapOn(area);await page.waitForTimeout(500);await shot('evidence/ui/phone-3-teclado.png');
  const a=await area.boundingBox(),act=await page.locator('.m-text-actions').boundingBox();
  check('com o teclado aberto, o campo e os botões continuam visíveis',a.y>=0&&a.y<440&&act.y>=0&&act.y+act.height<=501,{a,act});
  await size(800);await page.evaluate(()=>document.documentElement.classList.remove('keyboard-open'));await page.waitForTimeout(500);
  check('fechar o teclado devolve a página ao mesmo lugar',same(home,await at()),{home,now:await at()});
  const from=(await state()).revision;await area.fill((await area.inputValue()).replace('O contrato','O novo contrato'));await tapOn(page.locator('.m-text-actions .button').last());await settled(from);
  check('aplicar grava o texto',!!await find('O novo contrato'),(await texts()).map(t=>t.text.slice(0,40)));
  check('aplicar não mexe a página',same(home,await at()),{home,now:await at()});
 }
 const scale=home[2]/595;let from=await find('vizinho'),rev=(await state()).revision;b=await box('vizinho');
 await touch('touchStart',b.x+15,b.y+5);await page.waitForTimeout(450);for(let i=1;i<=8;i++){await touch('touchMove',b.x+15+i*4,b.y+5+i*2);await page.waitForTimeout(20);}await sheet.evaluate(el=>{const r=el.getBoundingClientRect();el.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:77,pointerType:'mouse',clientX:r.x+270,clientY:r.y+130}));});await shot('evidence/ui/phone-4-arrastando.png');await touch('touchEnd');await settled(rev);
 let to=await find('vizinho');check('segurar e arrastar move o texto',!!to&&Math.abs(to.rect.x-from.rect.x-32/scale)<8&&Math.abs(to.rect.y-from.rect.y-16/scale)<8,{from:from.rect,to:to?.rect});
 check('arrastar não mexe a página',same(home,await at()),{home,now:await at()});
 await page.waitForTimeout(300);rev=(await state()).revision;b=await box('Nome: Fulano');await touch('touchStart',b.x+20,b.y+8);for(let i=1;i<=6;i++){await touch('touchMove',b.x+20,b.y+8-i*12);await page.waitForTimeout(16);}await touch('touchEnd');await page.waitForTimeout(700);
 check('deslizar rápido não move o texto',(await state()).revision===rev);
 await page.waitForTimeout(500);b=await box('vizinho');await tap(b.x+15,b.y+5);await page.locator('.m-text-sheet').waitFor();rev=(await state()).revision;await tapOn(page.locator('.m-text-actions .danger'));await settled(rev);check('Excluir texto remove',!await find('vizinho'),{textos:(await texts()).map(t=>[t.text,t.rect.y]),aviso:await page.locator('.toast').allTextContents(),folha:await page.locator('.m-text-sheet').count()});
}catch(error){failed++;await app.windows()[0]?.screenshot({path:'evidence/ui/phone-erro.png'}).catch(()=>{});console.log('✖',String(error).slice(0,500));}
finally{check('sem erros de página',!errors.length,errors);await Promise.race([app.close().catch(()=>{}),new Promise(done=>setTimeout(done,6000))]);app.process().kill();}
process.exit(failed?1:0);
