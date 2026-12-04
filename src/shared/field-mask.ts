import type { FieldFormat } from "./types";

/** The mask of a form field applied to what the user typed (CPF, CNPJ, CEP, phones, dates, times, money,
 * numbers, percentages and custom masks), as Acrobat formats it. */
export function applyFormat(value: string, format: FieldFormat): string {
  if (format.kind === "mask" || format.kind === "date" || format.kind === "time") {
    // Dates and times keep their separators: each letter of the pattern (d, m, y, H, M, s) takes a digit.
    const pattern = format.kind === "mask" ? format.mask : format.mask.replace(/tt/g, "").trim().replace(/[dmyHhMs]/g, "9");
    const chars = [...value].filter((c) => /[0-9A-Za-zÀ-ÿ]/.test(c));
    let out = "", k = 0;
    for (const p of pattern) {
      if (k >= chars.length) break;
      const c = chars[k]!;
      if (p === "9") { if (/\d/.test(c)) { out += c; k++; } else { k++; continue; } }
      else if (p === "A") { if (/\p{L}/u.test(c)) { out += c; k++; } else { k++; continue; } }
      else if (p === "O" || p === "X") { out += c; k++; }
      else out += p;
    }
    return out;
  }
  const numeric = format as Extract<FieldFormat, { decimals: number }>;
  const negative = /^\s*-/.test(value);
  const digits = value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (!digits) return negative ? "-" : "";
  const decimals = numeric.decimals, n = Number(digits) / 10 ** decimals;
  // Acrobat separator styles: 0 "1,234.56", 1 "1234.56", 2 "1.234,56", 3 "1234,56" (percent fields use the interface's).
  const separator = numeric.kind === "percent" ? 2 : numeric.separator;
  const text = n.toLocaleString(separator === 0 || separator === 1 ? "en-US" : "pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: separator === 0 || separator === 2 });
  const signed = (negative ? "-" : "") + text;
  return numeric.kind === "percent" ? signed + "%" : (numeric.currency ? numeric.currency.trim() + " " : "") + signed;
}
