import test from 'node:test';
import assert from 'node:assert/strict';
import {pageBox,pageRules} from '../src/mobile/apple-print';
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.05,`${a} ≠ ${b}`);

test('papel e margens das páginas viram medidas em pontos para o iPhone e o iPad',()=>{
 const rules=pageRules('<style>@page{size:A4 landscape;margin:10mm 1in}@page s1{size:612pt 792pt;margin:72pt 36pt 18pt 9pt}@page s1:first{margin-top:0}</style>');
 assert.equal(rules.length,3);
 const base=pageBox(rules);
 near(base.width,841.89);near(base.height,595.28);near(base.top,28.35);near(base.right,72);near(base.left,72);
 assert.deepEqual(pageBox(rules,'s1'),{width:612,height:792,top:72,right:36,bottom:18,left:9});
});
test('sem regra de página, o papel é A4 sem margens',()=>{const box=pageBox([]);near(box.width,595.28);near(box.height,841.89);assert.equal(box.top,0);});
