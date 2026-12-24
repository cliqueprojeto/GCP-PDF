import test from 'node:test';
import assert from 'node:assert/strict';
import {appBundle,installerPattern,linuxPackaging} from '../src/main/update-target';
test('updates select the running OS and CPU without offering Windows installers on Unix',()=>{
 const assets=['GCP-PDF-Instalador-0.3.7-x64.exe','GCP-PDF-Portatil-0.3.7-x64.exe','GCP-PDF-0.3.7-linux-x86_64.AppImage','GCP-PDF-0.3.7-linux-amd64.deb','GCP-PDF-0.3.7-macOS-arm64.dmg','GCP-PDF-0.3.7-macOS-x64.dmg'];
 for(const [platform,arch,expected] of [['win32','x64',0],['linux','x64',2],['darwin','arm64',4],['darwin','x64',5]] as const)assert.deepEqual(assets.filter(a=>installerPattern(platform,arch).test(a)),[assets[expected]]);
 assert.throws(()=>installerPattern('linux','arm64'),/indisponíveis/);
});

test('cada sistema recebe a atualização no mesmo tipo de pacote que instalou',()=>{
 const none=()=>false,has=(...paths:string[])=>(p:string)=>paths.includes(p);
 assert.equal(linuxPackaging({APPIMAGE:'/home/a/GCP-PDF.AppImage'},has('/etc/debian_version')),'appimage');
 assert.equal(linuxPackaging({},has('/etc/arch-release','/usr/bin/pacman')),'pacman');
 assert.equal(linuxPackaging({},none,'/usr/lib/gcp-pdf/gcp-pdf'),'pacman');
 assert.equal(linuxPackaging({},has('/etc/debian_version')),'deb');
 assert.equal(linuxPackaging({},has('/etc/fedora-release')),'rpm');
 assert.ok(installerPattern('linux','x64','pacman').test('gcp-pdf-bin-0.16.0-1-x86_64.pkg.tar.zst'));
 assert.ok(installerPattern('darwin','arm64','appimage',true).test('GCP-PDF-0.16.0-macOS-arm64.zip'));
 assert.ok(installerPattern('android','arm64').test('GCP-PDF-0.16.0-android.apk'));
 assert.equal(appBundle('/Applications/GCP-PDF.app/Contents/MacOS/GCP-PDF'),'/Applications/GCP-PDF.app');
 assert.equal(appBundle('/opt/GCP-PDF/gcp-pdf'),undefined);
});

test('iPhone e iPad recebem o conteúdo da mesma parte nativa e, sem ele, o .ipa',()=>{
 const content=installerPattern('ios','arm64','appimage',true,2),ipa=installerPattern('ios','arm64');
 assert.ok(content.test('GCP-PDF-0.19.0-ios-conteudo-s2.zip'));
 assert.ok(!content.test('GCP-PDF-0.19.0-ios-conteudo-s3.zip'));
 assert.ok(!content.test('GCP-PDF-0.19.0-ios.ipa'));
 assert.ok(ipa.test('GCP-PDF-0.19.0-ios.ipa'));
 assert.ok(!ipa.test('GCP-PDF-0.19.0-macOS-arm64.zip'));
});
