// Writes release/ios/altstore.json, the "source" SideStore and AltStore follow to offer the app and its new
// versions (https://faq.altstore.io/developers/make-a-source). It is published with each release at a fixed address:
// https://github.com/cliqueprojeto/GCP-PDF/releases/latest/download/altstore.json
import {readFile, readdir, stat, writeFile} from 'node:fs/promises';

const version = JSON.parse(await readFile('package.json', 'utf8')).version, repository = 'https://github.com/cliqueprojeto/GCP-PDF', raw = `https://raw.githubusercontent.com/cliqueprojeto/GCP-PDF/v${version}`;
const news = JSON.parse(await readFile('assets/novidades.json', 'utf8')).find(entry => entry.versao === version);
const name = `GCP-PDF-${version}-ios.ipa`, notes = (news?.itens ?? []).map(item => `• ${item}`).join('\n');
/** The screens in docs/screenshots/ios, with the size each PNG states in its header. */
async function shots(device) {
  const folder = 'docs/screenshots/ios', names = (await readdir(folder).catch(() => [])).filter(n => n.startsWith(device + '-') && n.endsWith('.png')).sort();
  return Promise.all(names.map(async n => { const bytes = await readFile(`${folder}/${n}`); return {imageURL: `${raw}/${folder}/${n}`, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20)}; }));
}
const app = {
  name: 'GCP-PDF', bundleIdentifier: 'br.com.gestaoculturalpro.pdf', developerName: 'Bruno Albertini | Gestão Cultural Pro',
  subtitle: 'Leia, edite, assine e converta PDF.',
  localizedDescription: 'Editor de PDF completo e gratuito para iPhone e iPad: edite textos e imagens, anote, preencha formulários, assine, digitalize com a câmera, reconheça texto (OCR) e converta de e para Word, Excel, PowerPoint, EPUB e imagens. Tudo acontece no próprio aparelho.',
  iconURL: `${raw}/assets/icon.png`, tintColor: '#6d4aff', category: 'utilities',
  screenshots: {iphone: await shots('iphone'), ipad: await shots('ipad')},
  versions: [{version, buildVersion: String(version.split(/[.-]/).slice(0, 3).reduce((sum, part) => sum * 1000 + Number(part), 0)), date: new Date().toISOString(), localizedDescription: notes, downloadURL: `${repository}/releases/download/v${version}/${name}`, size: (await stat(`release/ios/${name}`)).size, minOSVersion: '16.4'}],
  appPermissions: {entitlements: [], privacy: {
    NSCameraUsageDescription: 'Para digitalizar documentos com a câmera e transformá-los em PDF.',
    NSPhotoLibraryAddUsageDescription: 'Para guardar em Fotos as imagens que você exportar.',
    NSLocalNetworkUsageDescription: 'Para usar um servidor de IA da sua própria rede, quando você configurar um.',
  }},
};
await writeFile('release/ios/altstore.json', JSON.stringify({name: 'GCP-PDF', subtitle: 'Gestão Cultural Pro', identifier: 'br.com.gestaoculturalpro.fonte', website: repository, iconURL: app.iconURL, tintColor: app.tintColor, featuredApps: [app.bundleIdentifier], apps: [app], news: []}, null, 1));
console.log('altstore.json pronto.');
