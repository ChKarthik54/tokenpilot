import { test, after } from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import { createApp, rateLimiter } from "../../server/index";

const server = createApp({ limit: 1000 });
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const port = (server.address() as { port: number }).port, base = `http://127.0.0.1:${port}`;
after(() => { server.closeAllConnections(); server.close(); });

const W = { name: "x", prompt: "", category: "Translation", inputTokens: 100, outputTokens: 100, cachedTokens: 0,
  requestsPerDay: 10, daysPerMonth: 30, budget: null, preference: "cost", providers: [], modelIds: [], requiredContext: 0, requiredOutput: 0,
  capabilities: [], batch: false, includeUnverified: false, baselineId: null };
const post = (p: string, body: string, type = "application/json") => fetch(base + p, { method: "POST", body, headers: { "content-type": type } });
const analyze = (patch: object) => post("/api/analyze", JSON.stringify({ ...W, ...patch }));
/** Raw socket, for requests fetch cannot produce. */
const raw = (parts: (string | Buffer)[]) => new Promise<string>((done, reject) => {
  const s = net.connect(port, "127.0.0.1", () => parts.forEach((p, i) => setTimeout(() => s.write(p), i * 40)));
  let out = ""; s.on("data", (d) => (out += d)); s.on("end", () => done(out)); s.on("error", reject);
});

test("success responses and headers", async () => {
  for (const p of ["/api/health", "/api/models"]) {
    const r = await fetch(base + p);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.equal(r.headers.get("cache-control"), "no-store");
    assert.equal(r.headers.get("access-control-allow-origin"), null);
  }
  const ok = await analyze({});
  assert.equal(ok.status, 200);
  assert.ok((await ok.json()).recommended);
  assert.equal((await (await post("/api/estimate-tokens", '{"text":"hello"}')).json()).tokens, 2);
});
test("malformed request target does not crash the server", async () => {
  for (const target of ["//", "//[", "http://["]) assert.match(await raw([`GET ${target} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`]), /^HTTP\/1.1 400/);
  assert.equal((await fetch(base + "/api/health")).status, 200);
});
test("methods", async () => {
  for (const m of ["GET", "PUT", "PATCH", "DELETE", "HEAD"]) {
    const r = await fetch(base + "/api/analyze", { method: m });
    assert.equal(r.status, 405, m); assert.equal(r.headers.get("allow"), "POST, OPTIONS");
  }
  assert.equal((await fetch(base + "/api/health", { method: "HEAD" })).status, 200);
  assert.equal((await fetch(base + "/api/health", { method: "OPTIONS" })).status, 204);
  assert.equal((await fetch(base + "/__proto__")).status, 404);
});
test("invalid bodies", async () => {
  assert.equal((await post("/api/analyze", "{}", "text/plain")).status, 415);
  for (const body of ["{", "", "[1]", "null", "{}"]) assert.equal((await post("/api/analyze", body)).status, 400, body);
  for (const patch of [{ inputTokens: -1 }, { inputTokens: 1.5 }, { inputTokens: null }, { inputTokens: "1" }, { outputTokens: 1e300 }, { name: "" },
    { name: "\ud800" }, { category: "x" }, { preference: "x" }, { providers: ["x"] }, { modelIds: ["nope"] }, { baselineId: "nope" },
    { inputPricePerMillion: 0 }, { cachedTokens: 101 }]) {
    const r = await analyze(patch);
    assert.equal(r.status, 400, JSON.stringify(patch));
    assert.equal((await r.json()).error.code, "invalid_request");
  }
  assert.equal((await post("/api/analyze", '{"inputTokens":NaN}')).status, 400);
  for (const body of ["null", '{"text":1}', '{"text":"a","x":1}', JSON.stringify({ text: "a".repeat(200_001) })])
    assert.equal((await post("/api/estimate-tokens", body)).status, 400);
});
test("oversized lists cannot amplify the response", async () => {
  for (const patch of [{ capabilities: Array(100_000).fill("tools") }, { providers: Array(100_000).fill("z") }, { modelIds: Array(100_000).fill("a") }]) {
    const r = await analyze(patch);
    assert.equal(r.status, 400);
    assert.ok((await r.text()).length < 4000);
  }
});
test("body limit counts bytes; split and invalid UTF-8", async () => {
  assert.equal((await post("/api/estimate-tokens", JSON.stringify({ text: "日".repeat(400_000) }))).status, 413);
  const body = Buffer.from('{"text":"日本"}'), cut = body.indexOf(0xe6) + 1;
  const head = `POST /api/estimate-tokens HTTP/1.1\r\nHost: x\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: ${body.length}\r\n\r\n`;
  assert.match(await raw([head, body.subarray(0, cut), body.subarray(cut)]), /"characters":2,/);
  const bad = await fetch(base + "/api/estimate-tokens", { method: "POST", headers: { "content-type": "application/json" }, body: new Uint8Array([123, 34, 255, 34, 125]) });
  assert.equal(bad.status, 400);
});
test("rate limit returns 429 with Retry-After and ignores forwarding headers", async () => {
  const limited = createApp({ limit: 2 });
  await new Promise<void>((r) => limited.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(limited.address() as { port: number }).port}/api/health`;
  const seen = [];
  for (let i = 0; i < 3; i++) seen.push(await fetch(url, { headers: { "x-forwarded-for": `10.0.0.${i}` } }));
  assert.deepEqual(seen.map((r) => r.status), [200, 200, 429]);
  assert.ok(Number(seen[2]!.headers.get("retry-after")) > 0);
  limited.closeAllConnections(); limited.close();
  const wait = rateLimiter(1);
  assert.equal(wait("a", 100_000), 0); assert.ok(wait("a", 100_001) > 0); assert.equal(wait("a", 160_000), 0);
});
test("page is served with a script-hash policy", async () => {
  const r = await fetch(base + "/");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-security-policy")!, /script-src 'sha256-[^']+'; /);
});
