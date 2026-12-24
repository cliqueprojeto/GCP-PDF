// Documents for the simulator checks (tests/ios/run.mjs): `npx tsx tests/ios/fixtures.mts <folder>`.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {AlignmentType, Document, Footer, Header, HeadingLevel, ImageRun, Packer, PageBreak, PageNumber, PageOrientation, Paragraph, SectionType, Table, TableCell, TableRow, TextRun, WidthType} from 'docx';
import ExcelJS from 'exceljs';
import {createRequire} from 'node:module';
import {zipSync, strToU8} from 'fflate';
const PptxGen = createRequire(import.meta.url)('pptxgenjs');

const out = process.argv[2] ?? 'evidence/fixtures';
await mkdir(out, {recursive: true});
execFileSync('npx', ['tsx', 'scripts/create-samples.mts'], {stdio: 'inherit', shell: process.platform === 'win32'});
for (const name of ['relatorio-cultural.pdf', 'digitalizado.pdf', 'declaracao.png']) await copyFile(join('evidence/fixtures', name), join(out, name)).catch(error => { if (out !== 'evidence/fixtures') throw error; });
const png = await readFile(join(out, 'declaracao.png'));

const lorem = 'O projeto prevê oficinas de formação, apresentações abertas e a publicação de um catálogo, com acessibilidade em todas as etapas e contrapartida social para escolas públicas da região. ';
const p = (text: string, options = {}) => new Paragraph({children: [new TextRun({text, ...options})], spacing: {after: 160}, alignment: AlignmentType.JUSTIFIED});
const cell = (text: string, bold = false) => new TableCell({children: [new Paragraph({children: [new TextRun({text, bold})]})], width: {size: 33, type: WidthType.PERCENTAGE}});
await writeFile(join(out, 'projeto.docx'), await Packer.toBuffer(new Document({
  styles: {default: {document: {run: {font: 'Calibri', size: 22}}}},
  sections: [{
    properties: {page: {margin: {top: 1440, bottom: 1440, left: 1700, right: 1134}}},
    headers: {default: new Header({children: [new Paragraph({children: [new TextRun('Gestão Cultural Pro')], alignment: AlignmentType.RIGHT})]})},
    footers: {default: new Footer({children: [new Paragraph({children: [new TextRun('Página '), new TextRun({children: [PageNumber.CURRENT]}), new TextRun(' de '), new TextRun({children: [PageNumber.TOTAL_PAGES]})], alignment: AlignmentType.CENTER})]})},
    children: [new Paragraph({text: 'Projeto de circulação', heading: HeadingLevel.HEADING_1}), ...Array.from({length: 14}, (_, n) => p(`${n + 1}. ` + lorem.repeat(2))),
      new Table({width: {size: 100, type: WidthType.PERCENTAGE}, rows: [['Etapa', 'Prazo', 'Valor'], ['Produção', '3 meses', 'R$ 12.450,00'], ['Divulgação', '2 meses', 'R$ 3.980,75']].map((row, n) => new TableRow({children: row.map(text => cell(text, n === 0))}))}),
      new Paragraph({children: [new PageBreak()]}), p('Depois da quebra de página.', {bold: true, font: 'Times New Roman'}),
      new Paragraph({children: [new ImageRun({type: 'png', data: png, transformation: {width: 320, height: 200}})]})],
  }, {
    properties: {type: SectionType.NEXT_PAGE, page: {size: {orientation: PageOrientation.LANDSCAPE}, margin: {top: 1000, bottom: 1000, left: 1000, right: 1000}}},
    children: [new Paragraph({text: 'Anexo em paisagem', heading: HeadingLevel.HEADING_1}), p(lorem)],
  }],
})));

