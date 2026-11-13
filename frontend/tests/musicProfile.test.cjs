const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, filename,
);
const api = require("../src/lib/musicProfile.ts");
const originalFetch = global.fetch;
const originalUrl = process.env.EXPO_PUBLIC_API_URL;

afterEach(() => {
  global.fetch = originalFetch;
  if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = originalUrl;
});

test("manual DNA submits Spotify IDs and preserves linked favorites in the response", async () => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test/";
  const payload = { source: "manual", favorite_artist_ids: ["a", "b", "c"], favorite_track_ids: ["d", "e", "f"] };
  const result = { status: "completed", favorite_artists: [{ id: "a", name: "Artist" }], favorite_tracks: [{ id: "d", title: "Song" }] };
  global.fetch = async (url, options) => {
    assert.equal(url, "https://api.example.test/music-profile/analyze");
    assert.equal(options.headers.Authorization, "Bearer application-token");
    assert.deepEqual(JSON.parse(options.body), payload);
    return Response.json(result);
  };
  const response = await api.analyzeMusicProfile("application-token", payload, new AbortController().signal);
  assert.deepEqual(response, result);
});

test("saved favorites and absent legacy profiles are read without an analysis request", async () => {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
  for (const result of [null, { favorite_artists: [], favorite_tracks: [], comment: "old analysis" }]) {
    global.fetch = async (url, options) => {
      assert.equal(url, "https://api.example.test/music-profile/me");
      assert.equal(options.method, "GET");
      return Response.json(result);
    };
    assert.deepEqual(await api.getMusicProfile("t", new AbortController().signal), result);
  }
});
