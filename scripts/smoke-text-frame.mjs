import {_electron as electron} from 'playwright-core';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {mkdir,rm,writeFile} from 'node:fs/promises';
import {createCanvas} from '@napi-rs/canvas';
import {PDFDocument,StandardFonts,degrees,rgb} from 'pdf-lib';
/** The text box of the PDF editor with real mouse and keyboard: grows by itself, eight handles, move grip,
 * blocks that push what is below and turned pages. Usage: node scripts/smoke-text-frame.mjs */
const require=createRequire(import.meta.url),profile=resolve('.cache/frame-profile');await mkdir('evidence/ui',{recursive:true});await rm(profile,{recursive:true,force:true});
const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
const contract=['O contrato foi assinado pelas partes na data de hoje, com','vigencia de doze meses contados a partir da assinatura e','renovacao automatica por igual periodo.'];
{
 const p=pdf.addPage([595,842]),title='Relatorio de atividades';p.drawText(title,{x:297.5-bold.widthOfTextAtSize(title,20)/2,y:770,size:20,font:bold});
 contract.forEach((t,i)=>p.drawText(t,{x:60,y:700-i*14,size:11,font}));p.drawText('Paragrafo vizinho que nao pode mudar.',{x:60,y:590,size:11,font});
 ['Nome: Fulano','CPF: 123','Cidade: Belo Horizonte'].forEach((t,i)=>p.drawText(t,{x:60,y:520-i*19,size:11,font}));
 for(const [x,y] of [[60,400],[200,400],[60,370],[200,370]])p.drawRectangle({x,y,width:140,height:30,borderWidth:1,borderColor:rgb(0,0,0)});
 p.drawText('Item',{x:66,y:411,size:11,font});p.drawText('10,00',{x:335-font.widthOfTextAtSize('10,00',11),y:411,size:11,font});p.drawText('Outro',{x:66,y:381,size:11,font});
 const r=pdf.addPage([595,842]);r.setRotation(degrees(90));r.drawText('Pagina girada com texto',{x:120,y:80,size:14,font,rotate:degrees(90)});r.drawText('Vizinho girado',{x:260,y:80,size:14,font,rotate:degrees(90)});
}
{
 const c=createCanvas(120,80),g=c.getContext('2d');g.fillStyle='#7446e8';g.fillRect(0,0,120,80);const im=await pdf.embedPng(c.toBuffer('image/png'));pdf.getPage(0).drawImage(im,{x:380,y:240,width:120,height:80});
}
const file=resolve('.cache/caixa-de-texto.pdf');await mkdir('.cache',{recursive:true});await writeFile(file,await pdf.save());
const env={...process.env,GCP_PDF_TEST_MODE:'1',GCP_PDF_DATA_DIR:profile};delete env.ELECTRON_RUN_AS_NODE;
const app=await electron.launch({executablePath:require('electron'),args:[resolve('.')],cwd:resolve('.'),env,timeout:90000}),errors=[];let failed=0;
const check=(name,ok,detail)=>{if(!ok)failed++;console.log(ok?'✔':'✖',name,ok?'':JSON.stringify(detail));};
try{
 const page=await app.firstWindow();page.on('pageerror',e=>errors.push(e.message));await page.setViewportSize({width:1500,height:1000}).catch(()=>{});
 await page.waitForFunction(()=>!!window.gcp);await page.evaluate(p=>window.gcp.openFiles([p]),file);await page.waitForSelector('.page-sheet:not(.loading)');
 // The first start shows what is new.
 await page.waitForTimeout(1200);for(let i=0;i<4&&await page.locator('.modal-backdrop').count();i++){await page.keyboard.press('Escape');await page.waitForTimeout(400);}
 const state=async()=>(await page.evaluate(()=>window.gcp.getWorkspace())).documents[0];
 const objects=async n=>{const d=await state();return page.evaluate(([id,pg])=>window.gcp.getSourceObjects(id,pg),[d.id,d.pages[n-1].id]);};
 const flat=list=>list.paragraphs.flatMap(p=>p.members??[p]),find=(list,t)=>flat(list).find(p=>p.text.startsWith(t));
 const shot=name=>page.screenshot({path:`evidence/ui/frame-${name}.png`});
 // The page must not move while editing starts, a text is picked, typed in and left.
 {const place=()=>page.locator('.page-sheet[data-page="1"]').boundingBox(),same=(a,b)=>Math.abs(a.x-b.x)<.6&&Math.abs(a.y-b.y)<.6,select=()=>page.locator('.ribbon-tabs button',{hasText:'Editar'}).first().click();
  const p0=await place();await select();await page.locator('.page-sheet[data-page="1"] .source-box.text').first().waitFor({timeout:30000});const p1=await place();check('entrar na edição não move a página',same(p0,p1),{p0,p1});await shot('0-rodape');
  const b=await page.locator('.page-sheet[data-page="1"] .source-box.text').first().boundingBox();await page.mouse.click(b.x+20,b.y+12);await page.locator('.source-editor').waitFor();await page.waitForTimeout(300);const p2=await place();check('escolher um texto não move a página',same(p0,p2),{p0,p2});
  await page.keyboard.type('abc');await page.waitForTimeout(200);const p3=await place();check('digitar não move a página',same(p0,p3),{p0,p3});await shot('0-digitando');await page.keyboard.press('Escape');await page.waitForTimeout(300);check('sair do texto não move a página',same(p0,await place()));}
 const open=async(n,text,ratio=.98)=>{const list=await objects(n),block=list.paragraphs.find(p=>p.text.includes(text)),part=(block.members??[block]).find(p=>p.text.includes(text));
  const sheet=page.locator(`.page-sheet[data-page="${n}"]`);await sheet.scrollIntoViewIfNeeded();const target=sheet.locator(`[data-source="text:${block.index}"]`);await target.waitFor({timeout:30000});await target.scrollIntoViewIfNeeded();await page.waitForTimeout(400);
  const b=await target.boundingBox(),zy=block.rect.height+4,y=(part.rect.y-block.rect.y+Math.min(8,part.rect.height/2)+2)/zy;
  await (n===2?page.mouse.click(b.x+b.width/2,b.y+b.height/2):page.mouse.click(b.x+Math.min(b.width-3,(part.rect.x-block.rect.x+part.rect.width*ratio+2)*b.width/(block.rect.width+4)),b.y+b.height*y));
  await page.locator('.source-editor').waitFor();await page.waitForTimeout(250);return list;};
 const commit=async()=>{const before=(await state()).revision;await page.keyboard.press('Control+Enter');for(let i=0;i<60&&(await state()).revision<=before;i++)await page.waitForTimeout(200);const ok=(await state()).revision>before;await page.waitForTimeout(900);return ok;};
 const drag=async(sel,dx,dy)=>{const b=await page.locator(sel).boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx,y+dy,{steps:8});await page.mouse.up();await page.waitForTimeout(150);};
 const toEnd=()=>page.keyboard.press(process.platform==='darwin'?'Meta+ArrowRight':'End');
 const box=()=>page.locator('.source-editor').boundingBox();

 // 1. A centred title grows to both sides.
 let list=await open(1,'Relatorio');const t0=await box();await toEnd();await page.keyboard.type(' do ano de 2026');const t1=await box();
 check('título cresce sozinho para os dois lados',t1.width>t0.width+40&&Math.abs((t1.x+t1.width/2)-(t0.x+t0.width/2))<3,{t0,t1});await shot('1-titulo');
 check('título aplicado',await commit());let now=find(await objects(1),'Relatorio');check('título continua centralizado em uma linha',!!now&&!now.text.includes('\n')&&Math.abs(now.rect.x+now.rect.width/2-297.5)<3,now);
 // 2. A paragraph gains lines and flows.
 list=await open(1,'O contrato',.99);const source=find(list,'O contrato'),p0=await box();await page.keyboard.type(' muitas palavras novas para o texto passar da linha e continuar crescendo sem aviso nenhum de espaco');const p1=await box();
 check('parágrafo cresce para baixo na mesma largura',p1.height>p0.height+10&&Math.abs(p1.width-p0.width)<8,{p0,p1});await shot('2-paragrafo');
 check('parágrafo aplicado',await commit());let after=await objects(1);now=find(after,'O contrato');
 check('texto gravado flui na coluna',!!now&&now.rect.height>source.rect.height+10&&now.rect.width<source.rect.width+20,now);
 check('a altura da prévia bate com o PDF',Math.abs((p1.height-p0.height)*source.rect.height/(p0.height-0)-(now.rect.height-source.rect.height))<16,{p0,p1,now:now.rect,source:source.rect});
 check('parágrafo vizinho intacto',JSON.stringify(find(after,'Paragrafo vizinho')?.rect)===JSON.stringify(find(list,'Paragrafo vizinho').rect),after.paragraphs.map(p=>p.text));
 await shot('2-paragrafo-aplicado');
 // 3. Handles: narrower from the right, then from the left and moved by the grip.
 list=await open(1,'O contrato',.5);const h0=await box();await drag('[data-frame-handle="e"]',-120,0);const h1=await box();check('alça direita estreita e o texto quebra',h1.width<h0.width-100&&h1.height>h0.height,{h0,h1});
 await drag('[data-frame-handle="w"]',30,0);const h2=await box();check('alça esquerda move a borda esquerda',Math.abs(h2.x-h1.x-30)<4&&Math.abs(h2.x+h2.width-h1.x-h1.width)<4,{h1,h2});
 await drag('[data-frame-handle="s"]',0,60);const h3=await box();check('alça de baixo aumenta a altura',h3.height>h2.height+50,{h2,h3});
 await drag('.source-grip',40,-20);const h4=await box();check('pegador move a caixa',Math.abs(h4.x-h3.x-40)<4&&Math.abs(h4.y-h3.y+20)<4,{h3,h4});await shot('3-alcas');
 const zoom=h0.width/(find(list,'O contrato').rect.width+4),old=find(list,'O contrato').rect;check('caixa manual aplicada',await commit());now=find(await objects(1),'O contrato');
 check('posição e largura gravadas como na tela',Math.abs(now.rect.x-old.x-70/zoom)<4&&Math.abs(now.rect.y-old.y+20/zoom)<4&&now.rect.width<old.width-120/zoom+6,{now:now.rect,old,zoom});await shot('3-alcas-aplicado');
 // 4. A block pushes the lines below.
 list=await open(1,'Fulano');await toEnd();await page.keyboard.press('Enter');await page.keyboard.type('Endereco: Rua das Flores, 10');await page.keyboard.press('Enter');await page.keyboard.type('Bairro: Centro');await page.waitForTimeout(200);await shot('4-bloco');
 check('bloco aplicado',await commit());after=await objects(1);const text=after.paragraphs.map(p=>p.text).join('\n');check('todas as linhas do bloco preservadas',['Nome: Fulano','Endereco: Rua das Flores, 10','Bairro: Centro','CPF: 123','Cidade: Belo Horizonte'].every(t=>text.includes(t)),text);await shot('4-bloco-aplicado');
 // 5. A cell: the amount stays on the right.
 list=await open(1,'10,00');const right=find(list,'10,00').rect;await page.keyboard.press(process.platform==='darwin'?'Meta+A':'Control+A');await page.keyboard.type('1.250.310,00');check('valor da célula aplicado',await commit());now=find(await objects(1),'1.250');check('valor continua alinhado à direita da célula',!!now&&Math.abs(now.rect.x+now.rect.width-right.x-right.width)<2,{now,right});
 // 6. Only moved, with the keyboard.
 list=await open(1,'Paragrafo vizinho');const m0=find(list,'Paragrafo vizinho').rect;await page.locator('.source-grip').focus();for(let i=0;i<12;i++)await page.keyboard.press('ArrowRight');check('mover aplicado',await commit());now=find(await objects(1),'Paragrafo vizinho');check('moveu 12 pontos sem mudar o texto',Math.abs(now.rect.x-m0.x-12)<.6&&now.text==='Paragrafo vizinho que nao pode mudar.',{now,m0});
 // 7. Turned page.
 list=await open(2,'Pagina girada');await shot('5-girada');const g=await box();check('editor acompanha a página girada',g.width>g.height,g);await toEnd();await page.keyboard.type(' que agora ficou bem maior');check('texto de página girada aplicado',await commit());now=find(await objects(2),'Pagina girada');check('página girada: uma linha só',!!now&&!now.text.includes('\n')&&now.text.includes('bem maior'),now);await shot('5-girada-aplicada');
 // 8. Pictures: guides while dragging, Shift keeps the axis, arrows nudge and become one step.
 {const sheet=page.locator('.page-sheet[data-page="1"]'),pic=sheet.locator('.source-box.image').first(),settle=async rev=>{for(let i=0;i<60&&(await state()).revision<=rev;i++)await page.waitForTimeout(150);await page.waitForTimeout(900);};
  await pic.scrollIntoViewIfNeeded();await page.waitForTimeout(500);const i0=(await objects(1)).images[0].rect,b=await pic.boundingBox(),z=b.width/i0.width;let rev=(await state()).revision;
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+(297.5-i0.x-i0.width/2)*z+1,b.y+b.height/2+40,{steps:10});check('guia de alinhamento aparece',await page.locator('.align-guide').count()>0);await shot('6-guia');await page.mouse.up();await settle(rev);
  let i1=(await objects(1)).images[0].rect;check('imagem encaixa no centro da página',Math.abs(i1.x+i1.width/2-297.5)<.6,i1);
  rev=(await state()).revision;for(let i=0;i<5;i++)await page.keyboard.press('ArrowRight');await settle(rev);const i2=(await objects(1)).images[0].rect;check('setas movem a imagem num só passo',Math.abs(i2.x-i1.x-5)<.3&&(await state()).revision===rev+1,{i1,i2,rev,now:(await state()).revision});}
 // 9. Escape and an untouched visit change nothing.
 const rev=(await state()).revision;await open(1,'O contrato',.3);await page.keyboard.type('xyz');await page.keyboard.press('Escape');await page.waitForTimeout(300);await open(1,'O contrato',.3);await page.keyboard.press('Control+Enter');await page.waitForTimeout(500);check('Esc e abrir sem mudar não alteram o PDF',(await state()).revision===rev);
}finally{
 if(errors.length){failed++;console.log('ERROS DE PÁGINA:',errors.join(' | '));}
 await app.evaluate(()=>{for(const v of globalThis.__gcpTest.views.values())v.allowClose=true;}).catch(()=>{});await app.close();
}
process.exitCode=failed?1:0;