const book = new ExcelJS.Workbook(), sheet = book.addWorksheet('Orçamento');
sheet.columns = [{header: 'Item', width: 36}, {header: 'Quantidade', width: 14}, {header: 'Unitário', width: 16}, {header: 'Total', width: 16}];
for (let n = 1; n <= 70; n++) sheet.addRow([`Rubrica ${n} · serviço de produção`, n, 125.5, {formula: `B${n + 1}*C${n + 1}`, result: n * 125.5}]);
sheet.getRow(1).font = {bold: true, color: {argb: 'FFFFFFFF'}};
sheet.getRow(1).fill = {type: 'pattern', pattern: 'solid', fgColor: {argb: 'FF6D4AFF'}};
for (const n of [3, 4]) sheet.getColumn(n).numFmt = '"R$" #,##0.00';
await writeFile(join(out, 'orcamento.xlsx'), Buffer.from(await book.xlsx.writeBuffer()));

const deck = new PptxGen();
deck.layout = 'LAYOUT_WIDE';
for (const title of ['Circulação 2026', 'Resultados']) {
  const slide = deck.addSlide();
  slide.background = {color: 'F7F6FA'};
  slide.addText(title, {x: .6, y: .5, w: 11, h: 1, fontSize: 36, bold: true, color: '3A1689', fontFace: 'Calibri'});
  slide.addText([{text: 'Oficinas em seis cidades', options: {bullet: true}}, {text: 'Catálogo com audiodescrição', options: {bullet: true}}], {x: .8, y: 1.8, w: 6, h: 2, fontSize: 20, fontFace: 'Arial'});
  slide.addShape('rect', {x: 7.5, y: 2, w: 4.5, h: 3, fill: {color: '7140E6'}});
}
await writeFile(join(out, 'apresentacao.pptx'), await deck.write({outputType: 'nodebuffer'}) as Buffer);

await writeFile(join(out, 'notas.txt'), Array.from({length: 90}, (_, n) => `${n + 1}. Ação, café e informação em São Paulo.`).join('\n'));
await writeFile(join(out, 'nota.xml'), `<?xml version="1.0" encoding="UTF-8"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe><infNFe versao="4.00" Id="NFe31230511222333000181550010000000211132316177"><ide><mod>55</mod><serie>1</serie><nNF>21</nNF><natOp>Venda</natOp><dhEmi>2023-05-16T10:37:00-03:00</dhEmi><tpNF>1</tpNF></ide><emit><CNPJ>11222333000181</CNPJ><xNome>Empresa de Teste</xNome><enderEmit><xLgr>Rua A</xLgr><nro>1</nro><xBairro>Centro</xBairro><xMun>Belo Horizonte</xMun><UF>MG</UF><CEP>30110000</CEP></enderEmit><IE>1234567890</IE></emit><dest><CNPJ>99888777000166</CNPJ><xNome>Cliente de Teste</xNome></dest><det nItem="1"><prod><cProd>1</cProd><xProd>Livro</xProd><NCM>49019900</NCM><CFOP>5102</CFOP><uCom>UN</uCom><qCom>1</qCom><vUnCom>5.00</vUnCom><vProd>5.00</vProd></prod></det><total><ICMSTot><vProd>5.00</vProd><vNF>5.00</vNF></ICMSTot></total></infNFe></NFe><protNFe><infProt><nProt>131200000000001</nProt><dhRecbto>2023-05-16T10:37:19-03:00</dhRecbto></infProt></protNFe></nfeProc>`);
await writeFile(join(out, 'quadrinho.cbz'), zipSync({'01.png': new Uint8Array(png), '02.png': new Uint8Array(png)}));
await writeFile(join(out, 'livro.epub'), zipSync({
  mimetype: [strToU8('application/epub+zip'), {level: 0}],
  'META-INF/container.xml': strToU8('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="c.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
  'c.opf': strToU8('<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="i"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="i">teste</dc:identifier><dc:title>Livro de teste</dc:title><dc:language>pt-BR</dc:language></metadata><manifest><item id="a" href="a.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="a"/></spine></package>'),
  'a.xhtml': strToU8(`<html xmlns="http://www.w3.org/1999/xhtml"><head><title>A</title></head><body><h1>Capítulo 1</h1>${`<p>${lorem}</p>`.repeat(20)}</body></html>`),
}));
console.log('Documentos de teste em ' + out);
