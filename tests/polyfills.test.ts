import {test} from 'node:test';
import assert from 'node:assert/strict';

test('fontes dos PDFs nos iPads antigos: ArrayBuffer.transferToFixedLength', async () => {
  const proto = ArrayBuffer.prototype as unknown as Record<string, unknown>, original = proto.transferToFixedLength;
  delete proto.transferToFixedLength;
  try {
    await import('../src/mobile/polyfills.js' as string);
    const call = (bytes: number[], length?: number) => [...new Uint8Array((proto.transferToFixedLength as (this: ArrayBuffer, n?: number) => ArrayBuffer).call(Uint8Array.from(bytes).buffer, length))];
    assert.deepEqual([call([1, 2, 3], 2), call([1, 2], 4), call([1, 2])], [[1, 2], [1, 2, 0, 0], [1, 2]]);
    assert.notEqual(proto.transferToFixedLength, original);
  } finally { Object.defineProperty(ArrayBuffer.prototype, 'transferToFixedLength', {value: original, writable: true, configurable: true}); }
});
