import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile,access} from 'node:fs/promises';
import {join} from 'node:path';
import {PDFDocument} from 'pdf-lib';
import {createCanvas} from '@napi-rs/canvas';
import {Scanner,scanImageSize,saneDevices,saneSources,saneModes,saneArguments} from '../src/main/scanner';
import {createDocument} from '../src/main/blank-document';
import {PAPER_SIZES,scanOptions,blankOptions,type ScanOptions} from '../src/shared/scanner';
import {DocumentStore} from '../src/main/store';
const options:ScanOptions={device:'usb:001',source:'Flatbed',dpi:300,color:'color',paper:'A4',nativeUi:false,ocr:true};
function fixture(scan?:(args:string[],signal?:AbortSignal)=>Promise<string>){
 const canvas=createCanvas(100,150);canvas.getContext('2d').fillRect(10,10,20,20);const png=canvas.toBuffer('image/png');
 const folders:string[]=[];
 const scanner=new Scanner('', 'linux',async(_file,args,signal)=>{
  if(args.includes('--formatted-device-list'))return 'usb:001\tVendor scanner\n';
  if(args.includes('--help'))return '  --source Flatbed|ADF Duplex [Flatbed]\n';
  const folder=args.find(a=>a.startsWith('--batch='))!.slice(8).replace(/[/\\]page-%04d.png$/,'');folders.push(folder);
  if(scan)return scan(args,signal);
  await writeFile(join(folder,'page-0001.png'),png);if(args.includes('--batch-count=2'))await writeFile(join(folder,'page-0002.png'),png);return '';
 });return {scanner,folders,png};
}
test('blank PDF preserves requested size, orientation and count; rejects invalid boundaries',async()=>{
 const pdf=await PDFDocument.load(await createDocument({paper:'Carta',landscape:true,pages:3}));assert.equal(pdf.getPageCount(),3);assert.ok(Math.abs(pdf.getPage(0).getWidth()-792)<0.01);assert.ok(Math.abs(pdf.getPage(0).getHeight()-612)<0.01);
 for(const pages of [0,501,1.5,NaN])assert.throws(()=>blankOptions({paper:'A4',landscape:false,pages}));assert.throws(()=>scanOptions({...options,dpi:2400}));
 assert.equal((await PDFDocument.load(await createDocument())).getPageCount(),1);
});
test('SANE inventory and source parsing preserve USB/Wi-Fi device identity and source names',()=>{
 assert.deepEqual(saneDevices('escl:https://host:443/eSCL/\tHP Scan\n'),[{id:'escl:https://host:443/eSCL/',name:'HP Scan',transport:'network'}]);
 assert.deepEqual(saneDevices('brother4:bus2;dev1\tBrother ADS-1000W USB\n'),[{id:'brother4:bus2;dev1',name:'Brother ADS-1000W USB',transport:'usb'}]);
 assert.deepEqual(saneSources('  --source Flatbed|Automatic Document Feeder(left aligned,Duplex) [Flatbed]\n'),['Flatbed','Automatic Document Feeder(left aligned,Duplex)']);
 assert.ok(saneArguments(options,'/tmp/test').includes('usb:001'));assert.ok(saneArguments(options,'/tmp/test').includes('--batch-count=1'));
});
test('real acquisition processing retains OCR failures, preview, ownership, ordering and insert undo',async()=>{
 const {scanner,folders}=fixture();
 try{
  const pages=await scanner.acquire(1,{...options,source:'ADF Duplex'},async()=>{throw new Error('OCR indisponível');});assert.equal(pages.length,2);assert.match(pages[0]!.warning!,/imagem preservada/);assert.match(pages[0]!.preview,/^data:image\/jpeg;base64,/);
  await assert.rejects(scanner.pdf(2,[{id:pages[0]!.id,rotation:0}]),/inválida/);
  const bytes=await scanner.pdf(1,[{id:pages[1]!.id,rotation:90},{id:pages[0]!.id,rotation:0}]);const pdf=await PDFDocument.load(bytes);assert.equal(pdf.getPage(0).getRotation().angle,90);
  const store=new DocumentStore(),id=await store.blank();await store.insertFile(id,bytes,1,0);assert.equal(store.info(id).pageCount,3);await store.undo(id);assert.equal(store.info(id).pageCount,1);
  scanner.remove(1,pages[0]!.id);assert.equal(scanner.list(1).length,1);
  await assert.rejects(scanner.pdf(1,[{id:pages[0]!.id,rotation:0}]),/inválida/);
  for(const folder of folders)await assert.rejects(access(folder));
 }finally{await scanner.clear(1);}
});
test('global scan exclusivity, cancellation, cross-window cleanup and finalization wait',async()=>{
 let entered!:()=>void,release!:()=>void;const started=new Promise<void>(r=>entered=r),gate=new Promise<void>(r=>release=r);
 const {scanner,folders,png}=fixture(async(args,signal)=>{entered();await gate;const folder=args.find(a=>a.startsWith('--batch='))!.slice(8).replace(/[/\\]page-%04d.png$/,'');await access(folder);await writeFile(join(folder,'page-0001.png'),png);if(signal?.aborted)throw new Error('canceled');return '';});
 const job=scanner.acquire(1,options,async bytes=>bytes);await started;
 assert.throws(()=>scanner.acquire(2,options,async bytes=>bytes),/andamento/);await scanner.clear(2);await access(folders[0]!);
 const clearing=scanner.clear(1);release();await job;await clearing;assert.deepEqual(scanner.list(1),[]);await assert.rejects(access(folders[0]!));
});
test('driver errors after a completed page keep the page with a partial-acquisition warning',async()=>{
 let png:Buffer;const f=fixture(async args=>{const folder=args.find(a=>a.startsWith('--batch='))!.slice(8).replace(/[/\\]page-%04d.png$/,'');await writeFile(join(folder,'page-0001.png'),png);throw new Error('paper jam');});png=f.png;
 try{const pages=await f.scanner.acquire(1,{...options,ocr:false},async bytes=>bytes);assert.equal(pages.length,1);assert.match(pages[0]!.warning!,/paper jam/);}finally{await f.scanner.clear(1);}
});

