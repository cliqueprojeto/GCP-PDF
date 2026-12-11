import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';

export const LOCAL_SECRET_PREFIX='local:';

export interface SystemVault {
 isAsyncEncryptionAvailable():Promise<boolean>;
 encryptStringAsync(text:string):Promise<Buffer|Uint8Array>;
 decryptStringAsync(data:Uint8Array):Promise<{result:string}>;
}

export interface SecretVaultOptions {
 platform:string;
 keyFile:string;
 systemVault?:SystemVault;
}

const subtle=()=>globalThis.crypto.subtle;

async function loadLocalKey(keyFile:string,create:boolean):Promise<CryptoKey>{
 let raw:Uint8Array<ArrayBuffer>;
 try{
  const bytes=await readFile(keyFile);
  if(bytes.byteLength!==32)throw new Error('Chave local inválida.');
  raw=new Uint8Array(bytes);
 }catch(error){
  if(!create||(error as NodeJS.ErrnoException).code!=='ENOENT')throw error;
  await mkdir(dirname(keyFile),{recursive:true});
  const generated=globalThis.crypto.getRandomValues(new Uint8Array(32));
  try{
   await writeFile(keyFile,generated,{flag:'wx',mode:0o600});
   raw=generated;
  }catch(writeError){
   if((writeError as NodeJS.ErrnoException).code!=='EEXIST')throw writeError;
   const existing=await readFile(keyFile);
   if(existing.byteLength!==32)throw new Error('Chave local inválida.');
   raw=new Uint8Array(existing);
  }
 }
 return subtle().importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']);
}

export async function localSeal(text:string,keyFile:string):Promise<string>{
 const key=await loadLocalKey(keyFile,true);
 const iv=globalThis.crypto.getRandomValues(new Uint8Array(12));
 const encrypted=new Uint8Array(await subtle().encrypt({name:'AES-GCM',iv,tagLength:128},key,new TextEncoder().encode(text)));
 return `${LOCAL_SECRET_PREFIX}${Buffer.from(iv).toString('base64')}:${Buffer.from(encrypted).toString('base64')}`;
}

export async function localUnseal(sealed:string,keyFile:string):Promise<string>{
 if(!sealed.startsWith(LOCAL_SECRET_PREFIX))throw new Error('Formato de segredo local inválido.');
 const rest=sealed.slice(LOCAL_SECRET_PREFIX.length),sep=rest.indexOf(':');
 if(sep<=0)throw new Error('Segredo local danificado.');
 const iv=new Uint8Array(Buffer.from(rest.slice(0,sep),'base64'));
 const data=new Uint8Array(Buffer.from(rest.slice(sep+1),'base64'));
 const key=await loadLocalKey(keyFile,false);
 const plain=await subtle().decrypt({name:'AES-GCM',iv,tagLength:128},key,data);
 return new TextDecoder().decode(plain);
}

/**
 * Seals a secret (AI API key or Google Drive refresh token).
 * On Linux, always uses an automatic local AES-256-GCM key file (0o600) in userData so
 * saving works on every distribution without requiring KWallet, GNOME Keyring or a vault password.
 * On other platforms, uses the OS vault when available and falls back to the local key file.
 */
export async function sealSecret(text:string,options:SecretVaultOptions):Promise<string>{
 if(options.platform!=='linux'&&options.systemVault){
  try{
   if(await options.systemVault.isAsyncEncryptionAvailable()){
    return Buffer.from(await options.systemVault.encryptStringAsync(text)).toString('base64');
   }
  }catch{
   // Fall back to automatic local encryption when the OS vault is unavailable or rejects.
  }
 }
 return localSeal(text,options.keyFile);
}

/** Unseals a secret previously stored by sealSecret (or a legacy OS-vault base64 entry). */
export async function unsealSecret(sealed:string,options:SecretVaultOptions):Promise<string>{
 if(sealed.startsWith(LOCAL_SECRET_PREFIX))return localUnseal(sealed,options.keyFile);
 if(!options.systemVault)throw new Error('O cofre de credenciais do sistema está indisponível.');
 return (await options.systemVault.decryptStringAsync(Buffer.from(sealed,'base64'))).result;
}
