import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import type {AddressInfo} from 'node:net';

/** Google Drive for backup and sync, as in GCP-Mail: sign-in with OAuth 2.0 for installed apps (authorization
 * code + PKCE, redirect to 127.0.0.1) in the system browser, and the "drive.file" scope, so GCP-PDF only sees
 * the files it created itself (the "GCP-PDF" folder), never the rest of the user's Drive. */
export const DRIVE_SCOPE='openid email https://www.googleapis.com/auth/drive.file';
const AUTH='https://accounts.google.com/o/oauth2/v2/auth',TOKEN='https://oauth2.googleapis.com/token',REVOKE='https://oauth2.googleapis.com/revoke';
const FILES='https://www.googleapis.com/drive/v3/files',UPLOAD='https://www.googleapis.com/upload/drive/v3/files';
export const SYNC_FILE='gcp-pdf-sincronizacao.json',FOLDER='GCP-PDF';
export interface OAuthClient {id:string;secret?:string}

/** The OAuth client built into the official releases (GitHub secrets GCP_PDF_GOOGLE_CLIENT_ID/SECRET). For a
 * desktop app Google does not treat the secret as confidential; it stays out of the source code anyway. */
export function builtInClient():OAuthClient|undefined{
 const id=process.env.GCP_PDF_GOOGLE_CLIENT_ID??'',secret=process.env.GCP_PDF_GOOGLE_CLIENT_SECRET??'';
 return id.trim()?{id:id.trim(),secret:secret.trim()||undefined}:undefined;
}
/** The client_secret…json downloaded from Google Cloud ("App para computador"). */
export function parseClientFile(text:string):OAuthClient{
 let json:{installed?:{client_id?:string;client_secret?:string};web?:unknown;client_id?:string;client_secret?:string};
 try{json=JSON.parse(text);}catch{throw new Error('Escolha o arquivo JSON baixado do Google Cloud (client_secret….json).');}
 if(json.web)throw new Error('Este cliente é do tipo "Aplicativo da Web". Crie um cliente do tipo "App para computador".');
 const id=json.installed?.client_id??json.client_id,secret=json.installed?.client_secret??json.client_secret;
 if(typeof id!=='string'||!/\.apps\.googleusercontent\.com$/.test(id))throw new Error('O arquivo não traz um ID de cliente OAuth do Google.');
 return {id,secret:typeof secret==='string'&&secret?secret:undefined};
}
const base64url=(b:Buffer)=>b.toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export function pkce(){const verifier=base64url(randomBytes(48));return {verifier,challenge:base64url(createHash('sha256').update(verifier).digest())};}
export function authUrl(client:OAuthClient,redirect:string,state:string,challenge:string,hint?:string){
 const q=new URLSearchParams({client_id:client.id,redirect_uri:redirect,response_type:'code',scope:DRIVE_SCOPE,state,code_challenge:challenge,code_challenge_method:'S256',access_type:'offline',prompt:'consent',include_granted_scopes:'true'});
 if(hint)q.set('login_hint',hint);
 return `${AUTH}?${q}`;
}
const PAGE=(title:string,text:string)=>`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>GCP-PDF</title><body style="font-family:system-ui,sans-serif;background:#f6f5fa;color:#1d1b29;display:grid;place-items:center;height:100vh;margin:0"><div style="text-align:center;max-width:440px"><h1 style="font-size:22px">${title}</h1><p>${text}</p></div></body></html>`;

async function googleError(response:Response,what:string){
 const text=await response.text().catch(()=>'');
 if(response.status===401||/invalid_grant/.test(text))return new Error('A conexão com o Google expirou ou foi revogada. Conecte o Google Drive de novo.');
 if(response.status===403&&/insufficient|PERMISSION_DENIED|SCOPE/i.test(text))return new Error('O Google não deu acesso ao Drive. Conecte de novo e marque a permissão para o GCP-PDF guardar arquivos no seu Drive.');
 if(response.status===429||/rateLimit/i.test(text))return new Error('O Google limitou as consultas por alguns minutos. Tente de novo daqui a pouco.');
 return new Error(`${what}: o Google respondeu ${response.status}.`);
}

/** Opens the sign-in page in the system browser and waits (up to 5 minutes) for Google to send the browser
 * back to this computer. Returns the refresh token and the account e-mail. */
