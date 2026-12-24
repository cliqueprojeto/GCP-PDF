/**
 * WebKit on iPhone and iPad does not read `@page` when an app prints, and its print layout picks a scale of its own
 * for each document. So the pages of the documents the converters generate (Word, Excel, PowerPoint, text, fiscal XML;
 * see src/main/*-html.ts) are laid out here, at 96 px per inch like Chromium: the content flows through columns the
 * size of the printable area, side by side, and the app draws each sheet as a vector PDF page (ios/App/HtmlPdf.swift).
 */
export interface PageBox {width: number; height: number; top: number; right: number; bottom: number; left: number}
export interface PrintJob {html: string; box: PageBox; /** Drawn over the first page alone, on the whole paper. */ firstPage?: string}

const UNIT: Record<string, number> = {pt: 1, px: .75, in: 72, cm: 72 / 2.54, mm: 72 / 25.4, pc: 12};
const PAPER: Record<string, [number, number]> = {a3: [297, 420], a4: [210, 297], a5: [148, 210], b4: [250, 353], b5: [176, 250], letter: [215.9, 279.4], legal: [215.9, 355.6], ledger: [279.4, 431.8]};
function points(value: string | undefined): number | null {
  const m = /^(-?[\d.]+)(pt|px|in|cm|mm|pc)?$/.exec((value ?? '').trim());
  return m ? Number(m[1]) * (m[2] ? UNIT[m[2]]! : UNIT.px!) : null;
}

type Rule = {name: string; first: boolean; body: string};
export function pageRules(html: string): Rule[] {
  return [...html.matchAll(/@page\s*([\w-]*)\s*(:[\w-]+)?\s*\{([^}]*)\}/g)].map(m => ({name: m[1]!, first: m[2] === ':first', body: m[3]!}));
}
/** Paper and margins of a named page (or the unnamed one), later rules completing earlier ones. */
export function pageBox(rules: Rule[], name = ''): PageBox {
  const box: PageBox = {width: PAPER.a4![0] * UNIT.mm!, height: PAPER.a4![1] * UNIT.mm!, top: 0, right: 0, bottom: 0, left: 0};
  for (const rule of [...rules.filter(r => !r.name), ...rules.filter(r => name && r.name === name)]) {
    if (rule.first) continue;
    for (const declaration of rule.body.split(';')) {
      const at = declaration.indexOf(':'), property = declaration.slice(0, at).trim().toLowerCase(), words = declaration.slice(at + 1).trim().toLowerCase().split(/\s+/);
      if (property === 'size') {
        const paper = words.map(w => PAPER[w]).find(Boolean), numbers = words.map(points).filter((n): n is number => n !== null);
        if (paper) [box.width, box.height] = paper.map(n => n * UNIT.mm!) as [number, number];
        else if (numbers.length) [box.width, box.height] = [numbers[0]!, numbers[1] ?? numbers[0]!];
        if (words.includes('landscape') !== box.width > box.height && (words.includes('landscape') || words.includes('portrait'))) [box.width, box.height] = [box.height, box.width];
      } else if (property === 'margin') {
        const [top = 0, right = top, bottom = top, left = right] = words.map(w => points(w) ?? 0);
        Object.assign(box, {top, right, bottom, left});
      } else if (/^margin-(top|right|bottom|left)$/.test(property)) box[property.slice(7) as 'top'] = points(words[0]) ?? 0;
    }
  }
  return box;
}

