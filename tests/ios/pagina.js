// Runs inside the app in the simulator (SelfTest.swift), as the body of an async function. Uses the interface
// and window.gcp exactly as a person's taps do; only the system's own pickers are answered here.
const native = (method, ...args) => { const r = JSON.parse(prompt('gcp:' + method, JSON.stringify(args))); if (!r.ok) throw new Error(r.e); return r.v; };
const OUT = '/gcp/files/saida', wait = ms => new Promise(r => setTimeout(r, ms));
const results = [], errors = [];
addEventListener('error', e => errors.push(String(e.message)));
addEventListener('unhandledrejection', e => errors.push('promessa: ' + String(e.reason?.message ?? e.reason)));
for (const level of ['error', 'warn']) { const old = console[level]; console[level] = (...a) => { if (errors.length < 60) errors.push(level + ': ' + a.map(x => String(x?.message ?? x)).join(' ').slice(0, 300)); old(...a); }; }
addEventListener('gcp-mobile-error', e => errors.push('app: ' + e.detail));
const until = async (test, label, ms = 150000) => { const end = Date.now() + ms; for (;;) { const v = await test(); if (v) return v; if (Date.now() > end) throw new Error('tempo esgotado: ' + label); await wait(100); } };
const check = async (name, body, ms = 240000) => {
  const start = Date.now();
  native('info', 'etapa ' + name);
  try { const detail = await Promise.race([body(), wait(ms).then(() => { throw new Error('tempo esgotado'); })]); results.push({name, ok: true, ms: Date.now() - start, detail}); }
  catch (e) { results.push({name, ok: false, ms: Date.now() - start, detail: String(e?.message ?? e) + ' [' + document.body.innerText.replace(/\s+/g, ' ').slice(0, 200) + '] ' + String(e?.stack ?? '').split('\n').slice(0, 3).join(' | ')}); }
  write(OUT + '/andamento.json', new TextEncoder().encode(JSON.stringify({results, errors})));
};
const write = (path, bytes) => { const id = native('fsBegin', path, 'w'); for (let i = 0; i < bytes.length; i += 600000) { let s = ''; for (const b of bytes.subarray(i, i + 600000)) s += String.fromCharCode(b); native('fsChunk', id, btoa(s)); } native('fsEnd', id, false); };
const photo = async name => { await wait(700); write(`${OUT}/foto-${name}`, new Uint8Array(0)); await until(() => !native('fsStat', `${OUT}/foto-${name}`).exists, 'foto ' + name, 20000).catch(() => {}); };
const assert = (value, text) => { if (!value) throw new Error(text); };
native('fsMkdir', OUT, true);

// The system's pickers: "save" lands in the output folder.
const port = webkit.messageHandlers.gcp, post = port.postMessage.bind(port);
let saveName = '';
port.postMessage = message => {
  const input = JSON.parse(message.payload);
  const answer = v => setTimeout(() => window.__gcpNative.receive(JSON.stringify({type: 'resolve', id: message.id, ok: true, v})), 0);
  if (message.method === 'save') { saveName = `${OUT}/${input.name}`; return answer(saveName); }
  if (message.method === 'folder') return answer(OUT);
  if (message.method === 'share') return answer(true);
  return post(message);
};
const gcp = window.gcp, DOCS = '/gcp/files/teste';
const workspace = () => gcp.getWorkspace();
const current = async () => { const w = await workspace(); return w.documents.find(d => d.id === w.activeDocumentId); };
const stem = path => path.split('/').pop().replace(/\.\w+$/, '');
const open = async path => { await gcp.openFiles([path]); return until(async () => { const d = await current(); return d && stem(d.name) === stem(path) && d; }, 'documento aberto'); };
// How much of a page has something on it: a conversion that yields blank pages is a failure.
const ink = async (from = 0) => { const canvas = await until(() => document.querySelector('.page-sheet:not(.loading) canvas'), 'página na tela'); await wait(800); const c = document.createElement('canvas'); c.width = 200; c.height = 280; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 200, 280); x.drawImage(canvas, 0, 0, 200, 280); const d = x.getImageData(0, from, 200, 280 - from).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 215 || d[i + 1] < 215) n++; return n / 56000; };
const click = (selector, text) => { const el = [...document.querySelectorAll(selector)].find(e => !text || e.textContent.includes(text)); if (!el) throw new Error(`não encontrado: ${selector} ${text ?? ''}`); el.click(); return el; };
const head = bytes => new TextDecoder('latin1').decode(bytes.subarray(0, 5));
const quick = GCP_MODE === 'rapido';

