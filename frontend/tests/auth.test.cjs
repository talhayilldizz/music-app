/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');

function client(responses) {
  const calls = [];
  const exports = {};
  const source = fs.readFileSync(path.join(__dirname, '../src/services/auth.ts'), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, {
    exports, process: { env: { EXPO_PUBLIC_API_URL: 'http://test-api/' } },
    AbortController, setTimeout, clearTimeout,
    fetch: async (url, options) => {
      calls.push({ url, ...options });
      const next = responses.shift();
      if (next instanceof Error) throw next;
      assert.ok(next, 'Unexpected request');
      return new Response(next.status === 204 ? null : JSON.stringify(next.body), { status: next.status });
    },
  });
  return { api: exports, calls };
}

test('login fetches the authenticated user with bearer token', async () => {
  const user = { id: 'user-id', username: 'tester' };
  const { api, calls } = client([
    { status: 200, body: { access_token: 'test-token', expires_in: 60 } },
    { status: 200, body: user },
  ]);
  const result = await api.login({ email: 'test@example.com', password: 'example-password' });
  assert.equal(result.user.username, 'tester');
  assert.ok(result.expiresAt > Date.now());
  assert.equal(calls[0].url, 'http://test-api/auth/login');
  assert.equal(calls[1].headers.Authorization, 'Bearer test-token');
});

test('registration sends JSON without creating a session', async () => {
  const { api, calls } = client([{ status: 201, body: { message: 'OK' } }]);
  const credentials = { username: 'tester', email: 'test@example.com', password: 'example-password' };
  await api.register(credentials);
  assert.deepEqual(JSON.parse(calls[0].body), credentials);
  assert.equal(calls.length, 1);
});

test('API errors preserve safe backend messages and status', async () => {
  for (const status of [401, 409, 429]) {
    const { api } = client([{ status, body: { detail: 'Beklenen hata' } }]);
    await assert.rejects(api.register({}), error => error.status === status && error.message === 'Beklenen hata');
  }
});

test('validation errors do not expose raw validation objects', async () => {
  const { api } = client([{ status: 422, body: { detail: [{ msg: 'invalid' }] } }]);
  await assert.rejects(api.register({}), /Bilgilerin biçimini/);
});

test('logout handles an empty 204 response', async () => {
  const { api, calls } = client([{ status: 204 }]);
  await api.logout('test-token');
  assert.equal(calls[0].headers.Authorization, 'Bearer test-token');
});

test('failed profile lookup revokes the new login session', async () => {
  const { api, calls } = client([
    { status: 200, body: { access_token: 'test-token', expires_in: 60 } },
    { status: 500, body: {} },
    { status: 204 },
  ]);
  await assert.rejects(api.login({}), /İşlem tamamlanamadı/);
  assert.equal(calls[2].url, 'http://test-api/auth/logout');
});

test('network errors are shown as connection errors', async () => {
  const { api } = client([new Error('network failure')]);
  await assert.rejects(api.register({}), /Sunucuya bağlanılamadı/);
});

test('profile updates use PATCH and reject device-local photo URIs', async () => {
  const { api, calls } = client([{ status: 200, body: { username: 'updated' } }]);
  const values = { username: 'updated', email: 'test@example.com', bio: '', profile_image_url: null };
  await api.updateProfile('test-token', values);
  assert.equal(calls[0].method, 'PATCH');
  assert.equal(calls[0].url, 'http://test-api/users/me');
  assert.throws(() => api.updateProfile('test-token', { ...values, profile_image_url: 'file:///photo.jpg' }), /Fotoğraf yükleme/);
});
