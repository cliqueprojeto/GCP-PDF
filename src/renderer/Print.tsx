import {t as translateUi} from "./i18n";
import React, { useEffect, useMemo, useState } from "react";
import { Printer, ChevronLeft, ChevronRight, RefreshCw, Usb, Wifi, Wrench } from "lucide-react";
import type { DocumentInfo } from "../shared/types";
import type { PrinterInfo } from "../shared/scanner";
import { Modal } from "./Dialogs";
import { DeviceDiagnosticsModal } from "./DeviceDiagnosticsModal";
import { DEFAULT_PRINT_LAYOUT, PRINT_GRIDS, PRINT_MARGIN_SIDES, PRINT_PAPERS, printSheet, printSheets, type PrintLayout, type PrintRaster } from "../shared/print-layout";

const marginLabels = { top: "Superior", right: "Direita", bottom: "Inferior", left: "Esquerda" };
const paperLabels = { Carta: "Carta (Letter)", Ofício: "Ofício (Legal)", Fólio: "Fólio", Executivo: "Executivo", Tabloide: "Tabloide", "Meia carta": "Meia carta" };
type PreviewPage = Omit<PrintRaster, "bytes"> & { url: string };

type Range = "all" | "current" | "selected" | "custom";
function parseRange(text: string, count: number): number[] | null {
  const pages: number[] = [];
  for (const part of text.split(/[,;]/).map((p) => p.trim()).filter(Boolean)) {
    const m = /^(\d+)\s*(?:-\s*(\d+))?$/.exec(part);
    if (!m) return null;
    const from = Number(m[1]), to = Number(m[2] ?? m[1]);
    if (from < 1 || to < from || to > count) return null;
    for (let p = from; p <= to; p++) pages.push(p - 1);
  }
  return pages.length ? pages : null;
}
/** Print with an on-screen preview of exactly the pages that will be printed. */
export function PrintDialog({ doc, current, selected, onClose, onPrint }: { doc: DocumentInfo; current: number; selected: number[]; onClose: () => void; onPrint: (input: Parameters<typeof window.gcp.printPages>[1]) => void }) {
  const [printers, setPrinters] = useState<PrinterInfo[]>([]), [printer, setPrinter] = useState(""), [loadingPrinters, setLoadingPrinters] = useState(false), [showDiag, setShowDiag] = useState(false);
  const [range, setRange] = useState<Range>("all"), [custom, setCustom] = useState(`1-${doc.pageCount}`), [copies, setCopies] = useState(1);
  const [color, setColor] = useState(true), [duplex, setDuplex] = useState<"simplex" | "longEdge" | "shortEdge">("simplex"), [quality, setQuality] = useState<"normal" | "high">("normal"), [at, setAt] = useState(0);
  const refreshPrinters = () => {
    setLoadingPrinters(true);
    void window.gcp.listPrinters().then((list) => {
      setPrinters(list);
      setPrinter((currentPrinter) => (list.some((p) => p.name === currentPrinter) ? currentPrinter : (list.find((p) => p.isDefault) ?? list[0])?.name ?? ""));
    }).catch(() => {}).finally(() => setLoadingPrinters(false));
  };
  useEffect(() => { refreshPrinters(); }, []);
  const pages = useMemo(() => range === "all" ? doc.pages.map((_, i) => i) : range === "current" ? [current] : range === "selected" ? [...selected].sort((a, b) => a - b) : parseRange(custom, doc.pageCount) ?? [], [range, custom, current, selected, doc]);
  const [layout, setLayout] = useState(DEFAULT_PRINT_LAYOUT);
  const [preview, setPreview] = useState<{ key: string; images: PreviewPage[]; failed?: boolean }>();
  const sheets = useMemo(() => printSheets(pages, layout.perSheet), [pages, layout.perSheet]);
  const sheetIndex = Math.max(0, Math.min(at, sheets.length - 1));
  const pageKey = sheets[sheetIndex]?.join(",") ?? "";
  const previewKey = `${doc.id}/${doc.revision}/${pageKey}`;
  const activePreview = preview?.key === previewKey ? preview : undefined;
  const geometry = useMemo(() => {
    try { return { sheet: printSheet(layout) }; }
    catch (error) { return { error: error instanceof Error ? error.message : String(error) }; }
  }, [layout]);
  useEffect(() => setAt(0), [range, custom, layout.perSheet]);
  useEffect(() => {
    setPreview(undefined);
    if (!pageKey) return;
    let canceled = false;
    const urls: string[] = [];
    const timer = window.setTimeout(() => {
      void window.gcp.printPreview(doc.id, pageKey.split(",").map(Number)).then(images => {
        if (canceled) return;
        setPreview({ key: previewKey, images: images.map(image => {
          const url = URL.createObjectURL(new Blob([new Uint8Array(image.bytes)], { type: "image/png" }));
          urls.push(url);
          return { width: image.width, height: image.height, url };
        }) });
      }).catch(() => { if (!canceled) setPreview({ key: previewKey, images: [], failed: true }); });
    }, 120);
    return () => {
      canceled = true;
      window.clearTimeout(timer);
      urls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [doc.id, pageKey, previewKey]);
  const change = <K extends keyof PrintLayout,>(key: K, value: PrintLayout[K]) =>
    setLayout(previous => ({ ...previous, [key]: value }));
  const sheet = geometry.sheet;
  const slots = sheet && activePreview?.images.map((image, index) => ({ image, cell: sheet.cell(index, image) }));
  const activePrinter = printers.find((p) => p.name === printer);
  return (
    <>
    <Modal title={translateUi("Imprimir")} description={`${doc.name} · ${pages.length} ${translateUi(pages.length === 1 ? "página" : "páginas")}${copies > 1 ? ` × ${copies} ${translateUi("cópias")}` : ""}`} onClose={onClose} wide className="print-modal">
      <div className="print-dialog">
        <aside className="print-options">
          <div className="field">
            <span>{translateUi("Impressora")}</span>
            <div className="print-printer-row">
              <select aria-label={translateUi("Impressora")} value={printer} onChange={(e) => setPrinter(e.target.value)}>
                {!printers.length && <option value="">{translateUi("Nenhuma impressora disponível")}</option>}
                {printers.map((p) => <option key={p.name} value={p.name}>{p.displayName}{p.isDefault ? translateUi(" (padrão)") : ""}</option>)}
              </select>
              <button type="button" className="icon-button" aria-label={translateUi("Atualizar impressoras")} title={translateUi("Atualizar impressoras")} disabled={loadingPrinters} onClick={refreshPrinters}>
                <RefreshCw size={15} className={loadingPrinters ? "spin" : ""} />
              </button>
            </div>
            <div className="print-printer-meta">
              <span>
                {activePrinter?.connection === "network" ? <><Wifi size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />Wi-Fi / Rede</>
                  : activePrinter?.connection === "usb" ? <><Usb size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />Cabo USB</>
                  : activePrinter?.connection === "virtual" ? translateUi("Impressora virtual")
                  : activePrinter ? translateUi("Conectada") : translateUi("USB ou Wi-Fi")}
                {activePrinter?.status ? ` · ${activePrinter.status}` : ""}
              </span>
              <button type="button" className="print-diag-link" onClick={() => setShowDiag(true)}>
                <Wrench size={12} /> {translateUi("Diagnóstico e drivers")}
              </button>
            </div>
          </div>
          <div className="field">{translateUi("Páginas")}{" "}<div className="radio-list">
              {([["all", "Todas", doc.pageCount], ["current", "Página atual", current + 1], ["selected", "Selecionadas", selected.length], ["custom", "Intervalo", undefined]] as const).map(([value, label, number]) => (
                <label key={value} className="check-row"><input type="radio" name="print-range" checked={range === value} disabled={value === "selected" && !selected.length} onChange={() => setRange(value)} /> {translateUi(label)}{number !== undefined && ` (${number})`}</label>
              ))}
              {range === "custom" && <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={translateUi("Ex.: 1-3, 5, 8-10")} aria-label={translateUi("Intervalo")} aria-invalid={!parseRange(custom, doc.pageCount)} className={parseRange(custom, doc.pageCount) ? "" : "invalid"} />}
            </div>
          </div>
          <fieldset className="print-layout-settings">
            <legend>{translateUi("Layout da impressão")}</legend>
            <label className="field">{translateUi("Tamanho do papel")}
              <select value={layout.paper} onChange={e => change("paper", e.target.value as PrintLayout["paper"])}>
                {Object.entries(PRINT_PAPERS).map(([key, [w, h]]) => <option key={key} value={key}>{translateUi(paperLabels[key as keyof typeof paperLabels] ?? key)} · {w} × {h} mm</option>)}
                <option value="custom">{translateUi("Personalizado")}</option>
              </select>
            </label>
            {layout.paper === "custom" && <div className="field-row">
              {(["width", "height"] as const).map(dimension => <label className="field" key={dimension}>{translateUi(dimension === "width" ? "Largura (mm)" : "Altura (mm)")}
                <input type="number" min={25} max={2000} step="any" value={layout.customPaper[dimension]} onChange={e => change("customPaper", { ...layout.customPaper, [dimension]: Number(e.target.value) })} />
              </label>)}
            </div>}
            <div className="field-row">
              <label className="field">{translateUi("Orientação")}
                <select value={layout.landscape ? "landscape" : "portrait"} onChange={e => change("landscape", e.target.value === "landscape")}>
                  <option value="portrait">{translateUi("Retrato")}</option><option value="landscape">{translateUi("Paisagem")}</option>
                </select>
              </label>
              <label className="field">{translateUi("Páginas por folha")}
                <select value={layout.perSheet} onChange={e => change("perSheet", Number(e.target.value) as PrintLayout["perSheet"])}>
                  {Object.keys(PRINT_GRIDS).map(count => <option key={count}>{count}</option>)}
                </select>
              </label>
            </div>
            <label className="field">{translateUi("Margens")}
              <select value={layout.marginMode} onChange={e => change("marginMode", e.target.value as PrintLayout["marginMode"])}>
                <option value="default">{translateUi("Padrão (10 mm)")}</option><option value="minimal">{translateUi("Mínimas (5 mm)")}</option>
                <option value="none">{translateUi("Sem margens")}</option><option value="custom">{translateUi("Personalizadas (mm)")}</option>
              </select>
            </label>
            {layout.marginMode === "custom" && <div className="print-margins">
              {PRINT_MARGIN_SIDES.map(side => <label className="field" key={side}>{translateUi(marginLabels[side])}
                <input type="number" min={0} max={600} step="any" value={layout.margins[side]} onChange={e => change("margins", { ...layout.margins, [side]: Number(e.target.value) })} />
              </label>)}
            </div>}
            <label className="field">{translateUi("Escala")}
              <select value={layout.scaleMode} onChange={e => change("scaleMode", e.target.value as PrintLayout["scaleMode"])}>
                <option value="fit">{translateUi("Ajustar à área útil")}</option><option value="shrink">{translateUi("Reduzir páginas grandes")}</option>
                <option value="actual">{translateUi("Tamanho real (100%)")}</option><option value="custom">{translateUi("Personalizada (%)")}</option>
              </select>
            </label>
            {layout.scaleMode === "custom" && <label className="field">{translateUi("Escala (%)")}
              <input type="number" min={10} max={200} step="any" value={layout.scale} onChange={e => change("scale", Number(e.target.value))} />
            </label>}
            {geometry.error && <p className="print-warning" role="alert">{translateUi(geometry.error)}</p>}
          </fieldset>
          <div className="field-row">
            <label className="field">{translateUi("Cópias")}<input type="number" min={1} max={99} value={copies} onChange={(e) => setCopies(Math.max(1, Math.min(99, Number(e.target.value) || 1)))} /></label>
            <label className="field">{translateUi("Cor")}<select value={color ? "color" : "mono"} onChange={(e) => setColor(e.target.value === "color")}><option value="color">{translateUi("Colorida")}</option><option value="mono">{translateUi("Preto e branco")}</option></select></label>
          </div>
          <label className="field">{translateUi("Frente e verso")}<select value={duplex} onChange={(e) => setDuplex(e.target.value as typeof duplex)}><option value="simplex">{translateUi("Só frente")}</option><option value="longEdge">{translateUi("Frente e verso (borda longa)")}</option><option value="shortEdge">{translateUi("Frente e verso (borda curta)")}</option></select></label>
          <label className="field">{translateUi("Qualidade")}<select value={quality} onChange={(e) => setQuality(e.target.value as typeof quality)}><option value="normal">{translateUi("Normal (200 dpi)")}</option><option value="high">{translateUi("Alta (300 dpi)")}</option></select></label>
        </aside>
        <div className={`print-preview ${color ? "" : "mono"}`}>
          {sheet && sheets.length ? (
            <>
              <div className="print-sheet" style={{ aspectRatio: `${sheet.width} / ${sheet.height}`, maxWidth: `min(100%, ${440 * sheet.width / sheet.height}px)` }} aria-label={translateUi("Prévia da folha")}>
                {slots?.map(({ image, cell }, index) => (
                  <div key={index} className={`print-cell${cell.clipped ? " clipped" : ""}`} style={{
                    left: `${100 * cell.x / sheet.width}%`, top: `${100 * cell.y / sheet.height}%`,
                    width: `${100 * cell.width / sheet.width}%`, height: `${100 * cell.height / sheet.height}%`,
                  }}><img src={image.url} alt={`${translateUi("Página")} ${sheets[sheetIndex]![index]! + 1}`} style={{
                    width: `${100 * cell.imageWidth / cell.width}%`, height: `${100 * cell.imageHeight / cell.height}%`,
                  }} /></div>
                ))}
                {!activePreview && <span className="print-preview-status" role="status">{translateUi("Gerando prévia…")}</span>}
                {activePreview?.failed && <span className="print-preview-status" role="status">{translateUi("Não foi possível gerar a prévia.")}</span>}
              </div>
              <div className="print-nav">
                <button className="icon-button" disabled={sheetIndex <= 0} onClick={() => setAt(sheetIndex - 1)} aria-label={translateUi("Folha anterior")}><ChevronLeft size={16} /></button>
                <span>{translateUi("Folha")} {sheetIndex + 1} {translateUi("de")} {sheets.length}</span>
                <button className="icon-button" disabled={sheetIndex >= sheets.length - 1} onClick={() => setAt(sheetIndex + 1)} aria-label={translateUi("Próxima folha")}><ChevronRight size={16} /></button>
              </div>
              {slots?.some(slot => slot.cell.clipped) && <p className="print-warning" role="status">{translateUi("A escala escolhida corta conteúdo nesta folha.")}</p>}
              {layout.marginMode === "none" && <p className="print-note">{translateUi("A impressão sem margens depende do suporte da impressora.")}</p>}
            </>
          ) : <p className="print-note">{translateUi(sheets.length ? "Revise o layout para ver a prévia." : "Escolha pelo menos uma página válida.")}</p>}
        </div>
      </div>
      <div className="modal-footer">
        <button className="button secondary" onClick={() => { onClose(); void window.gcp.printDocument(doc.id); }}>{translateUi("Diálogo do sistema")}</button>
        <button className="button secondary" onClick={onClose}>{translateUi("Cancelar")}</button>
        <button className="button primary" disabled={!pages.length || !printer || !sheet} onClick={() => onPrint({ pages, printer, copies, color, duplex, quality, layout })}><Printer size={15} />{" "}{translateUi("Imprimir")}</button>
      </div>
    </Modal>
    {showDiag && (
      <DeviceDiagnosticsModal
        kind="printer"
        deviceName={activePrinter?.displayName}
        knownDevices={printers.map((p) => p.displayName)}
        onClose={() => setShowDiag(false)}
        onDevicesChanged={refreshPrinters}
      />
    )}
    </>
  );
}