test('PNG dimensions reject malformed and expanding input before raster allocation',()=>{
 const b=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.writeUInt32BE(13,8);b.write('IHDR',12);b.writeUInt32BE(100,16);b.writeUInt32BE(200,20);assert.deepEqual(scanImageSize(b),{width:100,height:200});b.writeUInt32BE(1000000,16);assert.throws(()=>scanImageSize(b),/50 megapixels/);assert.throws(()=>scanImageSize(Buffer.from('not PNG')),/inválida/);
});


test('SANE maps colour aliases and selects a one-bit grayscale depth when required',()=>{
 const help='  --mode Colour|Grey [Grey]\n  --depth 1|8|16 [8]\n  --source Flatbed|ADF Duplex [Flatbed]';
 const modes=saneModes(help);
 assert.deepEqual(modes,{color:{name:'Colour'},gray:{name:'Grey'},bw:{name:'Grey',depth:1}});
 const args=saneArguments({...options,color:'bw',source:'ADF Duplex',paper:'A3',dpi:150},'/tmp/test',modes);
 assert.deepEqual(args.slice(-12),['--source','ADF Duplex','--mode','Grey','--depth','1','--resolution','150','-x','297','-y','420']);
 assert.ok(args.includes('--batch-count=2'));
 assert.throws(()=>saneArguments({...options,color:'bw'},'/tmp/test',saneModes('  --mode Color|Gray [Gray]')),/não é oferecido/);
 assert.deepEqual(saneModes('  --mode Black & White|Gray [Gray]').bw,{name:'Black & White'});
});