await check('ambiente', async () => {
  assert(crypto.randomUUID, 'sem randomUUID'); assert(crypto.subtle, 'sem crypto.subtle');
  const info = native('info');
  return JSON.stringify({secure: isSecureContext, ...info, size: [innerWidth, innerHeight], dpr: devicePixelRatio});
});
await check('worker do PDF.js', async () => {
  const name = native('fsReaddir', '/android_asset/www/assets').find(f => /^pdf\.worker/.test(f.name)).name, url = new URL('./assets/' + name, document.baseURI).href;
  const answer = await fetch(url), type = answer.headers.get('content-type'), size = (await answer.arrayBuffer()).byteLength;
  const worker = new Worker(url, {type: 'module'});
  const said = await new Promise(done => { worker.onmessage = e => done('mensagem ' + JSON.stringify(e.data).slice(0, 120)); worker.onerror = e => done(`erro ${e.message} ${e.filename}:${e.lineno}`); worker.postMessage({sourceName: 'main', targetName: 'worker', action: 'test', data: new Uint8Array(1)}); setTimeout(() => done('silêncio'), 30000); });
  worker.terminate(); assert(said.startsWith('mensagem'), said); return `${type} ${size} ${said}`;
});
await check('primeira tela com permissões', async () => { await until(() => document.querySelector('.modal-backdrop .button.primary'), 'primeira janela', 15000); await photo('00-tema'); if (!document.querySelector('.permission-list')) click('.modal-backdrop .button.primary'); await until(() => document.querySelector('.permission-list'), 'janela de permissões', 15000); assert(document.querySelectorAll('.modal-backdrop').length === 1, 'janelas empilhadas'); const n = document.querySelectorAll('.permission-list li').length; await photo('01-permissoes'); click('.modal-footer .button.primary'); await until(() => !document.querySelector('.modal-backdrop'), 'janela fechada', 5000); return n + ' itens'; });
await photo('02-inicio');
await check('abrir PDF', async () => { const d = await open(`${DOCS}/relatorio-cultural.pdf`); const letters = await ink(30); await photo('03-documento'); assert(letters > .002, 'as letras da página não apareceram: ' + letters); return d.name; });
await check('editar texto na interface', async () => {
  const before = (await current()).revision;
  click('.ribbon-tabs button', 'Editar');
  const box = await until(() => [...document.querySelectorAll('.page-sheet .source-box.text')][1], 'parágrafos editáveis');
  // A tap as the system delivers it: the finger down and up, then the mouse events that follow a touch.
  const r = box.getBoundingClientRect(), at = {bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0}, finger = {...at, pointerId: 41, pointerType: 'touch', isPrimary: true};
  box.dispatchEvent(new PointerEvent('pointerdown', {...finger, buttons: 1})); await wait(60); box.dispatchEvent(new PointerEvent('pointerup', {...finger, buttons: 0}));
  for (const type of ['mousedown', 'mouseup', 'click']) (document.elementFromPoint(at.clientX, at.clientY) ?? box).dispatchEvent(new MouseEvent(type, at));
  // Large screens edit on the page; phones and narrow windows open a sheet with the text.
  const editor = await until(() => document.querySelector('.m-text-sheet textarea, .source-editor-content'), 'editor de parágrafo', 10000);
  if (editor.tagName === 'TEXTAREA') {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(editor, 'Relatório editado no aparelho'); editor.dispatchEvent(new Event('input', {bubbles: true}));
    await photo('04-edicao'); click('.m-text-actions .button.primary');
  } else {
    await wait(300); editor.focus(); document.execCommand('selectAll'); document.execCommand('insertText', false, 'Relatório editado no aparelho');
    await photo('04-edicao');
    editor.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true}));
  }
  await until(async () => (await current()).revision > before, 'revisão nova');
  const d = await current(), objects = await gcp.getSourceObjects(d.id, d.pages[0].id);
  assert(objects.paragraphs.some(p => p.text.includes('editado no aparelho')), 'texto não mudou: ' + objects.paragraphs.map(p => p.text).slice(0, 3).join(' / '));
  await wait(1500); await photo('04b-editado');
  return objects.paragraphs[1]?.text;
});
if (GCP_EXTERNAL) await check('salvar em arquivo de fora do aplicativo', async () => {
  const d = await open(GCP_EXTERNAL); await gcp.applyOperation(d.id, {type: 'rotate', pages: [0], degrees: 90}, d.revision);
  const path = await gcp.saveDocument(d.id); assert(path?.startsWith('/saf/'), 'caminho ' + path); return path;
});
for (const file of ['projeto.docx', 'orcamento.xlsx', 'apresentacao.pptx', 'notas.txt', 'nota.xml']) await check('converter ' + file, async () => {
  const d = await open(`${DOCS}/${file}`), bytes = await gcp.getComparisonPdf(d.id);
  assert(head(bytes) === '%PDF-', 'não é PDF'); write(`${OUT}/${file}.pdf`, bytes);
  const filled = await ink(), expected = {'projeto.docx': 4, 'orcamento.xlsx': 2, 'apresentacao.pptx': 2, 'notas.txt': 2, 'nota.xml': 1}[file];
  if (file === 'projeto.docx') await photo('05-word');
  assert(d.pages.length === expected, `${d.pages.length} páginas em vez de ${expected}`); assert(filled > .004, 'página quase em branco: ' + filled);
  return `${d.pages.length} páginas, ${(filled * 100).toFixed(1)}% preenchida`;
});
await check('reconhecer texto (OCR)', async () => {
  const d = await open(`${DOCS}/digitalizado.pdf`); await gcp.runOcr(d.id);
  const bytes = await gcp.getComparisonPdf(d.id); write(`${OUT}/ocr.pdf`, bytes);
  const stats = await gcp.documentStats(d.id); assert(stats.words >= 8, `só ${stats.words} palavras`); return stats.words + ' palavras';
}, 300000);
if (!quick) {
  let id;
  await check('formulário, marca-dágua, ocultação', async () => {
    const d = await open(`${DOCS}/relatorio-cultural.pdf`); id = d.id;
    await gcp.addFormField(id, d.pages[0].id, {type: 'text', rect: {x: 60, y: 450, w: 200, h: 24, width: 200, height: 24}});
    await gcp.applyDocumentTool(id, {kind: 'watermark', text: 'CÓPIA', opacity: .2, rotation: 45, color: '#7140e6', behind: false});
    return 'tarjas: ' + await gcp.applyDocumentTool(id, {kind: 'redact', find: 'Oficina', fill: '#000000'});
  });
  for (const format of ['pdf', 'docx', 'xlsx', 'pptx', 'png', 'txt', 'image-pdf']) await check('exportar ' + format, async () => { const path = await gcp.exportDocument(id, {format, mode: 'editable', dpi: 110}); assert(path, 'sem arquivo'); return String(path); });
  await check('compactar', async () => { const r = await gcp.compressPreview(id, {level: 'medium', metadata: false, bookmarks: false, attachments: false, comments: false}); assert(r.size > 0, 'vazio'); return JSON.stringify(r); });
  await check('proteger com senha', async () => { const path = await gcp.protectDocument(id, {openPassword: 'teste123', permissionsPassword: 'dono123', printing: 'high', changes: 'none', copy: false, encryption: 'aes-256'}); assert(path, 'sem arquivo'); return path; });
  await check('PDF/A', async () => { const r = await gcp.savePdfA(id, '2b'); assert(r?.path, 'sem arquivo ' + JSON.stringify(r)); return JSON.stringify(r); });
  await check('marcadores', async () => { await gcp.editBookmarks(id, {type: 'add', title: 'Início', page: 0}); const list = await gcp.listBookmarks(id); assert(list.length === 1, 'sem marcador'); });
  await check('exportar EPUB', async () => { const a = await gcp.analyzeEpub(id); const path = await gcp.exportEpub(id, {title: 'Teste', author: 'GCP', language: 'pt-BR', chapters: a.chapters}); assert(path, 'sem arquivo'); return path; });
  await check('chave de IA guardada no Keychain', async () => { const c = await gcp.getAiConfig(); const s = await gcp.saveAiConfig({...c, key: 'chave-de-teste'}); assert(s.hasKey, 'não guardou'); await gcp.saveAiConfig({...c, key: ''}); });
  await check('backup com senha', async () => { const path = await gcp.exportBackup({}, 'senha-segura-1'); assert(path, 'sem arquivo'); await gcp.importBackup({}, 'senha-segura-1', path); return path; });
  await check('dicionário', async () => { const r = await gcp.lookupSynonyms('cultura', 'pt'); assert(r.meanings.length, 'vazio'); return r.meanings[0].words.slice(0, 4).join(', '); });
  await check('imprimir (prévia)', async () => { const r = await gcp.printPreview(id, [0]); assert(r.length === 1, 'sem prévia'); });
  await check('consulta de versão no GitHub', async () => { try { return JSON.stringify(await gcp.checkUpdates())?.slice(0, 200) ?? 'sem novidade'; } catch (e) { if (errors.some(x => /limitou as consultas/.test(x))) return 'o GitHub respondeu, com limite de consultas para esta máquina'; throw e; } });
}
await check('livro EPUB', async () => { await gcp.openFiles([`${DOCS}/livro.epub`]); await until(() => document.querySelector('.book-reader'), 'leitor'); await photo('06-livro'); });
await check('voltar com o gesto da borda', async () => { for (let i = 0; i < 4 && document.querySelector('.book-reader'); i++) { window.__gcpNative.receive(JSON.stringify({type: 'event', name: 'back', value: {}})); await wait(600); } assert(!document.querySelector('.book-reader'), 'o leitor não fechou'); });
await check('quadrinho CBZ', async () => { await gcp.openFiles([`${DOCS}/quadrinho.cbz`]); await until(() => document.querySelector('.comic-stage img, .comic-stage canvas'), 'página do quadrinho'); await photo('07-quadrinho'); for (let i = 0; i < 4 && document.querySelector('.comic-stage'); i++) { window.__gcpNative.receive(JSON.stringify({type: 'event', name: 'back', value: {}})); await wait(600); } });
await photo('08-final');
return JSON.stringify({results, errors, fim: true});
