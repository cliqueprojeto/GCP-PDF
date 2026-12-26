/** Which breaks between printed rows exist only because the text reached the edge (0 = after the first row).
 * Lists and short lines, such as addresses, are breaks the author wanted. */
export function softBreaks(rows: string[]): number[] {
 const lines = rows.map(r => r.trim()), longest = Math.max(0, ...lines.map(r => r.length));
 const bullet = /^(?:[•▪●◦‣*–—-]|\(?[\divxlc]{1,4}[.)]|\(?[a-z][.)])\s/i;
 if (lines.length < 2 || longest < 30) return [];
 return lines.slice(0, -1).flatMap((row, i) => {
  const next = lines[i + 1]!;
  return row && next && !bullet.test(next) && row.length + 1 + next.split(/\s+/)[0]!.length > longest * .93 ? [i] : [];
 });
}
/** Joins the soft breaks of `original` that `draft` still has, so an edited paragraph flows again instead of
 * leaving short lines in the middle. Breaks the user typed stay. */
export function reflowText(original: string, draft: string): string {
 const rows = original.replace(/\n+$/, '').split('\n').map(r => r.trim());
 const last = (r: string) => r.trim().split(/\s+/).at(-1) ?? '', starts = (line: string, words: string) => (line.trim() + ' ').startsWith(words + ' ');
 const soft = softBreaks(rows).map(i => ({before: last(rows[i]!), after: rows[i + 1]!.split(/\s+/).slice(0, 2).join(' ')}));
 if (!soft.length) return draft;
 const lines = draft.split('\n'), joined = new Set<number>(), left = new Set(soft);
 const rules: ((s: typeof soft[number], i: number) => boolean)[] = [
  (s, i) => last(lines[i]!) === s.before && starts(lines[i + 1]!, s.after),
  (s, i) => starts(lines[i + 1]!, s.after),
  (s, i) => last(lines[i]!) === s.before,
 ];
 for (const rule of rules) for (const s of [...left]) for (let i = 0; i < lines.length - 1; i++) if (!joined.has(i) && lines[i]!.trim() && lines[i + 1]!.trim() && rule(s, i)) { joined.add(i); left.delete(s); break; }
 return lines.reduce((out, line, i) => i === 0 ? line : joined.has(i - 1) ? `${out.trimEnd()} ${line.trimStart()}` : `${out}\n${line}`, '');
}
/** Wraps one typed line at `width` as the page shows it: between words, and inside a word only when the word
 * alone is wider. `end` marks the last row, which justified text leaves as it is. */
export function wrapLine(line: string, width: number, measure: (text: string) => number): {text: string; end: boolean}[] {
 const rows: string[] = [], fits = (text: string) => measure(text) <= width + .5;
 let row = '';
 for (const piece of line.match(/\s+|\S+/g) ?? []) {
  if (fits((row + piece).trimEnd())) { row += piece; continue; }
  if (row.trim()) { rows.push(row.trimEnd()); row = ''; if (/^\s/.test(piece)) continue; }
  for (const letter of piece) { if (row && !fits(row + letter)) { rows.push(row); row = ''; } row += letter; }
 }
 rows.push(row.trimEnd());
 return rows.map((text, i) => ({text, end: i === rows.length - 1}));
}