for(const platform of ['win32','darwin','android'] as const){
 test(`acquisition contract on ${platform}: scan settings, multipage import, preview and PDF size`,async()=>{
  const nativeUi=platform==='win32';
  const png=createCanvas(20,30).toBuffer('image/png');
  const source=platform==='android'?'Câmera':'Alimentador duplex';
  const formats=['A4','A3','A5','Carta','Ofício'] as const;
  let expected:ScanOptions;
  const scanner=new Scanner('/assets',platform,async(file,args)=>{
   const command=args.find(arg=>['list','capabilities','scan'].includes(arg));
   assert.ok(file.endsWith(platform==='win32'?'powershell.exe':'gcp-scanner'));
   if(command==='list')return JSON.stringify([{id:'device',name:'Scanner virtual'}]);
   if(command==='capabilities')return JSON.stringify({sources:[source],nativeUi,description:'Driver'});
   const [device,folder,settings]=args.slice(-3);
   assert.equal(device,expected.device);
   assert.deepEqual(JSON.parse(settings!),expected);
   await writeFile(join(folder!,'page-0002.png'),png);
   await writeFile(join(folder!,'page-0001.png'),png);
   return '';
  });
  for(const [index,dpi] of [75,150,200,300,600].entries()){
   expected={device:'device',source,dpi,color:(['color','gray','bw'] as const)[index%3]!,paper:formats[index]!,nativeUi:nativeUi&&index===0,ocr:index%2===0};
   try{
    const added=await scanner.acquire(1,expected,async bytes=>bytes);
    assert.equal(added.length,2);
    assert.equal(added[0]!.ocr,expected.ocr);
    assert.match(added[1]!.preview,/^data:image\/jpeg;base64,/);
    const pdf=await PDFDocument.load(await scanner.pdf(1,added.map(page=>({id:page.id,rotation:0}))));
    assert.equal(pdf.getPageCount(),2);
    const [width,height]=PAPER_SIZES[expected.paper];
    assert.ok(Math.abs(pdf.getPage(0).getWidth()-width*72/25.4)<0.01);
    assert.ok(Math.abs(pdf.getPage(0).getHeight()-height*72/25.4)<0.01);
   }finally{await scanner.clear(1);}
  }
 });
}

test('continuous ADF batch scanning captures multiple pages and treats feeder-empty as normal completion',async()=>{
 const png=createCanvas(40,60).toBuffer('image/png');
 const scanner=new Scanner('','linux',async(_file,args)=>{
  if(args.includes('--formatted-device-list'))return 'brother4:net1;dev0\tBrother ADS-1000W\n';
  if(args.includes('--help'))return '  --source Automatic Document Feeder(left aligned)|Automatic Document Feeder(left aligned,Duplex) [Automatic Document Feeder(left aligned)]\n  --mode Color|Gray|Black & White [Color]\n';
  assert.ok(args.includes('--batch-count=100'));
  const folder=args.find(a=>a.startsWith('--batch='))!.slice(8).replace(/[/\\]page-%04d.png$/,'');
  for(let i=1;i<=4;i++)await writeFile(join(folder,`page-000${i}.png`),png);
  throw new Error('scanimage: sane_start: Document feeder out of documents');
 });
 try{
  const pages=await scanner.acquire(1,{
   device:'brother4:net1;dev0',
   source:'Automatic Document Feeder(left aligned,Duplex)',
   dpi:300,color:'color',paper:'A4',nativeUi:false,ocr:false,batch:true,
  },async bytes=>bytes);
  assert.equal(pages.length,4);
  assert.equal(pages[0]!.warning,undefined);
 }finally{await scanner.clear(1);}
});

test('manual duplex interleaving orders front and back scans accurately',async()=>{
 const {interleaveDuplexPages}=await import('../src/shared/scanner');
 assert.deepEqual(interleaveDuplexPages(['F1','F2','F3','B3','B2','B1'],true),['F1','B1','F2','B2','F3','B3']);
 assert.deepEqual(interleaveDuplexPages(['F1','F2','B1','B2'],false),['F1','B1','F2','B2']);
});

test('Windows WIA and macOS ICA helpers implement safe PNG conversion, Wi-Fi discovery and batch support',async()=>{
 const {readFile}=await import('node:fs/promises');
 const wia=await readFile(join(process.cwd(),'assets','scanner','wia.ps1'),'utf8');
 assert.doesNotMatch(wia,/New-Object\s+-ComObject\s+WIA\.ImageProcess/i,'wia.ps1 must not instantiate WIA.ImageProcess Convert filter');
 assert.match(wia,/System\.Drawing/);
 assert.match(wia,/Save-WiaImageAsPng/);
 assert.match(wia,/0x80210003/);
 assert.match(wia,/3096/);
 const swift=await readFile(join(process.cwd(),'assets','scanner','Scanner.swift'),'utf8');
 assert.match(swift,/ICDeviceLocationTypeMask\.bonjour/);
 assert.match(swift,/ICDeviceLocationTypeMask\.shared/);
 assert.match(swift,/duplexScanningEnabled/);
});

