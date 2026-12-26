import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {existsSync} from 'node:fs';
import {PDFDocument,StandardFonts,degrees,type PDFFont,type PDFPage} from 'pdf-lib';
import {PdfCraftSession,pageOffset} from '../src/main/pdfcraft-session';
import {anchorOf,bottomRoom,planFit,sideRoom,type Box,type FitItem,type Scene} from '../src/main/text-fit';
import {reflowText} from '../src/shared/reflow';
import type {ParagraphEdit} from '../src/shared/types';

const executable=path.resolve('assets/pdfcraft',process.platform==='win32'?'pdfcraft-cli.exe':'pdfcraft-cli'),skip=!existsSync(executable);
const scene=(extra:Partial<Scene>={}):Scene=>({width:600,height:800,walls:[],cells:[],...extra});
/** A letter is 5 points wide at size 10 and a line 13 points high. */
const measure=(texts:Record<number,string>)=>async(key:number,{width,size=10}:{width?:number;size?:number})=>{
 const letter=size/2,rows=texts[key]!.split('\n').map(t=>width?Math.ceil(t.length*letter/width):1).reduce((a,b)=>a+b,0);
 return {width:Math.min(width??Infinity,Math.max(...texts[key]!.split('\n').map(t=>t.length*letter))),height:rows*13*size/10};
};
const item=(key:number,box:Box,extra:Partial<FitItem>={}):FitItem=>({key,box,size:10,lines:1,edited:false,...extra});

test('o espaço livre respeita margens, vizinhos, linhas e células',()=>{
 const box:Box=[40,100,140,112];
 assert.deepEqual(sideRoom(box,[],scene()),{left:40,right:560});
 assert.equal(sideRoom(box,[[300,100,400,112]],scene()).right,297);
 assert.equal(sideRoom(box,[[300,300,400,312]],scene()).right,560,'texto em outra altura não limita');
 assert.equal(sideRoom(box,[],scene({walls:[{horizontal:false,at:200,from:50,to:150}]})).right,198);
 assert.equal(sideRoom(box,[],scene({cells:[[30,90,180,130]]})).right,178);
 assert.equal(bottomRoom(box,40,140,[[40,150,90,162]],scene()),150);
 assert.equal(bottomRoom(box,40,140,[[300,150,390,162]],scene()),788,'outra coluna não limita');
 assert.equal(bottomRoom(box,40,140,[],scene({walls:[{horizontal:true,at:113,from:40,to:140}]})),788,'sublinhado do próprio texto');
 assert.equal(bottomRoom(box,40,140,[],scene({walls:[{horizontal:true,at:120,from:20,to:300}]})),119);
});
test('títulos ficam centralizados e valores alinhados à direita',()=>{
 assert.equal(anchorOf([250,10,350,30],[[250,10,350,30]],scene()),'center');
 assert.equal(anchorOf([40,10,350,30],[[40,10,350,30]],scene()),'left');
 assert.equal(anchorOf([150,10,196,22],[],scene({cells:[[100,0,200,40]]})),'right');
});
test('a caixa cresce para baixo, empurra as linhas do bloco e só reduz a letra sem espaço',async()=>{
 const items=[item(1,[40,100,140,113],{edited:true}),item(2,[40,115,140,128])];
 const grown=(await planFit(items,[],scene(),measure({1:'a\nb\nc'})))!;
 assert.equal(grown.crowded,false);assert.equal(grown.placements[0]!.size,undefined);
 assert.equal(grown.placements[1]!.dy,26,'a linha seguinte desce o que a primeira cresceu');
 const tight=(await planFit([item(1,[40,100,140,113],{edited:true})],[[40,136,300,150]],scene(),measure({1:'a\nb\nc'})))!;
 assert.equal(tight.placements[0]!.size,9.5,'uma redução pequena basta');
 const crowded=(await planFit([item(1,[40,100,140,113],{edited:true})],[[40,115,300,150]],scene(),measure({1:'a\nb\nc'})))!;
 assert.equal(crowded.crowded,true);assert.equal(crowded.placements[0]!.size,undefined,'sem solução, a letra não muda');
 const own=(await planFit([item(1,[40,100,140,113],{edited:true})],[[40,115,300,150]],scene(),measure({1:'a\nb\nc'}),{bottom:145}))!;
 assert.equal(own.crowded,false,'a altura escolhida pelo usuário vale');
 assert.equal(await planFit([item(1,[40,780,140,793],{edited:true})],[],scene(),measure({1:'a\nb\nc\nd'})),null);
});
test('linhas quebradas pela margem voltam a fluir; quebras digitadas e listas ficam',()=>{
 const original='O contrato foi assinado pelas partes na data de hoje, com\nvigência de doze meses contados a partir da assinatura e\nrenovação automática por igual período.';
 assert.equal(reflowText(original,original.replace('hoje, com','hoje, com muitas palavras')).split('\n').length,1);
 assert.equal(reflowText(original,original.replace('hoje, com','hoje, com\nmuitas palavras')).split('\n').length,2);
 const list='1. Primeiro item da lista com bastante texto\n2. Segundo item da lista com bastante texto';
 assert.equal(reflowText(list,list+' novo'),list+' novo');
 assert.equal(reflowText('Rua A, 1\nBelo Horizonte','Rua A, 12\nBelo Horizonte'),'Rua A, 12\nBelo Horizonte');
});
test('deslocamento em páginas giradas segue os eixos da página',()=>{
 assert.deepEqual(pageOffset(0,10,4),{dx:10,dy:-4});assert.deepEqual(pageOffset(90,10,4),{dx:4,dy:10});
 assert.deepEqual(pageOffset(180,10,4),{dx:-10,dy:4});assert.deepEqual(pageOffset(270,10,4),{dx:-4,dy:-10});
});

