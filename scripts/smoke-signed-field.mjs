import {_electron as electron} from 'playwright-core';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {mkdir} from 'node:fs/promises';
/** A PDF with one signed and one empty signature field: only the empty one may offer "Assinar aqui".
 * Usage: node scripts/smoke-signed-field.mjs signed.pdf */
const require=createRequire(import.meta.url);await mkdir('evidence/ui',{recursive:true});
const env={...process.env,GCP_PDF_TEST_MODE:'1',GCP_PDF_DATA_DIR:resolve('.cache/signed-profile')};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({executablePath:require('electron'),args:[resolve('.')],cwd:resolve('.'),env,timeout:90000});
try{
 const page=await app.firstWindow();await page.waitForFunction(()=>!!window.gcp);await page.evaluate(p=>window.gcp.openFiles([p]),resolve(process.argv[2]));await page.waitForSelector('.page-sheet:not(.loading)');await page.waitForTimeout(1500);
 for(let i=0;i<4&&await page.locator('.modal-backdrop').count();i++){await page.keyboard.press('Escape');await page.waitForTimeout(400);}
 const slots=await page.locator('.field-signature-slot').count();await page.screenshot({path:'evidence/ui/campo-assinado.png'});
 console.log(slots===1?'✔':'✖','só o campo vazio oferece "Assinar aqui"',slots);process.exitCode=slots===1?0:1;
}finally{await app.evaluate(()=>{for(const v of globalThis.__gcpTest.views.values())v.allowClose=true;}).catch(()=>{});await app.close();}
