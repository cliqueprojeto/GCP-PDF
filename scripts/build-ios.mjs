// Builds the iPhone and iPad app.
//
//   node scripts/build-ios.mjs --content            interface, engines, fonts (any system) → ios/build/content
//                                                   and the update applied inside the app → release/ios/*.zip
//   node scripts/build-ios.mjs --app [--simulator]  the app itself (macOS with Xcode and xcodegen) from that
//                                                   content and scripts/build-ios-engine.sh → release/ios/*.ipa
//
// The .ipa carries no signature: whoever installs signs it with their own free Apple ID (README, "iPhone e iPad").
import {mkdir, readFile, readdir, rm, stat, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join, relative, resolve} from 'node:path';

const args = new Set(process.argv.slice(2));
const root = resolve('.'), build = join(root, 'ios/build'), content = join(build, 'content'), target = join(root, 'release/ios');
const version = JSON.parse(await readFile('package.json', 'utf8')).version;
// Raise ios/shell.txt when the Swift code, the engine or Info.plist change: installed apps then ask for the .ipa.
const shell = Number((await readFile('ios/shell.txt', 'utf8')).trim());
if (!Number.isInteger(shell) || shell < 1) throw new Error('ios/shell.txt inválido.');
const run = (command, list, options = {}) => execFileSync(command, list, {stdio: 'inherit', ...options});
await mkdir(target, {recursive: true});

if (args.has('--content')) {
  const {mobileContent} = await import('./mobile-content.mjs'), {zipSync} = await import('fflate');
  await rm(content, {recursive: true, force: true});
  await mobileContent(join(content, 'www'), join(content, 'app'), 'ios');
  await writeFile(join(content, 'conteudo.json'), JSON.stringify({version, shell}));
  const files = {};
  const walk = async folder => { for (const entry of await readdir(folder, {withFileTypes: true})) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) await walk(path); else files[relative(content, path).replaceAll('\\', '/')] = new Uint8Array(await readFile(path));
  } };
  await walk(content);
  const name = `GCP-PDF-${version}-ios-conteudo-s${shell}.zip`;
  await writeFile(join(target, name), zipSync(files, {level: 9}));
  console.log(`${name}: ${((await stat(join(target, name))).size / 1048576).toFixed(1)} MB, ${Object.keys(files).length} arquivos`);
}

if (args.has('--app')) {
  if (!existsSync(join(content, 'conteudo.json'))) throw new Error('Gere antes o conteúdo: node scripts/build-ios.mjs --content');
  const simulator = args.has('--simulator'), sdk = simulator ? 'iphonesimulator' : 'iphoneos', configuration = simulator ? 'Debug' : 'Release';
  run('xcodegen', ['--spec', 'ios/project.yml', '--quiet']);
  const number = version.split(/[.-]/).slice(0, 3).reduce((sum, part) => sum * 1000 + Number(part), 0);
  run('xcodebuild', ['-project', 'ios/GCP-PDF.xcodeproj', '-scheme', 'GCP-PDF', '-configuration', configuration, '-sdk', sdk, '-destination', `generic/platform=${simulator ? 'iOS Simulator' : 'iOS'}`,
    '-derivedDataPath', join(build, 'xcode'), '-quiet', `MARKETING_VERSION=${version}`, `CURRENT_PROJECT_VERSION=${number}`, 'ARCHS=arm64', 'ONLY_ACTIVE_ARCH=NO', 'build']);
  const app = join(build, 'xcode/Build/Products', `${configuration}-${sdk}`, 'GCP-PDF.app');
  if (simulator) console.log(app);
  else {
    const stage = join(build, 'ipa'), name = `GCP-PDF-${version}-ios.ipa`;
    await rm(stage, {recursive: true, force: true});
    await mkdir(join(stage, 'Payload'), {recursive: true});
    run('ditto', [app, join(stage, 'Payload/GCP-PDF.app')]);
    await rm(join(target, name), {force: true});
    run('zip', ['-qry9', join(target, name), 'Payload'], {cwd: stage});
    console.log(`${name}: ${((await stat(join(target, name))).size / 1048576).toFixed(1)} MB`);
  }
}
const sums = [];
for (const name of (await readdir(target)).filter(n => /\.(ipa|zip)$/.test(n) && n.includes(`-${version}-`)).sort()) sums.push(`${createHash('sha256').update(await readFile(join(target, name))).digest('hex')}  ${name}`);
await writeFile(join(target, 'SHA256SUMS-iOS.txt'), sums.join('\n') + '\n');
