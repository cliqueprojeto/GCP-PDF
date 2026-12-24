/**
 * WebKit on iPhone and iPad does not read `@page` when an app prints a page to PDF: paper and margins are given
 * to the system by the app, once per job. This turns the documents the converters generate (Word, Excel,
 * PowerPoint, text, fiscal XML; see src/main/*-html.ts) into jobs with explicit measures, in points.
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

export function printJobs(html: string): PrintJob[] {
  const rules = pageRules(html), page = new DOMParser().parseFromString(html, 'text/html');
  const named = (element: Element) => /(?:^|;)\s*page\s*:\s*([\w-]+)/.exec(element.getAttribute('style') ?? '')?.[1];
  const sections = [...page.body.children].filter(element => element.tagName === 'SECTION' && named(element));
  const document = (body: string) => `<!doctype html><html lang="pt-BR"><head>${page.head.innerHTML}</head><body>${body}</body></html>`;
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
