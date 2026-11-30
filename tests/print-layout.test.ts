import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_PRINT_LAYOUT as defaults, PRINT_GRIDS, PRINT_PAPERS, printSheet, printSheets} from '../src/shared/print-layout';
import {printMarkup} from '../src/main/print-sheet';

const pt = (mm:number) => mm * 72 / 25.4;
const page = {width:pt(210),height:pt(297)};
const near = (actual:number, expected:number) => assert.ok(Math.abs(actual-expected)<0.0001, `${actual} vs. ${expected}`);

test('A4 fit keeps mixed formats inside the default 10 mm margins',()=>{
 const sheet=printSheet();
 assert.deepEqual([sheet.widthMm,sheet.heightMm],[210,297]);
 for(const size of [page,{width:1200,height:400},{width:300,height:300}]){
  const cell=sheet.cell(0,size);
  near(cell.x,pt(10));near(cell.y,pt(10));
  near(cell.width,pt(190));near(cell.height,pt(277));
  near(cell.imageWidth/cell.imageHeight,size.width/size.height);
  assert.equal(cell.clipped,false);
 }
});

test('presets and landscape custom paper preserve sizes; invalid printable areas are rejected',()=>{
 for(const paper of Object.keys(PRINT_PAPERS) as (keyof typeof PRINT_PAPERS)[]){
  const sheet=printSheet({...defaults,paper});
  assert.deepEqual([sheet.widthMm,sheet.heightMm],PRINT_PAPERS[paper]);
 }
 const sheet=printSheet({...defaults,paper:'custom',customPaper:{width:320,height:210},landscape:true,marginMode:'custom',margins:{top:7,right:8,bottom:9,left:10}});
 assert.deepEqual([sheet.widthMm,sheet.heightMm],[320,210]);
 near(sheet.cell(0,page).width,pt(302));
 near(sheet.cell(0,page).height,pt(194));
 assert.throws(()=>printSheet({...defaults,marginMode:'custom',margins:{top:150,bottom:150,left:0,right:0}}),/espaço demais/);
 assert.throws(()=>printSheet({...defaults,scaleMode:'custom',scale:Infinity}),/inválida/);
 assert.throws(()=>printSheet({...defaults,paper:'custom',customPaper:{width:0,height:210}}),/dimensões/);
});

test('all N-up grids preserve selection order and rotate packing for landscape',()=>{
 for(const perSheet of Object.keys(PRINT_GRIDS).map(Number) as (keyof typeof PRINT_GRIDS)[]){
  const pages=Array.from({length:perSheet+1},(_,i)=>i);
  assert.deepEqual(printSheets(pages,perSheet),[pages.slice(0,-1),[perSheet]]);
  for(const landscape of [false,true]){
   const sheet=printSheet({...defaults,landscape,perSheet});
   const cells=pages.slice(0,-1).map(i=>sheet.cell(i,page));
   assert.equal(new Set(cells.map(({x,y})=>`${x},${y}`)).size,perSheet);
   for(const c of cells){
    assert.ok(c.x+c.width<=sheet.width-pt(10)+0.0001);
    assert.ok(c.y+c.height<=sheet.height-pt(10)+0.0001);
   }
  }
 }
 const portrait=printSheet({...defaults,perSheet:2}),landscape=printSheet({...defaults,perSheet:2,landscape:true});
 assert.equal(portrait.cell(0,page).x,portrait.cell(1,page).x);
 assert.equal(landscape.cell(0,page).y,landscape.cell(1,page).y);
});

test('actual/custom scale clips intentionally and print HTML groups one section per sheet',()=>{
 const small={width:50,height:110};
 assert.equal(printSheet({...defaults,scaleMode:'shrink'}).cell(0,small).imageWidth,50);
 assert.ok(printSheet(defaults).cell(0,small).imageWidth>50);
 assert.equal(printSheet({...defaults,scaleMode:'actual'}).cell(0,page).clipped,true);
 const layout={...defaults,landscape:true,perSheet:2,scaleMode:'custom',scale:150} as const;
 const sheet=printSheet(layout);
 near(sheet.cell(0,page).imageWidth,page.width*1.5);
 const html=printMarkup(Array.from({length:3},()=>({...page,bytes:new Uint8Array()})),sheet,layout.perSheet,false);
 assert.equal(html.match(/<section>/g)?.length,2);
 assert.deepEqual([...html.matchAll(/src="(p\d+\.png)"/g)].map(m=>m[1]),['p0.png','p1.png','p2.png']);
 assert.match(html,/filter:grayscale/);
});
