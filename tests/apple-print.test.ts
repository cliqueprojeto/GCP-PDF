import test from 'node:test';
import assert from 'node:assert/strict';
import {clearPaper,pageBox,pageRules} from '../src/mobile/apple-print';
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.05,`${a} ≠ ${b}`);

test('papel e margens das páginas viram medidas em pontos para o iPhone e o iPad',()=>{
 const rules=pageRules('<style>@page{size:A4 landscape;margin:10mm 1in}@page s1{size:612pt 792pt;margin:72pt 36pt 18pt 9pt}@page s1:first{margin-top:0}</style>');
 assert.equal(rules.length,3);
 const base=pageBox(rules);
 near(base.width,841.89);near(base.height,595.28);near(base.top,28.35);near(base.right,72);near(base.left,72);
 assert.deepEqual(pageBox(rules,'s1'),{width:612,height:792,top:72,right:36,bottom:18,left:9});
});
test('sem regra de página, o papel é A4 sem margens',()=>{const box=pageBox([]);near(box.width,595.28);near(box.height,841.89);assert.equal(box.top,0);});

test('o branco que o WebKit pinta no papel sai, e o conteúdo fica',()=>{
 const start='q Q q 0 0.3413098 595.3 841.2174 re W n /Cs1 cs 1 1 1 sc ',rest=' Q q /Cs1 cs 0 0 0 sc q 1 0 0 1 9 9 cm BT (a) Tj ET Q';
 assert.equal(clearPaper(start+'0 0.3413098 595.3 841.2174\nre f 0 0.3413098 595.3 841.2174 re f'+rest,595,842).replace(/\s+/g,' '),(start+rest).replace(/\s+/g,' '));
 // Uma caixa branca pequena é conteúdo do documento.
 const box=start+'10 10 80 20 re f'+rest;assert.equal(clearPaper(box,595,842),box);
 const coloured='q /Cs1 cs 0.4 0.2 1 sc 0 0 595 842 re f'+rest;assert.equal(clearPaper(coloured,595,842),coloured);
});
test('leitura de fluxo com for await funciona onde o sistema não tem',async()=>{
 const own=Object.getOwnPropertyDescriptor(ReadableStream.prototype,Symbol.asyncIterator)!;
 delete (ReadableStream.prototype as unknown as Record<symbol,unknown>)[Symbol.asyncIterator];
 try{
  // @ts-expect-error arquivo de script, sem tipos
  await import('../src/mobile/polyfills.js');
  let cancelled=false;const make=()=>new ReadableStream<number>({start(c){[1,2,3].forEach(n=>c.enqueue(n));c.close();},cancel(){cancelled=true;}});
  const seen:number[]=[];for await(const n of make() as unknown as AsyncIterable<number>)seen.push(n);assert.deepEqual(seen,[1,2,3]);
  const endless=new ReadableStream<number>({pull(c){c.enqueue(1);},cancel(){cancelled=true;}});
  for await(const _ of endless as unknown as AsyncIterable<number>)break;
  assert.ok(cancelled);assert.equal(endless.locked,false);
 }finally{Object.defineProperty(ReadableStream.prototype,Symbol.asyncIterator,own);}
});
