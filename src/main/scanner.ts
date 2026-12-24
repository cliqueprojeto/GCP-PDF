import {isMobile} from '../shared/platform';
import {execFile} from 'node:child_process';
import {mkdtemp,readdir,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {PDFDocument,degrees} from 'pdf-lib';
import {createCanvas,loadImage} from '@napi-rs/canvas';
import {
 PAPER_SIZES,
 isDuplexSource,
 isFeederSource,
 scanOptions,
 type ScanOptions,
 type ScannerDevice,
 type ScannerCapabilities,
 type ScanPage,
 type ScanSelection,
} from '../shared/scanner';
import {inferScannerTransport} from '../shared/device-drivers';

type Runner=(file:string,args:string[],signal?:AbortSignal)=>Promise<string>;
const run:Runner=(file,args,signal)=>new Promise((resolve,reject)=>execFile(file,args,{encoding:'utf8',windowsHide:true,timeout:180_000,maxBuffer:2*1024*1024,signal},(error,stdout,stderr)=>error?reject(new Error(stderr.trim()||error.message,{cause:error})):resolve(stdout.trim())));
const isExpectedBatchEnd=(errorText:string)=>/document feeder out of documents|out of paper|no documents|feeder is empty|paper\s*empty|0x80210003/i.test(errorText);

/** SANE's documented --formatted-device-list escapes are used instead of display-line parsing. */
export function saneDevices(text:string):ScannerDevice[]{
 return text.split(/\r?\n/).filter(Boolean).map(line=>{
  const [id,...nameParts]=line.split('\t');
  if(!id||!nameParts.length)throw new Error('Lista SANE inválida.');
  const name=nameParts.join(' ').trim();
  return {id,name,transport:inferScannerTransport(id,name)};
 });
}
function saneChoices(help:string, option:'source'|'mode'|'depth'){
 const line=help.split(/\r?\n/).find(value=>value.trimStart().startsWith(`--${option} `));
 const values=line?.trim().slice(option.length+3).replace(/\s+\[[^\]]*\].*$/,'').trim();
 return values?values.split('|').map(value=>value.trim()).filter(Boolean):[];
}
export function saneSources(help:string):string[]{return saneChoices(help,'source');}
type SaneModes=Partial<Record<ScanOptions['color'],{name:string;depth?:number}>>;
export function saneModes(help:string):SaneModes{
 const names=saneChoices(help,'mode');
 const color=names.find(name=>/^(color|colour|rgb)(?:\s|$)/i.test(name));
 const gray=names.find(name=>/^(gray|grey|grayscale|greyscale)(?:\s|$)/i.test(name));
 const bw=names.find(name=>/^(line[ -]?art|binary|monochrome|black\s*(?:&|and|\/)\s*white|b\/w)(?:\s|$)/i.test(name));
 return {
  ...(color?{color:{name:color}}:{}),
  ...(gray?{gray:{name:gray}}:{}),
  ...(bw?{bw:{name:bw}}:gray&&saneChoices(help,'depth').includes('1')?{bw:{name:gray,depth:1}}:{}),
 };
}
export function saneArguments(o:ScanOptions,folder:string,modes?:SaneModes,maxPages=100):string[]{
 const [w,h]=PAPER_SIZES[o.paper];
 const mode=modes?modes[o.color]:{name:({color:'Color',gray:'Gray',bw:'Lineart'})[o.color]};
 if(!mode)throw new Error('O modo de cor selecionado não é oferecido pelo scanner.');
 const useBatch=o.batch===true&&isFeederSource(o.source);
 const batchCount=useBatch?Math.max(1,Math.min(100,maxPages)):(isDuplexSource(o.source)?2:1);
 return ['--device-name',o.device,'--format=png',`--batch=${join(folder,'page-%04d.png')}`,
  `--batch-count=${batchCount}`,
  ...(o.source?['--source',o.source]:[]),'--mode',mode.name,
  ...(mode.depth?['--depth',String(mode.depth)]:[]),'--resolution',String(o.dpi),'-x',String(w),'-y',String(h)];
}
/** PNG signature and IHDR dimensions are checked before the raster decoder allocates pixels. */
export function scanImageSize(bytes:Buffer){
 if(bytes.length<33||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||bytes.readUInt32BE(8)!==13||bytes.toString('ascii',12,16)!=='IHDR')throw new Error('O driver retornou uma imagem PNG inválida.');
 const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
 if(!width||!height||width*height>50_000_000)throw new Error('Página excede 50 megapixels ou tem dimensões inválidas. Diminua a resolução.');return {width,height};
}

