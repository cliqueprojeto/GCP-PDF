/** Where edited text may grow. Everything here is in the page as displayed (points from the top left), the
 * space the editing engine reports, so rotated pages need no special case. */
export type Box = [number, number, number, number];
export interface Wall {horizontal: boolean; at: number; from: number; to: number}
/** What surrounds the text besides other text: page size, ruling lines and table cells. */
export interface Scene {width: number; height: number; walls: Wall[]; cells: Box[]}
export type Anchor = 'left' | 'center' | 'right';
export interface FitItem {
 key: number; box: Box; size: number;
 /** Printed lines before the edit. */
 lines: number;
 edited: boolean;
 /** Running text that reached its edge: it keeps the column and grows down. Other rows grow sideways first. */
 flows?: boolean;
 /** Width chosen by the user; it is never changed. */
 width?: number;
 /** The user chose the size in this edit; it is never reduced. */
 fixedSize?: boolean;
 /** The user chose the alignment in this edit: the box stays where it is. */
 fixedAnchor?: boolean;
}
export interface Placement {key: number; box: Box; width?: number; size?: number; align?: 'center' | 'right'; /** Move to the right and down, in displayed points. */ dx: number; dy: number}
export type Measure = (key: number, extra: {width?: number; size?: number}) => Promise<{width: number; height: number}>;

const EDGE = 12, GAP = 3, UNBOUNDED = 10_000;
const overlaps = (a0: number, a1: number, b0: number, b1: number, slack = 1) => Math.min(a1, b1) - Math.max(a0, b0) > slack;
const inside = (b: Box, c: Box) => b[0] >= c[0] - 2 && b[2] <= c[2] + 2 && b[1] >= c[1] - 2 && b[3] <= c[3] + 2;

/** Free space beside `box`. `others` are the remaining texts and images of the page. */
export function sideRoom(box: Box, others: Box[], scene: Scene): {left: number; right: number} {
 // Other text shows how far the page's own margins go.
 const first = Math.min(box[0], ...others.map(o => o[0]).filter(x => x >= 0)), last = Math.max(box[2], ...others.map(o => o[2]).filter(x => x <= scene.width));
 const margin = Math.max(EDGE, Math.min(60, first, scene.width - last));
 let left = margin, right = Math.min(scene.width - EDGE, Math.max(last, scene.width - Math.min(60, Math.max(EDGE, first))));
 const cell = scene.cells.filter(c => inside(box, c)).sort((a, b) => (a[2] - a[0]) * (a[3] - a[1]) - (b[2] - b[0]) * (b[3] - b[1]))[0];
 if (cell) { left = Math.max(left, cell[0] + 2); right = Math.min(right, cell[2] - 2); }
 for (const o of others) {
  if (!overlaps(box[1], box[3], o[1], o[3], Math.min(box[3] - box[1], o[3] - o[1]) * .3)) continue;
  if (o[0] >= box[2] - 2) right = Math.min(right, o[0] - GAP);
  if (o[2] <= box[0] + 2) left = Math.max(left, o[2] + GAP);
 }
 for (const w of scene.walls) {
  if (w.horizontal || !overlaps(box[1], box[3], w.from, w.to)) continue;
  if (w.at >= box[2] - 1) right = Math.min(right, w.at - 2);
  if (w.at <= box[0] + 1) left = Math.max(left, w.at + 2);
 }
 return {left: Math.min(left, box[0]), right: Math.max(right, box[2])};
}
/** Lowest point text starting at `box` may reach while it spans `x0`–`x1`. */
export function bottomRoom(box: Box, x0: number, x1: number, others: Box[], scene: Scene): number {
 let bottom = scene.height - EDGE;
 const tolerance = Math.min(4, (box[3] - box[1]) * .3);
 for (const o of others) if (o[1] >= box[3] - tolerance && overlaps(x0, x1, o[0], o[2])) bottom = Math.min(bottom, o[1]);
 // Text to the side only matters once the box is wide enough to reach it.
 for (const o of others) if (o[1] > box[1] && o[1] < box[3] - tolerance && (o[0] >= box[2] - 2 || o[2] <= box[0] + 2) && overlaps(x0, x1, o[0], o[2])) bottom = Math.min(bottom, o[1]);
 for (const w of scene.walls) {
  if (!w.horizontal || w.at < box[3] - 1 || !overlaps(x0, x1, w.from, w.to)) continue;
  // The text's own underline is not a border.
  if (w.at < box[3] + 2 && w.from >= box[0] - 2 && w.to <= box[2] + 2) continue;
  bottom = Math.min(bottom, w.at - 1);
 }
 return Math.max(bottom, box[3]);
}
/** The edge a text keeps when its width changes: titles stay centred and amounts stay on the right. */
export function anchorOf(box: Box, siblings: Box[], scene: Scene): Anchor {
 const near = (values: number[], slack: number) => Math.max(...values) - Math.min(...values) <= slack;
 if (siblings.length > 1) {
  if (near(siblings.map(b => b[0]), 3)) return 'left';
  if (near(siblings.map(b => b[2]), 3)) return 'right';
  if (near(siblings.map(b => b[0] + b[2]), 5)) return 'center';
  return 'left';
 }
 const cell = scene.cells.filter(c => inside(box, c)).sort((a, b) => (a[2] - a[0]) * (a[3] - a[1]) - (b[2] - b[0]) * (b[3] - b[1]))[0];
 const [from, to] = cell ? [cell[0], cell[2]] : [0, scene.width], before = box[0] - from, after = to - box[2], width = box[2] - box[0];
 if (width > (to - from) * .75) return 'left';
 if (Math.abs(before - after) < 3 && before > (cell ? 6 : 60)) return 'center';
 if (cell && after < 10 && before > Math.max(20, after * 3)) return 'right';
 return 'left';
}

