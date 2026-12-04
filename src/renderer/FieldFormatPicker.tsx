import { t as translateUi, getLocale } from "./i18n";
import React, { useState } from "react";
import { Banknote, Building2, CalendarDays, Clock, Hash, IdCard, MapPin, Percent, Phone, Regex, Smartphone, Type } from "lucide-react";
import type { FieldFormat, FieldProps, PageRef } from "../shared/types";
import { DATE_PATTERNS, FORMAT_OPTIONS, MASKS, TIME_PATTERNS, datePatternLabel, defaultDatePattern, optionOf, validMask, type FieldFormatChoice } from "../shared/field-format-catalog";
import { applyFormat } from "../shared/field-mask";
import { loadPage } from "./pdf";

export const FORMAT_ICONS: Record<string, React.ReactNode> = {
  none: <Type size={18} />, date: <CalendarDays size={18} />, time: <Clock size={18} />, currency: <Banknote size={18} />, number: <Hash size={18} />, percent: <Percent size={18} />,
  cpf: <IdCard size={18} />, cnpj: <Building2 size={18} />, cep: <MapPin size={18} />, mobile: <Smartphone size={18} />, phone: <Phone size={18} />, custom: <Regex size={18} />,
};
/** Language and region of the user, for dates and numbers ("pt-BR", "en-US"…). */
export function userRegion() {
  const ui = getLocale(), system = typeof navigator !== "undefined" ? navigator.language : "";
  return system.toLowerCase().startsWith(ui.slice(0, 2).toLowerCase()) ? system : ui;
}
export function choiceFromFormat(format: FieldFormat | undefined): FieldFormatChoice {
  if (!format) return { kind: "none" };
  if (format.kind === "date") return { kind: "date", pattern: format.mask };
  if (format.kind === "time") return { kind: "time", pattern: TIME_PATTERNS.includes(format.mask) ? format.mask : "HH:MM" };
  if (format.kind === "mask") return { kind: "mask", mask: format.mask, preset: (Object.entries(MASKS).find(([, m]) => m === format.mask)?.[0] ?? "custom") as never };
  if (format.kind === "percent") return { kind: "percent", decimals: format.decimals };
  if (format.kind === "number") return { kind: "number", decimals: format.decimals, currency: format.currency, separator: format.separator };
  return { kind: "none" };
}
const hex = (c: ArrayLike<number> | null | undefined) => (c && c.length >= 3 ? "#" + [c[0]!, c[1]!, c[2]!].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("") : "none");
const STYLES: Record<number, NonNullable<NonNullable<FieldProps["appearance"]>["style"]>> = { 1: "solid", 2: "dashed", 3: "beveled", 4: "inset", 5: "underline" };

/** The field as it is now in the PDF (name, tip, flags, colours, border, font size, alignment and format),
 * so the properties window starts from what the field really has. */
export async function readFieldProps(page: PageRef, name: string): Promise<FieldProps | null> {
  const annotations = (await (await loadPage(page)).getAnnotations({ intent: "display" })) as Record<string, any>[];
  const widget = annotations.find((a) => a.fieldName === name);
  if (!widget) return null;
  const formats = await window.gcp.getFieldFormats(page.base).catch(() => ({} as Record<string, FieldFormat>));
  const da = widget.defaultAppearanceData ?? {};
  return {
    name,
    tooltip: widget.alternativeText ?? "",
    required: !!widget.required,
    read_only: !!widget.readOnly,
    multiline: !!widget.multiLine,
    font_size: Number(da.fontSize) || 0,
    align: (["left", "center", "right"] as const)[widget.textAlignment ?? 0] ?? "left",
    appearance: { border: hex(widget.borderColor), fill: hex(widget.backgroundColor), text_color: hex(da.fontColor) === "none" ? "#000000" : hex(da.fontColor), width: widget.borderStyle?.width ?? (widget.borderColor ? 1 : 0), style: STYLES[widget.borderStyle?.style as number] ?? "solid" },
    format: choiceFromFormat(formats[name]),
    options: Array.isArray(widget.options) ? widget.options.map((o: { displayValue?: string; exportValue?: string }) => o.displayValue ?? o.exportValue ?? "").filter(Boolean) : undefined,
  };
}

const SEPARATORS: [number, string][] = [[2, "1.234,56"], [0, "1,234.56"], [3, "1234,56"], [1, "1234.56"]];
const CURRENCIES = ["R$ ", "US$ ", "$", "€", "£", ""];
const sample = (choice: FieldFormatChoice) => choice.kind === "date" || choice.kind === "time" ? "" : choice.kind === "mask" ? "" : "123456";

