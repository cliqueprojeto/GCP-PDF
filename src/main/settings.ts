import {isTheme, type Theme} from '../shared/themes';
import type {LanguagePreference} from '../shared/locale';
import {app,safeStorage} from 'electron';
import {readFile,mkdir,writeFile,rename,unlink,copyFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,dirname,isAbsolute} from 'node:path';
import {randomUUID} from 'node:crypto';
import type {Signature,AiConfig,UpdatePreferences,DictionaryPreferences} from '../shared/types';
import {usageToday,recordUsage,type AiUsage} from '../shared/ai-usage';
/** Works on a free Google AI Studio key; "Encontrar melhor modelo" upgrades it when the key has billing. */
export const DEFAULT_GEMINI_MODEL='gemini-3.5-flash-lite';
export async function atomicWrite(path:string,bytes:Uint8Array|string){const temp=path+'.gcp-'+randomUUID()+'.tmp';try{await writeFile(temp,bytes,{flag:'wx',mode:0o600});await rename(temp,path);}catch(error){await unlink(temp).catch(()=>{});throw error;}}
type Preferences={language?:LanguagePreference;ocrLanguage?:LanguagePreference;theme:Theme;themeChosen?:boolean;signatures:Signature[];ai:Omit<AiConfig,'hasKey'>;keys:Record<string,string>;quickActions?:boolean;updates?:UpdatePreferences;seenVersion?:string;/** Folder of the last file or folder chosen in an Open dialog. */lastFolder?:string;aiUsage?:AiUsage;savedColors?:string[];dictionary?:DictionaryPreferences;
 /** Last change to anything that backups carry (sync keeps the newest side). */modifiedAt?:string;
 /** Signatures deleted on this computer, so a sync does not bring them back. */deletedSignatures?:Record<string,string>;
 /** Google Drive sync: account, encrypted refresh token, app folder and the user's own OAuth client (optional). */drive?:DriveSettings};
