// What WebKit still lacks. Runs in the page (globals.ts) and at the top of PDF.js' worker (vite.mobile.config.ts).
// Safari 16 and 17: iPads and iPhones that no longer get new systems.
Promise.withResolvers ??= function () {
  let resolve, reject;
  const promise = new this((a, b) => { resolve = a; reject = b; });
  return {promise, resolve, reject};
};
if (typeof AbortSignal === 'function') AbortSignal.any ??= signals => {
  const list = [...signals], controller = new AbortController();
  for (const signal of list) {
    if (signal.aborted) { controller.abort(signal.reason); break; }
    signal.addEventListener('abort', () => controller.abort(signal.reason), {once: true, signal: controller.signal});
  }
  return controller.signal;
};
// PDF.js builds each font's data with this; without it (Safari before 17.4) every letter of a PDF is silently left out.
// Unlike the real one, the original buffer stays usable.
for (const name of ['transfer', 'transferToFixedLength']) if (!ArrayBuffer.prototype[name]) Object.defineProperty(ArrayBuffer.prototype, name, {
  value(length = this.byteLength) {
    const copy = new Uint8Array(length);
    copy.set(new Uint8Array(this, 0, Math.min(length, this.byteLength)));
    return copy.buffer;
  }, writable: true, configurable: true,
});
// Reading a stream with "for await", which PDF.js uses to extract text: missing in every version so far.
if (typeof ReadableStream === 'function' && !ReadableStream.prototype[Symbol.asyncIterator]) {
  const values = async function* (options) {
    const reader = this.getReader();
    let done = false;
    try {
      for (;;) { const step = await reader.read(); if (step.done) { done = true; return; } yield step.value; }
    } catch (error) { done = true; throw error; }
    finally { if (!done && !options?.preventCancel) await reader.cancel().catch(() => {}); reader.releaseLock(); }
  };
  Object.defineProperty(ReadableStream.prototype, 'values', {value: values, writable: true, configurable: true});
  Object.defineProperty(ReadableStream.prototype, Symbol.asyncIterator, {value: values, writable: true, configurable: true});
}
