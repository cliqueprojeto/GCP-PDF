import {createHash} from 'node:crypto';
import {spawn, type ChildProcessWithoutNullStreams} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {privateDirectory} from './pdfcraft-sidecar';
import type {ParagraphEdit} from '../shared/types';
import {reflowText, softBreaks} from '../shared/reflow';
import {planFit, type Box, type FitItem, type Measure, type Scene} from './text-fit';

/** Paragraph/object positions as the engine reports them: points from the top-left of the page as
 * displayed with its own /Rotate. */
export interface EngineParagraph {index: number; text: string; rect: [number, number, number, number]; size: number; font: string}
export interface EngineImage {index: number; rect: [number, number, number, number]}
/** What the page gives an edit: its free space, its own rotation and what to do when the text stays tight. */
export interface EditSpace {scene: Scene; rotation: number; onCrowded?: () => void}
/** The engine rewrites text with offsets in the page's own axes (up is positive); the app works in displayed
 * points, right and down. */
export function pageOffset(rotation: number, dx: number, dy: number) {
 switch (((rotation % 360) + 360) % 360) { case 90: return {dx: dy, dy: dx}; case 180: return {dx: -dx, dy}; case 270: return {dx: -dy, dy: -dx}; default: return {dx, dy: -dy}; }
}
const sameBox = (a: unknown, b: Box, slack = .6) => Array.isArray(a) && a.length === 4 && a.every((v, i) => Math.abs(Number(v) - b[i]!) <= slack);
type Open = {doc: number; file: string; used: number};
const CALL_TIMEOUT = 60_000;
const MAX_OPEN = 4;

/** One long-lived `pdfcraft-cli mcp` process. Source PDFs stay open between calls, so listing a
 * page or editing a paragraph costs milliseconds instead of a process start per action. */
/** UTF-8 byte ranges of the given lines of `text`, as the engine's `ranges` expect, with their spacing. */
export function lineRanges(text: string, lines: {line: number; charSpacing: number}[]) {
 const rows = text.split('\n'), out: {range: [number, number]; char_spacing: number}[] = [];
 let offset = 0;
 rows.forEach((row, i) => {
  const size = Buffer.byteLength(row, 'utf8'), wanted = lines.find(l => l.line === i);
  if (wanted && size) out.push({range: [offset, offset + size], char_spacing: wanted.charSpacing});
  offset += size + 1;
 });
 return out;
}
const lineCount = (text: unknown) => (typeof text === 'string' ? text.replace(/\n+$/, '').split('\n').length : 1);
/** Tells whether a selection still points at the same things. It comes from what the page holds, not from the
 * engine's own counter, which starts again whenever a file is reopened: after Undo, for instance. */
function pageStamp(list: any): number {
 const seen = (list?.objects ?? []).map((o: any) => [o.kind, o.index, ...(Array.isArray(o.rect) ? o.rect.map((v: number) => Math.round(v)) : [])].join(',')).join(';');
 return parseInt(createHash('sha256').update(seen).digest('hex').slice(0, 12), 16);
}
export class PdfCraftSession {
 private child?: ChildProcessWithoutNullStreams;
 private root?: string;
 private starting?: Promise<void>;
 private buffer = '';
 private nextId = 0;
 private waiting = new Map<number, {resolve: (value: any) => void; reject: (error: Error) => void; timer: NodeJS.Timeout}>();
 private open = new Map<string, Open>();
 private queue: Promise<unknown> = Promise.resolve();
 private files = 0;
 constructor(private executable: () => string) {}