type Row={text:string;rect:Box};
async function edit(draw:(page:PDFPage,font:PDFFont)=>void,change:(rows:{index:number;text:string;rect:Box}[],generation:number)=>ParagraphEdit,options:{rotation?:number;scene?:Partial<Scene>}={}){
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),page=pdf.addPage([600,800]),rotation=options.rotation??0;
 page.setRotation(degrees(rotation));draw(page,font);
 const bytes=await pdf.save(),engine=new PdfCraftSession(()=>executable);let crowded=false;
 const size=rotation%180?{width:800,height:600}:{width:600,height:800};
 try{
  const before=await engine.objects('a',()=>bytes,0);
  const out=await engine.editParagraph('a',()=>bytes,0,change(before.paragraphs,before.generation),{scene:scene({...size,...options.scene}),rotation,onCrowded:()=>{crowded=true;}});
  const after=await engine.objects('b',()=>out,0);
  return {before:before.paragraphs,rows:after.paragraphs as Row[],crowded,find:(start:string)=>after.paragraphs.find(p=>p.text.startsWith(start))!};
 }finally{await engine.dispose();}
}
const lines=(font:PDFFont,page:PDFPage,rows:string[],y=700,pitch=13)=>rows.forEach((text,i)=>page.drawText(text,{x:40,y:y-i*pitch,size:10,font}));
const contract=['O contrato foi assinado pelas partes na data de hoje, com','vigencia de doze meses contados a partir da assinatura e','renovacao automatica por igual periodo.'];

