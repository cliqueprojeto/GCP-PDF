import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {existsSync} from 'node:fs';
import {PDFDocument} from 'pdf-lib';
import {PdfCraftSession} from '../src/main/pdfcraft-session';
import {fieldFormats} from '../src/main/field-formats';
import {signatureList} from '../src/main/signatures';
import {applyFormat} from '../src/shared/field-mask';
import {checkChoice,defaultDatePattern,engineFormat,FORMAT_OPTIONS,validMask} from '../src/shared/field-format-catalog';

const executable=path.resolve('assets/pdfcraft',process.platform==='win32'?'pdfcraft-cli.exe':'pdfcraft-cli');
const blank=async()=>{const doc=await PDFDocument.create();doc.addPage([400,400]);return doc.save();};

test('data sugerida pelo idioma e formatos prontos com máscara ao digitar',()=>{
 assert.equal(defaultDatePattern('pt-BR'),'dd/mm/yyyy');
 assert.equal(defaultDatePattern('en-US'),'mm/dd/yyyy');
 assert.equal(defaultDatePattern('en-GB'),'dd/mm/yyyy');
 assert.equal(defaultDatePattern('es-ES'),'dd/mm/yyyy');
 const masked=(id:string,typed:string,locale='pt-BR')=>{const c=FORMAT_OPTIONS.find(o=>o.id===id)!.choice(locale);const f=c.kind==='mask'?{kind:'mask' as const,mask:c.mask}:c.kind==='date'?{kind:'date' as const,mask:c.pattern}:c.kind==='time'?{kind:'time' as const,mask:c.pattern}:c as never;return applyFormat(typed,f);};
 assert.equal(masked('cpf','12345678901'),'123.456.789-01');
 assert.equal(masked('cnpj','12345678000199'),'12.345.678/0001-99');
 assert.equal(masked('cep','30130100'),'30130-100');
 assert.equal(masked('mobile','31999998888'),'(31) 99999-8888');
 assert.equal(masked('date','23112026'),'23/11/2026');
 assert.equal(masked('date','11232026','en-US'),'11/23/2026');
 assert.equal(masked('time','1430'),'14:30');
 assert.equal(masked('currency','123456'),'R$ 1.234,56');
 assert.equal(masked('currency','123456','en-US'),'$ 1,234.56');
 assert.equal(masked('percent','125'),'12,5%');
 // Custom mask: letters, digits and fixed characters, as in Acrobat.
 assert.equal(applyFormat('abc1d23',{kind:'mask',mask:'AAA-9O99'}),'abc-1d23');
 assert.ok(validMask('AAA-9999'));assert.ok(!validMask('---'));assert.ok(!validMask('99"9'));
 assert.equal(checkChoice({kind:'mask',mask:'x"'}),undefined);
 assert.deepEqual(engineFormat({kind:'date',pattern:'mm/dd/yyyy'}),{type:'date',pattern:'mm/dd/yyyy'});
});

test('formatos gravados no PDF são lidos de volta (data, hora, moeda, porcentagem e máscara própria)',{skip:!existsSync(executable),timeout:60000},async()=>{
 const engine=new PdfCraftSession(()=>executable);
 try{
  let bytes=await blank(),y=20;
  const fields:[string,unknown][]=[['data',{kind:'date',pattern:'mm/dd/yyyy'}],['hora',{kind:'time',pattern:'HH:MM'}],['valor',{kind:'number',decimals:2,currency:'US$ ',separator:0}],['taxa',{kind:'percent',decimals:1}],['placa',{kind:'mask',mask:'AAA-9O99'}]];
  for(const [name,choice] of fields){const added=await engine.addField('b',()=>bytes,0,{type:'text',rect:[20,y,200,y+20],name});y+=30;bytes=await engine.setFieldProps('b',()=>added.bytes,0,{field:name,format:engineFormat(checkChoice(choice)!)});}
  const formats=await fieldFormats(bytes);
  assert.deepEqual(formats.data,{kind:'date',mask:'mm/dd/yyyy'});
  assert.deepEqual(formats.hora,{kind:'time',mask:'HH:MM'});
  assert.deepEqual(formats.valor,{kind:'number',decimals:2,separator:0,currency:'US$ '});
  assert.deepEqual(formats.taxa,{kind:'percent',decimals:1});
  assert.deepEqual(formats.placa,{kind:'mask',mask:'AAA-9O99'});
 }finally{await engine.dispose();}
});

test('campo de assinatura do formulário é assinado no próprio lugar com o certificado',{skip:!existsSync(executable),timeout:60000},async()=>{
 const engine=new PdfCraftSession(()=>executable);
 try{
  const bytes=await blank(),added=await engine.addField('b',()=>bytes,0,{type:'signature',rect:[40,40,240,100],name:'Assinatura do proponente'});
  const signed=await engine.onCopy(added.bytes,async({doc,output,call})=>{
   await call('sign_id_create',{name:'GCP-PDF Teste',password:'teste-local-12345',path:'campo.p12',years:1,key:'p256'});
   return call('sign_document',{doc,id:'campo.p12',password:'teste-local-12345',out:output,field:'Assinatura do proponente'});
  });
  const list=signatureList((await engine.onCopy(signed.bytes!,async({doc,call})=>call('sign_list',{doc}))).result);
  assert.equal(list.length,1,'nenhuma assinatura nova ao lado do campo');
  assert.equal(list[0]!.field,'Assinatura do proponente');
 }finally{await engine.dispose();}
});
