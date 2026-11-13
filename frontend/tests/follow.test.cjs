const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
require.extensions[".ts"] = (module, filename) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    filename,
  );
const api = require("../src/lib/follow.ts");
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
test("search encodes query, limits results and sends Bearer token", async () => {
  mock(async (url, options) => {
    assert.equal(url, "https://api.example.test/users/search?q=a%26b&limit=20");
    assert.equal(options.headers.Authorization, "Bearer test-token");
    return Response.json([]);
  });
  assert.deepEqual(await api.searchUsers("test-token", "a&b"), []);
});
test("follow and idempotent unfollow accept empty 204", async () => {
  const methods = [];
  mock(async (url, options) => {
    assert.equal(url, "https://api.example.test/users/user-id/follow");
    methods.push(options.method);
    return new Response(null, { status: 204 });
  });
  await api.setFollowing("t", "user-id", true);
  await api.setFollowing("t", "user-id", false);
  assert.deepEqual(methods, ["POST", "DELETE"]);
});

test("common-network recommendations preserve shared counts and page offsets", async () => {
  const page = { items: [{ id: "candidate", common_connections_count: 3, is_following: false }], next_offset: 40 };
  mock(async (url, options) => {
    assert.equal(url, "https://api.example.test/users/suggestions?limit=20&offset=20");
    assert.equal(options.headers.Authorization, "Bearer viewer-token");
    return Response.json(page);
  });
  assert.deepEqual(await api.getUserSuggestions("viewer-token", 20), page);
});
test("profile and list preserve server fields and pagination", async () => {
  const profile = {
    id: "u",
    followers_count: 31,
    following_count: 4,
    is_following: true,
    spotify_connected: true,
    spotify_profile_url: "https://open.spotify.com/user/public-user",
  };
  mock(async (url) => {
    if (url.endsWith("/users/u")) return Response.json(profile);
    assert.ok(url.endsWith("/users/u/followers?limit=20&offset=40"));
    return Response.json([{ id: "v" }]);
  });
  assert.deepEqual(await api.getPublicProfile("t", "u"), profile);
  assert.deepEqual(await api.getFollowList("t", "u", "followers", 40), [
    { id: "v" },
  ]);
});
test("401, 404 and 409 remain typed errors for UI reconciliation", async () => {
  for (const status of [401, 404, 409]) {
    mock(async () => Response.json({ detail: "error" }, { status }));
    await assert.rejects(
      api.setFollowing("t", "u", true),
      (err) => err instanceof ApiError && err.status === status,
    );
  }
});
test("caller cancellation reaches fetch", async () => {
  const controller = new AbortController();
  mock(
    (_url, options) =>
      new Promise((_resolve, reject) =>
        options.signal.addEventListener("abort", () =>
          reject(new Error("aborted")),
        ),
      ),
  );
  const pending = api.searchUsers("t", "ab", controller.signal);
  controller.abort();
  await assert.rejects(pending);
});
test("network failure gives actionable error", async () => {
  mock(async () => {
    throw new TypeError("network");
  });
  await assert.rejects(api.getPublicProfile("t", "u"), /bağlanılamadı/);
});
