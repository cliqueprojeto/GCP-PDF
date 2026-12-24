// What the phone and tablet apps carry, the same for Android and iPhone/iPad: the interface and engines (Vite,
// vite.mobile.config.ts), the desktop assets the engine reads and fonts with the measures of the Office ones.
import {build} from 'vite';
import {cp, mkdir, readFile, readdir, rm, writeFile, copyFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {prepareOcr} from './prepare-ocr.mjs';

/** Writes the web layer into `www` and the engine's files into `appAssets`. */
export async function mobileContent(www, appAssets, platform = 'android') {
// 1. Web layer.
process.env.GCP_MOBILE_PLATFORM = platform;
process.env.GCP_MOBILE_OUT = www;
await build({configFile: 'vite.mobile.config.ts', mode: 'production'});
for (const folder of ['cmaps', 'standard_fonts', 'wasm']) await cp(`node_modules/pdfjs-dist/${folder}`, join(www, 'pdfjs', folder), {recursive: true});
await mkdir(join(www, 'tesseract/core'), {recursive: true});
await copyFile('node_modules/tesseract.js/dist/worker.min.js', join(www, 'tesseract/worker.min.js'));
// libarchive (comics: CBZ, CBR, CB7) looks for its WebAssembly next to the page.
await copyFile('node_modules/libarchive-wasm/dist/libarchive.wasm', join(www, 'libarchive.wasm'));
for (const name of await readdir('node_modules/tesseract.js-core')) if (name === 'tesseract-core-simd-lstm.wasm.js') await copyFile(join('node_modules/tesseract.js-core', name), join(www, 'tesseract/core', name));
const csp = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' blob:; object-src 'none'; frame-src 'none'; base-uri 'self'; form-action 'none'";
const index = join(www, 'index.html');
await writeFile(index, (await readFile(index, 'utf8')).replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`));

// 2. OCR models of the other languages (downloaded once, checked) and what the engine reads from the desktop assets folder (same paths: /android_asset/app/assets/…).
await prepareOcr();
await rm(appAssets, {recursive: true, force: true});
await mkdir(join(appAssets, 'assets'), {recursive: true});
for (const item of ['dictionaries', 'tessdata', 'icp-brasil', 'novidades.json', 'icon.png', 'Inter-Regular.ttf', 'OFL-Inter.txt']) await cp(join('assets', item), join(appAssets, 'assets', item), {recursive: true});
await mkdir(join(appAssets, 'assets/pdfcraft'), {recursive: true});
for (const name of await readdir('assets/pdfcraft')) if (/^(LICENSE|NOTICE|OFL)/.test(name)) await copyFile(join('assets/pdfcraft', name), join(appAssets, 'assets/pdfcraft', name));
await copyFile('THIRD_PARTY_NOTICES.md', join(appAssets, 'THIRD_PARTY_NOTICES.md'));
await copyFile('LICENSE', join(appAssets, 'LICENSE'));

// 3. Office-metric fonts: Calibri → Carlito, Cambria → Caladea, Arial/Times/Courier → Liberation.
const FONT_SOURCES = [process.env.GCP_FONTS_DIR, '/usr/share/fonts', '/usr/share/fonts/truetype'].filter(Boolean);
const FACES = {
  Carlito: ['Calibri'], Caladea: ['Cambria'],
  'Liberation Sans': ['Arial', 'Helvetica', 'Arial MT', 'Helvetica Neue'], 'Liberation Serif': ['Times New Roman', 'Times', 'Tinos'], 'Liberation Mono': ['Courier New', 'Courier', 'Consolas'],
};
const STYLES = [['Regular', 400, 'normal'], ['Bold', 700, 'normal'], ['Italic', 400, 'italic'], ['BoldItalic', 700, 'italic']];
async function findFont(file) {
  for (const base of FONT_SOURCES) for (const sub of ['', 'carlito', 'caladea', 'liberation', 'crosextra', 'liberation2']) { const path = join(base, sub, file); if (existsSync(path)) return path; }
  return null;
}
await mkdir(join(appAssets, 'fonts'), {recursive: true});
const css = [];
for (const [family, aliases] of Object.entries(FACES)) for (const [style, weight, slant] of STYLES) {
  const file = `${family.replace(/ /g, '')}-${style}.ttf`, source = await findFont(file);
  if (!source) throw new Error(`Fonte ${file} não encontrada. Instale Carlito, Caladea e Liberation (ou defina GCP_FONTS_DIR).`);
  await copyFile(source, join(appAssets, 'fonts', file));
  for (const name of [family, ...aliases]) css.push(`@font-face{font-family:"${name}";src:url("${file}") format("truetype");font-weight:${weight};font-style:${slant};font-display:block}`);
}
await writeFile(join(appAssets, 'fonts/fonts.css'), css.join('\n') + '\n');
await mkdir(join(appAssets, 'licenses'), {recursive: true});
// Where Arch and Debian/Ubuntu keep the license of each font package.
for (const [name, ...places] of [['Carlito', '/usr/share/licenses/ttf-carlito/LICENSE', '/usr/share/doc/fonts-crosextra-carlito/copyright'], ['Caladea', '/usr/share/licenses/ttf-caladea/OFL.txt', '/usr/share/doc/fonts-crosextra-caladea/copyright'], ['Liberation', '/usr/share/licenses/ttf-liberation/LICENSE', '/usr/share/doc/fonts-liberation/copyright']]) {
  const from = places.find(existsSync);
  if (from) await copyFile(from, join(appAssets, 'licenses', `OFL-${name}.txt`)); else console.warn(`Aviso: licença da fonte ${name} não encontrada.`);
}
}
