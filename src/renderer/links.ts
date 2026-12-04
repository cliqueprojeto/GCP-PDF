import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from "pdfjs-dist";

/** A clickable area of a page, in CSS pixels of the rendered page: a web or e-mail address, or a page
 * of the same document. */
export interface PageLink { left: number; top: number; width: number; height: number; url?: string; page?: number }

// Web addresses written as text ("www.site.org.br", "https://…") and e-mail addresses. The last character
// may not be punctuation that usually ends the sentence around the address.
const WEB = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+[^\s<>"'`.,;:!?)\]}]/gi;
const EMAIL = /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g;

/** Only addresses a browser or e-mail program opens safely; anything else (javascript:, file:, …) is ignored. */
export function safeUrl(raw: string | undefined | null): string | undefined {
  if (!raw) return undefined;
  const text = raw.trim();
  const candidate = /^www\./i.test(text) ? `https://${text}` : /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(text) ? `mailto:${text}` : text;
  try {
    const url = new URL(candidate);
    return ["http:", "https:", "mailto:", "tel:"].includes(url.protocol) ? url.href : undefined;
  } catch { return undefined; }
}

function box(viewport: PageViewport, x1: number, y1: number, x2: number, y2: number) {
  const [a, b] = viewport.convertToViewportPoint(x1, y1) as number[], [c, d] = viewport.convertToViewportPoint(x2, y2) as number[];
  return { left: Math.min(a!, c!), top: Math.min(b!, d!), width: Math.abs(c! - a!), height: Math.abs(d! - b!) };
}

async function destinationPage(doc: PDFDocumentProxy, dest: unknown): Promise<number | undefined> {
  try {
    const explicit = typeof dest === "string" ? await doc.getDestination(dest) : dest;
    const target = Array.isArray(explicit) ? explicit[0] : undefined;
    if (typeof target === "number") return target;
    if (target && typeof target === "object") return await doc.getPageIndex(target as never);
  } catch {}
  return undefined;
}

type TextItem = { str: string; transform: number[]; width: number; height: number };

/** Links of one page: the PDF's own link annotations first, then addresses typed as plain text that no
 * annotation already covers (Acrobat's "create links from URLs"). */
export async function pageLinks(page: PDFPageProxy, doc: PDFDocumentProxy, viewport: PageViewport, items: TextItem[]): Promise<PageLink[]> {
  const links: PageLink[] = [];
  for (const a of (await page.getAnnotations({ intent: "display" })) as { annotationType: number; subtype?: string; rect: number[]; url?: string; unsafeUrl?: string; dest?: unknown }[]) {
    if (a.subtype !== "Link" || !a.rect) continue;
    const [x1, y1, x2, y2] = a.rect as [number, number, number, number];
    const url = safeUrl(a.url ?? a.unsafeUrl);
    const target = url ? undefined : a.dest !== undefined ? await destinationPage(doc, a.dest) : undefined;
    if (url || target !== undefined) links.push({ ...box(viewport, x1, y1, x2, y2), url, page: target });
  }
  const covered = (r: { left: number; top: number; width: number; height: number }) =>
    links.some((l) => r.left + r.width / 2 >= l.left && r.left + r.width / 2 <= l.left + l.width && r.top + r.height / 2 >= l.top && r.top + r.height / 2 <= l.top + l.height);
  for (const item of items) {
    if (!item.str || item.str.length < 5 || !/[@.]/.test(item.str)) continue;
    const [, b, c, d, e, f] = item.transform as [number, number, number, number, number, number];
    const length = item.str.length, height = item.height || Math.hypot(c, d);
    // Horizontal text: each character takes an equal share of the item's width (good enough to hit-test).
    if (Math.abs(b) > 1e-3 || Math.abs(c) > 1e-3) continue;
    for (const pattern of [WEB, EMAIL]) {
      pattern.lastIndex = 0;
      for (let m = pattern.exec(item.str); m; m = pattern.exec(item.str)) {
        const url = safeUrl(m[0]); if (!url) continue;
        const x1 = e + (item.width * m.index) / length, x2 = e + (item.width * (m.index + m[0].length)) / length;
        const r = box(viewport, x1, f - height * 0.2, x2, f + height * 0.9);
        if (!covered(r) && !links.some((l) => l.url === url && Math.abs(l.left - r.left) < 1 && Math.abs(l.top - r.top) < 1)) links.push({ ...r, url });
      }
    }
  }
  return links;
}

export function linkAt(links: PageLink[], x: number, y: number): PageLink | undefined {
  return links.find((l) => x >= l.left - 1 && x <= l.left + l.width + 1 && y >= l.top - 1 && y <= l.top + l.height + 1);
}
