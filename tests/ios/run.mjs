// Installs the app in a simulator and runs tests/ios/pagina.js in it.
//   node tests/ios/run.mjs <app> <fixtures> <output> <device name part> [--quick]
import {execFileSync, spawnSync} from 'node:child_process';
import {copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {basename, join, resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {zipSync, strToU8} from 'fflate';

const [app, fixtures, output, device] = process.argv.slice(2).map((v, n) => n < 3 ? resolve(v) : v), quick = process.argv.includes('--quick');
const ID = 'br.com.gestaoculturalpro.pdf', simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], {encoding: 'utf8', maxBuffer: 1 << 28, timeout: 300000, env: {...process.env, ...extra}});
let extra = {}, failed = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(output, {recursive: true});
// --ios=16.4: an iPad with that older system, as the ones that no longer get new versions.
const old = process.argv.find(a => a.startsWith('--ios='))?.slice(6);
if (old) {
  const runtime = JSON.parse(simctl('list', 'runtimes', '-j')).runtimes.find(r => r.isAvailable && r.name.includes('iOS') && r.version.startsWith(old));
  if (!runtime) throw new Error(`Sem o iOS ${old} neste computador.`);
  const type = JSON.parse(simctl('list', 'devicetypes', '-j')).devicetypes.find(t => t.name === device);
  simctl('create', 'GCP antigo', type.identifier, runtime.identifier);
}
const list = JSON.parse(simctl('list', 'devices', 'available', '-j')).devices;
const all = Object.entries(list).filter(([runtime]) => runtime.includes('iOS')).sort(([a], [b]) => b.localeCompare(a, undefined, {numeric: true})).flatMap(([runtime, devices]) => devices.map(d => ({...d, runtime})));
const found = all.find(d => d.name.includes(old ? 'GCP antigo' : device));
if (!found) throw new Error(`Sem simulador ${device}: ${all.map(d => d.name).join(', ')}`);
console.log(`${found.name} · ${found.runtime.split('.').pop()}`);
if (found.state !== 'Booted') simctl('boot', found.udid);
execFileSync('xcrun', ['simctl', 'bootstatus', found.udid, '-b'], {stdio: 'ignore', timeout: 600000});
simctl('install', found.udid, app);
spawnSync('xcrun', ['simctl', 'status_bar', found.udid, 'override', '--time', '9:41', '--batteryState', 'charged', '--batteryLevel', '100']);
const data = simctl('get_app_container', found.udid, ID, 'data').trim(), documents = join(data, 'Documents'), saida = join(documents, 'saida');
mkdirSync(join(documents, 'teste'), {recursive: true});
cpSync(fixtures, join(documents, 'teste'), {recursive: true});
const outside = join(output, 'documento-externo.pdf');
copyFileSync(join(fixtures, 'relatorio-cultural.pdf'), outside);
const before = createHash('sha256').update(readFileSync(outside)).digest('hex');

let runs = 0;
async function launch(source, seconds, done = () => false, env = {}) {
  // Its own answer file each time: an app being closed may still write that its page went away.
  const script = join(output, 'roteiro.js'), result = join(output, runs++ ? `resultado-${runs}.json` : 'resultado.json');
  writeFileSync(script, source); rmSync(result, {force: true});
  extra = Object.fromEntries(Object.entries({GCP_TEST: script, GCP_TEST_RESULT: result, ...env}).map(([k, v]) => ['SIMCTL_CHILD_' + k, v]));
  simctl('launch', '--terminate-running-process', found.udid, ID, '-AppleLanguages', '(pt-BR)', '-AppleLocale', 'pt_BR'); extra = {};
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(250)) {
    if (existsSync(saida)) for (const mark of readdirSync(saida).filter(n => n.startsWith('foto-'))) { try { simctl('io', found.udid, 'screenshot', join(output, mark.slice(5) + '.png')); } catch (e) { console.log(String(e)); } rmSync(join(saida, mark), {force: true}); }
    if (done()) return null;
    if (existsSync(result)) { await sleep(100); return JSON.parse(readFileSync(result, 'utf8')); }
  }
  return {fatal: 'o roteiro não terminou', andamento: existsSync(join(saida, 'andamento.json')) ? readFileSync(join(saida, 'andamento.json'), 'utf8') : '(nada)'};
}
const line = (name, ok, detail = '') => { if (!ok) failed = true; console.log(`${ok ? '✔' : '✖'} ${name}${detail ? ' — ' + String(detail).slice(0, 700) : ''}`); };