export async function signIn(client:OAuthClient,openBrowser:(url:string)=>Promise<void>,hint?:string):Promise<{refresh:string;email:string}>{
 const {verifier,challenge}=pkce(),state=base64url(randomBytes(16));
 const server=createServer();
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>resolve());});
 const redirect=`http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
 try{
  const code=await new Promise<string>((resolve,reject)=>{
   const timer=setTimeout(()=>reject(new Error('O login do Google não foi concluído em 5 minutos. Tente de novo.')),300_000);
   server.on('request',(req,res)=>{
    const url=new URL(req.url??'/',redirect);
    if(url.pathname!=='/'){res.writeHead(404).end();return;}
    const error=url.searchParams.get('error'),got=url.searchParams.get('code');
    const ok=!error&&got&&url.searchParams.get('state')===state;
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(ok?PAGE('GCP-PDF conectado ao Google Drive','Pode fechar esta aba e voltar ao GCP-PDF.'):PAGE('Conexão não concluída','Volte ao GCP-PDF e tente de novo.'));
    clearTimeout(timer);
    if(ok)resolve(got!);else reject(new Error(error==='access_denied'?'O acesso ao Google Drive foi recusado na página do Google.':'O Google não concluiu o login. Tente de novo.'));
   });
   void openBrowser(authUrl(client,redirect,state,challenge,hint)).catch(reject);
  });
  const form=new URLSearchParams({code,client_id:client.id,code_verifier:verifier,grant_type:'authorization_code',redirect_uri:redirect});
  if(client.secret)form.set('client_secret',client.secret);
  const response=await fetch(TOKEN,{method:'POST',body:form,signal:AbortSignal.timeout(30_000)});
  if(!response.ok)throw await googleError(response,'Login do Google');
  const token=await response.json() as {refresh_token?:string;id_token?:string;access_token?:string};
  if(!token.refresh_token)throw new Error('O Google não devolveu a autorização permanente. Remova o acesso do GCP-PDF em myaccount.google.com/permissions e conecte de novo.');
  let email='';
  try{email=JSON.parse(Buffer.from((token.id_token??'').split('.')[1]??'','base64url').toString('utf8')).email??'';}catch{}
  return {refresh:token.refresh_token,email};
 }finally{server.close();}
}
export async function accessToken(client:OAuthClient,refresh:string):Promise<string>{
 const form=new URLSearchParams({client_id:client.id,refresh_token:refresh,grant_type:'refresh_token'});
 if(client.secret)form.set('client_secret',client.secret);
 const response=await fetch(TOKEN,{method:'POST',body:form,signal:AbortSignal.timeout(30_000)}).catch(()=>{throw new Error('Sem conexão com o Google. Verifique a internet.');});
 if(!response.ok)throw await googleError(response,'Renovação do acesso ao Google');
 return ((await response.json()) as {access_token:string}).access_token;
}
export async function revoke(refresh:string){await fetch(`${REVOKE}?token=${encodeURIComponent(refresh)}`,{method:'POST',signal:AbortSignal.timeout(15_000)}).catch(()=>{});}

async function drive(token:string,url:string,init:RequestInit={},what='Google Drive'){
 const response=await fetch(url,{...init,headers:{Authorization:`Bearer ${token}`,...init.headers},signal:AbortSignal.timeout(120_000)}).catch(()=>{throw new Error('Sem conexão com o Google Drive. Verifique a internet.');});
 if(!response.ok)throw await googleError(response,what);
 return response;
}
const quote=(s:string)=>`'${s.replace(/\\/g,'\\\\').replace(/'/g,"\\'")}'`;
/** The "GCP-PDF" folder in the user's Drive (created on first use; drive.file only lists what this app created). */
export async function ensureFolder(token:string,known?:string):Promise<string>{
 if(known){const r=await fetch(`${FILES}/${encodeURIComponent(known)}?fields=id,trashed`,{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(30_000)}).catch(()=>undefined);if(r?.ok&&!(await r.json() as {trashed?:boolean}).trashed)return known;}
 const q=`name=${quote(FOLDER)} and mimeType='application/vnd.google-apps.folder' and trashed=false`;
 const found=await (await drive(token,`${FILES}?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=1`)).json() as {files:{id:string}[]};
 if(found.files[0])return found.files[0].id;
 const created=await (await drive(token,`${FILES}?fields=id`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:FOLDER,mimeType:'application/vnd.google-apps.folder',description:'Backup e sincronização do GCP-PDF (assinaturas e configurações).'})},'Criação da pasta no Drive')).json() as {id:string};
 return created.id;
}
export async function findFile(token:string,folder:string,name:string):Promise<string|undefined>{
 const q=`name=${quote(name)} and ${quote(folder)} in parents and trashed=false`;
 const found=await (await drive(token,`${FILES}?q=${encodeURIComponent(q)}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc&pageSize=1`)).json() as {files:{id:string}[]};
 return found.files[0]?.id;
}
export async function download(token:string,id:string):Promise<string>{return (await drive(token,`${FILES}/${encodeURIComponent(id)}?alt=media`,{},'Download do Drive')).text();}
/** Creates the file in the folder or replaces the content of the existing one. */
export async function upload(token:string,folder:string,name:string,content:string,existing?:string):Promise<string>{
 const boundary='gcppdf'+randomBytes(12).toString('hex');
 const meta=existing?{name}:{name,parents:[folder],mimeType:'application/json',appProperties:{app:'GCP-PDF'}};
 const body=`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--\r\n`;
 const url=existing?`${UPLOAD}/${encodeURIComponent(existing)}?uploadType=multipart&fields=id`:`${UPLOAD}?uploadType=multipart&fields=id`;
 const response=await drive(token,url,{method:existing?'PATCH':'POST',headers:{'Content-Type':`multipart/related; boundary=${boundary}`},body},'Envio ao Drive');
 return ((await response.json()) as {id:string}).id;
}