test('motor: parágrafo que ganha linhas é aceito e o vizinho fica intacto',{skip},async()=>{
 const r=await edit((page,font)=>{lines(font,page,contract);page.drawText('Vizinho intacto',{x:40,y:560,size:10,font});},rows=>({paragraph:rows.find(p=>p.text.startsWith('O contrato'))!.index,text:contract.join('\n').replace('hoje, com','hoje, com '+'muitas palavras novas '.repeat(8).trim())}));
 const source=r.before.find(p=>p.text.startsWith('O contrato'))!,grown=r.find('O contrato');
 assert.ok(grown.rect[3]-grown.rect[1]>source.rect[3]-source.rect[1]+30,'antes era recusado');
 assert.equal(grown.size,10);assert.equal(r.crowded,false);assert.ok(grown.rect[2]<=source.rect[2]+2,'mantém a coluna');
 assert.deepEqual(r.find('Vizinho').rect,r.before.find(p=>p.text.startsWith('Vizinho'))!.rect);
});
test('motor: título centralizado cresce para os dois lados',{skip},async()=>{
 const r=await edit((page,font)=>{const text='Titulo central';page.drawText(text,{x:300-font.widthOfTextAtSize(text,18)/2,y:700,size:18,font});},()=>({paragraph:0,text:'Titulo central bem maior que antes'}));
 const [x0,,x1]=r.rows[0]!.rect;assert.ok(Math.abs((x0+x1)/2-300)<2,`centro ${(x0+x1)/2}`);assert.doesNotMatch(r.rows[0]!.text,/\n/);
});
test('motor: uma linha longa quebra antes do vizinho e da margem',{skip},async()=>{
 const r=await edit((page,font)=>{page.drawText('Nome',{x:40,y:700,size:10,font});page.drawText('Valor',{x:200,y:700,size:10,font});},rows=>({paragraph:rows.find(p=>p.text==='Nome')!.index,text:'Nome completo da pessoa responsavel pelo projeto cultural'}));
 const name=r.rows.filter(p=>p.rect[0]<100);assert.ok(name.every(p=>p.rect[2]<=198),JSON.stringify(r.rows));assert.ok(r.find('Valor'));
});
test('motor: bloco empurra os parágrafos seguintes sem alterar o texto deles',{skip},async()=>{
 const r=await edit((page,font)=>{page.drawText('Nome: Fulano',{x:40,y:700,size:10,font});page.drawText('CPF: 123',{x:40,y:680,size:10,font});page.drawText('Cidade: BH',{x:40,y:660,size:10,font});page.drawText('Rodape',{x:40,y:300,size:10,font});},
  (rows,generation)=>{const own=rows.filter(p=>!p.text.startsWith('Rodape'));return {paragraph:own[0]!.index,generation,members:own.map((p,i)=>({paragraph:p.index,...(i===0?{text:p.text.replace('Fulano','Fulano\nEndereco\nBairro')}:{})}))};});
 const text=r.rows.map(p=>p.text).join('\n');for(const part of ['Fulano','Endereco','Bairro','CPF: 123','Cidade: BH','Rodape'])assert.match(text,new RegExp(part));
 assert.equal(r.crowded,false);assert.deepEqual(r.find('Rodape').rect,r.before.find(p=>p.text==='Rodape')!.rect);
 const boxes=r.rows.map(p=>p.rect).sort((a,b)=>a[1]-b[1]);boxes.slice(1).forEach((b,i)=>assert.ok(b[1]>=boxes[i]![3]-1,'sem sobreposição '+JSON.stringify(boxes)));
});
test('motor: texto com escala horizontal pode ser editado',{skip},async()=>{
 const r=await edit((page,font)=>page.drawText('Texto com escala',{x:40,y:700,size:10,font}),()=>({paragraph:0,text:'Texto com escala nova',scale:.9}));
 assert.equal(r.rows[0]!.text,'Texto com escala nova');
});
test('motor: caixa manual muda posição e largura em página normal e girada',{skip},async()=>{
 for(const rotation of [0,90,180,270]){
  const at={0:[40,700],90:[100,60],180:[560,100],270:[500,740]}[rotation]!;
  const r=await edit((page,font)=>page.drawText('Texto de uma linha para quebrar em duas',{x:at[0]!,y:at[1]!,size:10,font,rotate:degrees(rotation)}),()=>({paragraph:0,text:'Texto de uma linha para quebrar em duas',width:110,dx:15,dy:20}),{rotation});
  const a=r.before[0]!.rect,b=r.rows[0]!.rect;
  assert.ok(Math.abs(b[0]-a[0]-15)<1&&Math.abs(b[1]-a[1]-20)<1,`giro ${rotation}: ${a} -> ${b}`);assert.ok(b[2]-b[0]<=112,`largura ${b[2]-b[0]}`);assert.ok(b[3]-b[1]>20);
 }
});
test('motor: só recusa quando o texto sairia da página',{skip},async()=>{
 await assert.rejects(edit((page,font)=>page.drawText('Final',{x:40,y:30,size:10,font}),()=>({paragraph:0,text:'a\n'.repeat(12)+'z'})),/fim da página/);
});
test('motor: justificar estica as linhas até a borda, menos a última',{skip},async()=>{
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),page=pdf.addPage([600,800]);lines(font,page,contract);
 const bytes=await pdf.save(),engine=new PdfCraftSession(()=>executable);
 try{
  const out=await engine.editParagraph('a',()=>bytes,0,{paragraph:0,align:'justify'},{scene:scene(),rotation:0});
  const {result}=await engine.onCopy(out,({doc,call})=>call('text_lines',{doc,page:1})),right=(result.lines as {text:string;rect:Box}[]).map(l=>l.rect[2]);
  assert.ok(right.length>=3);const edge=Math.max(...right);right.slice(0,-1).forEach(r=>assert.ok(Math.abs(r-edge)<1.5,`bordas ${right}`));assert.ok(right.at(-1)!<edge-20);
 }finally{await engine.dispose();}
});
test('texto adicionado quebra no PDF salvo como na tela e pode ser justificado',{skip},async()=>{
 const {DocumentStore}=await import('../src/main/store'),pdf=await PDFDocument.create();pdf.addPage([600,800]);
 const text='Um texto adicionado que na tela quebra dentro da caixa de duzentos pontos e no arquivo salvo deve quebrar igual';
 for(const align of ['left','justify'] as const){
  const store=new DocumentStore(),id=await store.add(await pdf.save(),'a.pdf'),engine=new PdfCraftSession(()=>executable);
  await store.apply(id,{type:'add-object',object:{id:'t',page:store.info(id).pages[0]!.id,kind:'text',x:60,y:100,width:200,height:90,text,size:14,color:'#000000',font:'sans',bold:false,italic:false,align,rotation:0}},0);
  try{
   const out=await store.materialize(id),{result}=await engine.onCopy(out,({doc,call})=>call('text_lines',{doc,page:1})),found=result.lines as {text:string;rect:Box}[];
   assert.ok(found.length>=4);assert.ok(found.every(l=>l.rect[0]>=59&&l.rect[2]<=261.5),JSON.stringify(found));
   assert.equal(found.map(l=>l.text).join(' ').replace(/\s+/g,' ').trim(),text);
   if(align==='justify')found.slice(0,-1).forEach(l=>assert.ok(Math.abs(l.rect[2]-260)<1.5,JSON.stringify(l)));
  }finally{await engine.dispose();}
 }
});
test('a seleção continua válida quando o motor reabre o mesmo arquivo, como depois de Desfazer',{skip},async()=>{
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),page=pdf.addPage([600,800]);lines(font,page,contract);page.drawText('Outro texto',{x:60,y:300,size:11,font});
 const bytes=await pdf.save(),engine=new PdfCraftSession(()=>executable);
 try{
  const seen=await engine.objects('a',()=>bytes,0),target=seen.paragraphs.find(p=>p.text==='Outro texto')!,ask={generation:seen.generation,objects:[{kind:'text' as const,index:target.index+1}],dx:20,dy:10};
  const moved=await engine.moveObjects('a',()=>bytes,0,ask);engine.rekey('a','b');
  await assert.rejects(engine.moveObjects('b',()=>moved,0,ask),/A página mudou/);
  const again=await engine.moveObjects('a',()=>bytes,0,ask),place=(await engine.objects('c',()=>again,0)).paragraphs.find(p=>p.text==='Outro texto')!;
  assert.ok(Math.abs(place.rect[0]-target.rect[0]-20)<.6&&Math.abs(place.rect[1]-target.rect[1]-10)<.6);
 }finally{await engine.dispose();}
});
