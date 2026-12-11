import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {LOCAL_SECRET_PREFIX,sealSecret,unsealSecret,type SystemVault} from '../src/main/local-vault';

async function withTempDir(fn:(dir:string)=>Promise<void>){
 const dir=await mkdtemp(join(tmpdir(),'gcp-pdf-vault-'));
 try{await fn(dir);}finally{await rm(dir,{recursive:true,force:true});}
}

test('Linux salva e lê chave de API e token do Drive sem depender do cofre de senhas do sistema',async()=>{
 await withTempDir(async dir=>{
  let systemCalled=false;
  const failingVault:SystemVault={
   async isAsyncEncryptionAvailable(){systemCalled=true;return false;},
   async encryptStringAsync(){systemCalled=true;throw new Error('KWallet indisponível');},
   async decryptStringAsync(){systemCalled=true;throw new Error('KWallet indisponível');},
  };
  const keyFile=join(dir,'.vault-key');
  const options={platform:'linux',keyFile,systemVault:failingVault};

  const sealedApi=await sealSecret('AIzaSy-chave-teste-123',options);
  const sealedDrive=await sealSecret('1//refresh-token-drive-456',options);

  assert.equal(systemCalled,false,'No Linux não deve chamar o cofre do sistema ao salvar');
  assert.ok(sealedApi.startsWith(LOCAL_SECRET_PREFIX));
  assert.ok(sealedDrive.startsWith(LOCAL_SECRET_PREFIX));
  assert.ok(!sealedApi.includes('AIzaSy-chave-teste-123'));
  assert.equal(await unsealSecret(sealedApi,options),'AIzaSy-chave-teste-123');
  assert.equal(await unsealSecret(sealedDrive,options),'1//refresh-token-drive-456');

  if(process.platform!=='win32'){
   const info=await stat(keyFile);
   assert.equal(info.mode&0o777,0o600);
  }
 });
});

test('Linux continua lendo segredos antigos salvos no cofre do sistema',async()=>{
 await withTempDir(async dir=>{
  const legacyVault:SystemVault={
   async isAsyncEncryptionAvailable(){return true;},
   async encryptStringAsync(text){return Buffer.from(`enc:${text}`,'utf8');},
   async decryptStringAsync(data){return {result:Buffer.from(data).toString('utf8').replace(/^enc:/,'')};},
  };
  const legacySealed=Buffer.from('enc:chave-legada-789','utf8').toString('base64');
  const value=await unsealSecret(legacySealed,{platform:'linux',keyFile:join(dir,'.vault-key'),systemVault:legacyVault});
  assert.equal(value,'chave-legada-789');
 });
});

test('Windows e macOS usam o cofre do sistema quando disponível e fazem fallback local se indisponível',async()=>{
 await withTempDir(async dir=>{
  const okVault:SystemVault={
   async isAsyncEncryptionAvailable(){return true;},
   async encryptStringAsync(text){return Buffer.from(`os:${text}`,'utf8');},
   async decryptStringAsync(data){return {result:Buffer.from(data).toString('utf8').replace(/^os:/,'')};},
  };
  const keyFile=join(dir,'.vault-key');
  const sealedOs=await sealSecret('segredo-win',{platform:'win32',keyFile,systemVault:okVault});
  assert.ok(!sealedOs.startsWith(LOCAL_SECRET_PREFIX));
  assert.equal(await unsealSecret(sealedOs,{platform:'win32',keyFile,systemVault:okVault}),'segredo-win');

  const unavailableVault:SystemVault={
   async isAsyncEncryptionAvailable(){return false;},
   async encryptStringAsync(){throw new Error('indisponível');},
   async decryptStringAsync(){throw new Error('indisponível');},
  };
  const sealedFallback=await sealSecret('segredo-fallback',{platform:'darwin',keyFile,systemVault:unavailableVault});
  assert.ok(sealedFallback.startsWith(LOCAL_SECRET_PREFIX));
  assert.equal(await unsealSecret(sealedFallback,{platform:'darwin',keyFile,systemVault:unavailableVault}),'segredo-fallback');
 });
});

test('chamadas simultâneas compartilham a mesma chave local sem falha de corrida',async()=>{
 await withTempDir(async dir=>{
  const keyFile=join(dir,'.vault-key');
  const options={platform:'linux',keyFile};
  const [a,b,c]=await Promise.all([
   sealSecret('primeiro',options),
   sealSecret('segundo',options),
   sealSecret('terceiro',options),
  ]);
  assert.deepEqual(
   await Promise.all([unsealSecret(a,options),unsealSecret(b,options),unsealSecret(c,options)]),
   ['primeiro','segundo','terceiro'],
  );
 });
});
