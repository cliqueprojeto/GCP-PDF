import { decorate } from './docx-flow';
import type { PDFPageProxy } from 'pdfjs-dist/types/src/display/api';
import { pageRuns, reconcileOcr, spacesIn, vectorShapes, type FontContext, type Run, type VectorShape } from './word-layout';
import {strokes} from './table-geometry';

/** A page read as a grid, the way desktop converters rebuild tables: the edges of filled cells and
 * ruling lines become columns and rows; cells that one rectangle covers (and no line divides) are
 * merged; text and fill colour belong to the cell that contains them. Coordinates are page points
 * (top-left origin). */
export interface GridPart { text: string; bold: boolean; italic: boolean; color: string; size: number; /** Its own family: a cell may mix a semibold figure with regular text. */font: string; script?: 'super' | 'sub'; link?: string; underline?: boolean; strike?: boolean }
export interface GridText { parts: GridPart[]; text: string; font: string; size: number; bold: boolean; italic: boolean; color: string; align: 'left' | 'center' | 'right' | 'justify'; /** Alignment of each paragraph, when they differ (a label on the left over a figure on the right). */ aligns?: ('left' | 'center' | 'right')[]; valign: 'top' | 'middle' | 'bottom'; inset?: number; /** Space above the text inside its cell, in points. */insetTop?: number; /** One line wider than its cell: it spills over the empty cells beside it, as in a spreadsheet. */overflow?: boolean }
export interface GridEdge { color: string; width: number }
export interface GridRegion { row: number; col: number; rows: number; cols: number; fill?: string; page?: boolean; text?: GridText; borders?: { top?: GridEdge; right?: GridEdge; bottom?: GridEdge; left?: GridEdge } }
export interface PageGrid { xs: number[]; ys: number[]; regions: GridRegion[]; width: number; height: number; tables: { row: number; col: number; rows: number; cols: number }[] }

const TOLERANCE = 3;
function cluster(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b), out: number[] = [];
  for (const v of sorted) if (!out.length || v - out[out.length - 1]! > TOLERANCE) out.push(v); else out[out.length - 1] = (out[out.length - 1]! + v) / 2;
  return out;
}
const snap = (edges: number[], v: number) => edges.reduce((best, e, i) => (Math.abs(e - v) < Math.abs(edges[best]! - v) ? i : best), 0);

/** Text of one cell: lines by baseline, joined into paragraphs the way the cell wraps them. A flowing
 * document (`flow`) also keeps the blank lines between paragraphs and recognizes justified text. */
