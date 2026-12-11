import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PDFDocument } from 'pdf-lib';
import { createCanvas } from '@napi-rs/canvas';
import { optimizePdfBytes, splitPagesBySize } from '../src/main/pdf-compress';
import { PdfCraftSession } from '../src/main/pdfcraft-session';

test('optimizePdfBytes binary-searches targetMb for highest quality that fits', async () => {
  const source = new Uint8Array(10_000_000); // 10 MB synthetic source
  const calls: number[] = [];
  const fakeOptimize = async (_src: Uint8Array, args: Record<string, unknown>) => {
    const color = args.color as { downsample?: boolean; ppi?: number; quality?: number } | undefined;
    if (!color?.downsample) return new Uint8Array(9_500_000);
    const ppi = color.ppi ?? 150;
    calls.push(ppi);
    // Simulate file size proportional to ppi^1.5
    const simulatedBytes = Math.round((ppi / 220) ** 1.6 * 8_000_000);
    return new Uint8Array(simulatedBytes);
  };

  // Target 4 MB -> should find highest ppi <= 4 MB in <= 5 calls
  const result = await optimizePdfBytes(
    source,
    { level: 'target', targetMb: 4, metadata: true, bookmarks: false, attachments: false, comments: false },
    fakeOptimize,
  );
  assert.equal(result.reachedTarget, true);
  assert.ok(result.bytes.length <= 4 * 1024 * 1024);
  assert.ok(calls.length <= 5, `expected binary search <= 5 calls, got ${calls.length}`);

  // Impossible target (0.1 MB) -> returns smallest with reachedTarget: false
  const impossible = await optimizePdfBytes(
    source,
    { level: 'target', targetMb: 0.1, metadata: true, bookmarks: false, attachments: false, comments: false },
    fakeOptimize,
  );
  assert.equal(impossible.reachedTarget, false);
  assert.equal(impossible.appliedPpi, 48);
});

test('splitPagesBySize partitions all pages accurately within limit using binary search', async () => {
  // 10 pages, each page adds ~100 KB, overhead ~10 KB
  let renderCalls = 0;
  const parts = await splitPagesBySize(10, 320_000, async (start, end) => {
    renderCalls++;
    return new Uint8Array(10_000 + (end - start) * 100_000);
  });
  // Limit 320 KB fits 3 pages (310 KB) per part -> 3 + 3 + 3 + 1 = 4 parts
  assert.equal(parts.length, 4);
  assert.equal(parts[0]!.length, 310_000);
  assert.equal(parts[1]!.length, 310_000);
  assert.equal(parts[2]!.length, 310_000);
  assert.equal(parts[3]!.length, 110_000);
  assert.ok(renderCalls < 25);
});

test('real pdfcraft-cli compression reduces scanned PDF size substantially across levels and targetMb', async (t) => {
  const bin = resolve('assets/pdfcraft', process.platform === 'win32' ? 'pdfcraft-cli.exe' : 'pdfcraft-cli');
  if (!existsSync(bin)) {
    t.skip('pdfcraft-cli native binary not present');
    return;
  }
  const c = createCanvas(1240, 1754);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8f7f2';
  ctx.fillRect(0, 0, 1240, 1754);
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgb(${(i * 37) % 200},${(i * 71) % 200},${(i * 19) % 200})`;
    ctx.fillRect(60 + (i % 5) * 220, 80 + Math.floor(i / 5) * 120, 180, 90);
  }
  ctx.fillStyle = '#111111';
  ctx.font = '28px sans-serif';
  for (let y = 100; y < 1650; y += 45) {
    ctx.fillText(`Documento cultural digitalizado linha ${y} - texto de teste`, 70, y);
  }
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  page.drawImage(await pdf.embedJpg(c.toBuffer('image/jpeg', 98)), { x: 0, y: 0, width: 595.28, height: 841.89 });
  const source = await pdf.save();

  const engine = new PdfCraftSession(() => bin);
  try {
    const low = await optimizePdfBytes(
      source,
      { level: 'low', metadata: true, bookmarks: false, attachments: false, comments: false },
      (bytes, args) => engine.optimize(bytes, args),
    );
    assert.ok(low.bytes.length < source.length * 0.5, `expected >50% reduction, got ${low.bytes.length} vs ${source.length}`);

    const target = await optimizePdfBytes(
      source,
      { level: 'target', targetMb: 0.2, metadata: true, bookmarks: false, attachments: false, comments: false },
      (bytes, args) => engine.optimize(bytes, args),
    );
    assert.equal(target.reachedTarget, true);
    assert.ok(target.bytes.length <= Math.floor(0.2 * 1024 * 1024));
  } finally {
    await engine.dispose();
  }
});
