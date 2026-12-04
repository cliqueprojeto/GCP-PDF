import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName, PDFString, StandardFonts } from 'pdf-lib';
import { loadPdf } from '../src/main/conversion';
import { linkAt, pageLinks, safeUrl } from '../src/renderer/links';

async function fixture() {
  const pdf = await PDFDocument.create(), font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([400, 300]), second = pdf.addPage([400, 300]);
  page.drawText('Site oficial', { x: 40, y: 250, size: 12, font });
  page.drawText('Contato: financeiro@institutokairos.org.br', { x: 40, y: 200, size: 12, font });
  page.drawText('Acesse www.institutokairos.org.br hoje.', { x: 40, y: 150, size: 12, font });
  page.drawText('Ver anexo', { x: 40, y: 100, size: 12, font });
  const link = (rect: number[], action: Record<string, unknown>) => pdf.context.register(pdf.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: rect, Border: [0, 0, 0], ...action }));
  const web = link([40, 245, 110, 262], { A: pdf.context.obj({ S: 'URI', URI: PDFString.of('https://gestaoculturalpro.com.br/') }) });
  const internal = link([40, 95, 100, 112], { Dest: [second.ref, PDFName.of('Fit')] });
  // A script link must never become clickable.
  const script = link([300, 245, 380, 262], { A: pdf.context.obj({ S: 'URI', URI: PDFString.of('javascript:alert(1)') }) });
  page.node.set(PDFName.of('Annots'), pdf.context.obj([web, internal, script]));
  return loadPdf(await pdf.save());
}

test('links do PDF, endereços digitados no texto e links internos ficam clicáveis', async () => {
  const doc = await fixture(), page = await doc.getPage(1), viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const links = await pageLinks(page as never, doc as never, viewport as never, content.items.filter((i) => 'str' in i) as never);
  const urls = links.map((l) => l.url ?? `page:${l.page}`);
  assert.ok(urls.includes('https://gestaoculturalpro.com.br/'));
  assert.ok(urls.includes('mailto:financeiro@institutokairos.org.br'));
  assert.ok(urls.includes('https://www.institutokairos.org.br/'), 'endereço com www vira link https, sem o ponto final da frase');
  assert.ok(urls.includes('page:1'), 'link interno aponta para a segunda página');
  assert.ok(!urls.some((u) => u.startsWith('javascript')));
  // Hit-testing: a click on "Site oficial" (top-left origin, y = 300 - 250) finds the web link.
  assert.equal(linkAt(links, 60, 44)?.url, 'https://gestaoculturalpro.com.br/');
  assert.equal(linkAt(links, 390, 290), undefined);
  await (doc as unknown as { loadingTask?: { destroy(): Promise<void> } }).loadingTask?.destroy();
});

test('só endereços da web, e-mail e telefone abrem', () => {
  assert.equal(safeUrl('www.site.org.br'), 'https://www.site.org.br/');
  assert.equal(safeUrl('nome@site.org'), 'mailto:nome@site.org');
  assert.equal(safeUrl('tel:+5531999999999'), 'tel:+5531999999999');
  for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', '', undefined]) assert.equal(safeUrl(bad), undefined);
});
