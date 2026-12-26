import { t as translateUi } from "./i18n";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Move, Trash2 } from "lucide-react";
import type { ParagraphEdit, Point, Rect, SourceParagraph, TrackedText } from "../shared/types";
import { fromPage, pageTransform, snapMove, type Guides } from "../shared/geometry";
import { softBreaks } from "../shared/reflow";

/** PDF.js text of the rendered page, kept so the editor can show the page's own embedded fonts. */
export interface PageText { items: { str: string; fontName: string; transform: number[]; width: number; hasEOL: boolean }[]; view: number[] }
interface EditorRun { text: string; font: string; size: number; /** Letter spacing (points) of a tracked run. */ tracking?: number }
interface EditorLine { runs: EditorRun[]; baseline: number; x: number; right: number }
type Members = NonNullable<ParagraphEdit["members"]>;
type Frame = Pick<ParagraphEdit, "dx" | "dy" | "width" | "height">;
export type SourceDraft = Frame & Pick<ParagraphEdit, "text" | "members" | "trackedLines">;
type Size = { width: number; height: number };

let openEditor: { draft: () => SourceDraft; commit: () => Promise<boolean> } | null = null;
/** Returns false after a failed edit so callers keep the draft and its selection. */
export function commitPendingParagraph(): Promise<boolean> { return openEditor?.commit() ?? Promise.resolve(true); }
/** Current draft for the formatting bar: words, position and size of the box. It stays open until the write succeeds. */
export function pendingParagraphEdit(): SourceDraft { return openEditor?.draft() ?? {}; }

/** Focus may move to these while a text is being edited: formatting it must not apply and close the draft. */
const KEEPS_EDITOR = ".property-bar, .properties-panel, .rail-right";
const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
const MIN_WIDTH = 20;
/** Spacing the engine must keep when it rewrites a paragraph. */
export function paragraphSpacing(paragraph: SourceParagraph): Pick<ParagraphEdit, "charSpacing" | "scale"> {
  return { ...(paragraph.tracking ? { charSpacing: paragraph.tracking } : {}), ...(paragraph.scale ? { scale: paragraph.scale } : {}) };
}
/** An offset on the screen (already without zoom) as an offset on a page shown turned by `rotation`. */
export function unturn(dx: number, dy: number, rotation: number): { dx: number; dy: number } {
  switch (((rotation % 360) + 360) % 360) { case 90: return { dx: dy, dy: -dx }; case 180: return { dx: -dx, dy: -dy }; case 270: return { dx: -dy, dy: dx }; default: return { dx, dy }; }
}
const turned = (r: Rect, size: Size, turn: number): Rect => {
  const a = fromPage(r.x, r.y, size, turn, 1), b = fromPage(r.x + r.width, r.y + r.height, size, turn, 1);
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
};

/** The PDF.js runs inside a paragraph's box, grouped into its printed lines (top-left points of the page as
 * the file displays it). PDF.js invents spaces between tracked letters ("P R E S T A"); the main process's
 * spacing facts give those runs back their real words and their letter spacing. */