const page = `const GCP_MODE=${JSON.stringify(quick ? 'rapido' : 'completo')},GCP_EXTERNAL=externo;\n${readFileSync('tests/ios/pagina.js', 'utf8')}`;
const report = await launch(page, quick ? 1200 : 1800, undefined, {GCP_TEST_OPEN: outside});
const seen = report.results ? report : JSON.parse(report.andamento?.startsWith('{') ? report.andamento : '{"results":[]}');
for (const r of seen.results) line(`${r.name} (${(r.ms / 1000).toFixed(1)} s)`, r.ok, r.detail);
if (report.fatal) line('roteiro', false, report.fatal);
if (existsSync(join(output, 'resultado.json.tempos'))) console.log(readFileSync(join(output, 'resultado.json.tempos'), 'utf8').trim().split('\n').map(l => '  ' + l).slice(0, 400).join('\n'));
for (const error of new Set(seen.errors ?? [])) if (/^(error|warn): /.test(error)) console.log('  ' + error); else line('erro na página', false, error);
line('arquivo externo gravado no lugar', createHash('sha256').update(readFileSync(outside)).digest('hex') !== before, `${statSync(outside).size} bytes`);
if (existsSync(saida)) cpSync(saida, join(output, 'saida'), {recursive: true});

// An update of the content, applied by the app itself; then a broken one, which must be undone by itself.
const files = {}, content = join(app, 'content'), walk = (folder, prefix) => { for (const e of readdirSync(folder, {withFileTypes: true})) e.isDirectory() ? walk(join(folder, e.name), prefix + e.name + '/') : files[prefix + e.name] = new Uint8Array(readFileSync(join(folder, e.name))); };
walk(content, '');
const info = JSON.parse(Buffer.from(files['conteudo.json']).toString());
for (const [version, broken] of [['90.0.0', false], ['91.0.0', true]]) {
  const next = {...files, 'conteudo.json': strToU8(JSON.stringify({...info, version}))};
  if (broken) next['www/index.html'] = strToU8('<!doctype html><p>quebrado</p>');
  const zip = join(documents, 'teste', `${version}.zip`);
  writeFileSync(zip, zipSync(next, {level: 1}));
  // The page goes away when the update applies: what counts is the content in place, however slow the machine is.
  const applied = () => existsSync(join(data, 'Library/Application Support/conteudo', version, 'conteudo.json'));
  const started = Date.now(), answer = await launch(`const old = window.__gcpNative.receive, said = new Promise(done => { window.__gcpNative.receive = text => { const m = JSON.parse(text); if (m.id === 990001) done(text); else old(text); }; });
    webkit.messageHandlers.gcp.postMessage({id: 990001, method: 'apply-content', payload: JSON.stringify({path: '/gcp/files/teste/${version}.zip', version: '${version}'})});
    return JSON.stringify({resposta: await Promise.race([said, new Promise(r => setTimeout(() => r('nenhuma'), 150000))])});`, 160, applied);
  console.log(`  ${version}: ${applied() ? 'instalada' : 'NÃO instalada'} em ${((Date.now() - started) / 1000).toFixed(1)} s ${answer?.resposta ?? ''}`);
  await sleep(5000);
  if (broken) for (let n = 0; n < 3; n++) await launch('return "{}"', 7);
  const now = await launch(`return JSON.stringify({version: JSON.parse(prompt('gcp:info', '[]')).v.version, root: !!document.querySelector('#root > *'), documentos: document.body.innerText.slice(0, 80)})`, 90);
  line(broken ? 'atualização com defeito desfeita sozinha' : 'atualização aplicada pelo próprio aplicativo', now.root && now.version === (broken ? info.version : version), JSON.stringify(now));
  rmSync(zip, {force: true});
}
const crash = join(process.env.HOME, 'Library/Logs/DiagnosticReports');
if (existsSync(crash)) for (const name of readdirSync(crash).filter(n => n.startsWith('GCP-PDF'))) { copyFileSync(join(crash, name), join(output, basename(name))); line('fechamento inesperado', false, name); }
spawnSync('xcrun', ['simctl', 'shutdown', found.udid], {timeout: 60000});
process.exit(failed ? 1 : 0);