export interface DriveSettings {email?:string;token?:string;folder?:string;lastSync?:string;auto?:boolean;client?:{id:string;secret?:string}}
/** The part of the preferences that backups and sync carry between computers. */
export interface PortablePreferences {language?:LanguagePreference;ocrLanguage?:LanguagePreference;theme?:Theme;signatures:Signature[];deletedSignatures:Record<string,string>;ai?:Omit<AiConfig,'hasKey'>;quickActions?:boolean;updates?:{frequency:UpdatePreferences['frequency']};savedColors?:string[];dictionary?:DictionaryPreferences;modifiedAt?:string}
export class Settings {
 private value:Preferences={theme:'light',themeChosen:false,signatures:[],ai:{provider:'gemini',model:DEFAULT_GEMINI_MODEL,baseUrl:'https://generativelanguage.googleapis.com/v1beta'},keys:{}};
 private queue:Promise<unknown>=Promise.resolve();
 private file='';
 async init(){this.file=join(app.getPath('userData'),'preferences.json');await mkdir(dirname(this.file),{recursive:true});try{const parsed=JSON.parse(await readFile(this.file,'utf8'));if(parsed&&Array.isArray(parsed.signatures)&&parsed.ai&&parsed.keys)this.value={...this.value,...parsed,theme:isTheme(parsed.theme)?parsed.theme:'light',themeChosen:parsed.themeChosen??!!parsed.theme};}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT'){await rename(this.file,this.file+'.invalid-'+Date.now()).catch(()=>{});}}}
 private persist(touch=true){if(touch)this.value.modifiedAt=new Date().toISOString();const snapshot=JSON.stringify(this.value,null,2);const job=this.queue.then(()=>atomicWrite(this.file,snapshot));this.queue=job.catch(()=>{});return job;}
 get language():LanguagePreference{return ['pt-BR','en','es','auto'].includes(this.value.language??'')?this.value.language!:'auto';}
 get ocrLanguage():LanguagePreference{return ['pt-BR','en','es','auto'].includes(this.value.ocrLanguage??'')?this.value.ocrLanguage!:'auto';}
 async setLanguage(language:LanguagePreference,ocr:LanguagePreference){if(!['auto','pt-BR','en','es'].includes(language)||!['auto','pt-BR','en','es'].includes(ocr))throw new Error('Idioma inválido.');this.value.language=language;this.value.ocrLanguage=ocr;await this.persist();}
 get theme(){return this.value.theme;}
 get themeChosen(){return this.value.themeChosen!==false;}
 aiUsage(){return usageToday(this.value.aiUsage);}
 async recordAiUsage(status:number){this.value.aiUsage=recordUsage(this.value.aiUsage,status);await this.persist(false);}
 get seenVersion(){return this.value.seenVersion;}
 async setSeenVersion(version:string){this.value.seenVersion=version;await this.persist(false);}
 get lastFolder(){return typeof this.value.lastFolder==='string'&&isAbsolute(this.value.lastFolder)?this.value.lastFolder:undefined;}
 async setLastFolder(folder:string){if(!isAbsolute(folder)||folder===this.value.lastFolder)return;this.value.lastFolder=folder;await this.persist(false);}
 // A token saved by versions up to 0.3.6 (private repository) is no longer used and is dropped on the next save.
 get updates():UpdatePreferences{const {frequency='startup',lastCheck}=(this.value.updates??{}) as UpdatePreferences;return lastCheck===undefined?{frequency}:{frequency,lastCheck};}
 async setUpdates(patch:Partial<UpdatePreferences>){this.value.updates={...this.updates,...patch};await this.persist();}
 /** Explorer quick actions are on unless the user removed them. */
 get quickActions(){return this.value.quickActions!==false;}
 async setQuickActions(enabled:boolean){this.value.quickActions=enabled;await this.persist();}
 async setTheme(theme:Theme){
  if(!isTheme(theme))throw new Error('Tema inválido.');
  // Preserve the previous preferences once, before the first appearance change in this release.
  await copyFile(this.file,this.file+'.before-0.8.0',constants.COPYFILE_EXCL).catch(error=>{if(!['ENOENT','EEXIST'].includes(error.code))throw error;});
  this.value.theme=theme;this.value.themeChosen=true;await this.persist();
 }
 /** Custom colours the user kept from the colour picker, newest first. */
 savedColors(){return [...(this.value.savedColors??[])];}
 async setSavedColors(colors:unknown){if(!Array.isArray(colors)||colors.length>60||colors.some(c=>typeof c!=='string'||!/^#[0-9a-f]{6}$/i.test(c)))throw new Error('Lista de cores inválida.');this.value.savedColors=[...new Set((colors as string[]).map(c=>c.toLowerCase()))];await this.persist();return this.savedColors();}
 dictionary():DictionaryPreferences{const d=this.value.dictionary;return {synonyms:d?.synonyms==='en'||d?.synonyms==='es'?d.synonyms:'pt',from:['pt','en','es','auto'].includes(d?.from??'')?d!.from:'auto',to:['pt','en','es'].includes(d?.to??'')?d!.to:'en'};}
 async setDictionary(input:DictionaryPreferences){const langs=['pt','en','es'];if(!input||!langs.includes(input.synonyms)||![...langs,'auto'].includes(input.from)||!langs.includes(input.to))throw new Error('Idiomas do dicionário inválidos.');this.value.dictionary={synonyms:input.synonyms,from:input.from,to:input.to};await this.persist();return this.dictionary();}
 signatures(){return structuredClone(this.value.signatures);}
 async saveSignature(input:{id?:string;name:string;dataUrl:string}){if(!input||typeof input.name!=='string'||!input.name.trim())throw new Error('Dê um nome à assinatura.');if(typeof input.dataUrl!=='string'||!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=\r\n]+$/.test(input.dataUrl)||input.dataUrl.length>28*1024*1024)throw new Error('Use uma imagem PNG ou JPEG de até 20 MB.');const signature:Signature={id:input.id||randomUUID(),name:input.name.trim().slice(0,120),dataUrl:input.dataUrl,createdAt:new Date().toISOString()};const found=this.value.signatures.findIndex(s=>s.id===signature.id);if(found>=0)this.value.signatures[found]=signature;else this.value.signatures.push(signature);await this.persist();return this.signatures();}
 async deleteSignature(id:string){this.value.signatures=this.value.signatures.filter(s=>s.id!==id);this.value.deletedSignatures={...this.value.deletedSignatures,[id]:new Date().toISOString()};await this.persist();return this.signatures();}
 /** What a backup carries: never AI keys (sealed by this computer's vault), paths of this computer or sync state. */
 portable():PortablePreferences{const v=this.value;return structuredClone({language:v.language,ocrLanguage:v.ocrLanguage,theme:v.themeChosen===false?undefined:v.theme,signatures:v.signatures,deletedSignatures:v.deletedSignatures??{},ai:v.ai,quickActions:v.quickActions,updates:v.updates?{frequency:v.updates.frequency}:undefined,savedColors:v.savedColors,dictionary:v.dictionary,modifiedAt:v.modifiedAt});}
 /** Applies preferences from a backup or from the other computers (already merged by backup.ts). */
 async applyPortable(p:PortablePreferences){
  const v=this.value;
  if(p.language&&['pt-BR','en','es','auto'].includes(p.language))v.language=p.language;
  if(p.ocrLanguage&&['pt-BR','en','es','auto'].includes(p.ocrLanguage))v.ocrLanguage=p.ocrLanguage;
  if(p.theme&&isTheme(p.theme)){v.theme=p.theme;v.themeChosen=true;}
  v.signatures=(Array.isArray(p.signatures)?p.signatures:[]).filter(s=>s&&typeof s.id==='string'&&typeof s.name==='string'&&typeof s.dataUrl==='string'&&/^data:image\/(png|jpeg);base64,/.test(s.dataUrl)).slice(0,500);
  v.deletedSignatures=Object.fromEntries(Object.entries(p.deletedSignatures??{}).filter(([k,d])=>typeof k==='string'&&typeof d==='string').slice(-2000));
  if(p.ai&&['openai','gemini','compatible'].includes(p.ai.provider)&&typeof p.ai.model==='string'&&typeof p.ai.baseUrl==='string')v.ai={provider:p.ai.provider,model:p.ai.model,baseUrl:p.ai.baseUrl};
  if(typeof p.quickActions==='boolean')v.quickActions=p.quickActions;
  if(p.updates&&['never','startup','daily','weekly','biweekly','monthly'].includes(p.updates.frequency))v.updates={...this.updates,frequency:p.updates.frequency};
  if(Array.isArray(p.savedColors))v.savedColors=p.savedColors.filter(c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)).slice(0,60);
  if(p.dictionary)v.dictionary=p.dictionary;
  v.modifiedAt=p.modifiedAt??new Date().toISOString();
  await this.persist(false);
 }
 drive():DriveSettings{return structuredClone(this.value.drive??{});}
 async setDrive(patch:Partial<DriveSettings>|null){this.value.drive=patch===null?(this.value.drive?.client?{client:this.value.drive.client}:undefined):{...this.value.drive,...patch};await this.persist(false);}
 /** Secrets sealed by the system vault (Windows DPAPI, macOS Keychain, Linux Secret Service). */
 async seal(text:string){if(!(await safeStorage.isAsyncEncryptionAvailable()))throw new Error('O cofre de credenciais do sistema está indisponível.');if(process.platform==='linux'&&safeStorage.getSelectedStorageBackend()==='basic_text')throw new Error('Ative o cofre de senhas do sistema (por exemplo, o KWallet ou o Chaveiro do GNOME) para conectar o Google Drive com segurança.');return (await safeStorage.encryptStringAsync(text)).toString('base64');}
 async unseal(sealed:string){return (await safeStorage.decryptStringAsync(Buffer.from(sealed,'base64'))).result;}
 private keyId(config:Omit<AiConfig,'hasKey'>){return config.provider+':'+new URL(config.baseUrl).origin;}
 config():AiConfig {return {...this.value.ai,hasKey:!!this.value.keys[this.keyId(this.value.ai)]};}
 async saveAi(input:Omit<AiConfig,'hasKey'>&{key?:string}){if(!['openai','gemini','compatible'].includes(input.provider))throw new Error('Provedor de IA inválido.');if(!input.model?.trim())throw new Error('Informe o identificador do modelo.');const url=new URL(input.baseUrl);if(url.username||url.password||url.search||url.hash)throw new Error('Informe a URL base, sem chave, senha ou parâmetros.');if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname)))throw new Error('Use HTTPS ou um servidor local.');if(input.provider==='openai'&&url.origin!=='https://api.openai.com')throw new Error('Para um endpoint diferente da OpenAI, escolha Compatível com OpenAI.');if(input.provider==='gemini'&&url.origin!=='https://generativelanguage.googleapis.com')throw new Error('Use o endpoint oficial do Google para Gemini.');const config={provider:input.provider,model:input.model.trim(),baseUrl:url.href.replace(/\/$/,'')};const keyId=this.keyId(config);if(input.key?.trim()){if(!(await safeStorage.isAsyncEncryptionAvailable()))throw new Error('O cofre de credenciais do sistema está indisponível. A chave não foi salva.');if(process.platform==='linux'&&safeStorage.getSelectedStorageBackend()==='basic_text')throw new Error('Ative o cofre de senhas do sistema para salvar sua chave com segurança.');this.value.keys[keyId]=(await safeStorage.encryptStringAsync(input.key.trim())).toString('base64');}this.value.ai=config;await this.persist();return this.config();}
 /** The saved key for a provider/endpoint (not necessarily the active one), or undefined. */
 async secretFor(config:Pick<AiConfig,'provider'|'baseUrl'>){const encrypted=this.value.keys[this.keyId({provider:config.provider,baseUrl:config.baseUrl,model:''} as Omit<AiConfig,'hasKey'>)];if(!encrypted)return undefined;return (await safeStorage.decryptStringAsync(Buffer.from(encrypted,'base64'))).result;}
 async secret(){const encrypted=this.value.keys[this.keyId(this.value.ai)];if(!encrypted)throw new Error('Adicione uma chave de API em Configurações de IA.');const result=await safeStorage.decryptStringAsync(Buffer.from(encrypted,'base64'));return result.result;}
}
