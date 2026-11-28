const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) =>
  module._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    }).outputText,
    filename,
  );
const api = require("../src/lib/posts.ts");
const { ApiError } = require("../src/lib/auth.ts");
const originalFetch = global.fetch;
const originalUrl = process.env.EXPO_PUBLIC_API_URL;
afterEach(() => {
  global.fetch = originalFetch;
  if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = originalUrl;
});
function mock(fn) {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test/";
  global.fetch = fn;
}
test("search uses encoded query, JWT and 10-item offset", async () => {
  mock(async (url, options) => {
    assert.equal(
      url,
      "https://api.example.test/spotify/tracks/search?q=a%26b&limit=10&offset=10",
    );
    assert.equal(options.headers.Authorization, "Bearer jwt");
    return Response.json({ items: [], next_offset: null });
  });
  assert.deepEqual(await api.searchTracks("jwt", "a&b", 10), {
    items: [],
    next_offset: null,
  });
});
test("publish retries preserve identity and only submit track ID and caption", async () => {
  const payloads = [];
  mock(async (url, options) => {
    assert.equal(url, "https://api.example.test/posts");
    assert.equal(options.method, "POST");
    payloads.push(JSON.parse(options.body));
    return Response.json({ id: "post" }, { status: 201 });
  });
  const id = api.newRequestId();
  assert.match(
    id,
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  await api.createPost("jwt", id, "track", "   ");
  await api.createPost("jwt", id, "track", "   ");
  assert.deepEqual(payloads[0], {
    request_id: id,
    spotify_track_id: "track",
    caption: null,
  });
  assert.deepEqual(payloads[0], payloads[1]);
});
test("profile pagination and 204 deletion", async () => {
  mock(async (url, options) => {
    if (options.method === "DELETE") {
      assert.equal(url, "https://api.example.test/posts/post");
      return new Response(null, { status: 204 });
    }
    assert.equal(
      url,
      "https://api.example.test/users/user/posts?limit=20&offset=20",
    );
    return Response.json({ items: [], total: 0, next_offset: null });
  });
  assert.equal((await api.getPosts("jwt", "user", 20)).total, 0);
  await api.deletePost("jwt", "post");
});
test("API errors retain statuses for UI handling", async () => {
  for (const status of [401, 403, 404, 409, 429, 502, 503]) {
    mock(async () => Response.json({ detail: "error" }, { status }));
    await assert.rejects(
      api.createPost("jwt", "id", "track", ""),
      (error) => error instanceof ApiError && error.status === status,
    );
  }
});
test("search cancellation aborts fetch", async () => {
  const controller = new AbortController();
  mock(
    (_url, options) =>
      new Promise((_resolve, reject) =>
        options.signal.addEventListener("abort", () =>
          reject(new Error("aborted")),
        ),
      ),
  );
  const promise = api.searchTracks("jwt", "ab", 0, controller.signal);
  controller.abort();
  await assert.rejects(promise);
});

test("like and unlike return authoritative engagement with JWT", async () => {
  const methods = [];
  mock(async (url, options) => {
    assert.equal(url, "https://api.example.test/posts/post/like");
    assert.equal(options.headers.Authorization, "Bearer jwt");
    methods.push(options.method);
    const liked = options.method === "PUT";
    return Response.json({ like_count: liked ? 3 : 2, comment_count: 4, is_liked: liked });
  });
  assert.deepEqual(await api.setPostLike("jwt", "post", true), {
    like_count: 3, comment_count: 4, is_liked: true,
  });
  assert.equal((await api.setPostLike("jwt", "post", false)).is_liked, false);
  assert.deepEqual(methods, ["PUT", "DELETE"]);
});

test("comments use pagination, trimmed text and the caller's retry ID", async () => {
  const payload = { content: "Merhaba", request_id: "request" };
  const engagement = { like_count: 2, comment_count: 1, is_liked: true };
  mock(async (url, options) => {
    assert.equal(options.headers.Authorization, "Bearer jwt");
    if (options.method === "DELETE") {
      assert.equal(url, "https://api.example.test/posts/post/comments/comment");
      return Response.json({ ...engagement, comment_count: 0 });
    }
    if (options.method === "POST") {
      assert.equal(url, "https://api.example.test/posts/post/comments");
      assert.equal(options.headers["Content-Type"], "application/json");
      assert.deepEqual(JSON.parse(options.body), payload);
      return Response.json({ comment: { id: "comment" }, engagement }, { status: 201 });
    }
    assert.equal(url, "https://api.example.test/posts/post/comments?limit=20&offset=20");
    return Response.json({ items: [], next_offset: null, engagement });
  });
  assert.deepEqual((await api.getPostComments("jwt", "post", 20)).engagement, engagement);
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.equal((await api.createPostComment("jwt", "post", "  Merhaba  ", "request")).comment.id, "comment");
  }
  assert.equal((await api.deletePostComment("jwt", "post", "comment")).comment_count, 0);
});

test("comment errors preserve auth, ownership and validation status", async () => {
  for (const status of [401, 403, 404, 422]) {
    mock(async () => Response.json({ detail: "error" }, { status }));
    await assert.rejects(
      api.createPostComment("jwt", "post", "comment", "request"),
      (error) => error instanceof ApiError && error.status === status
        && (status !== 422 || error.message.includes("500")),
    );
  }
});

test("closing comments can cancel the pending page request", async () => {
  const controller = new AbortController();
  mock((_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(new Error("cancelled")));
  }));
  const page = api.getPostComments("jwt", "post", 0, controller.signal);
  controller.abort();
  await assert.rejects(page, /cancelled/);
});