/** Hardware adapters only write into a private acquisition folder. Renderer receives opaque page ids. */
export class Scanner {
 private pages=new Map<number,Map<string,{bytes:Uint8Array;page:ScanPage}>>();
 private active?:{owner:number;abort:AbortController;done:Promise<unknown>};
 private temporary=new Map<string,number>();
 constructor(private assets:string,private platform=process.platform,private execute:Runner=run){}
 private helper(action:string,args:string[],signal?:AbortSignal){
  if(this.platform==='win32')return this.execute('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',join(this.assets,'scanner','wia.ps1'),action,...args],signal);
  // Phones and tablets: the app's camera and gallery answer the same helper contract (see src/mobile/shims/child-process.ts).
  if(this.platform==='darwin'||isMobile(this.platform))return this.execute(join(this.assets,'scanner','gcp-scanner'),[action,...args],signal);
  throw new Error('Serviço de scanner indisponível.');
 }
 async devices(signal?:AbortSignal):Promise<ScannerDevice[]>{
  try{
   if(this.platform==='linux')return saneDevices(await this.execute('scanimage',['--formatted-device-list','%d\t%v %m\n'],signal));
   const raw=JSON.parse(await this.helper('list',[],signal));
   if(!Array.isArray(raw)||raw.some(v=>!v||typeof v.id!=='string'||typeof v.name!=='string'))throw new Error('Lista de scanners inválida.');
   return raw.map((v:ScannerDevice)=>({
    id:v.id,
    name:v.name,
    transport:v.transport??inferScannerTransport(v.id,v.name,v.address),
    ...(v.manufacturer?{manufacturer:v.manufacturer}:{}),
    ...(v.address?{address:v.address}:{}),
   }));
  }catch(error){
   throw new Error(this.platform==='linux'
    ?'Não foi possível consultar o SANE. Use o Diagnóstico para instalar sane, sane-airscan e ipp-usb automaticamente. '+String(error)
    :'Não foi possível consultar os scanners. Confira a conexão USB/Wi-Fi ou abra o Diagnóstico de drivers. '+String(error));
  }
 }
 private async saneHelp(id:string,signal?:AbortSignal,source?:string){
  return this.execute('scanimage',['--device-name',id,...(source?['--source',source]:[]),'--help'],signal);
 }
 async capabilities(id:string,signal?:AbortSignal,source?:string):Promise<ScannerCapabilities>{
  if(!(await this.devices(signal)).some(d=>d.id===id))throw new Error('O scanner selecionado não está mais disponível.');
  if(this.platform==='linux'){
   const help=await this.saneHelp(id,signal),sources=saneSources(help);
   if(source&&!sources.includes(source))throw new Error('Esta origem não é oferecida pelo scanner. Atualize a lista.');
   const colors=Object.keys(saneModes(source?await this.saneHelp(id,signal,source):help)) as ScanOptions['color'][];
   const supportsDuplex=sources.some(isDuplexSource);
   const supportsBatch=sources.some(isFeederSource);
   return {
    sources,
    nativeUi:false,
    colors:colors.length?colors:undefined,
    supportsDuplex,
    supportsBatch,
    description:supportsBatch
     ?'SANE • compatível com digitalização contínua (lote) no alimentador e frente e verso quando oferecido pelo driver.'
     :'SANE • uma aquisição por vez. Selecione uma origem duplex oferecida pelo driver para frente e verso.',
   };
  }
  const raw=JSON.parse(await this.helper('capabilities',[id],signal));
  if(!raw||!Array.isArray(raw.sources)||raw.sources.some((s:unknown)=>typeof s!=='string')||typeof raw.nativeUi!=='boolean')throw new Error('Capacidades do scanner inválidas.');
  return {
   ...raw,
   supportsDuplex:typeof raw.supportsDuplex==='boolean'?raw.supportsDuplex:raw.sources.some(isDuplexSource),
   supportsBatch:typeof raw.supportsBatch==='boolean'?raw.supportsBatch:raw.sources.some(isFeederSource),
  };
 }
 acquire(owner:number,raw:unknown,ocr:(bytes:Uint8Array,signal:AbortSignal)=>Promise<Uint8Array>):Promise<ScanPage[]>{
  if(this.active)throw new Error('Há uma digitalização em andamento. Aguarde ou cancele.');
  const abort=new AbortController();
  const done=this.capture(owner,scanOptions(raw),abort.signal,ocr).finally(()=>{this.active=undefined;});
  this.active={owner,abort,done};return done;
 }
 private async capture(owner:number,o:ScanOptions,signal:AbortSignal,ocr:(bytes:Uint8Array,signal:AbortSignal)=>Promise<Uint8Array>){
  const caps=await this.capabilities(o.device,signal);signal.throwIfAborted();
  if((caps.sources.length&&!caps.sources.includes(o.source))||(o.nativeUi&&!caps.nativeUi))throw new Error('Esta origem ou interface não é oferecida pelo scanner. Atualize a lista.');
  const pages=this.pages.get(owner)??new Map();this.pages.set(owner,pages);
  if(pages.size>=100)throw new Error('Conclua este PDF antes de digitalizar mais páginas (limite de 100 páginas por sessão).');
  const folder=await mkdtemp(join(tmpdir(),'gcp-scan-'));this.temporary.set(folder,owner);
  const remaining=Math.max(1,100-pages.size);
  let failure='';
  try{
   try{
    if(this.platform==='linux'){
     // SANE can change the available modes when the acquisition source changes.
     const modes=saneModes(await this.saneHelp(o.device,signal,o.source));
     await this.execute('scanimage',saneArguments(o,folder,Object.keys(modes).length?modes:undefined,remaining),signal);
    }else await this.helper('scan',[o.device,folder,JSON.stringify(o)],signal);
   }catch(error){failure=signal.aborted?'Digitalização cancelada.':String(error);}
   const files=(await readdir(folder)).filter(f=>/^page-\d+\.png$/i.test(f)).sort();
   if(!files.length)throw new Error(failure||'O scanner não retornou páginas. Verifique o papel e tente novamente.');
   // In continuous ADF batch scanning, reaching "feeder out of documents" after scanning pages is a normal completion.
   if(failure&&o.batch===true&&isFeederSource(o.source)&&isExpectedBatchEnd(failure))failure='';
   if(files.length+pages.size>100)failure='Limite de 100 páginas atingido; há imagens desta aquisição que não foram incluídas. Finalize e digitalize as páginas restantes em outro PDF.';
   const added:ScanPage[]=[];
   for(const file of files){
    if(pages.size>=100)break;
    const path=join(folder,file),size=(await stat(path)).size;
    if(size>80*1024*1024)throw new Error('Página digitalizada excede 80 MB. Diminua a resolução.');
    const imageBytes=await readFile(path);scanImageSize(imageBytes);const image=await loadImage(imageBytes);
    const pdf=await PDFDocument.create();
    let picture;
    if(o.color!=='bw'){
     const fullCanvas=createCanvas(image.width,image.height);
     fullCanvas.getContext('2d').drawImage(image,0,0);
     const jpegBytes=fullCanvas.toBuffer('image/jpeg',88);
     picture=jpegBytes.byteLength<imageBytes.byteLength?await pdf.embedJpg(jpegBytes):await pdf.embedPng(imageBytes);
    }else{
     picture=await pdf.embedPng(imageBytes);
    }
    const [w,h]=PAPER_SIZES[o.paper].map(mm=>mm*72/25.4) as [number,number];
    const page=pdf.addPage([w,h]),scale=Math.min(w/picture.width,h/picture.height);
    page.drawImage(picture,{x:(w-picture.width*scale)/2,y:(h-picture.height*scale)/2,width:picture.width*scale,height:picture.height*scale});
    let bytes:Uint8Array=await pdf.save(),recognized=false,warning=failure||undefined;
    if(o.ocr&&!signal.aborted){try{bytes=await ocr(bytes,signal);recognized=true;}catch(error){warning=`OCR não concluído; imagem preservada. ${String(error)}`;}}
    const retained=[...pages.values()].reduce((n,p)=>n+p.bytes.byteLength,0);
    if(retained+bytes.byteLength>256*1024*1024)throw new Error('Sessão excede 256 MB. Finalize o PDF antes de continuar.');
    const canvas=createCanvas(Math.max(1,Math.round(image.width* Math.min(1,480/image.width))),Math.max(1,Math.round(image.height*Math.min(1,480/image.width))));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    const preview=`data:image/jpeg;base64,${canvas.toBuffer('image/jpeg',75).toString('base64')}`;
    const item:ScanPage={id:randomUUID(),preview,ocr:recognized,warning};pages.set(item.id,{bytes,page:item});added.push(item);
   }
   return added;
  }finally{await this.cleanup(owner);}
 }
 list(owner:number){return [...(this.pages.get(owner)?.values()??[])].map(v=>v.page);}
 remove(owner:number,id:string){if(this.active?.owner===owner)throw new Error('Aguarde a digitalização.');if(!this.pages.get(owner)?.delete(id))throw new Error('Página digitalizada não encontrada.');}
 async pdf(owner:number,selection:ScanSelection[]){
  if(this.active?.owner===owner)throw new Error('Aguarde a digitalização antes de finalizar.');
  const pages=this.pages.get(owner);
  if(!Array.isArray(selection)||!selection.length||selection.length>100||new Set(selection.map(p=>p?.id)).size!==selection.length)throw new Error('Seleção de digitalizações inválida.');
  const pdf=await PDFDocument.create();pdf.setCreator('GCP-PDF');
  for(const s of selection){const item=pages?.get(s?.id);if(!item||![0,90,180,270].includes(s.rotation))throw new Error('Página digitalizada inválida.');const input=await PDFDocument.load(item.bytes);const [p]=await pdf.copyPages(input,[0]);p!.setRotation(degrees(s.rotation));pdf.addPage(p!);}
  return pdf.save();
 }
 release(owner:number){this.pages.delete(owner);}
 async clear(owner:number){if(this.active?.owner===owner){this.active.abort.abort();await this.active.done.catch(()=>{});}this.pages.delete(owner);await this.cleanup(owner);}
 async dispose(){if(this.active){this.active.abort.abort();await this.active.done.catch(()=>{});}for(const owner of new Set([...this.temporary.values(),...this.pages.keys()]))await this.clear(owner);}
 cancel(owner:number){if(this.active?.owner===owner)this.active.abort.abort();}
 private async cleanup(owner:number){for(const [folder,folderOwner] of this.temporary){if(folderOwner!==owner)continue;await rm(folder,{recursive:true,force:true});this.temporary.delete(folder);}}
}