export function cellText(runs: Run[], box: { x: number; y: number; width: number; height: number }, flow = false, keepLines = false): GridText | undefined {
  if (!runs.length) return undefined;
  const sorted = [...runs].sort((a, b) => a.baseline - b.baseline || a.x - b.x), lines: Run[][] = [];
  for (const run of sorted) { const line = lines.find((l) => Math.abs(l[0]!.baseline - run.baseline) < run.size * 0.4); if (line) line.push(run); else lines.push([run]); }
  // Formatted pieces in reading order, so partly bold or coloured cells keep their look (Excel rich text).
  const parts: GridPart[] = [], push = (text: string, run: Run) => { const last = parts.at(-1); if (last && last.bold === run.bold && last.italic === run.italic && last.color === run.color && last.size === run.size && last.script === run.script && last.link === run.link && !last.underline === !run.underline && !last.strike === !run.strike && last.font === run.font) last.text += text; else parts.push({ text, bold: run.bold, italic: run.italic, color: run.color, size: run.size, font: run.font, ...(run.script ? { script: run.script } : {}), ...(run.link ? { link: run.link } : {}), ...(run.underline ? { underline: true } : {}), ...(run.strike ? { strike: true } : {}) }); };
  const texts: string[] = [];
  // In a flowing document a line that stops well short of the cell's text edge was ended on purpose
  // (form lines like "Nome:", "CPF:"); only lines that reach it wrapped.
  const lineEnd = (line: Run[]) => Math.max(...line.map((r) => r.x + r.width)), widest = Math.max(...lines.map(lineEnd)), textLeft = Math.min(...runs.map((r) => r.x));
  const paragraphs: Run[][][] = [[]], look = (line: Run[]) => { const keys = new Set(line.filter((r) => r.text.trim()).map((r) => `${r.bold}|${r.italic}|${Math.round(r.size * 4)}`)); return keys.size === 1 ? [...keys][0]! : null; };
  lines.forEach((line, li) => {
    line.sort((a, b) => a.x - b.x);
    if (li) {
      const gap = line[0]!.baseline - lines[li - 1]![0]!.baseline, size = lines[li - 1]![0]!.size, first = line.map((r) => r.text).join('').trim();
      // A bullet, a clearly larger gap or a line ending a sentence/label starts a new paragraph; wrapped lines join with a space.
      // The previous line ended on purpose when this line's first word would still have fitted after it.
      const head = line[0]!, firstWord = head.width * (head.text.trim().split(/\s+/)[0]!.length / Math.max(1, head.text.trim().length));
      const room = box.x + box.width - (textLeft - box.x) - lineEnd(lines[li - 1]!);
      // A clearly different text size (a big figure over its caption) is a new paragraph too.
      const breakLine = keepLines || /^[✓✔•▪●◦‣\-–—*]/.test(first) || gap > size * 1.75 || Math.abs(line[0]!.size - size) > Math.max(line[0]!.size, size) * 0.3 || /[:;]$/.test(texts[li - 1]!) || room > firstWord + size * 0.3 || (flow && lineEnd(lines[li - 1]!) < widest - size * 4)
        // A label over its value: two lines, each in a look of its own.
        || (!!look(line) && !!look(lines[li - 1]!) && look(line) !== look(lines[li - 1]!));
      // A gap of two or more line pitches held blank lines.
      const blanks = flow && gap > size * 1.75 ? Math.min(3, Math.max(1, Math.round(gap / (size * 1.22)) - 1)) : 0;
      if (breakLine) for (let k = 0; k <= blanks; k++) paragraphs.push([]);
      { const last = parts.at(-1), plain = { ...line[0]!, script: undefined, link: undefined, underline: undefined, strike: undefined }; push(breakLine ? '\n'.repeat(1 + blanks) : ' ', last ? { ...plain, bold: last.bold, italic: last.italic, color: last.color, size: last.size, font: last.font, script: last.script, link: last.link, underline: last.underline, strike: last.strike } : plain); }
    }
    paragraphs.at(-1)!.push(line);
    let lineText = '';
    line.forEach((run, i) => { const prev = line[i - 1], gap = prev ? run.x - (prev.x + prev.width) : 0, piece = ((i && (run.space || gap > run.size * 0.15) && !/^\s/.test(run.text) ? ' '.repeat(flow ? spacesIn(gap, run.size * 0.25) : 1) : '') + run.text).replace(i ? /$^/ : /^\s+/, ''); lineText += piece; push(i === line.length - 1 ? piece.trimEnd() : piece, run); });
    texts.push(lineText.trim());
  });
  const text = parts.map((p) => p.text).join('');
  const left = Math.min(...runs.map((r) => r.x)), right = Math.max(...runs.map((r) => r.x + r.width));
  const top = Math.min(...runs.map((r) => r.baseline - r.size * 0.8)), bottom = Math.max(...runs.map((r) => r.baseline + r.size * 0.2));
  const gapL = left - box.x, gapR = box.x + box.width - right, gapT = top - box.y, gapB = box.y + box.height - bottom;
  // Wrapped paragraphs fill the width; only a clearly narrower block with equal margins is centred.
  const narrow = right - left < box.width * 0.75;
  const align = narrow && Math.abs(gapL - gapR) < Math.max(4, box.width * 0.08) && gapL > 6 ? 'center' : narrow && gapR < gapL * 0.5 && gapL > 12 ? 'right' : 'left';
  // Justified: in flowing text, wrapped lines (all but each paragraph's last) end at the same right edge.
  const ends = lines.map((line) => Math.max(...line.map((r) => r.x + r.width))), wrapped = ends.filter((_, i) => i < lines.length - 1 && !!texts[i] && !/[:;.]$/.test(texts[i]!));
  const justified = flow && align === 'left' && wrapped.length >= 2 && wrapped.filter((e) => right - e < Math.max(1.5, runs[0]!.size * 0.15)).length >= wrapped.length * 0.8;
  const base = align === 'left' ? 'left' as const : align, aligns = paragraphs.map((own) => {
    if (base !== 'left' || own.length !== 1) return base;
    const before = Math.min(...own[0]!.map((r) => r.x)) - box.x, after = box.x + box.width - lineEnd(own[0]!);
    return before > 12 && after < 10 && after < before * 0.35 && before > gapL + 8 ? 'right' as const : base;
  });
  const valign = Math.abs(gapT - gapB) < Math.max(4, box.height * 0.15) ? 'middle' : gapB < gapT * 0.5 ? 'bottom' : 'top';
  // The cell's font is the one most of its characters use; bullets and ticks often come from symbol fonts.
  const weight = new Map<string, number>(), symbol = /wingdings|webdings|symbol|dingbat|zapf/i;
  for (const r of runs) if (!symbol.test(r.font) && r.text.trim().length > 1) weight.set(r.font, (weight.get(r.font) ?? 0) + r.text.length);
  const main = runs.find((r) => r.font === [...weight].sort((a, b) => b[1] - a[1])[0]?.[0]) ?? runs.find((r) => !symbol.test(r.font)) ?? sorted[0]!;
  const size = Math.max(...runs.filter((r) => r.font === main.font).map((r) => r.size));
  const chars = (pick: (r: Run) => boolean) => runs.filter(pick).reduce((n, r) => n + r.text.length, 0);
  return { parts, text, font: main.font, size, bold: chars((r) => r.bold) > chars(() => true) / 2, italic: main.italic, color: main.color, align: justified ? 'justify' : align, ...(!justified && new Set(aligns).size > 1 ? { aligns } : {}), valign, inset: gapL, insetTop: Math.max(0, gapT), ...(lines.length === 1 && right > box.x + box.width + 1 ? { overflow: true } : {}) };
}

