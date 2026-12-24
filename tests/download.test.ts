import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
// @ts-expect-error: build script without types
import {download} from '../scripts/download.mjs';

test('downloads of the build survive a short outage and stop at a real error', async () => {
  let calls = 0;
  const server = createServer((request, response) => { calls++; response.statusCode = request.url === '/missing' ? 404 : calls < 3 ? 503 : 200; response.end('ok'); });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const response = await download(root + '/file', {wait: 5});
    assert.equal(await response.text(), 'ok'); assert.equal(calls, 3);
    calls = 0; assert.equal((await download(root + '/missing', {wait: 5})).status, 404); assert.equal(calls, 1);
  } finally { server.close(); }
});