/** Format of a text field: cards with icons for the ready-made formats, the options of each one and a
 * try-it box that applies the mask exactly as it will work while filling in. */
export function FieldFormatPicker({ value, onChange }: { value: FieldFormatChoice; onChange: (choice: FieldFormatChoice) => void }) {
  const region = userRegion(), language = getLocale(), selected = optionOf(value);
  const [test, setTest] = useState(sample(value));
  const pick = (id: string) => { const option = FORMAT_OPTIONS.find((o) => o.id === id)!; const next = option.choice(region); onChange(next); setTest(sample(next)); };
  const preview = (() => { try { return value.kind === "none" ? test : applyFormat(test, value.kind === "mask" ? { kind: "mask", mask: value.mask } : value.kind === "date" ? { kind: "date", mask: value.pattern } : value.kind === "time" ? { kind: "time", mask: value.pattern } : value as never); } catch { return test; } })();
  const suggested = defaultDatePattern(region);
  return (
    <div className="format-picker">
      <div className="format-cards">
        {FORMAT_OPTIONS.map((o) => (
          <button key={o.id} type="button" className={`format-card ${selected === o.id ? "selected" : ""}`} onClick={() => pick(o.id)} title={translateUi(o.hint)}>
            {FORMAT_ICONS[o.id]}<span>{translateUi(o.label)}</span>
          </button>
        ))}
      </div>
      {value.kind === "date" && (
        <label className="field">{translateUi("Formato da data")}<select value={value.pattern} onChange={(e) => onChange({ kind: "date", pattern: e.target.value })}>
          {[...new Set([suggested, ...DATE_PATTERNS])].map((p) => <option key={p} value={p}>{datePatternLabel(p, language)}{p === suggested ? ` — ${translateUi("sugerido para o seu idioma")}` : ""}</option>)}
        </select></label>
      )}
      {value.kind === "time" && (
        <label className="field">{translateUi("Formato da hora")}<select value={value.pattern} onChange={(e) => onChange({ kind: "time", pattern: e.target.value })}>
          {TIME_PATTERNS.map((p) => <option key={p} value={p}>{p === "HH:MM" ? "14:30" : p === "HH:MM:ss" ? "14:30:00" : "2:30 PM"}</option>)}
        </select></label>
      )}
      {value.kind === "number" && (
        <div className="field-row">
          {selected === "currency" && <label className="field">{translateUi("Moeda")}<select value={value.currency} onChange={(e) => onChange({ ...value, currency: e.target.value })}>{CURRENCIES.filter(Boolean).map((c) => <option key={c} value={c}>{c.trim()}</option>)}</select></label>}
          <label className="field">{translateUi("Casas decimais")}<select value={value.decimals} onChange={(e) => onChange({ ...value, decimals: Number(e.target.value) })}>{[0, 1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
          <label className="field">{translateUi("Pontuação")}<select value={value.separator} onChange={(e) => onChange({ ...value, separator: Number(e.target.value) })}>{SEPARATORS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        </div>
      )}
      {value.kind === "percent" && (
        <label className="field">{translateUi("Casas decimais")}<select value={value.decimals} onChange={(e) => onChange({ kind: "percent", decimals: Number(e.target.value) })}>{[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
      )}
      {value.kind === "mask" && (
        <>
          <label className="field">{translateUi("Máscara")}<input value={value.mask} maxLength={60} placeholder="Ex.: AAA-9999" onChange={(e) => onChange({ kind: "mask", mask: e.target.value, preset: (Object.entries(MASKS).find(([, m]) => m === e.target.value)?.[0] ?? "custom") as never })} /></label>
          <p className="muted format-legend"><b>9</b> {translateUi("número")} · <b>A</b> {translateUi("letra")} · <b>O</b> {translateUi("letra ou número")} · <b>X</b> {translateUi("qualquer caractere")} · {translateUi("os demais (como . - / ( ) e espaço) aparecem sozinhos ao digitar.")}</p>
          {value.mask && !validMask(value.mask) && <p className="quick-error">{translateUi("A máscara precisa ter pelo menos um 9, A, O ou X e não pode ter aspas nem barra invertida.")}</p>}
        </>
      )}
      {value.kind !== "none" && (
        <label className="field">{translateUi("Teste o preenchimento")}<input value={preview} onChange={(e) => setTest(e.target.value)} placeholder={translateUi("Digite aqui para ver a máscara funcionando")} /></label>
      )}
    </div>
  );
}