/** Places every text of an edited block. The space grows by itself: first down, then sideways, and what the
 * block holds below moves down with it. Only when the free space ends is the letter reduced, to 90 % at
 * most. `crowded` says the text still touches something; null means it would leave the page. */
export async function planFit(items: FitItem[], others: Box[], scene: Scene, measure: Measure, options: {/** Lowest edge of the box the user drew. */ bottom?: number} = {}): Promise<{placements: Placement[]; crowded: boolean} | null> {
 const boxes = items.map(i => i.box), order = [...items].sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0]);
 const attempt = async (wide: boolean, factor: number) => {
  const placements: Placement[] = [];
  let fits = true;
  for (const item of order) {
   const [x0, y0, x1, y1] = item.box;
   let width = x1 - x0, height = y1 - y0, left = x0;
   const next: Placement = {key: item.key, box: item.box, dx: 0, dy: 0};
   if (item.edited) {
    const size = factor < 1 && !item.fixedSize ? Math.round(item.size * factor * 10) / 10 : undefined, sized = size !== undefined ? {size} : {};
    if (size !== undefined) next.size = size;
    if (item.width !== undefined) {
     const m = await measure(item.key, {width: item.width, ...sized});
     width = Math.max(m.width, item.width); height = m.height; next.width = item.width;
    } else {
     const side = sideRoom(item.box, [...others, ...boxes.filter(b => b !== item.box)], scene), anchor = item.lines > 1 || item.fixedAnchor ? 'left' : anchorOf(item.box, boxes, scene);
     const limit = Math.max(width, anchor === 'center' ? 2 * Math.min((x0 + x1) / 2 - side.left, side.right - (x0 + x1) / 2) : anchor === 'right' ? x1 - side.left : side.right - x0);
     // Left alone, the engine may keep rows inside their printed width: their natural width is asked for.
     const free = !item.flows && !item.fixedAnchor;
     let m = await measure(item.key, free ? {width: UNBOUNDED, ...sized} : sized);
     if (item.flows ? wide && limit > width * 1.05 : m.width > limit + 1) {
      m = await measure(item.key, {width: limit, ...sized}); next.width = limit;
      if (anchor !== 'left') next.align = anchor;
     } else if (free) next.width = m.width + 1;
     const grown = next.align ? limit : m.width;
     if (anchor === 'center') left = (x0 + x1) / 2 - grown / 2;
     if (anchor === 'right') left = x1 - grown;
     width = grown; height = m.height; next.dx = left - x0;
     if (m.width > limit + 2) fits = false;
    }
   }
   // Lines above that grew push this one, keeping the distance the page printed between them.
   let top = y0;
   for (const above of placements) {
    const source = items.find(i => i.key === above.key)!;
    if (source.box[3] > y0 + (y1 - y0) * .5 || !overlaps(above.box[0], above.box[2], left, left + width)) continue;
    top = Math.max(top, above.box[3] + Math.min(y0 - source.box[3], item.size * .9));
   }
   // Texts printed on one row stay on one row.
   for (const beside of placements) {
    const source = items.find(i => i.key === beside.key)!;
    if (Math.abs(source.box[1] - y0) < Math.min(source.box[3] - source.box[1], y1 - y0) * .45) top = Math.max(top, y0 + beside.dy);
   }
   next.dy = top - y0; next.box = [left, top, left + width, top + height];
   if (next.box[3] > y1 + 1) {
    const room = Math.max(options.bottom ?? 0, bottomRoom(item.box, left, left + width, others, scene));
    if (next.box[3] > room + Math.min(2, item.size * .2)) fits = false;
   }
   placements.push(next);
  }
  return {placements, fits, bottom: Math.max(...placements.map(p => p.box[3]))};
 };
 const plain = await attempt(false, 1);
 if (plain.fits) return {placements: plain.placements, crowded: false};
 const tries = [plain];
 for (const [wide, factor] of [[true, 1], [false, .95], [false, .9], [true, .9]] as const) {
  const next = await attempt(wide, factor);
  if (next.fits) return {placements: next.placements, crowded: false};
  tries.push(next);
 }
 const page = tries.find(t => t.bottom <= scene.height - 2);
 return page ? {placements: page.placements, crowded: true} : null;
}