/** Reads the grid of a page; null when the page has no ruled or filled structure to build on. */
export async function pageGrid(page: PDFPageProxy, fonts?: FontContext, /** Gradient areas as one colour, for formats that cannot hold the drawing. */ washes: { box: VectorShape['box']; color: string }[] = []): Promise<PageGrid | null> {
  const viewport = page.getViewport({ scale: 1 }), width = viewport.width, height = viewport.height, area = width * height;
  const [vector, words] = await Promise.all([vectorShapes(page), pageRuns(page, fonts)]);
  // Letters drawn as outlines under OCR text are text, not filled cells.
  const { shapes } = reconcileOcr(vector, words).vector;
  const parsed=strokes(shapes),{runs,segments}=decorate(words,parsed.segments);
  const fills=[...washes,...parsed.shades].map(s=>({...s,page:s.box.width*s.box.height>area*.9}));
  // A path may contain every border of a row. Parse its subpaths once, as Word and the editor do,
  // rather than mistaking the entire path's bounding box for one cell or discarding its borders.
  const rules:VectorShape[]=segments.filter(s=>!s.invisible).map(s=>({segments:[],box:s.horizontal?{x:s.from,y:s.at,width:s.to-s.from,height:0}:{x:s.at,y:s.from,width:0,height:s.to-s.from},stroke:{color:s.color,alpha:1,width:s.width,dash:false}}));
  const cells = fills.filter((f) => !f.page && f.box.width >= 2.5 && f.box.height >= 2.5);
  if (cells.length + rules.length < 3) return null;
  const xs = cluster([0, width, ...cells.flatMap((f) => [f.box.x, f.box.x + f.box.width]), ...rules.filter((r) => r.box.width < 1.5).map((r) => r.box.x)]).filter((x) => x >= -1 && x <= width + 1);
  const ys = cluster([0, height, ...cells.flatMap((f) => [f.box.y, f.box.y + f.box.height]), ...rules.filter((r) => r.box.height < 1.5).map((r) => r.box.y)]).filter((y) => y >= -1 && y <= height + 1);
  if (xs.length < 4 || ys.length < 4) return null;
  // Text above and below the drawn structure has no lines to separate it: each printed line gets a row of
  // its own there, as a spreadsheet lists text, instead of sharing one tall cell.
  const drawn = [...cells.map((f) => [f.box.y, f.box.y + f.box.height]), ...rules.map((r) => [r.box.y, r.box.y + r.box.height])].sort((a, b) => a[0]! - b[0]!), structure: { top: number; bottom: number }[] = [];
  // A tall gap between two drawn parts is text of its own too: paragraphs between a heading's box and a table.
  for (const [top, bottom] of drawn as [number, number][]) { const last = structure.at(-1); if (last && top - last.bottom < 60) last.bottom = Math.max(last.bottom, bottom); else structure.push({ top, bottom }); }
  const loose = new Set<number>(), bands: { top: number; bottom: number; first: { top: number; bottom: number }; runs: Run[] }[] = [];
  for (const run of [...runs].filter((r) => r.text.trim() && !structure.some((s) => r.baseline >= s.top - 1 && r.baseline - r.size * 0.7 <= s.bottom + 1)).sort((a, b) => a.baseline - b.baseline)) {
    const top = run.baseline - run.size * 0.8, bottom = run.baseline + run.size * 0.22, last = bands.at(-1);
    // Compared with the row's first piece: columns printed a little out of step must not chain into one tall row.
    if (last && Math.min(bottom, last.first.bottom) - Math.max(top, last.first.top) > Math.min(bottom - top, last.first.bottom - last.first.top) * 0.35) { last.top = Math.min(last.top, top); last.bottom = Math.max(last.bottom, bottom); last.runs.push(run); }
    else bands.push({ top, bottom, first: { top, bottom }, runs: [run] });
  }
  // Text columns: a white gutter running through several rows in a row keeps its sides in separate cells.
  const gutters: { at: number; top: number; bottom: number }[] = [];
  let open: { from: number; to: number; rows: typeof bands }[] = [];
  const close = (g: typeof open[number]) => { if (g.rows.length >= 3) gutters.push({ at: (g.from + g.to) / 2, top: g.rows[0]!.top, bottom: g.rows.at(-1)!.bottom }); };
  for (const [i, band] of bands.entries()) {
    const line = [...band.runs].sort((a, b) => a.x - b.x), gaps: { from: number; to: number }[] = [];
    let reach = -Infinity;
    for (const r of line) { if (Number.isFinite(reach) && r.x - reach > r.size * 0.9) gaps.push({ from: reach, to: r.x }); reach = Math.max(reach, r.x + r.width); }
    if (i && band.top - bands[i - 1]!.bottom > 40) { open.forEach(close); open = []; }
    const next: typeof open = [], used = new Set<number>();
    for (const g of open) {
      const at = gaps.findIndex((o) => Math.min(o.to, g.to) - Math.max(o.from, g.from) > 6);
      if (at < 0) { close(g); continue; }
      used.add(at); next.push({ from: Math.max(gaps[at]!.from, g.from), to: Math.min(gaps[at]!.to, g.to), rows: [...g.rows, band] });
    }
    gaps.forEach((g, k) => { if (!used.has(k)) next.push({ ...g, rows: [band] }); });
    open = next;
  }
  open.forEach(close);
  for (const g of gutters) if (!xs.some((x) => Math.abs(x - g.at) <= TOLERANCE)) xs.push(g.at);
  xs.sort((a, b) => a - b);
  for (const [i, band] of bands.entries()) {
    const previous = bands[i - 1], edge = previous && band.top - previous.bottom < 40 ? (previous.bottom + band.top) / 2 : band.top - 1;
    for (const y of [edge, ...(bands[i + 1] && bands[i + 1]!.top - band.bottom < 40 ? [] : [band.bottom + 1])]) if (!ys.some((v) => Math.abs(v - y) <= TOLERANCE)) { ys.push(y); loose.add(y); }
  }
  ys.sort((a, b) => a - b);
  const R = ys.length - 1, C = xs.length - 1;
  // The fill painted last over each grid cell (page backgrounds count, so margins keep the page colour).
  const owner: number[][] = Array.from({ length: R }, () => Array(C).fill(-1));
  const all = fills;
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const cx = (xs[c]! + xs[c + 1]!) / 2, cy = (ys[r]! + ys[r + 1]!) / 2;
    for (let i = all.length - 1; i >= 0; i--) { const b = all[i]!.box; if (cx >= b.x && cx <= b.x + b.width && cy >= b.y && cy <= b.y + b.height) { owner[r]![c] = i; break; } }
  }
  const covered = (r: { box: VectorShape['box'] }, along: 'x' | 'y', at: number, from: number, to: number) => along === 'x'
    ? Math.abs(r.box.x - at) <= TOLERANCE && r.box.y <= from + TOLERANCE && r.box.y + r.box.height >= to - TOLERANCE
    : Math.abs(r.box.y - at) <= TOLERANCE && r.box.x <= from + TOLERANCE && r.box.x + r.box.width >= to - TOLERANCE;
  // A wall separates two neighbouring grid cells when different fills own them or a rule runs between them.
  const wallRight = (r: number, c: number) => owner[r]![c] !== owner[r]![c + 1] || rules.some((x) => covered(x, 'x', xs[c + 1]!, ys[r]!, ys[r + 1]!)) || gutters.some((g) => Math.abs(g.at - xs[c + 1]!) <= TOLERANCE && (ys[r]! + ys[r + 1]!) / 2 > g.top && (ys[r]! + ys[r + 1]!) / 2 < g.bottom);
  const wallBelow = (r: number, c: number) => loose.has(ys[r + 1]!) || owner[r]![c] !== owner[r + 1]![c] || rules.some((x) => covered(x, 'y', ys[r + 1]!, xs[c]!, xs[c + 1]!));
  // Text belongs to the grid cell holding the centre of each run.
  const textAt: Run[][][] = Array.from({ length: R }, () => Array.from({ length: C }, () => []));
  // A phrase stays whole: pieces of one line that follow each other (a bold label, then italic, then plain
  // text) with no drawn rule between them belong to the cell where the phrase starts, even when the
  // file paints every cell's background separately.
  const cellOf = (run: Run) => [Math.min(R - 1, Math.max(0, snapCell(ys, run.baseline - run.size * 0.35))), Math.min(C - 1, Math.max(0, snapCell(xs, run.x + Math.min(run.width, run.size * 2) / 2)))] as const;
  const ruled = (from: number, to: number, baseline: number, size: number) => rules.some((x) => x.box.width < 1.5 && x.box.x > from - 0.5 && x.box.x < to + 0.5 && x.box.y <= baseline - size * 0.5 && x.box.y + x.box.height >= baseline);
  // Lines by baseline with a tolerance (pieces of one line differ by a fraction of a point), each read left to right.
  const textLines: Run[][] = [];
  for (const run of [...runs].filter((run) => run.text.trim()).sort((a, b) => a.baseline - b.baseline)) { const line = textLines.at(-1); if (line && Math.abs(line[0]!.baseline - run.baseline) < run.size * 0.4) line.push(run); else textLines.push([run]); }
  let previous: Run | undefined, start: readonly [number, number] | undefined;
  for (const run of textLines.flatMap((line) => line.sort((a, b) => a.x - b.x))) {
    const joins = previous && Math.abs(previous.baseline - run.baseline) < run.size * 0.4 && run.x - (previous.x + previous.width) < Math.max(run.size, previous.size) * 0.8 && run.x >= previous.x && !ruled(previous.x + previous.width, run.x + Math.min(run.width, run.size), run.baseline, run.size);
    const at = joins && start ? start : cellOf(run);
    textAt[at[0]]![at[1]]!.push(run); previous = run; start = at;
  }
  const taken: boolean[][] = Array.from({ length: R }, () => Array(C).fill(false)), regions: GridRegion[] = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    if (taken[r]![c]) continue;
    let cols = 1, rows = 1;
    while (c + cols < C && !taken[r]![c + cols] && !wallRight(r, c + cols - 1)) cols++;
    grow: while (r + rows < R) {
      for (let k = 0; k < cols; k++) { if (taken[r + rows]![c + k] || wallBelow(r + rows - 1, c + k) || (k < cols - 1 && wallRight(r + rows, c + k))) break grow; }
      if (c + cols < C && !wallRight(r + rows, c + cols - 1)) break;
      if (c > 0 && !wallRight(r + rows, c - 1)) break;
      rows++;
    }
    const runsIn = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, k) => textAt[r + i]![c + k]!)).flat(2);
    // Empty stretches (page margins, gaps) are not merged: only cells that hold text or a cell fill.
    if (!runsIn.length && (owner[r]![c]! < 0 || all[owner[r]![c]!]!.page)) { cols = 1; rows = 1; }
    for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) taken[r + i]![c + k] = true;
    const box = { x: xs[c]!, y: ys[r]!, width: xs[c + cols]! - xs[c]!, height: ys[r + rows]! - ys[r]! }, own = owner[r]![c]!;
    const fill = own >= 0 ? all[own]!.color : undefined;
    const edge = (along: 'x' | 'y', at: number, from: number, to: number): GridEdge | undefined => { const rule = rules.find((x) => covered(x, along, at, from, to)); return rule?.stroke ? { color: rule.stroke.color, width: rule.stroke.width } : undefined; };
    const borders = { top: edge('y', box.y, box.x, box.x + box.width), bottom: edge('y', box.y + box.height, box.x, box.x + box.width), left: edge('x', box.x, box.y, box.y + box.height), right: edge('x', box.x + box.width, box.y, box.y + box.height) };
    regions.push({ row: r, col: c, rows, cols, borders: Object.values(borders).some(Boolean) ? borders : undefined, fill: fill && fill !== '#ffffff' ? fill : undefined, page: own >= 0 && all[own]!.page, text: cellText(runsIn.length ? runsIn : [], box) });
  }
  // Tables: the bounding box of the non-page cells and rules, for formats that keep the rest as layout.
  // A rule standing alone (a cutting line, one under a title) belongs to the page, not to the table.
  const uprights = rules.filter((r) => r.box.width < 1.5 && r.box.height > 1.5), framing = uprights.length || cells.length ? rules.filter((r) => r.box.height > 1.5 || uprights.some((u) => u.box.x >= r.box.x - TOLERANCE && u.box.x <= r.box.x + r.box.width + TOLERANCE && u.box.y <= r.box.y + TOLERANCE && u.box.y + u.box.height >= r.box.y - TOLERANCE) || cells.some((f) => f.box.x < r.box.x + r.box.width && f.box.x + f.box.width > r.box.x && r.box.y >= f.box.y - TOLERANCE && r.box.y <= f.box.y + f.box.height + TOLERANCE)) : rules;
  const xsT = [...cells.flatMap((f) => [f.box.x, f.box.x + f.box.width]), ...framing.map((r) => r.box.x), ...framing.map((r) => r.box.x + r.box.width)];
  const ysT = [...cells.flatMap((f) => [f.box.y, f.box.y + f.box.height]), ...framing.map((r) => r.box.y), ...framing.map((r) => r.box.y + r.box.height)];
  const tables = xsT.length ? [{ col: snap(xs, Math.min(...xsT)), row: snap(ys, Math.min(...ysT)), cols: Math.max(1, snap(xs, Math.max(...xsT)) - snap(xs, Math.min(...xsT))), rows: Math.max(1, snap(ys, Math.max(...ysT)) - snap(ys, Math.min(...ysT))) }] : [];
  return { xs, ys, regions, width, height, tables };
}
/** Index of the grid track containing v. */
function snapCell(edges: number[], v: number) { let i = 0; while (i < edges.length - 2 && v > edges[i + 1]!) i++; return i; }

