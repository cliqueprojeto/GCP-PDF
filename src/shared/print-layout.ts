export const PRINT_PAPERS = {
  A0: [841, 1189], A1: [594, 841], A2: [420, 594], A3: [297, 420],
  A4: [210, 297], A5: [148, 210], A6: [105, 148], A7: [74, 105],
  A8: [52, 74], A9: [37, 52], A10: [26, 37],
  B0: [1000, 1414], B1: [707, 1000], B2: [500, 707], B3: [353, 500],
  B4: [250, 353], B5: [176, 250], B6: [125, 176], B7: [88, 125],
  B8: [62, 88], B9: [44, 62], B10: [31, 44], 'JIS B5': [182, 257],
  Carta: [215.9, 279.4], Ofício: [215.9, 355.6], Fólio: [215.9, 330.2],
  Executivo: [184.15, 266.7], Tabloide: [279.4, 431.8], 'Meia carta': [139.7, 215.9],
  C4: [229, 324], C5: [162, 229], C6: [114, 162], DL: [110, 220],
  '#10': [104.8, 241.3], '10 × 15 cm': [100, 150], '13 × 18 cm': [130, 180],
} as const;

export const PRINT_GRIDS = {1: [1, 1], 2: [1, 2], 4: [2, 2], 6: [2, 3], 9: [3, 3], 16: [4, 4]} as const;
export const PRINT_MARGIN_SIDES = ['top', 'right', 'bottom', 'left'] as const;
type Margins = Record<typeof PRINT_MARGIN_SIDES[number], number>;

export interface PrintLayout {
  paper: keyof typeof PRINT_PAPERS | 'custom';
  customPaper: { width: number; height: number };
  landscape: boolean;
  perSheet: keyof typeof PRINT_GRIDS;
  marginMode: 'default' | 'minimal' | 'none' | 'custom';
  margins: Margins;
  scaleMode: 'fit' | 'shrink' | 'actual' | 'custom';
  scale: number;
}

export interface PrintRequest {
  pages: number[];
  printer?: string;
  copies?: number;
  color?: boolean;
  duplex?: 'simplex' | 'longEdge' | 'shortEdge';
  quality?: 'normal' | 'high';
  layout?: PrintLayout;
}

export interface PrintRaster {
  bytes: Uint8Array;
  width: number;
  height: number;
}

export const DEFAULT_PRINT_LAYOUT: PrintLayout = {
  paper: 'A4', customPaper: { width: 210, height: 297 }, landscape: false, perSheet: 1,
  marginMode: 'default', margins: { top: 10, right: 10, bottom: 10, left: 10 },
  scaleMode: 'fit', scale: 100,
};

const pt = (mm: number) => mm * 72 / 25.4;
const between = (value: number, min: number, max: number) => Number.isFinite(value) && value >= min && value <= max;

export function printSheet(layout: PrintLayout = DEFAULT_PRINT_LAYOUT) {
  if (!layout || typeof layout.landscape !== 'boolean' || !Number.isInteger(layout.perSheet) ||
      !Object.hasOwn(PRINT_GRIDS, layout.perSheet) || !['default', 'minimal', 'none', 'custom'].includes(layout.marginMode) ||
      !['fit', 'shrink', 'actual', 'custom'].includes(layout.scaleMode) ||
      (layout.scaleMode === 'custom' && !between(layout.scale, 10, 200))) {
    throw new Error('Configuração de impressão inválida.');
  }
  const dimensions = layout.paper === 'custom' ? [layout.customPaper?.width, layout.customPaper?.height] :
    Object.hasOwn(PRINT_PAPERS, layout.paper) ? PRINT_PAPERS[layout.paper] : [];
  const [paperWidth = NaN, paperHeight = NaN] = dimensions;
  if (!between(paperWidth, 25, 2000) || !between(paperHeight, 25, 2000)) {
    throw new Error('Use dimensões de papel entre 25 e 2.000 mm.');
  }
  const short = Math.min(paperWidth, paperHeight), long = Math.max(paperWidth, paperHeight);
  const [widthMm, heightMm] = layout.landscape ? [long, short] : [short, long];
  const preset = layout.marginMode === 'none' ? 0 : layout.marginMode === 'minimal' ? 5 : 10;
  const values = PRINT_MARGIN_SIDES.map(side => layout.marginMode === 'custom' ? layout.margins?.[side] : preset);
  if (!values.every(value => between(value, 0, 600))) throw new Error('Informe margens válidas em milímetros.');
  const [top, right, bottom, left] = values.map(pt) as [number, number, number, number];
  const width = pt(widthMm), height = pt(heightMm);
  const [portraitColumns, portraitRows] = PRINT_GRIDS[layout.perSheet];
  const [columns, rows] = layout.landscape ? [portraitRows, portraitColumns] : [portraitColumns, portraitRows];
  const gap = layout.perSheet > 1 ? pt(2) : 0;
  const cellWidth = (width - left - right - gap * (columns - 1)) / columns;
  const cellHeight = (height - top - bottom - gap * (rows - 1)) / rows;
  if (cellWidth < pt(5) || cellHeight < pt(5)) throw new Error('As margens ocupam espaço demais nesta folha.');

  return {
    width, height, widthMm, heightMm,
    cell(index: number, page: { width: number; height: number }) {
      const fit = Math.min(cellWidth / page.width, cellHeight / page.height);
      const scale = layout.scaleMode === 'fit' ? fit : layout.scaleMode === 'shrink' ? Math.min(1, fit) :
        layout.scaleMode === 'actual' ? 1 : layout.scale / 100;
      const imageWidth = page.width * scale, imageHeight = page.height * scale;
      return {
        x: left + index % columns * (cellWidth + gap),
        y: top + Math.floor(index / columns) * (cellHeight + gap),
        width: cellWidth, height: cellHeight,
        imageWidth, imageHeight,
        clipped: imageWidth > cellWidth + 0.01 || imageHeight > cellHeight + 0.01,
      };
    },
  };
}

export function printSheets<T>(pages: readonly T[], perSheet: PrintLayout['perSheet']): T[][] {
  return Array.from({ length: Math.ceil(pages.length / perSheet) }, (_, index) =>
    pages.slice(index * perSheet, (index + 1) * perSheet));
}
