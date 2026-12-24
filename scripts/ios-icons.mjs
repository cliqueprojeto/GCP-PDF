// App icon and opening screen of the iPhone and iPad app, drawn from assets/icon.svg (the desktop icon).
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {createCanvas, loadImage} from '@napi-rs/canvas';

const ASSETS = 'ios/App/Assets.xcassets', svg = await readFile('assets/icon.svg', 'utf8');
const defs = svg.slice(svg.indexOf('<defs>'), svg.indexOf('</defs>') + 7), body = svg.slice(svg.indexOf('</defs>') + 7, svg.lastIndexOf('</svg>'));
const lines = body.split('\n').map(l => l.trim()).filter(Boolean);
const art = lines.filter(l => !/^<rect x="(16|17\.5)"/.test(l) && !l.startsWith('<path d="M96 470'));
const wrap = (content, view = '0 0 512 512') => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="${view}">${defs}${content}</svg>`);
async function render(source, size) { const canvas = createCanvas(size, size); canvas.getContext('2d').drawImage(await loadImage(source), 0, 0, size, size); return canvas.toBuffer('image/png'); }
const info = {author: 'xcode', version: 1}, json = (path, value) => writeFile(`${ASSETS}/${path}/Contents.json`, JSON.stringify({...value, info}, null, 2) + '\n');
for (const folder of ['AppIcon.appiconset', 'LaunchLogo.imageset', 'LaunchBackground.colorset']) await mkdir(`${ASSETS}/${folder}`, {recursive: true});
await writeFile(`${ASSETS}/Contents.json`, JSON.stringify({info}, null, 2) + '\n');
// The system cuts the corners: the tile fills the whole square.
await writeFile(`${ASSETS}/AppIcon.appiconset/icone.png`, await render(wrap(`<rect width="512" height="512" fill="url(#bg)"/><rect width="512" height="512" fill="url(#gloss)"/>${art.join('')}`), 1024));
await json('AppIcon.appiconset', {images: [{filename: 'icone.png', idiom: 'universal', platform: 'ios', size: '1024x1024'}]});
const images = [];
for (const scale of [1, 2, 3]) { const filename = `logo@${scale}x.png`; await writeFile(`${ASSETS}/LaunchLogo.imageset/${filename}`, await render(wrap(body), 120 * scale)); images.push({filename, idiom: 'universal', scale: `${scale}x`}); }
await json('LaunchLogo.imageset', {images});
const color = (red, green, blue) => ({'color-space': 'srgb', components: {alpha: '1.000', red, green, blue}});
await json('LaunchBackground.colorset', {colors: [{idiom: 'universal', color: color('0xF7', '0xF6', '0xFA')}, {idiom: 'universal', appearances: [{appearance: 'luminosity', value: 'dark'}], color: color('0x14', '0x13', '0x1B')}]});
console.log('Ícones do iPhone e do iPad gerados.');
