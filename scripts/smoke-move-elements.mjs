import {_electron as electron} from 'playwright-core';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {rm,mkdir} from 'node:fs/promises';
/** Moving and removing what a PDF already has, with real mouse and keyboard: drag a text straight away, frame,
 * grip, bin button, arrows, Delete and the right-click menu. Needs the PDF of smoke-text-frame.mjs.
 * Usage: node scripts/smoke-move-elements.mjs */
const require=createRequire(import.meta.url),profile=resolve('.cache/move-profile'),file=resolve('.cache/caixa-de-texto.pdf');await mkdir('evidence/ui',{recursive:true});await rm(profile,{recursive:true,force:true});
const env={...process.env,GCP_PDF_TEST_MODE:'1',GCP_PDF_DATA_DIR:profile};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({executablePath:require('electron'),args:[resolve('.')],cwd:resolve('.'),env,timeout:60000}),errors=[];let failed=0;
const check=(name,ok,detail)=>{if(!ok)failed++;console.log(ok?'✔':'✖',name,ok?'':JSON.stringify(detail));};
try{
 const page=await app.firstWindow();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);await page.setViewportSize({width:1500,height:1000}).catch(()=>{});
 await page.waitForFunction(()=>!!window.gcp);await page.evaluate(p=>window.gcp.openFiles([p]),file);await page.waitForSelector('.page-sheet:not(.loading)');
 await page.waitForTimeout(1200);for(let i=0;i<4&&await page.locator('.modal-backdrop').count();i++){await page.keyboard.press('Escape');await page.waitForTimeout(400);}
 await page.locator('.ribbon-tabs button',{hasText:'Editar'}).first().click();
 const state=async()=>(await page.evaluate(()=>window.gcp.getWorkspace())).documents[0];
 const texts=async()=>{const d=await state();return (await page.evaluate(([id,pg])=>window.gcp.getSourceObjects(id,pg),[d.id,d.pages[0].id])).paragraphs;};
 const find=async t=>(await texts()).find(p=>p.text.includes(t)),sheet=page.locator('.page-sheet[data-page="1"]');
 const box=async t=>{const p=await find(t),b=sheet.locator(`[data-source="text:${p.index}"]`);await b.waitFor();return b.boundingBox();};
 const revised=async run=>{const from=(await state()).revision;await run();for(let i=0;i<80;i++){if((await state()).revision>from&&!await page.locator('.page-busy').count())break;await page.waitForTimeout(100);}await page.waitForTimeout(350);};
 const drag=async(x,y,dx,dy)=>{await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx/2,y+dy/2,{steps:4});await page.mouse.move(x+dx,y+dy,{steps:4});await page.waitForTimeout(80);};
 const scale=(await sheet.boundingBox()).width/595,near=(a,b,t=1.5)=>Math.abs(a-b)<t;

 let from=await find('vizinho'),b=await box('vizinho');
 await revised(async()=>{await page.keyboard.down('Alt');await drag(b.x+30,b.y+8,60*scale,25*scale);await page.screenshot({path:'evidence/ui/move-1-arrastando.png'});await page.mouse.up();await page.keyboard.up('Alt');});
 let to=await find('vizinho');check('arrastar o texto direto, sem abrir a edição',near(to.rect.x-from.rect.x,60)&&near(to.rect.y-from.rect.y,25),{from:from.rect,to:to.rect});
 check('depois de solto o texto continua escolhido',await sheet.locator('.source-box.text.picked').count()===1&&!await page.locator('.source-editor').count());
 from=to;await revised(async()=>{await page.keyboard.press('Shift+ArrowDown');await page.keyboard.press('ArrowLeft');});
 to=await find('vizinho');check('setas ajustam o texto escolhido',near(to.rect.y-from.rect.y,10,.5)&&near(to.rect.x-from.rect.x,-1,.5),{from:from.rect,to:to.rect});
 let count=(await texts()).length;await revised(()=>page.keyboard.press('Delete'));
 check('Delete exclui o texto escolhido',!await find('vizinho')&&(await texts()).length===count-1,await texts());
 await revised(()=>page.keyboard.press('ControlOrMeta+z'));check('Desfazer traz o texto de volta',!!await find('vizinho'));

 b=await box('Nome: Fulano');from=await find('Nome: Fulano');await revised(async()=>{await page.keyboard.down('Alt');await drag(b.x+20,b.y+8,150*scale,0);await page.mouse.up();await page.keyboard.up('Alt');});
 to=await find('Nome: Fulano');check('um bloco de várias linhas anda inteiro',near(to.rect.x-from.rect.x,150)&&to.text===from.text,{from:from.rect,to:to.rect,toast:await page.locator('.toast').allTextContents()});await page.screenshot({path:'evidence/ui/move-4-bloco.png'});

 b=await box('Outro');await page.mouse.click(b.x+10,b.y+8);await page.locator('.source-editor').waitFor();check('um clique continua abrindo a edição',true);
 await page.screenshot({path:'evidence/ui/move-2-barra.png'});
 await page.keyboard.press('Escape');b=await box('Relatorio');await page.mouse.click(b.x+10,b.y+8);await page.locator('.source-editor').waitFor();await page.waitForTimeout(200);
 const e=await page.locator('.source-editor').boundingBox();from=await find('Relatorio');await page.keyboard.down('Alt');await drag(e.x+e.width*.3,e.y-3,30*scale,-0);await page.mouse.up();await page.keyboard.up('Alt');
 await revised(()=>page.keyboard.press('ControlOrMeta+Enter'));to=await find('Relatorio');check('a moldura também move a caixa',near(to.rect.x-from.rect.x,30),{from:from.rect,to:to.rect});
 // With a text open and untouched, another one is dragged at once.
 b=await box('Item');await page.mouse.click(b.x+10,b.y+8);await page.locator('.source-editor').waitFor();b=await box('10,00');from=await find('10,00');
 await revised(async()=>{await page.keyboard.down('Alt');await drag(b.x+12,b.y+8,0,60*scale);await page.mouse.up();await page.keyboard.up('Alt');});
 to=await find('10,00');check('outro texto é arrastado com a edição aberta',near(to.rect.y-from.rect.y,60),{from:from.rect,to:to.rect});
 b=await box('Item');await page.mouse.click(b.x+10,b.y+8);await page.locator('.source-remove').waitFor();await revised(()=>page.locator('.source-remove').click());check('a lixeira exclui o texto aberto',!await find('Item'));
 b=await box('Outro');await page.mouse.click(b.x+10,b.y+8,{button:'right'});await page.locator('.context-menu').waitFor();await page.screenshot({path:'evidence/ui/move-3-menu.png'});await revised(()=>page.locator('.context-menu button.danger').click());check('o menu do botão direito exclui',!await find('Outro'));
 b=await box('10,00');await page.mouse.click(b.x+10,b.y+8);await page.locator('.source-editor').waitFor();await page.keyboard.press('Escape');await page.waitForTimeout(200);
 await revised(()=>page.keyboard.press('Backspace'));check('Esc e depois Delete exclui',!await find('10,00'));
 b=await box('Relatorio');await page.mouse.click(b.x+10,b.y+8);await page.locator('.source-editor').waitFor();await page.keyboard.press('ControlOrMeta+a');await page.keyboard.press('Backspace');await revised(()=>page.keyboard.press('ControlOrMeta+Enter'));check('apagar todas as letras exclui o texto',!await find('Relatorio'));
 check('o restante da página não mudou',!!await find('O contrato')&&!!await find('Nome: Fulano')&&!!await find('vizinho'));
 check('sem avisos de erro',!await page.locator('.toast').filter({hasText:/não foi possível|erro/i}).count(),await page.locator('.toast').allTextContents());
}catch(error){failed++;console.log('✖',String(error).slice(0,500));}
finally{check('sem erros de página',!errors.length,errors);await app.close().catch(()=>{});}
process.exit(failed?1:0);