function paragraphLines(text: PageText | null, rect: Rect, spacing: TrackedText[], size: Size, turn: number): EditorLine[] {
  if (!text) return [];
  const left = text.view[0]!, top = text.view[3]!, lines: EditorLine[] = [];
  const runs = text.items.map((item) => {
    const letter = Math.hypot(item.transform[2]!, item.transform[3]!) || Math.hypot(item.transform[0]!, item.transform[1]!);
    const plain = { x: item.transform[4]! - left, y: top - item.transform[5]! }, at = fromPage(plain.x, plain.y, size, turn, 1);
    return { ...item, size: letter, x: at.x, baseline: at.y, plain };
  }).filter((r) => r.str.length && r.x >= rect.x - 1 && r.x + r.width <= rect.x + rect.width + Math.max(3, r.size * 0.5) && r.baseline >= rect.y && r.baseline <= rect.y + rect.height + Math.max(1, r.size * 0.2));
  for (const run of runs.sort((a, b) => a.baseline - b.baseline || a.x - b.x)) {
    let line = lines.find((l) => Math.abs(l.baseline - run.baseline) < run.size * 0.35);
    if (!line) { line = { runs: [], baseline: run.baseline, x: run.x, right: run.x }; lines.push(line); }
    const last = line.runs.at(-1), gap = run.x - line.right;
    // PDF.js often leaves out the space between runs; restore it from the gap.
    if (last && gap > run.size * 0.15 && !/\s$/.test(last.text) && !/^\s/.test(run.str)) last.text += " ";
    const tracked = spacing.find((t) => Math.abs(t.baseline - run.plain.y) < 0.75 && Math.abs(t.x - run.plain.x) < 0.75), str = tracked?.text ?? run.str;
    if (last && last.font === run.fontName && Math.abs(last.size - run.size) < 0.2 && last.tracking === tracked?.tracking) last.text += str;
    else line.runs.push({ text: str, font: run.fontName, size: run.size, ...(tracked ? { tracking: tracked.tracking } : {}) });
    line.x = Math.min(line.x, run.x); line.right = Math.max(line.right, run.x + run.width);
  }
  for (const line of lines) { const last = line.runs.at(-1); if (last) last.text = last.text.trimEnd(); }
  return lines.filter((l) => l.runs.some((r) => r.text.trim())).sort((a, b) => a.baseline - b.baseline);
}
/** Whether the printed lines found for a paragraph hold exactly its text. When a run was missed (or one
 * of a neighbour slipped in), the editor must not open with them: leaving it would rewrite the paragraph
 * with the wrong words. */
function sameWords(lines: EditorLine[], text: string) {
  const bare = (value: string) => value.normalize("NFKC").replace(/\s+/g, "");
  return bare(lines.map((line) => line.runs.map((run) => run.text).join("")).join("")) === bare(text);
}
/** Horizontal scale of a paragraph, applied to each printed line. */
function scaleStyle(paragraph: SourceParagraph): React.CSSProperties {
  return paragraph.scale ? { display: "inline-block", transform: `scaleX(${paragraph.scale})`, transformOrigin: "left center" } : {};
}
function useRecentPointer() {
  const pointer = useRef<{ target: HTMLElement; at: number } | null>(null);
  useEffect(() => { const remember = (event: PointerEvent) => { if (event.target instanceof HTMLElement) pointer.current = { target: event.target, at: Date.now() }; }; document.addEventListener("pointerdown", remember, true); return () => document.removeEventListener("pointerdown", remember, true); }, []);
  return pointer;
}
/** The words of a region as typed, one row per line. */
const typed = (node: HTMLElement) => node.innerText.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").replace(/[ \t]+$/gm, "").replace(/\n+$/, "");

/** The same caret position inside a text node: those survive when rows are joined, their parents do not. */
function inText(container: Node, offset: number): { node: Text; at: number } | null {
  if (container instanceof Text) return { node: container, at: offset };
  const edge = (node: Node | undefined, last: boolean): Text | null => { if (!node) return null; if (node instanceof Text) return node; const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT); let found = walk.nextNode() as Text | null; if (last) for (let next = found; next; next = walk.nextNode() as Text | null) found = next; return found; };
  const before = edge(container.childNodes[offset - 1], true);
  if (before) return { node: before, at: before.length };
  const after = edge(container.childNodes[offset] ?? container, false);
  return after ? { node: after, at: 0 } : null;
}

/** Lines shown while a dragged element is aligned with its neighbours or with the centre of the page. */
export function AlignGuides({ guides, size, scale }: { guides?: Guides; size: Size; scale: number }) {
  const thin = 1 / scale;
  return <>{guides?.x !== undefined && <div className="align-guide" style={{ left: guides.x - thin / 2, top: 0, width: thin, height: size.height }} />}{guides?.y !== undefined && <div className="align-guide" style={{ left: 0, top: guides.y - thin / 2, width: size.width, height: thin }} />}</>;
}

interface Props {
  paragraph: SourceParagraph; pageText: PageText | null; spacing?: TrackedText[]; /** Where the user clicked, in unrotated page points: the page may shift while the editor opens. */ caret?: Point;
  /** Everything else on the page, to align with. */ others: Rect[];
  size: Size; /** Rotation the file gives the page. */ turn: number; /** Rotation shown on the screen. */ rotation: number; scale: number;
  sample: (r: Rect) => { background: string; color: string };
  onCommit: (draft: SourceDraft) => Promise<void>; onMove: (dx: number, dy: number) => Promise<void>; /** `keep`: the text stays picked, ready for the arrows or Delete. */ onCancel: (keep?: boolean) => void; onDelete: () => Promise<void>; onError: (error: unknown) => void;
}
/**
 * Edits a text of the PDF in place, with its own fonts, size and line pitch. The box grows with what is typed,
 * up to the free space around it, and the regions below move down with it; the eight handles set its size by
 * hand and the grip moves it. A block keeps one editable region per native paragraph, so an edit never
 * swallows a neighbouring cell or line.
 */
