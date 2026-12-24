// Builds the Android app: the shared interface and engine (Vite, vite.mobile.config.ts), the desktop assets the
// engine reads (dictionaries, OCR models, release notes), office-metric fonts, the editing engine for each ABI
// and the APK itself.
//
//   node scripts/build-android.mjs [--release] [--skip-gradle] [--split]
//
// Environment: JAVA_HOME (JDK 17+; defaults to ~/.cache/gcp-pdf-toolchains/jdk-21 when present), ANDROID_HOME
// (defaults to ~/Android/Sdk), GCP_ENGINE_DIR (folder with <abi>/libpdfcraft.so, see scripts/build-android-engine.sh).
import {mkdir, readFile, readdir, rm, stat, writeFile, copyFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {homedir} from 'node:os';
import {join, resolve} from 'node:path';
import {mobileContent} from './mobile-content.mjs';

const args = new Set(process.argv.slice(2));
const release = args.has('--release');
const root = resolve('.');
const android = join(root, 'android');
const main = join(android, 'app/src/main');
const www = join(main, 'assets/www');
const appAssets = join(main, 'assets/app');
const version = JSON.parse(await readFile('package.json', 'utf8')).version;
const toolchains = join(homedir(), '.cache/gcp-pdf-toolchains');

console.log(`GCP-PDF ${version} para Android (${release ? 'distribuição' : 'teste'})`);

// 1–3. Interface, engines, assets and fonts.
await mobileContent(www, appAssets);

// 4. Editing engine (PdfCraft 0.15.0 CLI, built for Android by scripts/build-android-engine.sh).
const engineDir = process.env.GCP_ENGINE_DIR ?? join(toolchains, 'engine-0.15.0');
const jni = join(main, 'jniLibs');
await rm(jni, {recursive: true, force: true});
let abis = 0;
for (const abi of ['arm64-v8a', 'armeabi-v7a', 'x86_64']) {
  const source = join(engineDir, abi, 'libpdfcraft.so');
  if (!existsSync(source)) { console.warn(`Aviso: motor de edição ausente para ${abi} (${source}).`); continue; }
  await mkdir(join(jni, abi), {recursive: true}); await copyFile(source, join(jni, abi, 'libpdfcraft.so')); abis++;
}
if (!abis) console.warn('Aviso: o APK não terá o motor de edição: Editar tudo, formulários, compressão, proteção e assinatura com certificado ficarão indisponíveis.');

// 5. APK.
if (!args.has('--skip-gradle')) {
  const env = {...process.env};
  env.JAVA_HOME ??= existsSync(join(toolchains, 'jdk-21')) ? join(toolchains, 'jdk-21') : undefined;
  env.ANDROID_HOME ??= join(homedir(), 'Android/Sdk');
  if (!existsSync(join(android, 'local.properties'))) await writeFile(join(android, 'local.properties'), `sdk.dir=${env.ANDROID_HOME}\n`);
  const task = release ? ':app:assembleRelease' : ':app:assembleDebug';
  execFileSync(join(android, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew'), ['-p', android, task, ...(args.has('--split') ? ['-Pgcp.splitAbi=true'] : [])], {stdio: 'inherit', env});
  const outputs = join(android, 'app/build/outputs/apk', release ? 'release' : 'debug');
  const target = join(root, 'release/android');
  await mkdir(target, {recursive: true});
  const sums = [];
  for (const name of await readdir(outputs)) {
    if (!name.endsWith('.apk')) continue;
    const abi = /-(arm64-v8a|armeabi-v7a|x86_64|universal)-/.exec(name)?.[1];
    const out = `GCP-PDF-${version}-android${abi && abi !== 'universal' ? '-' + abi : ''}${release ? '' : '-teste'}.apk`;
    await copyFile(join(outputs, name), join(target, out));
    const bytes = await readFile(join(target, out));
    sums.push(`${createHash('sha256').update(bytes).digest('hex')}  ${out}`);
    console.log(`${out}: ${((await stat(join(target, out))).size / 1048576).toFixed(1)} MB`);
  }
  await writeFile(join(target, 'SHA256SUMS-Android.txt'), sums.join('\n') + '\n');
}
console.log('Android pronto.');
