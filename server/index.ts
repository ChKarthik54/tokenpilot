import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { toJson } from "../src/lib/export";
import { estimateTokens } from "../src/lib/token-estimator";
import { runAnalysis } from "../src/services/analysis.service";
import { catalogVersion, models } from "../src/services/model.service";

export const MAX_BODY = 1_000_000; // bytes
const MAX_TEXT = 200_000; // characters
const WINDOW_MS = 60_000;

const BASE_HEADERS = {
  "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY",
  "cross-origin-resource-policy": "same-origin", "cache-control": "no-store",
};
function send(res: ServerResponse, status: number, body: string, headers: Record<string, string> = {}) {
  res.writeHead(status, { ...BASE_HEADERS, "content-type": "application/json; charset=utf-8",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'", "content-length": String(Buffer.byteLength(body)), ...headers });
  res.end(res.req.method === "HEAD" ? undefined : body);
}
const fail = (res: ServerResponse, status: number, code: string, message: string, headers: Record<string, string> = {}, details?: unknown) =>
  send(res, status, JSON.stringify({ error: { code, message, details } }), headers);

/** Fixed-window limit per socket address. Process memory only: not a distributed control. Forwarding headers are ignored. */
export function rateLimiter(limit: number) {
  let start = 0; const hits = new Map<string, number>();
  return (key: string, now = Date.now()): number => {
    if (now - start >= WINDOW_MS) { start = now; hits.clear(); }
    const n = (hits.get(key) ?? 0) + 1; hits.set(key, n);
    return n > limit ? Math.ceil((start + WINDOW_MS - now) / 1000) : 0;
  };
}

async function readBody(req: IncomingMessage): Promise<Buffer | null> {
  if (Number(req.headers["content-length"]) > MAX_BODY) return null;
  const chunks: Buffer[] = []; let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

async function page(res: ServerResponse) {
  const html = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? "";
  const hash = createHash("sha256").update(script).digest("base64");
  send(res, 200, html, { "content-type": "text/html; charset=utf-8", "content-security-policy":
    `default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` });
}

type Handler = (res: ServerResponse, body: unknown) => void | Promise<void>;
const ROUTES: Record<string, { method: "GET" | "POST"; handle: Handler }> = {
  "/": { method: "GET", handle: page },
  "/api/health": { method: "GET", handle: (res) => send(res, 200, JSON.stringify({ status: "ok", catalogVersion })) },
  "/api/models": { method: "GET", handle: (res) => send(res, 200, JSON.stringify({ catalogVersion, models })) },
  "/api/analyze": { method: "POST", handle: (res, body) => {
    const r = runAnalysis(body);
    if (r.ok) send(res, 200, toJson(r.analysis));
    else fail(res, 400, "invalid_request", "The request failed validation", {}, r.errors);
  } },
  "/api/estimate-tokens": { method: "POST", handle: (res, body) => {
    const b = body as Record<string, unknown> | null;
    if (!b || typeof b.text !== "string" || Object.keys(b).length !== 1 || b.text.length > MAX_TEXT)
      return fail(res, 400, "invalid_request", `Send only "text": a string of at most ${MAX_TEXT} characters`);
    send(res, 200, JSON.stringify(estimateTokens(b.text)));
  } },
};

export function createApp({ limit = 120 } = {}) {
  const wait = rateLimiter(limit);
  const server = createServer(async (req, res) => {
    try {
      let path: string;
      try { path = new URL(req.url ?? "/", "http://local").pathname; }
      catch { return fail(res, 400, "bad_request", "Malformed request target"); }
      const retry = wait(req.socket.remoteAddress ?? "unknown");
      if (retry) return fail(res, 429, "rate_limited", "Too many requests", { "retry-after": String(retry) });
      const route = Object.hasOwn(ROUTES, path) ? ROUTES[path] : undefined;
      if (!route) return fail(res, 404, "not_found", "Not found");
      const allow = route.method === "GET" ? "GET, HEAD, OPTIONS" : "POST, OPTIONS";
      if (req.method === "OPTIONS") { res.writeHead(204, { ...BASE_HEADERS, allow }); return res.end(); }
      if (req.method !== route.method && !(route.method === "GET" && req.method === "HEAD"))
        return fail(res, 405, "method_not_allowed", "Method not allowed", { allow });
      let body: unknown;
      if (route.method === "POST") {
        // Requiring JSON also forces a CORS preflight for cross-site callers, which is never approved.
        if (!/^application\/json\s*(;|$)/i.test(req.headers["content-type"] ?? "")) return fail(res, 415, "unsupported_media_type", "Use application/json");
        const raw = await readBody(req);
        if (!raw) return fail(res, 413, "payload_too_large", "Body too large", { connection: "close" });
        try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)); }
        catch { return fail(res, 400, "invalid_json", "Body must be valid UTF-8 JSON"); }
      }
      await route.handle(res, body);
    } catch {
      console.error("request failed", req.method);
      if (!res.headersSent) fail(res, 500, "internal_error", "Internal error"); else res.destroy();
    }
  });
  server.requestTimeout = 10_000;
  server.headersTimeout = 5_000;
  server.maxConnections = 100;
  return server;
}

if (process.argv[1]?.endsWith("index.ts")) {
  const port = Number(process.env.PORT ?? 3000), host = process.env.HOST ?? "127.0.0.1";
  createApp().listen(port, host, () => console.log(`TokenPilot on http://${host}:${port}`));
}