export function SourceTextEditor({ paragraph, pageText, spacing = [], caret, others, size, turn, rotation, scale, sample, onCommit, onMove, onCancel, onDelete, onError }: Props) {
  const box = useRef<HTMLDivElement>(null), nodes = useRef(new Map<number, HTMLDivElement>()), initial = useRef(new Map<number, string>()), heights = useRef(new Map<number, number>());
  const done = useRef(false), pending = useRef<Promise<boolean> | null>(null), lastPointer = useRecentPointer();
  const [saving, setSaving] = useState(false), [guides, setGuides] = useState<Guides>({}), [frame, setFrame] = useState<{ dx: number; dy: number; width: number | null; height: number | null }>({ dx: 0, dy: 0, width: null, height: null });
  const [flow, setFlow] = useState<{ left: number; width: number; height: number; shifts: Record<number, number> } | null>(null);
  const drag = useRef<{ handle: string; x: number; y: number; from: { dx: number; dy: number; width: number; height: number }; frame: typeof frame } | null>(null);
  const whole = useRef(turned(paragraph.rect, size, turn)).current;
  const regions = useRef((paragraph.members ?? [paragraph]).map((p) => {
    const rect = turned(p.rect, size, turn), room = p.room ? turned(p.room, size, turn) : rect;
    const printed = paragraphLines(pageText, rect, spacing, size, turn), lines = sameWords(printed, p.text) ? printed : [];
    const letter = lines[0]?.runs[0]?.size ?? p.size, rows = lines.length || p.text.split("\n").length;
    // Running text keeps its column; separate rows, such as a form, widen with what is typed.
    const flows = softBreaks(lines.length ? lines.map((line) => line.runs.map((run) => run.text).join("")) : p.text.split("\n")).length > 0;
    const pitch = lines.length > 1 ? (lines.at(-1)!.baseline - lines[0]!.baseline) / (lines.length - 1) : letter * 1.25;
    const top = lines.length ? lines[0]!.baseline - (pitch - letter) / 2 - letter * 0.8 : rect.y, anchor = rows > 1 ? "left" as const : p.anchor ?? "left";
    const limit = anchor === "center" ? 2 * Math.min(rect.x + rect.width / 2 - room.x, room.x + room.width - rect.x - rect.width / 2) : anchor === "right" ? rect.x + rect.width - room.x : room.x + room.width - rect.x;
    return { p, rect, lines, letter, rows, flows, pitch, top, anchor, limit: Math.max(limit, rect.width) + 2, colors: { ...sample(p.rect), ...(p.ink ? { color: p.ink } : {}) } };
  })).current;
  type Region = typeof regions[number];
  /** Where a region sits inside the box. A box sized by hand carries its regions along. */
  const place = (r: Region): { edge: number; max: number; fixed: boolean } => {
    const slack = Math.max(2, r.rect.width * 0.03), offset = r.rect.x - whole.x, wide = frame.width;
    if (wide === null) return { edge: offset + (r.anchor === "center" ? r.rect.width / 2 : r.anchor === "right" ? r.rect.width : 0), max: r.flows ? r.rect.width + slack : r.limit, fixed: r.flows };
    const extra = wide - whole.width;
    if (r.flows) return { edge: offset, max: Math.max(MIN_WIDTH, r.rect.width + extra) + (extra ? 0 : slack), fixed: true };
    if (r.anchor === "center") return { edge: offset + r.rect.width / 2 + extra / 2, max: wide + 2, fixed: false };
    if (r.anchor === "right") return { edge: offset + r.rect.width + extra, max: wide + 2, fixed: false };
    return { edge: offset, max: Math.max(MIN_WIDTH, wide - offset) + 2, fixed: false };
  };
  /** Follows what was typed: how much each region grew, what that pushes down and the box around it all. */
  const relayout = () => {
    const sorted = [...regions].sort((a, b) => a.rect.y - b.rect.y || a.rect.x - b.rect.x), shifts: Record<number, number> = {}, grown = new Map<Region, number>();
    let left = 0, right = whole.width, bottom = whole.height;
    sorted.forEach((r, i) => {
      const node = nodes.current.get(r.p.index); if (!node) return;
      if (!heights.current.has(r.p.index)) heights.current.set(r.p.index, node.offsetHeight);
      grown.set(r, Math.max(0, node.offsetHeight - heights.current.get(r.p.index)!));
      const at = place(r), x = at.edge - (r.anchor === "center" ? node.offsetWidth / 2 : r.anchor === "right" ? node.offsetWidth : 0);
      let shift = 0;
      for (const above of sorted.slice(0, i)) {
        const gap = r.rect.y - (above.rect.y + above.rect.height), row = Math.abs(above.rect.y - r.rect.y) < Math.min(above.rect.height, r.rect.height) * 0.45;
        if (row) { shift = Math.max(shift, shifts[above.p.index] ?? 0); continue; }
        if (gap < -r.rect.height * 0.5 || above.rect.x >= r.rect.x + node.offsetWidth || above.rect.x + (nodes.current.get(above.p.index)?.offsetWidth ?? 0) <= r.rect.x) continue;
        shift = Math.max(shift, (shifts[above.p.index] ?? 0) + (grown.get(above) ?? 0) - Math.max(0, gap - r.p.size * 0.9));
      }
      shifts[r.p.index] = shift;
      left = Math.min(left, x); right = Math.max(right, x + node.offsetWidth);
      bottom = Math.max(bottom, r.rect.y - whole.y + r.rect.height + shift + grown.get(r)!);
    });
    if (frame.width !== null) { left = 0; right = frame.width; }
    const next = { left, width: right - left, height: bottom, shifts };
    setFlow((old) => old && JSON.stringify(old) === JSON.stringify(next) ? old : next);
  };
  const relayoutRef = useRef(relayout); relayoutRef.current = relayout;
  useLayoutEffect(() => {
    for (const [index, node] of nodes.current) initial.current.set(index, typed(node));
    relayoutRef.current();
    const observer = new ResizeObserver(() => relayoutRef.current());
    for (const node of nodes.current.values()) observer.observe(node);
    const focus = requestAnimationFrame(() => {
      const sheet = box.current?.closest(".page-sheet")?.getBoundingClientRect(), on = caret && sheet ? fromPage(caret.x, caret.y, size, rotation, scale) : null, click = on && sheet ? { x: sheet.left + on.x, y: sheet.top + on.y } : null;
      const target = click ? document.elementFromPoint(click.x, click.y)?.closest<HTMLElement>("[data-member]") : undefined;
      const node = target && box.current?.contains(target) ? target : nodes.current.values().next().value;
      if (!node) return;
      node.focus({ preventScroll: true });
      const at = click ? document.caretRangeFromPoint?.(click.x, click.y) : null, selection = window.getSelection();
      if (at && node.contains(at.startContainer)) { selection?.removeAllRanges(); selection?.addRange(at); return; }
      const range = document.createRange(); range.selectNodeContents(node); range.collapse(false); selection?.removeAllRanges(); selection?.addRange(range);
    });
    return () => { observer.disconnect(); cancelAnimationFrame(focus); };
  }, []);
  useLayoutEffect(() => relayoutRef.current(), [frame]);

  /** The printed rows of a paragraph become one flowing text once it changes, as the engine will write it. */
  const flowRows = (r: Region) => {
    const node = nodes.current.get(r.p.index);
    if (!node || node.dataset.flowing) return;
    const same = typed(node) === initial.current.get(r.p.index), rows = [...node.children] as HTMLElement[];
    node.dataset.flowing = "1";
    if (rows.length < 2 || rows.length !== r.rows || rows.some((row) => row.dataset.tracking)) return;
    const selection = window.getSelection(), at = selection?.rangeCount ? selection.getRangeAt(0) : null, kept = at && node.contains(at.startContainer) && node.contains(at.endContainer) ? { start: inText(at.startContainer, at.startOffset), end: inText(at.endContainer, at.endOffset) } : null;
    for (const i of softBreaks(rows.map((row) => row.textContent ?? "")).reverse()) {
      const above = rows[i]!, below = rows[i + 1]!;
      above.append(document.createTextNode(" "), ...below.childNodes); below.remove();
      above.style.textIndent = above.style.marginLeft; above.style.marginLeft = "0px"; above.style.display = "";
    }
    if (same) initial.current.set(r.p.index, typed(node));
    if (kept?.start && kept.end && selection) selection.setBaseAndExtent(kept.start.node, kept.start.at, kept.end.node, kept.end.at);
  };
  const changedText = (r: Region) => { const node = nodes.current.get(r.p.index), text = node ? typed(node) : r.p.text; return text === (initial.current.get(r.p.index) ?? text) ? undefined : text; };
  /** Width, alignment and offset a region needs inside a box sized by hand. */
  const sized = (r: Region): Pick<Members[number], "width" | "dx" | "align"> => {
    if (frame.width === null) return {};
    const extra = frame.width - whole.width, offset = r.rect.x - whole.x, wrapped = (nodes.current.get(r.p.index)?.offsetWidth ?? 0) >= place(r).max - 1;
    if (r.flows) return { width: Math.max(MIN_WIDTH, r.rect.width + extra) };
    if (r.anchor === "left") return wrapped ? { width: Math.max(MIN_WIDTH, frame.width - offset) } : {};
    return wrapped ? { width: frame.width, dx: -offset, align: r.anchor } : { dx: r.anchor === "center" ? extra / 2 : extra };
  };
  const draft = (): SourceDraft => {
    const moved = unturn(frame.dx, frame.dy, turn), placed: Frame = { ...(frame.dx || frame.dy ? moved : {}), ...(frame.height !== null ? { height: frame.height } : {}) };
    const single = regions[0]!, fit = sized(single);
    // One paragraph keeps the simple form, which edits the open document in place.
    if (!paragraph.members && !fit.align && !fit.dx) {
      const text = changedText(single);
      const trackedLines = Array.from(nodes.current.get(single.p.index)?.children ?? []).flatMap((child, line) => { const value = Number((child as HTMLElement).dataset.tracking); return value ? [{ line, charSpacing: value }] : []; });
      return { ...placed, ...(text !== undefined ? { text } : {}), ...(fit.width !== undefined ? { width: fit.width } : {}), ...(text !== undefined && !single.p.tracking && trackedLines.length ? { trackedLines } : {}) };
    }
    return { ...placed, members: regions.map((r) => { const text = changedText(r); return { paragraph: r.p.index, ...(text !== undefined ? { text } : {}), ...paragraphSpacing(r.p), ...sized(r) }; }) };
  };
  const apply = (): Promise<boolean> => {
    if (done.current) return Promise.resolve(true);
    if (pending.current) return pending.current;
    if (drag.current) return Promise.resolve(false);
    const next = draft(), rewritten = next.text !== undefined || next.width !== undefined || !!next.members?.some((m) => m.text !== undefined || m.width !== undefined || m.dx !== undefined);
    const moved = Math.abs(next.dx ?? 0) > 0.1 || Math.abs(next.dy ?? 0) > 0.1;
    // Everything erased: the text leaves the page.
    if (regions.every((r) => !(changedText(r) ?? r.p.text).trim())) return remove().then(() => done.current);
    if (!rewritten && !moved) { done.current = true; onCancel(); return Promise.resolve(true); }
    setSaving(true);
    pending.current = (async () => {
      // Only moved: the printed letters travel as they are.
      try { await (rewritten ? onCommit(next) : onMove(next.dx!, next.dy!)); done.current = true; return true; }
      catch (error) { onError(error); nodes.current.values().next().value?.focus({ preventScroll: true }); return false; }
      finally { pending.current = null; setSaving(false); }
    })();
    return pending.current;
  };
  const remove = async () => {
    if (done.current || saving) return;
    done.current = true; setSaving(true);
    try { await onDelete(); } catch (error) { done.current = false; setSaving(false); onError(error); }
  };
  const actions = useRef({ apply, draft }); actions.current = { apply, draft };
  useEffect(() => { openEditor = { draft: () => actions.current.draft(), commit: () => actions.current.apply() }; return () => { openEditor = null; }; }, []);

  const shown = flow ?? { left: 0, width: whole.width, height: whole.height, shifts: {} as Record<number, number> };
  const height = Math.max(shown.height, frame.height ?? 0);
  const adjust = (handle: string, dx: number, dy: number, start: NonNullable<typeof drag.current>) => {
    const { from } = start;
    if (handle === "move") { setFrame({ ...start.frame, dx: start.frame.dx + dx, dy: start.frame.dy + dy }); return; }
    const next = { ...start.frame }, sideways = /[ew]/.test(handle), vertical = /[ns]/.test(handle);
    if (sideways) {
      for (const r of regions) flowRows(r);
      const width = Math.max(MIN_WIDTH, from.width + (handle.includes("w") ? -dx : dx));
      next.width = width; next.dx = from.dx + (handle.includes("w") ? from.width - width : 0);
    }
    if (vertical) {
      const tall = Math.max(shown.height, from.height + (handle.includes("n") ? -dy : dy));
      next.height = tall; if (handle.includes("n")) next.dy = from.dy + from.height - tall;
    }
    setFrame(next);
  };
  const view = turn % 180 ? { width: size.height, height: size.width } : size, around = others.map((r) => turned(r, size, turn));
  const begin = (handle: string, x: number, y: number) => ({ handle, x, y, frame, from: { dx: frame.dx + shown.left, dy: frame.dy, width: shown.width, height } });
  const grab = (handle: string) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => { e.preventDefault(); e.stopPropagation(); if (saving || e.button !== 0) return; drag.current = begin(handle, e.clientX, e.clientY); e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => { const d = drag.current; if (!d) return; e.stopPropagation(); const by = unturn((e.clientX - d.x) / scale, (e.clientY - d.y) / scale, rotation - turn); 
      if (d.handle === "move") {
        const across = Math.abs(by.dx) >= Math.abs(by.dy);
        if (e.shiftKey) { if (across) by.dy = 0; else by.dx = 0; }
        const to = e.altKey ? { ...by, guides: {} } : snapMove({ x: whole.x + d.from.dx, y: whole.y + d.from.dy, width: d.from.width, height: d.from.height }, by.dx, by.dy, around, view, 5 / scale);
        setGuides(e.shiftKey ? (across ? { x: to.guides.x } : { y: to.guides.y }) : to.guides);
        adjust("move", e.shiftKey && !across ? 0 : to.dx, e.shiftKey && across ? 0 : to.dy, d); return;
      }
      adjust(d.handle, by.dx, by.dy, d); },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => { if (!drag.current) return; e.stopPropagation(); drag.current = null; setGuides({}); if (!box.current?.contains(document.activeElement)) nodes.current.values().next().value?.focus({ preventScroll: true }); },
    onPointerCancel: () => { const d = drag.current; drag.current = null; setGuides({}); if (d) setFrame(d.frame); },
    onKeyDown: (e: React.KeyboardEvent) => {
      const step = e.shiftKey ? 10 : handle === "move" ? 1 : 5, by = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, [number, number]>)[e.key];
      if (!by) return;
      e.preventDefault(); e.stopPropagation(); adjust(handle, by[0], by[1], begin(handle, 0, 0));
    },
  });
  const stage = ((turn % 360) + 360) % 360, shift = pageTransform(size, turn, 1).match(/translate\(([-\d.]+)px,([-\d.]+)px\)/)!;
  // Turned pages print their text upright as displayed: the editor works on that side of the page.
  return <div className="source-stage" style={stage ? { transform: `rotate(${-stage}deg) translate(${-Number(shift[1])}px,${-Number(shift[2])}px)` } : undefined}>
    {regions.map((r) => <div key={r.p.index} className="source-cover" style={{ left: r.rect.x - 1, top: r.rect.y - 1, width: r.rect.width + 2, height: r.rect.height + 2, background: r.colors.background }} />)}
    <AlignGuides guides={guides} size={view} scale={scale} />
    <div ref={box} className="source-editor source-block-editor" data-saving={saving || undefined}
      style={{ left: whole.x + frame.dx + shown.left - 2, top: whole.y + frame.dy - 2, width: shown.width + 4, height: height + 4, ["--handle" as string]: `${8 / scale}px`, ["--grip" as string]: `${22 / scale}px` }}
      onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); done.current = true; onCancel(true); } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void apply(); } }}
      onBlur={(e) => { const to = e.relatedTarget as HTMLElement | null, pointer = lastPointer.current; if (!to && box.current?.contains(document.activeElement)) return; /* only the window lost the focus: the text stays open */ if (box.current?.contains(to) || to?.closest(KEEPS_EDITOR) || (pointer && Date.now() - pointer.at < 200 && pointer.target.closest(KEEPS_EDITOR))) return; void apply(); }}>
      {regions.map((r) => {
        const { p } = r, at = place(r), fallback = p.family ? `"${p.family}", Helvetica, Arial, sans-serif` : "Helvetica, Arial, sans-serif";
        // The draft takes the paragraph's weight and slant: a page font the browser cannot load (the standard PDF
        // fonts are never embedded) falls back to one as wide as what the engine will write.
        return <div key={p.index} data-member={p.index} ref={(node) => { if (node) nodes.current.set(p.index, node); else nodes.current.delete(p.index); }} className="source-editor-content source-block-member"
          contentEditable={!saving} suppressContentEditableWarning spellCheck={false}
          style={{ left: at.edge - shown.left + 2, top: r.top - whole.y + 2 + (shown.shifts[p.index] ?? 0), ...(at.fixed ? { width: at.max } : { maxWidth: at.max, minWidth: Math.min(r.rect.width, at.max) }), minHeight: r.pitch * r.rows,
            ...(r.anchor === "left" ? {} : { textAlign: r.anchor, transform: `translateX(${r.anchor === "center" ? "-50%" : "-100%"})` }),
            fontFamily: fallback, fontWeight: p.bold ? 700 : 400, fontStyle: p.italic ? "italic" : "normal", fontSize: r.letter, lineHeight: `${r.pitch}px`, background: r.colors.background, color: r.colors.color }}
          onBeforeInput={() => flowRows(r)}
          onPaste={(e) => { e.preventDefault(); flowRows(r); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }}>
          {r.lines.length ? r.lines.map((line, i) => <div key={i} data-tracking={line.runs.every((run) => run.tracking && run.tracking === line.runs[0]!.tracking) ? line.runs[0]!.tracking : undefined} style={{ marginLeft: r.anchor === "left" ? line.x - r.rect.x : 0, minHeight: r.pitch, ...scaleStyle(p) }}>{line.runs.map((run, j) => <span key={j} style={{ fontFamily: `"${run.font}", ${fallback}`, fontSize: run.size, ...(run.tracking ? { letterSpacing: run.tracking } : {}) }}>{run.text}</span>)}</div>)
            : p.text.split("\n").map((line, i) => <div key={i} style={{ ...scaleStyle(p), ...(p.tracking ? { letterSpacing: p.tracking } : {}) }}>{line || <br />}</div>)}
        </div>;
      })}
      {(["n", "e", "s", "w"] as const).map((side) => <i key={side} className={`source-edge ${side}`} contentEditable={false} {...grab("move")} />)}
      <div className={`source-bar ${whole.y + frame.dy < 34 / scale ? "below" : ""}`} contentEditable={false}>
        <button type="button" className="source-grip" aria-label={translateUi("Mover a caixa de texto")} title={translateUi("Arraste para mover o parágrafo")} {...grab("move")}><Move size={12} /></button>
        <button type="button" className="source-remove" aria-label={translateUi("Excluir texto")} title={translateUi("Excluir texto")} onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }} onMouseDown={(e) => e.preventDefault()} onClick={() => void remove()}><Trash2 size={12} /></button>
      </div>
      {/* On a short word eight handles would cover the letters. */}
      {HANDLES.filter((h) => h === "e" || h === "w" || height * scale > 26 || shown.width * scale > 70).map((h) => <i key={h} className={`source-handle ${h}`} data-frame-handle={h} contentEditable={false} {...grab(h)}
        {...(h === "e" ? { role: "slider", tabIndex: 0, "aria-label": translateUi("Largura da caixa de texto"), "aria-valuenow": Math.round(shown.width), title: translateUi("Arraste para ajustar a largura da caixa de texto") } : {})} />)}
      {saving && <span className="source-editor-hint" contentEditable={false}>{translateUi("Aplicando…")}</span>}
    </div>
  </div>;
}
