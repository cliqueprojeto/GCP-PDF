export const PAPER_SIZES = {
  A4: [210, 297], A3: [297, 420], A5: [148, 210], Carta: [215.9, 279.4], Ofício: [215.9, 355.6],
} as const;
export type PaperSize = keyof typeof PAPER_SIZES;
export interface BlankOptions { paper: PaperSize; landscape: boolean; pages: number }
export type ScannerTransport = 'usb' | 'network' | 'virtual' | 'unknown';
export interface ScannerDevice {
  id: string;
  name: string;
  transport?: ScannerTransport;
  manufacturer?: string;
  address?: string;
}
export interface ScannerCapabilities {
  sources: string[];
  nativeUi: boolean;
  description: string;
  colors?: ScanOptions['color'][];
  supportsDuplex?: boolean;
  supportsBatch?: boolean;
}
export interface ScanOptions {
  device: string;
  source: string;
  dpi: number;
  color: 'color' | 'gray' | 'bw';
  paper: PaperSize;
  nativeUi: boolean;
  ocr: boolean;
  batch?: boolean;
}
export interface ScanPage { id: string; preview: string; ocr: boolean; warning?: string }
export interface ScanSelection { id: string; rotation: number }

export type PrinterConnection = 'usb' | 'network' | 'virtual' | 'unknown';
export interface PrinterInfo {
  name: string;
  displayName: string;
  isDefault: boolean;
  status?: string;
  connection?: PrinterConnection;
  description?: string;
}

export interface DeviceDiagnosticCheck {
  id: string;
  label: string;
  status: 'ok' | 'warning' | 'error';
  detail: string;
  actionId?: string;
  actionLabel?: string;
}

export interface DetectedHardware {
  name: string;
  vendor?: string;
  vendorId?: string;
  productId?: string;
  transport: ScannerTransport;
  installed: boolean;
  driverHint?: string;
  driverPackage?: string;
  downloadUrl?: string;
  installActionId?: string;
  installActionLabel?: string;
}

export interface DeviceErrorDiagnosis {
  title: string;
  cause: string;
  solution: string;
  actionId?: string;
  actionLabel?: string;
}

export interface DeviceDiagnosticReport {
  kind: 'scanner' | 'printer';
  platform: string;
  distro?: string;
  summary: string;
  checks: DeviceDiagnosticCheck[];
  hardware: DetectedHardware[];
  suggestions: string[];
  errorDiagnosis?: DeviceErrorDiagnosis;
}

export interface DeviceFixResult {
  ok: boolean;
  message: string;
  openedUrl?: string;
  refreshRecommended?: boolean;
}

export function isDuplexSource(source: string): boolean {
  return /duplex|frente\s*e\s*verso/i.test(source);
}

export function isFeederSource(source: string): boolean {
  return /adf|feeder|alimentador|duplex/i.test(source);
}

/**
 * Interleaves front and back pages scanned in two passes (manual duplex).
 * When `reverseBack` is true (default), the second half is reversed (typical when flipping a stack from an ADF).
 */
export function interleaveDuplexPages<T>(items: T[], reverseBack = true): T[] {
  if (items.length < 2) return [...items];
  const half = Math.ceil(items.length / 2);
  const fronts = items.slice(0, half);
  const backs = items.slice(half);
  const orderedBacks = reverseBack ? [...backs].reverse() : backs;
  const result: T[] = [];
  for (let i = 0; i < fronts.length; i++) {
    result.push(fronts[i]!);
    if (i < orderedBacks.length) result.push(orderedBacks[i]!);
  }
  return result;
}

export function blankOptions(raw: unknown): BlankOptions {
  if (raw === undefined) return { paper: 'A4', landscape: false, pages: 1 };
  const v = raw as BlankOptions;
  if (!v || !Object.hasOwn(PAPER_SIZES, v.paper) || typeof v.landscape !== 'boolean' || !Number.isInteger(v.pages) || v.pages < 1 || v.pages > 500) {
    throw new Error('Escolha um papel e de 1 a 500 páginas.');
  }
  return { paper: v.paper, landscape: v.landscape, pages: v.pages };
}

export function scanOptions(raw: unknown): ScanOptions {
  const v = raw as ScanOptions;
  if (
    !v ||
    typeof v.device !== 'string' ||
    !v.device ||
    typeof v.source !== 'string' ||
    ![75, 150, 200, 300, 600].includes(v.dpi) ||
    !['color', 'gray', 'bw'].includes(v.color) ||
    !Object.hasOwn(PAPER_SIZES, v.paper) ||
    typeof v.nativeUi !== 'boolean' ||
    typeof v.ocr !== 'boolean' ||
    (v.batch !== undefined && typeof v.batch !== 'boolean')
  ) {
    throw new Error('Parâmetros de digitalização inválidos.');
  }
  const normalized: ScanOptions = {
    device: v.device,
    source: v.source,
    dpi: v.dpi,
    color: v.color,
    paper: v.paper,
    nativeUi: v.nativeUi,
    ocr: v.ocr,
  };
  if (v.batch !== undefined) normalized.batch = v.batch;
  return normalized;
}
