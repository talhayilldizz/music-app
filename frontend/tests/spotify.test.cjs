const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
require.extensions[".ts"] = (module, filename) =>
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, filename);
const api = require("../src/lib/spotify.ts");
const { getSpotifyProfileUrl } = require("../src/lib/spotifyLinks.ts");
const { ApiError } = require("../src/lib/auth.ts");
const originalFetch = global.fetch;
const originalUrl = process.env.EXPO_PUBLIC_API_URL;

afterEach(() => {
  global.fetch = originalFetch;
  if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = originalUrl;
});
function mock(handler) {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test/";
  global.fetch = handler;
}
const authorization = (url = "https://accounts.spotify.com/authorize?state=test") => ({
  authorization_url: url,
  expires_at: new Date(Date.now() + 600000).toISOString(),
});

test("status uses application Bearer token and avoids cached connection data", async () => {
  const status = { connected: true, spotify_user_id: "account", spotify_profile_url: "https://open.spotify.com/user/public-user", connected_at: "2026-11-07T10:00:00Z" };
  mock(async (url, options) => {
    assert.equal(url, "https://api.example.test/spotify/status");
    assert.equal(options.method, "GET");
    assert.equal(options.headers.Authorization, "Bearer application-token");
    assert.equal(options.cache, "no-store");
    return Response.json(status);
  });
  assert.deepEqual(await api.getSpotifyStatus("application-token"), status);
});

test("connect POST accepts a valid Spotify authorization URL", async () => {
  const result = authorization();
  mock(async (url, options) => {
    assert.equal(url, "https://api.example.test/spotify/connect");
    assert.equal(options.method, "POST");
    return Response.json(result);
  });
  assert.deepEqual(await api.connectSpotify("t"), result);
});

test("connect refuses untrusted origins, credentials and unexpected paths", async () => {
  for (const url of [
    "https://accounts.spotify.com.attacker.test/authorize",
    "https://accounts.spotify.com@attacker.test/authorize",
    "https://user:password@accounts.spotify.com/authorize",
    "http://accounts.spotify.com/authorize",
    "javascript:alert(1)",
    "https://accounts.spotify.com/other",
    "https://accounts.spotify.com/authorize#fragment",
    "invalid",
  ]) {
    mock(async () => Response.json(authorization(url)));
    await assert.rejects(api.connectSpotify("t"), /geçersiz/);
  }
});

test("connect rejects expired and malformed expiry dates", async () => {
  for (const expires_at of ["invalid", "2020-01-01T00:00:00Z"]) {
    mock(async () => Response.json({ ...authorization(), expires_at }));
    await assert.rejects(api.connectSpotify("t"), /geçersiz veya süresi dolmuş/);
  }
});

test("disconnect sends DELETE and handles an empty 204 response", async () => {
  mock(async (url, options) => {
    assert.equal(url, "https://api.example.test/spotify/disconnect");
    assert.equal(options.method, "DELETE");
    return new Response(null, { status: 204 });
  });
  assert.equal(await api.disconnectSpotify("t"), undefined);
});

test("application 401, rate limits and backend configuration errors remain typed", async () => {
  for (const status of [401, 429, 503]) {
    mock(async () => Response.json({ detail: "Spotify ayarları eksik." }, { status }));
    await assert.rejects(api.connectSpotify("t"), error =>
      error instanceof ApiError && error.status === status
      && (status !== 503 || error.message === "Spotify ayarları eksik."));
  }
});

test("unmount cancellation reaches the active request", async () => {
  const controller = new AbortController();
  mock((_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(new Error("cancelled")));
  }));
  const pending = api.getSpotifyStatus("t", controller.signal);
  controller.abort();
  await assert.rejects(pending, /cancelled/);
});

test("network failure and malformed responses produce useful errors", async () => {
  mock(async () => { throw new TypeError("network"); });
  await assert.rejects(api.getSpotifyStatus("t"), /bağlanılamadı/);
  mock(async () => new Response("not json", { status: 200 }));
  await assert.rejects(api.getSpotifyStatus("t"), /geçersiz Spotify yanıtı/);
});

test("profile links keep Spotify user URLs and reject unsafe or non-user destinations", () => {
  assert.equal(getSpotifyProfileUrl("https://open.spotify.com/user/public-user?si=share"), "https://open.spotify.com/user/public-user");
  for (const value of [null, undefined, 123, "", "javascript:alert(1)",
    "http://open.spotify.com/user/example", "https://open.spotify.com.attacker.test/user/example",
    "https://user:password@open.spotify.com/user/example", "https://open.spotify.com/artist/example",
    "https://open.spotify.com/user/", "https://open.spotify.com/user/example/extra"]) {
    assert.equal(getSpotifyProfileUrl(value), null);
  }
});
