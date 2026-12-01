const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => module._compile(
  ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText, filename,
);
const api = require("../src/lib/messages.ts");
const { ApiError } = require("../src/lib/auth.ts");
const originalFetch = global.fetch;
const originalUrl = process.env.EXPO_PUBLIC_API_URL;

afterEach(() => {
  global.fetch = originalFetch;
  if (originalUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = originalUrl;
});

function mock(fetch) {
  process.env.EXPO_PUBLIC_API_URL = "https://api.example.test";
  global.fetch = fetch;
}

test("text and song retries use the same operation id and only their content fields", async () => {
  const payloads = [];
  mock(async (url, options) => {
    assert.equal(url, "https://api.example.test/messages");
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, "Bearer app-token");
    payloads.push(JSON.parse(options.body));
    return Response.json({ id: "operation", status: "pending" });
  });
  const song = { message_type: "song", spotify_track_id: "track" };
  const text = { message_type: "text", text_content: "Selam!" };
  for (const content of [song, song, text, text]) {
    assert.equal((await api.sendMessage("app-token", "peer", content, "operation")).status, "pending");
  }
  assert.deepEqual(payloads[0], { receiver_id: "peer", ...song, request_id: "operation" });
  assert.deepEqual(payloads[0], payloads[1]);
  assert.deepEqual(payloads[2], { receiver_id: "peer", ...text, request_id: "operation" });
  assert.deepEqual(payloads[2], payloads[3]);
});

test("chats, incoming requests and history use their own pagination fields", async () => {
  const paths = [];
  mock(async (url, { cache }) => {
    assert.equal(cache, "no-store");
    const path = url.replace("https://api.example.test", "");
    paths.push(path);
    return Response.json(path.startsWith("/messages/with")
      ? { items: [], next_before: "next" }
      : { items: [], next_offset: 40 });
  });
  assert.equal((await api.getConversations("jwt", 20)).next_offset, 40);
  assert.equal((await api.getMessageRequests("jwt", 20)).next_offset, 40);
  assert.equal((await api.getChatHistory("jwt", "peer", "older?", undefined)).next_before, "next");
  assert.deepEqual(paths, ["/messages?offset=20", "/messages/requests?offset=20", "/messages/with/peer?before=older%3F"]);
});

test("request decisions preserve status and server conflict errors", async () => {
  mock(async (url, options) => {
    assert.equal(url, "https://api.example.test/messages/requests/operation");
    assert.equal(options.method, "PATCH");
    assert.deepEqual(JSON.parse(options.body), { status: "rejected" });
    return Response.json({ detail: "Bu mesaj isteği daha önce sonuçlandı." }, { status: 409 });
  });
  await assert.rejects(api.decideMessageRequest("jwt", "operation", "rejected"), (error) =>
    error instanceof ApiError && error.status === 409);
});

test("the home badge can distinguish unread conversations from unread messages", async () => {
  const counts = { pending_requests: 2, unread_messages: 5, unread_conversations: 1 };
  mock(async (url, options) => {
    assert.equal(url, "https://api.example.test/messages/counts");
    assert.equal(options.headers.Authorization, "Bearer jwt");
    return Response.json(counts);
  });
  assert.deepEqual(await api.getMessageCounts("jwt"), counts);
});

test("the read operation sends only the last loaded message as the boundary", async () => {
  mock(async (url, options) => {
    assert.equal(url, "https://api.example.test/messages/with/peer/read");
    assert.equal(options.method, "PATCH");
    assert.deepEqual(JSON.parse(options.body), { through: "loaded-song" });
    return new Response(null, { status: 204 });
  });
  assert.equal(await api.markChatRead("jwt", "peer", "loaded-song"), undefined);
});

test("closing a chat cancels its outstanding history fetch", async () => {
  mock(async (_url, { signal }) => new Promise((_, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
  }));
  const controller = new AbortController();
  const promise = api.getChatHistory("jwt", "peer", null, controller.signal);
  controller.abort();
  await assert.rejects(promise, { name: "AbortError" });
});
