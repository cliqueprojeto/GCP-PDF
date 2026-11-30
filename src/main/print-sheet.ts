import {printSheets, type PrintRaster, type PrintLayout, type printSheet} from '../shared/print-layout';

export function printMarkup(pages: PrintRaster[], sheet: ReturnType<typeof printSheet>, perSheet: PrintLayout['perSheet'], color: boolean): string {
  const pt = (value: number) => `${value.toFixed(5)}pt`;
  const sides = printSheets(pages, perSheet).map((side, index) =>
    `<section>${side.map((page, slot) => {
      const cell = sheet.cell(slot, page);
      return `<div style="left:${pt(cell.x)};top:${pt(cell.y)};width:${pt(cell.width)};height:${pt(cell.height)}"><img src="p${index * perSheet + slot}.png" style="width:${pt(cell.imageWidth)};height:${pt(cell.imageHeight)}"></div>`;
    }).join('')}</section>`);
  return `<!doctype html><meta charset="utf-8"><style>
    @page{size:${pt(sheet.width)} ${pt(sheet.height)};margin:0}
    html,body{margin:0;padding:0}
    section{position:relative;width:100%;height:${pt(sheet.height - 0.5)};break-after:page}
    section:last-child{break-after:auto}
    section div{position:absolute;overflow:hidden}
    img{display:block;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);${color ? '' : 'filter:grayscale(1)'}}
  </style>${sides.join('')}`;
}
