/** Formats of form fields: what the user picks, what the PDF stores (Acrobat's standard AF* format scripts,
 * understood by Acrobat, Foxit, Chrome, Edge and the GCP-PDF itself) and the mask applied while typing. */
export type FieldFormatChoice =
  | { kind: 'none' }
  | { kind: 'date'; pattern: string }
  | { kind: 'time'; pattern: string }
  | { kind: 'number'; decimals: number; currency: string; separator: number }
  | { kind: 'percent'; decimals: number }
  | { kind: 'mask'; mask: string; preset?: FieldPreset };
export type FieldPreset = 'cpf' | 'cnpj' | 'cep' | 'phone' | 'mobile' | 'zip' | 'rg' | 'plate' | 'custom';

/** Date patterns offered, in the PDF's notation (d day, m month, y year). */
export const DATE_PATTERNS = ['dd/mm/yyyy', 'mm/dd/yyyy', 'yyyy-mm-dd', 'dd/mm/yy', 'mm/yyyy', 'dd.mm.yyyy', 'dd-mm-yyyy'];
export const TIME_PATTERNS = ['HH:MM', 'HH:MM:ss', 'h:MM tt'];
export const MASKS: Record<Exclude<FieldPreset, 'custom'>, string> = {
  cpf: '999.999.999-99', cnpj: '99.999.999/9999-99', cep: '99999-999', phone: '(99) 9999-9999', mobile: '(99) 99999-9999', zip: '99999', rg: '99.999.999-X', plate: 'AAA-9X99',
};
/** The user's own way of writing dates: day first in Brazil, Portugal, Spain and most of the world, month
 * first in the United States (and Canadian English, the Philippines…). */
export function defaultDatePattern(locale: string): string {
  const tag = locale.toLowerCase();
  if (/^en-(us|ph|ca)$/.test(tag) || tag === 'en') return 'mm/dd/yyyy';
  if (/^(zh|ja|ko|hu|lt|sv|fr-ca)/.test(tag)) return 'yyyy-mm-dd';
  return 'dd/mm/yyyy';
}
/** The pattern written the way people read it in the interface language ("dd/mm/aaaa", "mm/dd/yyyy"…). */
export function datePatternLabel(pattern: string, language: string): string {
  if (language.startsWith('pt') || language.startsWith('es')) return pattern.replace(/y/g, 'a');
  return pattern;
}
/** Number punctuation of the interface: Brazil and Spain use "1.234,56", English "1,234.56". */
export function defaultSeparator(locale: string) { return locale.toLowerCase().startsWith('en') ? 0 : 2; }
export function defaultCurrency(locale: string) {
  const tag = locale.toLowerCase();
  return tag.startsWith('pt') ? 'R$ ' : tag === 'en-gb' ? '£' : tag.startsWith('en') ? '$' : tag.startsWith('es') ? '€' : 'R$ ';
}

/** The ready-made formats shown as tools and cards, each with the format it stores. */
export interface FormatOption { id: string; label: string; hint: string; choice: (locale: string) => FieldFormatChoice }
export const FORMAT_OPTIONS: FormatOption[] = [
  { id: 'none', label: 'Texto livre', hint: 'Qualquer texto', choice: () => ({ kind: 'none' }) },
  { id: 'date', label: 'Data', hint: 'Formato do seu idioma', choice: (l) => ({ kind: 'date', pattern: defaultDatePattern(l) }) },
  { id: 'time', label: 'Hora', hint: '14:30', choice: () => ({ kind: 'time', pattern: 'HH:MM' }) },
  { id: 'currency', label: 'Moeda', hint: 'R$ 1.234,56', choice: (l) => ({ kind: 'number', decimals: 2, currency: defaultCurrency(l), separator: defaultSeparator(l) }) },
  { id: 'number', label: 'Número', hint: '1.234,56', choice: (l) => ({ kind: 'number', decimals: 2, currency: '', separator: defaultSeparator(l) }) },
  { id: 'percent', label: 'Porcentagem', hint: '12,5%', choice: () => ({ kind: 'percent', decimals: 1 }) },
  { id: 'cpf', label: 'CPF', hint: '000.000.000-00', choice: () => ({ kind: 'mask', mask: MASKS.cpf, preset: 'cpf' }) },
  { id: 'cnpj', label: 'CNPJ', hint: '00.000.000/0000-00', choice: () => ({ kind: 'mask', mask: MASKS.cnpj, preset: 'cnpj' }) },
  { id: 'cep', label: 'CEP', hint: '00000-000', choice: () => ({ kind: 'mask', mask: MASKS.cep, preset: 'cep' }) },
  { id: 'mobile', label: 'Celular', hint: '(00) 00000-0000', choice: () => ({ kind: 'mask', mask: MASKS.mobile, preset: 'mobile' }) },
  { id: 'phone', label: 'Telefone fixo', hint: '(00) 0000-0000', choice: () => ({ kind: 'mask', mask: MASKS.phone, preset: 'phone' }) },
  { id: 'custom', label: 'Formato personalizado', hint: 'Sua própria máscara', choice: () => ({ kind: 'mask', mask: '', preset: 'custom' }) },
];
export function optionOf(choice: FieldFormatChoice): string {
  if (choice.kind === 'mask') return choice.preset && choice.preset !== 'custom' && MASKS[choice.preset] === choice.mask ? choice.preset : (Object.entries(MASKS).find(([, m]) => m === choice.mask)?.[0] ?? 'custom');
  if (choice.kind === 'number') return choice.currency.trim() ? 'currency' : 'number';
  return choice.kind;
}

/** Valid custom mask (Acrobat's notation): 9 digit, A letter, O letter or digit, X any character; anything
 * else is written as is. */
export function validMask(mask: string) { return mask.length > 0 && mask.length <= 60 && /[9AOX]/.test(mask) && !/["'\\]/.test(mask); }

/** What the PDF engine stores for a choice (form_set_props "format"). */
export function engineFormat(choice: FieldFormatChoice): unknown {
  switch (choice.kind) {
    case 'none': return 'none';
    case 'date': return { type: 'date', pattern: choice.pattern };
    case 'time': return { type: 'time', pattern: choice.pattern };
    case 'number': return { type: 'number', decimals: choice.decimals, separator: choice.separator, currency: choice.currency, negative: 0 };
    case 'percent': return { type: 'percent', decimals: choice.decimals };
    case 'mask': return { type: 'mask', mask: choice.mask };
  }
}
/** Checks a choice that came from the window before it reaches the engine. */
export function checkChoice(value: unknown): FieldFormatChoice | undefined {
  const c = value as FieldFormatChoice;
  if (!c || typeof c !== 'object') return undefined;
  const digits = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 6;
  switch (c.kind) {
    case 'none': return c;
    case 'date': return typeof c.pattern === 'string' && /^[dmy./\- ]{2,12}$/.test(c.pattern) ? c : undefined;
    case 'time': return TIME_PATTERNS.includes(c.pattern) ? c : undefined;
    case 'number': return digits(c.decimals) && [0, 1, 2, 3].includes(c.separator) && typeof c.currency === 'string' && c.currency.length <= 6 && !/["'\\]/.test(c.currency) ? c : undefined;
    case 'percent': return digits(c.decimals) ? c : undefined;
    case 'mask': return typeof c.mask === 'string' && validMask(c.mask) ? c : undefined;
  }
  return undefined;
}