/** Runs in the page to be drawn, after fonts and images. Sheet n takes the area (n × width, 0, width, height), in CSS pixels. */
function layOut(box: PageBox): {pages: number; width: number; height: number} {
  // WebKit cuts line heights to whole pixels: laid out four times larger, the cut is too small to move a line. The
  // measures themselves are multiplied, because iPhone and iPad ignore CSS `zoom` in part of the text.
  const zoom = 4, px = zoom * 96 / 72;
  const larger = (css: string) => css.split(/(url\([^)]*\)|"[^"]*"|'[^']*')/).map((part, i) => i % 2 ? part : part.replace(/(^|[\s:,(+*/-])(\d*\.?\d+)(pt|px|mm|cm|in|pc)\b/g, (_, before: string, n: string, unit: string) => before + Number(n) * zoom + unit)).join('');
  for (const style of document.querySelectorAll('style')) style.textContent = larger(style.textContent ?? '');
  for (const element of document.querySelectorAll('[style]')) if (!element.closest('svg') || element.tagName.toLowerCase() === 'svg') element.setAttribute('style', larger(element.getAttribute('style')!));
  // The engine's own defaults, given in pixels, come before the document's rules and so give way to them.
  const defaults = document.createElement('style'); defaults.textContent = `html{font-size:${16 * zoom}px}body{margin:${8 * zoom}px}td,th{padding:${zoom}px}table{border-spacing:${2 * zoom}px}`; document.head.prepend(defaults);
  for (const image of document.querySelectorAll('img')) if (!image.style.width && !image.style.height) image.style.width = image.naturalWidth * zoom + 'px';
  const body = document.body, look = getComputedStyle(body);
  // On screen a "page" break does nothing: in this flow it is the next column.
  const turn = (style: CSSStyleDeclaration) => { for (const side of ['break-before', 'break-after']) if (/^(page|always|left|right)$/.test(style.getPropertyValue(side))) style.setProperty(side, 'column', style.getPropertyPriority(side)); };
  const rules = (list: CSSRuleList) => { for (const rule of list) { if ('style' in rule) turn(rule.style as CSSStyleDeclaration); if ('cssRules' in rule) rules(rule.cssRules as CSSRuleList); } };
  for (const sheet of document.styleSheets) try { rules(sheet.cssRules); } catch { /* a sheet from elsewhere has no breaks of ours */ }
  const fixed = [...body.querySelectorAll<HTMLElement>('*')].filter(element => {
    turn(element.style);
    // WebKit breaks twice at an empty block (Word's page break): the break goes to the paragraph it opens, or to
    // a line of its own when there is text before it.
    if (element.style.breakAfter === 'column' && !element.hasChildNodes()) {
      const parent = element.parentElement!;
      if (parent !== body && parent.tagName !== 'SECTION' && parent.firstChild === element) { parent.style.breakBefore = 'column'; element.remove(); return false; }
      element.style.breakAfter = 'auto'; element.style.breakBefore = 'column';
    }
    return getComputedStyle(element).position === 'fixed';
  });
  const flow = document.createElement('div'), content = document.createElement('div');
  // The body's own spacing belongs to the content, once, and not to each sheet.
  for (const side of ['Top', 'Right', 'Bottom', 'Left'] as const) content.style[`padding${side}`] = parseFloat(look[`margin${side}`]) + parseFloat(look[`padding${side}`]) + 'px';
  content.append(...body.childNodes); flow.append(content); body.append(flow);
  for (const element of fixed) element.remove();
  const plain = 'margin:0!important;padding:0!important;border:0!important;';
  document.documentElement.style.cssText += plain + '-webkit-text-size-adjust:100%!important;text-size-adjust:100%!important;overflow:visible!important;';
  body.style.cssText += plain + 'width:auto!important;height:auto!important;';
  const width = (box.width - box.left - box.right) * px, height = (box.height - box.top - box.bottom) * px;
  const base = 'position:absolute;box-sizing:content-box;margin:0;padding:0;';
  // Content wider than the paper shrinks to fit, down to the limit Chromium uses.
  flow.style.cssText = base + `left:0;top:0;width:${width}px`;
  const shrink = Math.min(1.5, Math.max(1, content.scrollWidth > width * 1.01 ? content.scrollWidth / width : 1));
  const w = width * shrink, h = height * shrink, left = box.left * px * shrink, top = box.top * px * shrink, paper = box.width * px * shrink;
  flow.style.cssText = base + `left:${left}px;top:${top}px;width:${w}px;height:${h}px;column-width:${w}px;column-count:1;column-gap:${paper - w}px;column-fill:auto`;
  // A mark at the very end says which sheet is the last.
  const end = document.createElement('i'); end.style.cssText = 'display:block;height:0'; content.append(end);
  const start = flow.getBoundingClientRect();
  const last = Math.max(end.getBoundingClientRect().left, ...[...content.getClientRects()].map(r => r.width || r.height ? r.left : start.left));
  const pages = Math.max(1, Math.round((last - start.left) / paper) + 1);
  for (const element of fixed) for (let n = 0; n < pages; n++) {
    const sheet = document.createElement('div'); sheet.style.cssText = base + `z-index:-1;left:${left + n * paper}px;top:${top}px;width:${w}px;height:${h}px`;
    const copy = element.cloneNode(true) as HTMLElement; copy.style.position = 'absolute'; sheet.append(copy); body.append(sheet);
  }
  return {pages, width: paper, height: box.height * px * shrink};
}
export const layoutScript = (box: PageBox) => `JSON.stringify((${layOut.toString()})(${JSON.stringify(box)}))`;

const PAINT = /^((?:\s*(?:q|Q|n|W\*?|\/\w+ (?:cs|gs|ri)|(?:-?[\d.]+\s+)+(?:cm|re))(?=\s))*\s*1 1 1 (?:sc|scn|rg)\s+)((?:-?[\d.]+\s+){4})re\s+f(?=\s|$)/;
/** WebKit paints the paper white before anything else. Paper is not content: left there, it would cover what goes
 * under or beneath the page (a header drawn over the body, a watermark behind the text). */
export function clearPaper(stream: string, width: number, height: number): string {
  // (It may paint more than once, one layer over the other.)
  for (let found = PAINT.exec(stream); found; found = PAINT.exec(stream)) {
    const [, , w = 0, h = 0] = found[2]!.trim().split(/\s+/).map(Number);
    if (Math.abs(w) < width * .6 || Math.abs(h) < height * .6) break;
    stream = found[1]! + stream.slice(found[0].length);
  }
  return stream;
}

export function printJobs(html: string): PrintJob[] {
  const rules = pageRules(html), page = new DOMParser().parseFromString(html, 'text/html');
  const named = (element: Element) => /(?:^|;)\s*page\s*:\s*([\w-]+)/.exec(element.getAttribute('style') ?? '')?.[1];
  const sections = [...page.body.children].filter(element => element.tagName === 'SECTION' && named(element));
  const document = (body: string) => `<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,shrink-to-fit=no">${page.head.innerHTML}</head><body>${body}</body></html>`;
  if (!sections.length) return [{html: document(page.body.innerHTML), box: pageBox(rules)}];
  return sections.map(section => {
    const name = named(section)!, box = pageBox(rules, name), alone = section.cloneNode(true) as HTMLElement;
    // Each section starts its own job: the break before it would only add a blank page.
    alone.style.breakBefore = 'auto';
    // A header for the first page only takes the place of the top margin (docx-html.ts): the margin stays here
    // and the header is drawn over it.
    let firstPage: string | undefined;
    if (rules.some(rule => rule.first && rule.name === name && /margin-top\s*:\s*0/.test(rule.body)) && alone.firstElementChild) {
      const header = alone.firstElementChild as HTMLElement;
      header.remove();
      firstPage = document(`<div style="padding:0 ${box.right}pt 0 ${box.left}pt">${header.outerHTML}</div>`);
    }
    return {html: document(alone.outerHTML), box, firstPage};
  });
}
