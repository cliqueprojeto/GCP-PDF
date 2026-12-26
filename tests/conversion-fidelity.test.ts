import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import ExcelJS from 'exceljs';
import {PDFDocument,StandardFonts,rgb,degrees,PDFOperator,PDFOperatorNames as Op,PDFName} from 'pdf-lib';
import {convertPdf} from '../src/main/conversion';

const phrase='A gestao cultural exige planejamento e contas claras.';
const xml=async(bytes:Uint8Array,name:string)=>(await JSZip.loadAsync(bytes)).file(name)!.async('string');
const pictures=async(bytes:Uint8Array,folder:string)=>Object.keys((await JSZip.loadAsync(bytes)).files).filter(n=>n.startsWith(folder)&&/\.(png|jpe?g)$/.test(n)).length;
const editable=(format:'docx'|'xlsx'|'pptx')=>({format,mode:'editable' as const,dpi:150});

test('página de texto guarda marcadores desenhados, cor no meio da frase, degradê e moldura inclinada',async()=>{
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),page=pdf.addPage([595,842]);
 for(let i=0;i<14;i++)page.drawText(phrase+' '+phrase,{x:60,y:780-i*14,size:9,font});
 for(const y of [540,522]){page.drawCircle({x:64,y:y+3.2,size:1.8,color:rgb(0,0,0)});page.drawText('Item da lista',{x:74,y,size:11,font});}
 // One text object whose colour changes halfway: PDF.js delivers it as a single item.
 page.drawText('antes ',{x:60,y:480,size:11,font});const w=font.widthOfTextAtSize('antes ',11);page.drawText('vermelho',{x:60+w,y:480,size:11,font,color:rgb(1,0,0)});page.drawText(' depois',{x:60+w+font.widthOfTextAtSize('vermelho',11),y:480,size:11,font});
 page.drawRectangle({x:300,y:400,width:120,height:30,rotate:degrees(12),borderWidth:2,borderColor:rgb(1,0,0)});
 const shading=pdf.context.obj({ShadingType:2,ColorSpace:'DeviceRGB',Coords:[60,0,140,0],Function:{FunctionType:2,Domain:[0,1],C0:[1,.4,0],C1:[.4,.2,.9],N:1},Extend:[true,true]});
 page.node.Resources()!.set(PDFName.of('Shading'),pdf.context.obj({S1:pdf.context.register(shading)}));
 page.pushOperators(PDFOperator.of(Op.PushGraphicsState),PDFOperator.of(Op.AppendRectangle,['60','330','80','60'] as never),PDFOperator.of(Op.ClipNonZero),PDFOperator.of(Op.EndPath),PDFOperator.of('sh' as never,['/S1'] as never),PDFOperator.of(Op.PopGraphicsState));
 const out=await convertPdf(await pdf.save(),editable('docx')),doc=await xml(out.bytes,'word/document.xml');
 assert.match(out.warnings.join(' '),/texto corrido/);
 assert.equal((doc.match(/•/g)??[]).length,2);
 assert.match(doc,/<w:color w:val="FF0000"\/>(?:(?!<\/w:r>).)*vermelho/);
 assert.doesNotMatch(doc,/<w:color w:val="FF0000"\/>(?:(?!<\/w:r>).)*antes/);
 assert.ok(await pictures(out.bytes,'word/media/')>=1,'o degradê entra como imagem');
 assert.match(doc,/<a:custGeom>/,'a moldura inclinada continua como forma');
});

async function slip(){
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold),page=pdf.addPage([595,842]);
 const line=(x:number,y:number,x2:number,y2:number)=>page.drawLine({start:{x,y},end:{x:x2,y:y2},thickness:.8});
 for(let r=0;r<3;r++){const y=780-r*24;line(40,y,555,y);page.drawText('Rotulo '+r,{x:43,y:y-9,size:6.5,font});page.drawText('Valor '+r,{x:43,y:y-20,size:9,font:bold});page.drawText('Vencimento '+r,{x:433,y:y-9,size:6.5,font});page.drawText('129,9'+r,{x:551-bold.widthOfTextAtSize('129,9'+r,9),y:y-20,size:9,font:bold});}
 line(40,708,555,708);for(const x of [40,430,555])line(x,780,x,708);
 for(let i=0,x=43;i<60;i++){page.drawRectangle({x,y:640,width:i%3?1:2.4,height:45,color:rgb(0,0,0)});x+=4;}
 return pdf.save();
}
test('boleto: código de barras, rótulo sobre valor e alinhamento sobrevivem nos três formatos',async()=>{
 const bytes=await slip(),[word,sheet,slides]=await Promise.all((['docx','xlsx','pptx'] as const).map(f=>convertPdf(new Uint8Array(bytes),editable(f))));
 const doc=await xml(word!.bytes,'word/document.xml');assert.ok((doc.match(/<wps:wsp/g)??[]).length>=60);assert.match(doc,/<w:jc w:val="right"\/>(?:(?!<\/w:p>).)*129,90/);
 assert.ok(await pictures(sheet!.bytes,'xl/media/')>=1);
 const book=new ExcelJS.Workbook();await book.xlsx.load(sheet!.bytes as never);const cells:string[]=[];book.worksheets[0]!.eachRow(r=>r.eachCell(c=>cells.push(c.text)));
 assert.ok(cells.includes('Rotulo 0\nValor 0'),JSON.stringify(cells));
 const slide=await xml(slides!.bytes,'ppt/slides/slide1.xml');assert.ok((slide.match(/<p:sp>/g)??[]).length>=60);assert.match(slide,/algn="r"/);
});
test('Excel: colunas de texto ao lado de uma tabela não se misturam',async()=>{
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),page=pdf.addPage([595,842]);
 for(let i=0;i<8;i++){page.drawText('Esquerda linha '+i,{x:60,y:780-i*13,size:10,font});page.drawText('Direita linha '+i,{x:320,y:783.5-i*13,size:10,font});}
 for(let r=0;r<3;r++)for(let c=0;c<3;c++){page.drawRectangle({x:60+c*150,y:560-r*20,width:150,height:20,borderWidth:1,borderColor:rgb(0,0,0)});page.drawText(`c${r}${c}`,{x:64+c*150,y:566-r*20,size:9,font});}
 const book=new ExcelJS.Workbook();await book.xlsx.load((await convertPdf(await pdf.save(),editable('xlsx'))).bytes as never);
 const cells:string[]=[];book.worksheets[0]!.eachRow(r=>r.eachCell(c=>cells.push(c.text)));
 for(let i=0;i<8;i++)for(const side of ['Esquerda','Direita'])assert.ok(cells.includes(`${side} linha ${i}`),JSON.stringify(cells.slice(0,12)));
});
