import {scrypt} from '@noble/hashes/scrypt';
import type {PortablePreferences} from './settings';
import type {Signature} from '../shared/types';

/** Backup of what makes GCP-PDF "yours": signatures, appearance, languages, colours, dictionary, stamps,
 * comment author and the other interface choices. One JSON file, optionally sealed with a password
 * (scrypt + AES-256-GCM). The same format travels through Google Drive for sync between computers. */
export const BACKUP_FORMAT=1;
export interface BackupData {app:'GCP-PDF';format:number;version:string;createdAt:string;device?:string;preferences:PortablePreferences;/** Interface choices kept by the window (localStorage "gcp.*"). */local:Record<string,string>}
interface Sealed {app:'GCP-PDF';format:number;encrypted:true;salt:string;iv:string;tag:string;data:string}

/** Interface keys that describe files of this computer, never carried to another one. */
const LOCAL_ONLY=new Set(['gcp.recent-files','gcp.last-page']);
export function portableLocal(local:Record<string,unknown>):Record<string,string>{
 const out:Record<string,string>={};
 for(const [key,value] of Object.entries(local??{}))if(key.startsWith('gcp.')&&!LOCAL_ONLY.has(key)&&typeof value==='string'&&value.length<8*1024*1024)out[key]=value;
 return out;
}
export function createBackup(preferences:PortablePreferences,local:Record<string,unknown>,version:string,device?:string):BackupData{
 return {app:'GCP-PDF',format:BACKUP_FORMAT,version,createdAt:new Date().toISOString(),device,preferences,local:portableLocal(local)};
}
// scrypt (N 2^15, r 8, p 1) and AES-256-GCM through Web Crypto: the same file opens on the computer and on Android.
const subtle=()=>globalThis.crypto.subtle;
const b64=(bytes:Uint8Array)=>Buffer.from(bytes).toString('base64'),unb64=(text:string)=>new Uint8Array(Buffer.from(text,'base64'));
async function key(password:string,salt:Uint8Array,usage:'encrypt'|'decrypt'){
 const raw=scrypt(new TextEncoder().encode(password.normalize('NFC')),salt,{N:1<<15,r:8,p:1,dkLen:32});
 return subtle().importKey('raw',new Uint8Array(raw),{name:'AES-GCM'},false,[usage]);
}
export async function encodeBackup(data:BackupData,password?:string):Promise<string>{
 if(!password)return JSON.stringify(data,null,1);
 const salt=globalThis.crypto.getRandomValues(new Uint8Array(16)),iv=globalThis.crypto.getRandomValues(new Uint8Array(12));
 const sealed=new Uint8Array(await subtle().encrypt({name:'AES-GCM',iv,tagLength:128},await key(password,salt,'encrypt'),new TextEncoder().encode(JSON.stringify(data))));
 // Web Crypto appends the 16-byte tag; the file keeps it apart, as in the first version of the format.
 return JSON.stringify({app:'GCP-PDF',format:BACKUP_FORMAT,encrypted:true,salt:b64(salt),iv:b64(iv),tag:b64(sealed.slice(-16)),data:b64(sealed.slice(0,-16))} satisfies Sealed);
}
export function isEncrypted(text:string){try{return JSON.parse(text)?.encrypted===true;}catch{return false;}}
export async function decodeBackup(text:string,password?:string):Promise<BackupData>{
 let parsed:unknown;
 try{parsed=JSON.parse(text.replace(/^﻿/,''));}catch{throw new Error('Este arquivo não é um backup do GCP-PDF.');}
 let data=parsed as Partial<BackupData&Sealed>;
 if(data?.app!=='GCP-PDF')throw new Error('Este arquivo não é um backup do GCP-PDF.');
 if(data.encrypted){
  if(!password)throw new Error('Este backup é protegido por senha. Informe a senha para restaurar.');
  try{const body=unb64(data.data!),tag=unb64(data.tag!),joined=new Uint8Array(body.length+tag.length);joined.set(body);joined.set(tag,body.length);
   data=JSON.parse(new TextDecoder().decode(await subtle().decrypt({name:'AES-GCM',iv:unb64(data.iv!),tagLength:128},await key(password,unb64(data.salt!),'decrypt'),joined)));}
  catch{throw new Error('Senha incorreta ou backup danificado.');}
 }
 if(typeof data.format!=='number'||data.format>BACKUP_FORMAT)throw new Error('Este backup foi feito por uma versão mais nova do GCP-PDF. Atualize o programa para restaurá-lo.');
 if(!data.preferences||!Array.isArray(data.preferences.signatures))throw new Error('O backup está incompleto ou danificado.');
 return {app:'GCP-PDF',format:data.format,version:String(data.version??''),createdAt:String(data.createdAt??''),device:data.device,preferences:{...data.preferences,deletedSignatures:data.preferences.deletedSignatures??{}},local:portableLocal(data.local??{})};
}

const time=(iso:string|undefined)=>{const t=Date.parse(iso??'');return Number.isFinite(t)?t:0;};
/** Signatures from both sides: one copy of each, the newest version of a signature edited on both, and
 * deletions respected unless the signature was saved again after being deleted. */
export function mergeSignatures(a:Signature[],b:Signature[],deleted:Record<string,string>):Signature[]{
 const byId=new Map<string,Signature>();
 for(const s of [...a,...b]){const old=byId.get(s.id);if(!old||time(s.createdAt)>time(old.createdAt))byId.set(s.id,s);}
 return [...byId.values()].filter(s=>!deleted[s.id]||time(s.createdAt)>time(deleted[s.id])).sort((x,y)=>time(x.createdAt)-time(y.createdAt));
}
/** Custom stamps (a JSON list in "gcp.stamps") are combined like signatures, by name. */
function mergeList(a:string|undefined,b:string|undefined):string|undefined{
 const parse=(t?:string)=>{try{const v=JSON.parse(t??'[]');return Array.isArray(v)?v:[];}catch{return [];}};
 if(a===undefined&&b===undefined)return undefined;
 const seen=new Map<string,unknown>();
 for(const item of [...parse(a),...parse(b)]){const k=JSON.stringify((item as {id?:unknown;name?:unknown})?.id??(item as {name?:unknown})?.name??item);if(!seen.has(k))seen.set(k,item);}
 return JSON.stringify([...seen.values()]);
}
/** Two computers' data become one: lists are combined, and for everything else the side changed last wins. */
export function mergeBackups(local:BackupData,remote:BackupData):BackupData{
 const newer=time(remote.preferences.modifiedAt)>time(local.preferences.modifiedAt)?remote:local,older=newer===local?remote:local;
 const deleted={...older.preferences.deletedSignatures};
 for(const [id,at] of Object.entries(newer.preferences.deletedSignatures??{}))if(time(at)>time(deleted[id]))deleted[id]=at;
 const merged:Record<string,string>={...older.local,...newer.local};
 const stamps=mergeList(newer.local['gcp.stamps'],older.local['gcp.stamps']);if(stamps!==undefined)merged['gcp.stamps']=stamps;
 return {...newer,createdAt:new Date().toISOString(),preferences:{...older.preferences,...newer.preferences,signatures:mergeSignatures(local.preferences.signatures,remote.preferences.signatures,deleted),deletedSignatures:deleted,modifiedAt:newer.preferences.modifiedAt},local:merged};
}
