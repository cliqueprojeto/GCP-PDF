import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackup, decodeBackup, encodeBackup, isEncrypted, mergeBackups, portableLocal } from '../src/main/backup';
import { authUrl, parseClientFile, pkce } from '../src/main/google-drive';
import type { PortablePreferences } from '../src/main/settings';

const png = 'data:image/png;base64,iVBORw0KGgo=';
const prefs = (over: Partial<PortablePreferences> = {}): PortablePreferences => ({ theme: 'light', signatures: [], deletedSignatures: {}, modifiedAt: '2026-12-01T10:00:00.000Z', ...over });

test('backup leva assinaturas e preferências, mas não caminhos deste computador', async () => {
  const data = createBackup(prefs({ signatures: [{ id: 'a', name: 'Bruno', dataUrl: png, createdAt: '2026-12-01T09:00:00.000Z' }] }), { 'gcp.author': 'Bruno', 'gcp.stamps': '[]', 'gcp.recent-files': '["/home/x.pdf"]', 'gcp.last-page': '{}', 'outro': 'x' }, '0.16.0');
  assert.equal(data.app, 'GCP-PDF');
  assert.deepEqual(Object.keys(data.local).sort(), ['gcp.author', 'gcp.stamps']);
  const back = await decodeBackup(await encodeBackup(data));
  assert.equal(back.preferences.signatures[0]!.name, 'Bruno');
  assert.deepEqual(portableLocal({ 'gcp.x': 1 as never }), {});
});

test('backup com senha só abre com a senha certa', async () => {
  const text = await encodeBackup(createBackup(prefs(), { 'gcp.author': 'Ana' }, '0.16.0'), 'segredo123');
  assert.ok(isEncrypted(text));
  assert.doesNotMatch(text, /Ana/);
  await assert.rejects(decodeBackup(text), /protegido por senha/);
  await assert.rejects(decodeBackup(text, 'errada'), /Senha incorreta/);
  assert.equal((await decodeBackup(text, 'segredo123')).local['gcp.author'], 'Ana');
  await assert.rejects(decodeBackup('{"app":"outro"}'), /não é um backup/);
  await assert.rejects(decodeBackup('{"app":"GCP-PDF","format":99,"preferences":{"signatures":[]}}'), /versão mais nova/);
});

test('sincronização soma assinaturas, respeita exclusões e fica com a preferência mais recente', () => {
  const sigA = { id: 'a', name: 'Rubrica', dataUrl: png, createdAt: '2026-12-01T08:00:00.000Z' };
  const sigB = { id: 'b', name: 'Assinatura do notebook', dataUrl: png, createdAt: '2026-12-01T09:00:00.000Z' };
  const sigC = { id: 'c', name: 'Excluída no notebook', dataUrl: png, createdAt: '2026-11-30T09:00:00.000Z' };
  const desktop = createBackup(prefs({ theme: 'dark', signatures: [sigA, sigC], modifiedAt: '2026-12-01T10:00:00.000Z' }), { 'gcp.stamps': JSON.stringify([{ name: 'PAGO' }]), 'gcp.author': 'Bruno' }, '0.16.0');
  const notebook = createBackup(prefs({ theme: 'light', signatures: [sigB], deletedSignatures: { c: '2026-12-01T07:00:00.000Z' }, modifiedAt: '2026-12-01T11:00:00.000Z' }), { 'gcp.stamps': JSON.stringify([{ name: 'RECEBIDO' }]) }, '0.16.0');
  const merged = mergeBackups(desktop, notebook);
  assert.deepEqual(merged.preferences.signatures.map((s) => s.id).sort(), ['a', 'b']);
  assert.equal(merged.preferences.theme, 'light', 'o notebook mudou por último');
  assert.equal(merged.local['gcp.author'], 'Bruno');
  assert.deepEqual(JSON.parse(merged.local['gcp.stamps']!).map((s: { name: string }) => s.name).sort(), ['PAGO', 'RECEBIDO']);
  // A signature saved again after being deleted elsewhere comes back.
  const again = mergeBackups(createBackup(prefs({ signatures: [{ ...sigC, createdAt: '2026-12-02T00:00:00.000Z' }] }), {}, '0.16.0'), notebook);
  assert.ok(again.preferences.signatures.some((s) => s.id === 'c'));
});

test('login do Google: cliente de app para computador, PKCE e escopo só dos arquivos do app', () => {
  const client = parseClientFile(JSON.stringify({ installed: { client_id: '123-abc.apps.googleusercontent.com', client_secret: 'GOCSPX-x' } }));
  assert.equal(client.id, '123-abc.apps.googleusercontent.com');
  assert.throws(() => parseClientFile(JSON.stringify({ web: { client_id: 'x.apps.googleusercontent.com' } })), /App para computador/);
  assert.throws(() => parseClientFile('não é json'), /arquivo JSON/);
  const { verifier, challenge } = pkce();
  assert.ok(verifier.length >= 43 && challenge.length === 43);
  const url = new URL(authUrl(client, 'http://127.0.0.1:5555/', 'estado', challenge));
  assert.equal(url.searchParams.get('scope'), 'openid email https://www.googleapis.com/auth/drive.file');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('redirect_uri'), 'http://127.0.0.1:5555/');
  assert.equal(url.searchParams.get('access_type'), 'offline');
});

test('login do Google pelo navegador: recebe o código no 127.0.0.1 e guarda a autorização permanente', async () => {
  const { signIn } = await import('../src/main/google-drive');
  const realFetch = globalThis.fetch;
  const idToken = ['x', Buffer.from(JSON.stringify({ email: 'bruno@exemplo.com' })).toString('base64url'), 'y'].join('.');
  let exchanged: URLSearchParams | undefined;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url) === 'https://oauth2.googleapis.com/token') { exchanged = init!.body as URLSearchParams; return new Response(JSON.stringify({ refresh_token: 'r-1', access_token: 'a-1', id_token: idToken })); }
    return realFetch(url as never, init);
  }) as typeof fetch;
  try {
    const result = await signIn({ id: 'cid.apps.googleusercontent.com', secret: 's' }, async (address) => {
      const auth = new URL(address), back = new URL(auth.searchParams.get('redirect_uri')!);
      back.searchParams.set('code', 'codigo-123'); back.searchParams.set('state', auth.searchParams.get('state')!);
      const page = await realFetch(back);
      assert.match(await page.text(), /conectado ao Google Drive/);
    });
    assert.deepEqual(result, { refresh: 'r-1', email: 'bruno@exemplo.com' });
    assert.equal(exchanged!.get('code'), 'codigo-123');
    assert.ok(exchanged!.get('code_verifier'));
  } finally { globalThis.fetch = realFetch; }
});

test('backup com senha da 0.16.0 (criptografia do Node) abre na versão atual, inclusive no Android', async () => {
  const { createCipheriv, randomBytes, scryptSync } = await import('node:crypto');
  const data = createBackup(prefs(), { 'gcp.author': 'Bruno' }, '0.16.0');
  const salt = randomBytes(16), iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', scryptSync('senha-antiga', salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()]);
  const old = JSON.stringify({ app: 'GCP-PDF', format: 1, encrypted: true, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: body.toString('base64') });
  assert.equal((await decodeBackup(old, 'senha-antiga')).local['gcp.author'], 'Bruno');
});