 private serial<T>(task: () => Promise<T>): Promise<T> { const run = this.queue.then(task); this.queue = run.catch(() => {}); return run; }
 private fail(error: Error) {
  for (const pending of this.waiting.values()) { clearTimeout(pending.timer); pending.reject(error); }
  // The copies the ended process held are no longer anyone's: remove them rather than keep them until exit.
  if (this.root) for (const entry of this.open.values()) void rm(path.join(this.root, entry.file), {force: true}).catch(() => {});
  this.waiting.clear(); this.open.clear(); this.child = undefined; this.starting = undefined;
 }
 private start(): Promise<void> {
  if (this.child) return Promise.resolve();
  this.starting ??= (async () => {
   this.root ??= await mkdtemp(path.join(tmpdir(), 'gcp-pdf-engine-'));
   await privateDirectory(this.root);
   const child = spawn(this.executable(), ['mcp', '--root', this.root], {cwd: this.root, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']});
   this.child = child;
   child.stdout.setEncoding('utf8');
   child.stdout.on('data', (chunk: string) => {
    this.buffer += chunk;
    for (let at = this.buffer.indexOf('\n'); at >= 0; at = this.buffer.indexOf('\n')) {
     const line = this.buffer.slice(0, at).trim(); this.buffer = this.buffer.slice(at + 1);
     if (!line) continue;
     let message: any; try { message = JSON.parse(line); } catch { continue; }
     const pending = this.waiting.get(message.id); if (!pending) continue;
     this.waiting.delete(message.id); clearTimeout(pending.timer);
     if (message.error) pending.reject(new Error(String(message.error.message ?? 'Falha no motor de edição.'))); else pending.resolve(message.result);
    }
   });
   child.stderr.resume();
   child.on('exit', () => { if (this.child === child) this.fail(new Error('O motor de edição foi encerrado. Tente novamente.')); });
   child.on('error', error => { if (this.child === child) this.fail(new Error('Não foi possível iniciar o motor de edição de texto.', {cause: error})); });
   await this.rpc('initialize', {protocolVersion: '2025-06-18', capabilities: {}, clientInfo: {name: 'GCP-PDF', version: '0.2'}});
   child.stdin.write(JSON.stringify({jsonrpc: '2.0', method: 'notifications/initialized'}) + '\n');
  })().catch(error => { this.fail(error instanceof Error ? error : new Error(String(error))); throw error; });
  return this.starting;
 }
 private rpc(method: string, params: unknown): Promise<any> {
  const child = this.child; if (!child) return Promise.reject(new Error('O motor de edição não está ativo.'));
  const id = ++this.nextId;
  return new Promise((resolve, reject) => {
   const timer = setTimeout(() => { this.waiting.delete(id); child.kill(); reject(new Error('O motor de edição não respondeu a tempo. O documento foi preservado.')); }, CALL_TIMEOUT);
   this.waiting.set(id, {resolve, reject, timer});
   child.stdin.write(JSON.stringify({jsonrpc: '2.0', id, method, params}) + '\n');
  });
 }
 private async call(name: string, args: Record<string, unknown>): Promise<any> {
  const result = await this.rpc('tools/call', {name, arguments: args});
  const text = result?.content?.find((item: any) => item.type === 'text')?.text ?? '';
  if (result?.isError) throw new Error(portuguese(text,name), {cause: text});
  try { return JSON.parse(text); } catch { return text; }
 }
 /** A tool call whose refusal keeps the engine's own words as `cause`, for callers that tell causes apart. */
 private rpcTool(name: string, args: Record<string, unknown>) { return this.call(name, args); }
 /** Opens (or reuses) the engine document holding source `base`. */
 private async document(base: string, bytes: () => Uint8Array): Promise<Open> {
  await this.start();
  const known = this.open.get(base);
  if (known) { known.used = Date.now(); return known; }
  while (this.open.size >= MAX_OPEN) {
   const [oldest, entry] = [...this.open.entries()].sort((a, b) => a[1].used - b[1].used)[0]!;
   this.open.delete(oldest);
   await this.call('doc_close', {doc: entry.doc, discard_changes: true}).catch(() => {});
   await rm(path.join(this.root!, entry.file), {force: true}).catch(() => {});
  }
  const file = `fonte-${++this.files}.pdf`;
  await writeFile(path.join(this.root!, file), bytes(), {flag: 'wx', mode: 0o600});
  const opened = await this.call('doc_open', {path: file});
  if (!opened?.editable) throw new Error(opened?.read_only_reason ? `Este PDF não permite edição: ${opened.read_only_reason}` : 'Este PDF não permite edição de texto.');
  const entry = {doc: Number(opened.doc), file, used: Date.now()};
  this.open.set(base, entry); return entry;
 }
 /** Saves the engine document in place (incremental) and returns its new bytes. The engine copy now
  * represents `nextBase`; callers register the new base id with `rekey`. */
 private async commit(base: string, entry: Open): Promise<Uint8Array> {
  try { await this.call('doc_save', {doc: entry.doc}); }
  catch (error) { this.open.delete(base); await this.call('doc_close', {doc: entry.doc, discard_changes: true}).catch(() => {}); throw error; }
  return new Uint8Array(await readFile(path.join(this.root!, entry.file)));
 }
 /** Drops an engine copy whose saved bytes were not accepted, so it is never reused as `base`. */
 forget(base: string) { return this.serial(async () => { const entry = this.open.get(base); if (!entry) return; this.open.delete(base); await this.call('doc_close', {doc: entry.doc, discard_changes: true}).catch(() => {}); await rm(path.join(this.root!, entry.file), {force: true}).catch(() => {}); }); }
 get folder() { if (!this.root) throw new Error('O motor de edição não está ativo.'); return this.root; }
 rekey(from: string, to: string) { const entry = this.open.get(from); if (entry) { this.open.delete(from); this.open.set(to, entry); } }
 objects(base: string, bytes: () => Uint8Array, page: number): Promise<{generation: number; paragraphs: EngineParagraph[]; images: EngineImage[]}> {
  return this.serial(async () => {
   const entry = await this.document(base, bytes);
   const [paragraphs, objects] = await Promise.all([this.call('text_paragraphs', {doc: entry.doc, page: page + 1}), this.call('object_list', {doc: entry.doc, page: page + 1})]);
   const rect = (value: unknown): [number, number, number, number] => { if (!Array.isArray(value) || value.length !== 4 || value.some(n => typeof n !== 'number' || !Number.isFinite(n))) throw new Error('O motor retornou uma posição inválida.'); return value as [number, number, number, number]; };
   return {
    generation: pageStamp(objects),
    paragraphs: (paragraphs?.paragraphs ?? []).map((p: any): EngineParagraph => ({index: Number(p.paragraph) - 1, text: String(p.editor_text ?? p.text ?? ''), rect: rect(p.rect), size: Number(p.size) || 12, font: String(p.font ?? '')})),
    images: (objects?.objects ?? []).filter((o: any) => o.kind === 'image').map((o: any): EngineImage => ({index: Number(o.index), rect: rect(o.rect)})),
   };
  });
 }
 /** Rewrites one paragraph, or the paragraphs of one visual block. The space grows with the text; `dx` and
  * `dy` are displayed points, right and down. */
 editParagraph(base: string, bytes: () => Uint8Array, page: number, edit: ParagraphEdit, space: EditSpace) {
  return this.serial(async () => {
   const entry = await this.document(base, bytes), at = {doc: entry.doc, page: page + 1};
   const [listed, objects] = await Promise.all([this.call('text_paragraphs', at), this.call('object_list', at)]);
   if (edit.members && pageStamp(objects) !== edit.generation) throw new Error('A página mudou desde a seleção. Selecione o bloco novamente.');
   const members = edit.members ?? [{paragraph: edit.paragraph, dx: undefined, align: undefined, text: edit.text, width: edit.width, charSpacing: edit.charSpacing, scale: edit.scale}];
   const plans = members.map(member => {
    const source = listed.paragraphs?.find((p: any) => Number(p.paragraph) === member.paragraph + 1);
    if (!source || !Array.isArray(source.rect) || source.rect.length !== 4 || !source.rect.every(Number.isFinite)) throw new Error('O bloco mudou. Selecione o texto novamente.');
    const original = String(source.editor_text ?? source.text ?? ''), args: Record<string, unknown> = {};
    for (const key of ['size', 'bold', 'italic', 'underline', 'color', 'align', 'font'] as const) if (edit[key] !== undefined) args[key] = edit[key];
    if (edit.lineSpacing !== undefined) args.line_spacing = edit.lineSpacing;
    if (edit.charSpacing !== undefined) args.char_spacing = edit.charSpacing;
    const tracked = !edit.members && typeof edit.text === 'string' ? edit.trackedLines ?? [] : [];
    if (member.text !== undefined) args.text = tracked.length ? member.text : reflowText(original, member.text);
    // A new width, or justifying, makes the whole paragraph flow again, not only its printed rows.
    else if (member.width !== undefined || edit.align === 'justify') {
     const flowed = reflowText(original, original);
     // The engine keeps the printed rows while the words are the same; a final break, which leaves no trace, frees them.
     if (flowed !== original) args.text = `${flowed}\n`;
    }
    if (member.width !== undefined) args.width = member.width;
    if (member.align !== undefined && args.align === undefined) args.align = member.align;
    const edited = Object.keys(args).length > 0;
    // The engine rewrites tracked or scaled text with neither unless told: keep what the page printed.
    // Untouched members stay byte-identical: spacing only travels with a rewrite.
    if (edited || !edit.members) {
     if (member.charSpacing !== undefined && edit.charSpacing === undefined) args.char_spacing = member.charSpacing;
     if (member.scale !== undefined) args.scale = member.scale * 100;
    }
    if (tracked.length) args.ranges = lineRanges(String(args.text), tracked);
    return {number: member.paragraph + 1, source, original, args, edited: Object.keys(args).length > 0, box: source.rect as Box, dx: (edit.dx ?? 0) + (member.dx ?? 0), dy: edit.dy ?? 0};
   });
   const items = plans.map((p): FitItem => ({key: p.number, size: Number(p.args.size ?? p.source.size) || 12, lines: lineCount(p.original), flows: softBreaks(p.original.replace(/\n+$/, '').split('\n')).length > 0, edited: p.edited,
    box: [p.box[0] + p.dx, p.box[1] + p.dy, p.box[2] + p.dx, p.box[3] + p.dy],
    ...(p.args.width !== undefined ? {width: Number(p.args.width)} : {}), ...(edit.size !== undefined ? {fixedSize: true} : {}), ...(p.args.align !== undefined ? {fixedAnchor: true} : {})}));
   const numbers = new Set(plans.map(p => p.number));
   const others = [...(listed.paragraphs ?? []).filter((p: any) => !numbers.has(Number(p.paragraph))), ...(objects.objects ?? []).filter((o: any) => o.kind !== 'text')]
    .map((o: any) => o.rect).filter((r: any): r is Box => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite));
   // Measured with the engine's own font metrics, on the very text it will write.
   const measure: Measure = async (key, extra) => {
    const plan = plans.find(p => p.number === key)!, text = String(plan.args.text ?? plan.original), style: Record<string, unknown> = {};
    for (const name of ['font', 'bold', 'italic', 'char_spacing', 'scale'] as const) if (plan.args[name] !== undefined) style[name] = plan.args[name];
    const ranges = plan.args.ranges ?? (Object.keys(style).length && text ? [{range: [0, Buffer.byteLength(text, 'utf8')], ...style}] : undefined);
    const size = extra.size ?? edit.size;
    const layout = await this.call('text_edit_layout', {...at, paragraph: key, text, ...(extra.width !== undefined ? {width: extra.width} : {}), ...(size !== undefined ? {size} : {}), ...(ranges ? {ranges} : {})});
    const draft = layout?.draft_rect;
    if (!Array.isArray(draft) || draft.length !== 4 || !draft.every(Number.isFinite)) throw new Error('Não foi possível conferir o espaço do texto. O PDF foi preservado.');
    return {width: Math.abs(draft[2] - draft[0]), height: Math.abs(draft[3] - draft[1])};
   };
   const fit = await planFit(items, others, space.scene, measure, edit.height !== undefined ? {bottom: Math.min(...items.map(i => i.box[1])) + edit.height} : {});
   if (!fit) throw new Error('O texto ultrapassaria o fim da página, mesmo com a letra um pouco menor. Continue em outra página ou reduza o texto. O PDF foi preservado.');
   const steps = plans.map(plan => {
    const place = fit.placements.find(p => p.key === plan.number)!, dx = place.dx + plan.dx, dy = place.dy + plan.dy;
    const args = {...plan.args, ...(place.width !== undefined ? {width: place.width} : {}), ...(place.size !== undefined ? {size: place.size} : {}), ...(place.align && plan.args.align === undefined ? {align: place.align} : {})} as Record<string, unknown>;
    const shifted = Math.abs(dx) > .05 || Math.abs(dy) > .05;
    if (plan.edited && shifted) Object.assign(args, pageOffset(space.rotation, dx, dy));
    return {...plan, args, dx, dy, shifted};
   });
   const rewrites = steps.filter(s => s.edited), shifts = steps.filter(s => !s.edited && s.shifted);
   if (!edit.members) {
    try { await this.call('text_edit', {...at, paragraph: steps[0]!.number, ...steps[0]!.args}); }
    catch (error) { throw new Error(`Não foi possível aplicar a edição: ${error instanceof Error ? error.message : error}`); }
    const written = await this.commit(base, entry);
    if (fit.crowded) space.onCrowded?.();
    return written;
   }
   // All member rewrites happen in a disposable copy. A refusal midway cannot contaminate the persistent
   // source session or the next retry; the store accepts one revision for the whole block.
   const write = (native: boolean) => this.copy(bytes(), async ({doc, save, call}) => {
    const here = {doc, page: page + 1};
    let current = await call('text_paragraphs', here);
    for (const s of steps) {
     const found = current.paragraphs?.find((p: any) => Number(p.paragraph) === s.number);
     if (!found || String(found.editor_text ?? found.text) !== s.original || !sameBox(found.rect, s.box, .05)) throw new Error('O bloco mudou. Selecione o texto novamente.');
    }
    let numbered = rewrites.map(s => ({number: s.number, args: s.args}));
    if (native && shifts.length) {
     // Moving keeps the printed letters exactly as they are; the lowest goes first, into free space.
     for (const s of [...shifts].sort((a, b) => b.box[1] - a.box[1])) {
      const list = await call('object_list', here), target = list.objects?.find((o: any) => o.kind === 'text' && sameBox(o.rect, s.box));
      if (!target) return false;
      await call('object_move', {...here, generation: list.generation, objects: [{kind: 'text', index: target.index}], offset: [s.dx, s.dy]});
     }
     current = await call('text_paragraphs', here);
     const again = rewrites.map(s => ({number: Number(current.paragraphs?.find((p: any) => String(p.editor_text ?? p.text) === s.original && sameBox(p.rect, s.box))?.paragraph), args: s.args}));
     // Moved text may have joined another paragraph for the engine: rewrite in place instead.
     if (again.some(s => !Number.isFinite(s.number))) return false;
     numbered = again;
    } else for (const s of shifts) {
     const member = members.find(m => m.paragraph + 1 === s.number)!;
     numbered.push({number: s.number, args: {...pageOffset(space.rotation, s.dx, s.dy), ...(member.charSpacing !== undefined ? {char_spacing: member.charSpacing} : {}), ...(member.scale !== undefined ? {scale: member.scale * 100} : {})}});
    }
    for (const s of numbered.sort((a, b) => b.number - a.number)) await call('text_edit', {...here, paragraph: s.number, ...s.args});
    await save();
    return true;
   });
   let saved = await write(true);
   if (saved.result === false) saved = await write(false);
   if (!saved.bytes) throw new Error('Não foi possível salvar o bloco. O PDF foi preservado.');
   // Do not rekey the untouched persistent document to the edited bytes.
   await this.call('doc_close', {doc: entry.doc, discard_changes: true});
   this.open.delete(base);
   await rm(path.join(this.root!, entry.file), {force: true}).catch(() => {});
   if (fit.crowded) space.onCrowded?.();
   return saved.bytes;
  });
 }
 moveObjects(base: string, bytes: () => Uint8Array, page: number, input: {generation: number; objects: {kind: 'text' | 'image'; index: number}[]; dx: number; dy: number}) {
  return this.serial(async () => {
   const entry = await this.document(base, bytes);
   const list = await this.call('object_list', {doc: entry.doc, page: page + 1});
   if (pageStamp(list) !== input.generation) throw new Error('A página mudou desde a seleção. Selecione o elemento novamente.');
   try { await this.call('object_move', {doc: entry.doc, page: page + 1, generation: list.generation, objects: input.objects, offset: [input.dx, input.dy]}); }
   catch (error) { throw new Error(`Não foi possível mover: ${error instanceof Error ? error.message : error}`); }
   return this.commit(base, entry);
  });
 }
 /** Takes whole paragraphs off the page. Everything else, frames and pictures included, stays where it is. */
 removeText(base: string, bytes: () => Uint8Array, page: number, input: {generation: number; paragraphs: number[]}) {
  return this.serial(async () => {
   const entry = await this.document(base, bytes), at = {doc: entry.doc, page: page + 1};
   const objects = await this.call('object_list', at);
   if (pageStamp(objects) !== input.generation) throw new Error('A página mudou desde a seleção. Selecione o bloco novamente.');
   const saved = await this.copy(bytes(), async ({doc, save, call}) => {
    // From the last to the first: removing one renumbers those after it.
    for (const index of [...input.paragraphs].sort((a, b) => b - a)) await call('text_edit', {doc, page: page + 1, paragraph: index + 1, text: ''});
    await save();
   }).catch((error) => { throw new Error(`Não foi possível excluir o texto: ${error instanceof Error ? error.message : error}`); });
   if (!saved.bytes) throw new Error('Não foi possível excluir o texto. O PDF foi preservado.');
   await this.call('doc_close', {doc: entry.doc, discard_changes: true});
   this.open.delete(base);
   await rm(path.join(this.root!, entry.file), {force: true}).catch(() => {});
   return saved.bytes;
  });
 }
 /** Lays out an XFA form (as Acrobat would) and turns it into an ordinary PDF form with its values. */
 staticForm(bytes: Uint8Array) {
  return this.serial(async () => {
   await this.start();
   const input = `xfa-${++this.files}.pdf`, output = `xfa-${this.files}-padrao.pdf`;
   await writeFile(path.join(this.root!, input), bytes, {flag: 'wx', mode: 0o600});
   let doc: number | undefined;
   try {
    doc = Number((await this.call('doc_open', {path: input}))?.doc);
    const fields = await this.call('form_fields', {doc});
    await this.call('xfa_to_static', {doc});
    await this.call('doc_save', {doc, path: output});
    return {bytes: new Uint8Array(await readFile(path.join(this.root!, output))), fields: Number(fields?.count ?? 0)};
   } finally {
    if (doc) await this.call('doc_close', {doc, discard_changes: true}).catch(() => {});
    await rm(path.join(this.root!, input), {force: true}).catch(() => {});
    await rm(path.join(this.root!, output), {force: true}).catch(() => {});
   }
  });
 }
 /** Acrobat-style "PDF Optimizer": writes a smaller copy with the given image and discard settings. */
 optimize(bytes: Uint8Array, options: Record<string, unknown>) {
  return this.serial(async () => {
   await this.start();
   const input = `otimizar-${++this.files}.pdf`, output = `otimizar-${this.files}-saida.pdf`;
   await writeFile(path.join(this.root!, input), bytes, {flag: 'wx', mode: 0o600});
   let doc: number | undefined;
   try {
    doc = Number((await this.call('doc_open', {path: input}))?.doc);
    await this.call('doc_optimize', {doc, path: output, ...options});
    return new Uint8Array(await readFile(path.join(this.root!, output)).catch(() => Buffer.from(bytes)));
   } finally {
    if (doc) await this.call('doc_close', {doc, discard_changes: true}).catch(() => {});
    await rm(path.join(this.root!, input), {force: true}).catch(() => {});
    await rm(path.join(this.root!, output), {force: true}).catch(() => {});
   }
  });
 }
 /** A decrypted copy of a protected PDF, or null when the password does not open it. Other failures (a
  * damaged file, the engine missing) are errors, so a wrong password is never confused with them. */
 unlock(bytes: Uint8Array, password: string) {
  return this.serial(async () => {
   await this.start();
   const input = `protegido-${++this.files}.pdf`, output = `protegido-${this.files}-aberto.pdf`;
   await writeFile(path.join(this.root!, input), bytes, {flag: 'wx', mode: 0o600});
   let doc: number | undefined;
   try {
    let opened: any;
    try { opened = await this.rpcTool('doc_open', {path: input, password}); }
    catch (error) { if (/password|senha|encrypt/i.test(String(error instanceof Error ? error.cause ?? error.message : error))) return null; throw error; }
    doc = Number(opened?.doc);
    await this.call('doc_unprotect', {doc});
    await this.call('doc_save', {doc, path: output});
    return new Uint8Array(await readFile(path.join(this.root!, output)));
   } finally {
    if (doc) await this.call('doc_close', {doc, discard_changes: true}).catch(() => {});
    await rm(path.join(this.root!, input), {force: true}).catch(() => {});
    await rm(path.join(this.root!, output), {force: true}).catch(() => {});
   }
  });
 }
 /** Runs tools on a private copy of `bytes`; `output` is the copy's save path. The open documents are untouched. */
 onCopy<T>(bytes: Uint8Array, run: (ctx: {doc: number; output: string; call: (name: string, args: Record<string, unknown>) => Promise<any>}) => Promise<T>) {
  return this.serial(()=>this.copy(bytes,run));
 }
 private async copy<T>(bytes: Uint8Array, run: (ctx: {doc: number; output: string; /** Appends the changes to the file, the only way the engine saves a signed PDF. */ save: () => Promise<void>; call: (name: string, args: Record<string, unknown>) => Promise<any>}) => Promise<T>) {
   await this.start();
   const input = `copia-${++this.files}.pdf`, output = `copia-${this.files}-saida.pdf`;
   await writeFile(path.join(this.root!, input), bytes, {flag: 'wx', mode: 0o600});
   let doc: number | undefined;
   try {
    doc = Number((await this.call('doc_open', {path: input}))?.doc);
    let saved = output;
    const result = await run({doc, output, save: async () => { await this.call('doc_save', {doc}); saved = input; }, call: (name, args) => this.call(name, args)});
    const written = await readFile(path.join(this.root!, saved)).then(b => new Uint8Array(b)).catch(() => undefined);
    return {result, bytes: written};
   } finally {
    if (doc) await this.call('doc_close', {doc, discard_changes: true}).catch(() => {});
    await rm(path.join(this.root!, input), {force: true}).catch(() => {});
    await rm(path.join(this.root!, output), {force: true}).catch(() => {});
   }
 }
 /** Adds a form field to a source page (rect in the page's displayed top-left points). */
 /** Edits one original image (number from page_images/object_list): move, crop, rotate, flip, replace or delete.
  * `resize` maps the visible box to a new box and moves the full placement accordingly (clipped images keep their crop). */
 imageEdit(base: string, bytes: () => Uint8Array, page: number, args: Record<string, unknown> & {image: number; action: string; from?: number[]; to?: number[]}) {
  return this.serial(async () => {
   const entry = await this.document(base, bytes);
   const {from, to, ...rest} = args;
   if (rest.action === 'resize' && from && to) {
    const list = await this.call('page_images', {doc: entry.doc, page: page + 1});
    const found = (list?.images ?? []).find((i: any) => Number(i.image) === Number(args.image));
    if (!found) throw new Error('A imagem não foi encontrada nesta página.');
    const [fx0, fy0, fx1, fy1] = found.rect as number[], sx = (to[2]! - to[0]!) / ((from[2]! - from[0]!) || 1), sy = (to[3]! - to[1]!) / ((from[3]! - from[1]!) || 1);
    const map = (x: number, y: number) => [to[0]! + (x - from[0]!) * sx, to[1]! + (y - from[1]!) * sy];
    rest.action = 'move'; rest.rect = [...map(fx0!, fy0!), ...map(fx1!, fy1!)];
   }
   try { await this.call('image_edit', {doc: entry.doc, page: page + 1, ...rest}); }
   catch (error) { throw new Error(`Não foi possível editar a imagem: ${error instanceof Error ? error.message : error}`); }
   return this.commit(base, entry);
  });
 }
 /** Writes an original raster image to `file` (inside the engine folder) without changing the document. */
 imageSave(base: string, bytes: () => Uint8Array, page: number, image: number, file: string) {
  return this.serial(async () => { const entry = await this.document(base, bytes); return this.call('image_save', {doc: entry.doc, page: page + 1, image, path: file}); });
 }
 addField(base: string, bytes: () => Uint8Array, page: number, args: Record<string, unknown>) {
  return this.serial(async () => {
   const entry = await this.document(base, bytes);
   const added = await this.call('form_add_field', {doc: entry.doc, page: page + 1, ...args});
   return {name: String(added?.field ?? ''), bytes: await this.commit(base, entry)};
  });
 }
 setFieldProps(base: string, bytes: () => Uint8Array, page: number, args: Record<string, unknown>) {
  return this.serial(async () => {
   const entry = await this.document(base, bytes);
   try { await this.call('form_set_props', {doc: entry.doc, ...args}); }
   catch (error) { throw new Error(`Não foi possível alterar o campo: ${error instanceof Error ? error.message : error}`); }
   return this.commit(base, entry);
  });
 }
 fieldActions(base: string, bytes: () => Uint8Array, page: number, field: string, actions: Record<string, unknown>[]) {
  return this.serial(async () => {
   const entry = await this.document(base, bytes);
   try { await this.call('form_set_actions', {doc: entry.doc, field, actions}); }
   catch (error) { throw new Error(`Não foi possível definir a ação do botão: ${error instanceof Error ? error.message : error}`); }
   return this.commit(base, entry);
  });
 }
 fieldImage(base: string, bytes: () => Uint8Array, page: number, field: string, image: Uint8Array, extension: string) {
  return this.serial(async () => {
   const entry = await this.document(base, bytes), file = `campo-${++this.files}${extension}`;
   await writeFile(path.join(this.root!, file), image, {flag: 'wx', mode: 0o600});
   try { await this.call('form_set_image', {doc: entry.doc, field, path: file}); }
   catch (error) { throw new Error(`Não foi possível colocar a imagem no campo: ${error instanceof Error ? error.message : error}`); }
   finally { await rm(path.join(this.root!, file), {force: true}).catch(() => {}); }
   return this.commit(base, entry);
  });
 }
 /** Every bookmark of a source, as the engine's tree (pages are 1-based source pages). */
 bookmarks(base: string, bytes: () => Uint8Array) {
  return this.serial(async () => {
   const entry = await this.document(base, bytes), all: any[] = [];
   for (let offset: number | null = 0, guard = 0; offset !== null && guard < 50; guard++) { const page = await this.call('bookmark_list', {doc: entry.doc, offset, limit: 1000}); all.push(...(page?.bookmarks ?? [])); offset = typeof page?.next === 'number' ? page.next : null; }
   return all;
  });
 }
 /** One bookmark change (or a list of adds), saved as a new revision of the source. */
 bookmarkEdit(base: string, bytes: () => Uint8Array, steps: {tool: string; args: Record<string, unknown>}[]) {
  return this.serial(async () => {
   const entry = await this.document(base, bytes);
   for (const step of steps) await this.call(step.tool, {doc: entry.doc, ...step.args});
   return this.commit(base, entry);
  });
 }
 /** Finds and creates the blanks of a printed form on the given source pages. */
 detectFields(base: string, bytes: () => Uint8Array, pages: number[]) {
  return this.serial(async () => {
   const entry = await this.document(base, bytes);
   const found = await this.call('form_detect_fields', {doc: entry.doc, pages: pages.map(p => p + 1), add: true});
   const count = Array.isArray(found?.fields) ? found.fields.length : Number(found?.count ?? 0);
   return {count, bytes: count ? await this.commit(base, entry) : bytes()};
  });
 }
 /** Adds trusted certificates (a .p7b bundle or .cer files) to the validation trust list of the running engine. */
 trustBundle(bundle: Uint8Array) {
  return this.serial(async () => {
   await this.start();
   const name = `raizes-${++this.files}.p7b`, file = path.join(this.root!, name);
   try { await writeFile(file, bundle, {flag: 'wx', mode: 0o600}); return await this.call('sign_trust', {paths: [name]}); }
   finally { await rm(file, {force: true}).catch(() => {}); }
  });
 }
 certificates() { return this.serial(async () => { await this.start(); return process.platform==='win32'?this.call('sign_windows_ids', {}):process.platform==='darwin'?this.call('sign_keychain_ids', {}):{ids:[]}; }); }
 async dispose() {
  const child = this.child; this.fail(new Error('O motor de edição foi encerrado.'));
  if (child) { child.stdin.end(); setTimeout(() => child.kill(), 1500).unref(); }
  if (this.root) await rm(this.root, {recursive: true, force: true, maxRetries: 3, retryDelay: 200}).catch(() => {});
 }
}
/** The engine reports in English; the app shows Portuguese only. Known causes get a clear message; anything
 * else a generic one (the original text goes to the log for diagnosis). */
const ENGINE_MESSAGES: [RegExp, string][] = [
 [/password|encrypt/i, 'o documento está protegido por senha ou criptografado'],
 [/read[- ]?only|not editable|permission/i, 'o documento não permite esta alteração (somente leitura ou permissões restritas)'],
 [/stale|generation|changed since/i, 'a página mudou desde a última leitura; tente de novo'],
 [/no (such )?field|field .*not found|unknown field/i, 'o campo de formulário não foi encontrado'],
 [/no (such )?page|page .*out of range|invalid page/i, 'a página indicada não existe'],
 [/(image|picture).*not found|no (such )?image/i, 'a imagem não foi encontrada nesta página'],
 [/paragraph.*(not found|out of range)|no (such )?paragraph/i, 'o parágrafo não foi encontrado; a página pode ter mudado'],
 [/text.?outline clip|clipp?ed by text/i, 'a imagem está recortada pelo contorno de um texto e não pode ser alterada assim'],
 [/font|glyph/i, 'a fonte do texto não tem todos os caracteres necessários'],
 [/signature|signed|certificate|pkcs|private key/i, 'o certificado digital não pôde ser usado (verifique o token/cartão e o PIN)'],
 [/cancel/i, 'a operação foi cancelada'],
 [/not found|no such file|cannot open|could not open/i, 'o arquivo não foi encontrado ou não pôde ser aberto'],
 [/too large|too many|limit/i, 'o conteúdo excede o limite suportado'],
 [/invalid|malformed|corrupt|unexpected/i, 'o PDF ou o pedido tem dados inválidos'],
];
function portuguese(text: string,tool?:string) {
 if (!text) return 'O motor de edição recusou a operação.';
 if(tool==='sign_document'&&/password|pkcs|pfx|decrypt|certificate|private key/i.test(text))return 'Não foi possível usar o certificado digital. Confira o arquivo A1 e sua senha ou a autorização do certificado no sistema.';
 if (/[ãçéêíóõú]/i.test(text) && !/\b(the|is|not|cannot)\b/i.test(text)) return text;
 console.warn('[GCP-PDF] motor:', text);
 const hit = ENGINE_MESSAGES.find(([re]) => re.test(text));
 return hit ? `Não foi possível concluir: ${hit[1]}.` : 'O motor de edição não conseguiu concluir esta operação neste PDF.';
}