/** The ruled/filled table area of a grid as a self-contained table (for Word and PowerPoint, where the
 * rest of the page stays as positioned layout). Cell rows/cols are relative to the table. */
export interface GridTable { x: number; y: number; width: number; height: number; colW: number[]; rowH: number[]; cells: GridRegion[] }
export function tableOf(grid: PageGrid): GridTable | null {
  const t = grid.tables[0];
  if (!t || t.rows < 1 || t.cols < 1) return null;
  const cells = grid.regions.filter((r) => r.row >= t.row && r.col >= t.col && r.row + r.rows <= t.row + t.rows && r.col + r.cols <= t.col + t.cols).map((r) => ({ ...r, row: r.row - t.row, col: r.col - t.col }));
  // Every grid cell of the area must belong to exactly one region, or the table would not be rectangular.
  const count = cells.reduce((n, r) => n + r.rows * r.cols, 0);
  if (count !== t.rows * t.cols || !cells.some((c) => c.text)) return null;
  const xs = grid.xs.slice(t.col, t.col + t.cols + 1), ys = grid.ys.slice(t.row, t.row + t.rows + 1);
  return { x: xs[0]!, y: ys[0]!, width: xs.at(-1)! - xs[0]!, height: ys.at(-1)! - ys[0]!, colW: xs.slice(1).map((x, i) => x - xs[i]!), rowH: ys.slice(1).map((y, i) => y - ys[i]!), cells };
}
/** Whether a box lies within the table (with a small margin for strokes). */
export const insideTable = (t: GridTable, box: { x: number; y: number; width: number; height: number }) => box.x >= t.x - 3 && box.y >= t.y - 3 && box.x + box.width <= t.x + t.width + 3 && box.y + box.height <= t.y + t.height + 3;
