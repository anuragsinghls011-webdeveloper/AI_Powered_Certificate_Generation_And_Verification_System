export interface Env {
  ASSETS: Fetcher;
  AI?: Ai;
  CERT_BUCKET?: R2Bucket;
  EDGE_CACHE?: KVNamespace;
  CERT_EVENTS_QUEUE?: Queue;

  // Vars (wrangler.jsonc)
  BACKEND_ORIGIN: string;
  ENABLE_KEEPALIVE_CRON?: string;
  VERIFY_CACHE_TTL_SECONDS?: string;
  OG_CACHE_TTL_SECONDS?: string;
  AI_TEXT_MODEL?: string;
  AI_VISION_MODEL?: string;

  // Secret (upload via `npx wrangler secret put EDGE_INTERNAL_SECRET`)
  EDGE_INTERNAL_SECRET?: string;
}

interface PublicCertificate {
  cert_id: string;
  recipient_name?: string;
  event_title?: string;
  event_category?: string;
  role?: string;
  grade?: string;
  issue_date?: string;
  issuer_name?: string;
  issuer_title?: string;
  organization_name?: string;
  status?: string;
  verification_url?: string;
}

const CERT_ID_REGEX = /^CERT-\d{4}-[A-Za-z0-9_-]{4,32}$/;
const CRAWLER_UA_REGEX =
  /(bot|crawler|spider|slurp|linkedinbot|twitterbot|facebookexternalhit|whatsapp|telegrambot|slackbot|discordbot|pinterest|preview|embedly|vkshare|qwantify|skypeuripreview)/i;

const DEFAULT_TEXT_MODEL = "@cf/zai-org/glm-4.7-flash";
const DEFAULT_VERIFY_TTL = 60;
const DEFAULT_OG_TTL = 300;
const MAX_AI_BODY_BYTES = 16 * 1024;

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function clampText(value: unknown, maxLen: number): string {
  const s = String(value ?? "").replace(/[\x00-\x1F\x7F]+/g, " ").trim();
  return s.length > maxLen ? s.slice(0, maxLen - 1) + "…" : s;
}

function parsePositiveInt(raw: string | undefined, fallback: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(Math.floor(n), max);
}

function normalizeOrigin(origin: string): string {
  return origin.replace(/\/+$/, "");
}

function applySecurityHeaders(headers: Headers): Headers {
  const h = new Headers(headers);
  if (!h.has("X-Content-Type-Options")) h.set("X-Content-Type-Options", "nosniff");
  if (!h.has("X-Frame-Options")) h.set("X-Frame-Options", "DENY");
  if (!h.has("Referrer-Policy")) h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (!h.has("Strict-Transport-Security")) {
    h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
  }
  return h;
}

async function timingSafeSecretEqual(provided: string | null, expected: string | undefined): Promise<boolean> {
  if (!provided || !expected) return false;
  const enc = new TextEncoder();
  const [aBuf, bBuf] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(provided)),
    crypto.subtle.digest("SHA-256", enc.encode(expected)),
  ]);
  const a = new Uint8Array(aBuf);
  const b = new Uint8Array(bBuf);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function verifyCacheKey(requestUrl: string, certId: string): Request {
  const u = new URL(requestUrl);
  return new Request(`${u.origin}/__edge_cache/verify/${encodeURIComponent(certId)}`, { method: "GET" });
}

async function fetchPublicVerifyData(
  certId: string,
  env: Env,
  ctx: ExecutionContext,
  requestUrl: string
): Promise<{ status: number; data: PublicCertificate | null; cacheState: "HIT" | "MISS" | "BYPASS" }> {
  const backendOrigin = normalizeOrigin(env.BACKEND_ORIGIN);
  const verifyTtl = parsePositiveInt(env.VERIFY_CACHE_TTL_SECONDS, DEFAULT_VERIFY_TTL, 3600);
  const key = verifyCacheKey(requestUrl, certId);
  const cache = caches.default;

  // Optional KV revocation flag immediately bypasses edge cache after revoke
  let revokedInKv = false;
  if (env.EDGE_CACHE) {
    revokedInKv = Boolean(await env.EDGE_CACHE.get(`revoked:${certId}`));
  }

  if (!revokedInKv) {
    const cached = await cache.match(key);
    if (cached) {
      const data = (await cached.json().catch(() => null)) as PublicCertificate | null;
      return { status: cached.status, data, cacheState: "HIT" };
    }
  }

  const upstream = await fetch(`${backendOrigin}/api/verify/${encodeURIComponent(certId)}`, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });

  if (!upstream.ok) {
    return { status: upstream.status, data: null, cacheState: revokedInKv ? "BYPASS" : "MISS" };
  }

  const data = (await upstream.json()) as PublicCertificate;

  // Cache only valid non-revoked certificates briefly for instant global QR scans
  const isRevoked = String(data?.status || "").toLowerCase() === "revoked";
  if (!isRevoked && !revokedInKv) {
    const cacheRes = new Response(JSON.stringify(data), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `public, s-maxage=${verifyTtl}, max-age=${verifyTtl}, stale-while-revalidate=300`,
      },
    });
    ctx.waitUntil(cache.put(key, cacheRes));
  }

  return { status: 200, data, cacheState: revokedInKv ? "BYPASS" : "MISS" };
}

function renderOgSvg(cert: PublicCertificate | null, certId: string): string {
  const isRevoked = String(cert?.status || "").toLowerCase() === "revoked";
  const isValid = Boolean(cert) && !isRevoked;

  const badgeBg = isValid ? "#065f46" : isRevoked ? "#7f1d1d" : "#334155";
  const badgeStroke = isValid ? "#34d399" : isRevoked ? "#f87171" : "#94a3b8";
  const badgeLabel = isValid ? "VERIFIED CERTIFICATE" : isRevoked ? "REVOKED CERTIFICATE" : "CERTIFICATE NOT FOUND";
  const accent = isValid ? "#10b981" : isRevoked ? "#ef4444" : "#64748b";

  const recipient = escapeHtml(clampText(cert?.recipient_name || "Certificate Lookup", 44));
  const eventTitle = escapeHtml(clampText(cert?.event_title || "CampusCert Verification Portal", 58));
  const issuer = escapeHtml(clampText(cert?.organization_name || cert?.issuer_name || "CampusCert Pro", 48));
  const issueDate = escapeHtml(clampText(cert?.issue_date || "", 24));
  const safeId = escapeHtml(clampText(cert?.cert_id || certId, 40));

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#1e293b"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="44" y="44" width="1112" height="542" rx="28" fill="#0b1220" fill-opacity="0.55" stroke="${accent}" stroke-width="3"/>
  <rect x="92" y="96" width="320" height="46" rx="23" fill="${badgeBg}" stroke="${badgeStroke}" stroke-width="2"/>
  <text x="252" y="126" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="18" font-weight="700" fill="#f8fafc" text-anchor="middle" letter-spacing="1.5">${badgeLabel}</text>
  <text x="92" y="242" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="58" font-weight="800" fill="#f8fafc">${recipient}</text>
  <text x="92" y="308" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="30" font-weight="500" fill="#cbd5e1">${eventTitle}</text>
  <line x1="92" y1="388" x2="1108" y2="388" stroke="#334155" stroke-width="2"/>
  <text x="92" y="444" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="20" fill="#94a3b8">ISSUED BY</text>
  <text x="92" y="482" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="28" font-weight="700" fill="#e2e8f0">${issuer}</text>
  ${issueDate ? `<text x="640" y="444" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="20" fill="#94a3b8">ISSUE DATE</text>
  <text x="640" y="482" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="28" font-weight="700" fill="#e2e8f0">${issueDate}</text>` : ""}
  <text x="92" y="546" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="22" fill="${badgeStroke}">${safeId}</text>
  <text x="1108" y="546" font-family="system-ui, -apple-system, Segoe UI, sans-serif" font-size="22" font-weight="700" fill="#94a3b8" text-anchor="end">CampusCert Pro</text>
</svg>`;
}

function renderCrawlerVerifyHtml(cert: PublicCertificate | null, certId: string, pageUrl: string, ogImageUrl: string): string {
  const isRevoked = String(cert?.status || "").toLowerCase() === "revoked";
  const recipient = clampText(cert?.recipient_name, 80);
  const eventTitle = clampText(cert?.event_title, 100);
  const issuer = clampText(cert?.organization_name || cert?.issuer_name || "CampusCert Pro", 80);

  const title = cert
    ? isRevoked
      ? `Revoked Certificate: ${recipient || certId} — ${issuer}`
      : `Verified Certificate: ${recipient || certId} — ${eventTitle || issuer}`
    : `Certificate Verification — ${certId}`;

  const description = cert
    ? isRevoked
      ? `Certificate ${certId} issued by ${issuer} has been revoked.`
      : `${recipient} earned a verified certificate for ${eventTitle || "this event"} issued by ${issuer}. ID: ${certId}.`
    : `Verify authenticity of certificate ID ${certId} on CampusCert Pro.`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}"/>
  <link rel="canonical" href="${escapeHtml(pageUrl)}"/>
  <meta property="og:type" content="website"/>
  <meta property="og:url" content="${escapeHtml(pageUrl)}"/>
  <meta property="og:title" content="${escapeHtml(title)}"/>
  <meta property="og:description" content="${escapeHtml(description)}"/>
  <meta property="og:image" content="${escapeHtml(ogImageUrl)}"/>
  <meta name="twitter:card" content="summary_large_image"/>
  <meta name="twitter:title" content="${escapeHtml(title)}"/>
  <meta name="twitter:description" content="${escapeHtml(description)}"/>
  <meta name="twitter:image" content="${escapeHtml(ogImageUrl)}"/>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(description)}</p>
  <p><a href="${escapeHtml(pageUrl)}">Open Verification Portal</a></p>
</body>
</html>`;
}

async function proxyToBackend(request: Request, env: Env): Promise<Response> {
  const incomingUrl = new URL(request.url);
  const backendOrigin = normalizeOrigin(env.BACKEND_ORIGIN);
  const targetUrl = `${backendOrigin}${incomingUrl.pathname}${incomingUrl.search}`;

  const headers = new Headers(request.headers);
  headers.delete("host");

  const clientIp = request.headers.get("cf-connecting-ip");
  if (clientIp) {
    headers.set("x-forwarded-for", clientIp);
    headers.set("x-real-ip", clientIp);
  }
  headers.set("x-forwarded-proto", incomingUrl.protocol.replace(":", ""));
  headers.set("x-forwarded-host", incomingUrl.host);

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const upstream = await fetch(targetUrl, {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    redirect: "manual",
  });

  const outHeaders = applySecurityHeaders(upstream.headers);
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders,
  });
}

async function handleCachePurge(request: Request, env: Env): Promise<Response> {
  if (!env.EDGE_INTERNAL_SECRET) {
    return Response.json({ error: "Edge cache purge secret is not configured." }, { status: 503 });
  }
  const ok = await timingSafeSecretEqual(request.headers.get("x-edge-secret"), env.EDGE_INTERNAL_SECRET);
  if (!ok) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { cert_id?: string; mark_revoked?: boolean } | null;
  const certId = String(body?.cert_id || "").trim();
  if (!CERT_ID_REGEX.test(certId)) {
    return Response.json({ error: "Invalid cert_id" }, { status: 400 });
  }

  await caches.default.delete(verifyCacheKey(request.url, certId));
  if (env.EDGE_CACHE && body?.mark_revoked) {
    await env.EDGE_CACHE.put(`revoked:${certId}`, "1", { expirationTtl: 86_400 });
  }
  return Response.json({ purged: true, cert_id: certId });
}

async function handleEdgeAiAssist(request: Request, env: Env): Promise<Response> {
  if (!env.EDGE_INTERNAL_SECRET) {
    return Response.json({ error: "EDGE_INTERNAL_SECRET is not configured on this Worker." }, { status: 503 });
  }
  const ok = await timingSafeSecretEqual(request.headers.get("x-edge-secret"), env.EDGE_INTERNAL_SECRET);
  if (!ok) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!env.AI) return Response.json({ error: "Workers AI binding is not enabled." }, { status: 503 });

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_AI_BODY_BYTES) {
    return Response.json({ error: "Payload too large" }, { status: 413 });
  }

  const rawText = await request.text();
  if (rawText.length > MAX_AI_BODY_BYTES) {
    return Response.json({ error: "Payload too large" }, { status: 413 });
  }

  let body: { prompt?: string; system?: string; max_tokens?: number };
  try {
    body = JSON.parse(rawText);
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const prompt = String(body?.prompt || "").trim();
  if (!prompt || prompt.length > 8000) {
    return Response.json({ error: "Prompt must be 1-8000 characters." }, { status: 400 });
  }

  const model = (env.AI_TEXT_MODEL || DEFAULT_TEXT_MODEL).trim();
  const maxTokens = Math.min(Math.max(Number(body?.max_tokens) || 1024, 64), 2048);
  const messages: Array<{ role: "system" | "user"; content: string }> = [];
  if (body?.system) messages.push({ role: "system", content: String(body.system).slice(0, 4000) });
  messages.push({ role: "user", content: prompt });

  const result = await (env.AI.run as (m: string, input: unknown) => Promise<unknown>)(model, {
    messages,
    max_tokens: maxTokens,
  });

  return Response.json({ success: true, provider: "cloudflare-workers-ai", model, result });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    // 1. Lightweight edge health endpoint (never wakes Render)
    if (pathname === "/edge/health") {
      return Response.json({
        status: "ok",
        tier: "cloudflare-workers-free",
        services: {
          staticAssets: Boolean(env.ASSETS),
          workersAi: Boolean(env.AI),
          kvCache: Boolean(env.EDGE_CACHE),
          r2Storage: Boolean(env.CERT_BUCKET),
          queues: Boolean(env.CERT_EVENTS_QUEUE),
          keepaliveCron: env.ENABLE_KEEPALIVE_CRON === "true",
        },
      });
    }

    // 2. Internal cache purge on certificate revocation (requires EDGE_INTERNAL_SECRET)
    if (pathname === "/internal/cache/purge" && request.method === "POST") {
      return handleCachePurge(request, env);
    }

    // 3. Protected free Workers AI backup endpoint (10,000 Neurons/day free)
    if (pathname === "/edge/ai/assist" && request.method === "POST") {
      return handleEdgeAiAssist(request, env);
    }

    // 4. Dynamic branded SVG OpenGraph badge: /og/:cert_id.svg
    const ogMatch = pathname.match(/^\/og\/([^/]+)\.svg$/);
    if (ogMatch && (request.method === "GET" || request.method === "HEAD")) {
      const certId = decodeURIComponent(ogMatch[1]).trim();
      if (!CERT_ID_REGEX.test(certId)) {
        return new Response("Invalid certificate ID", { status: 400 });
      }
      const ogTtl = parsePositiveInt(env.OG_CACHE_TTL_SECONDS, DEFAULT_OG_TTL, 3600);
      const { data } = await fetchPublicVerifyData(certId, env, ctx, request.url);
      const svg = renderOgSvg(data, certId);
      return new Response(request.method === "HEAD" ? null : svg, {
        status: data ? 200 : 404,
        headers: applySecurityHeaders(
          new Headers({
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": data ? `public, max-age=${ogTtl}, stale-while-revalidate=600` : "no-store",
          })
        ),
      });
    }

    // 5. Public verify API cached at edge (stops invalid ID bot spam from waking Render)
    const verifyApiMatch = pathname.match(/^\/api\/verify\/([^/]+)$/);
    if (verifyApiMatch && request.method === "GET") {
      const certId = decodeURIComponent(verifyApiMatch[1]).trim();
      if (!CERT_ID_REGEX.test(certId)) {
        return Response.json({ error: "Invalid certificate ID format." }, { status: 400 });
      }
      const result = await fetchPublicVerifyData(certId, env, ctx, request.url);
      const headers = applySecurityHeaders(
        new Headers({
          "Content-Type": "application/json; charset=utf-8",
          "X-Edge-Cache": result.cacheState,
          "X-Robots-Tag": "noindex, nofollow",
          "Cache-Control": "no-store",
        })
      );
      if (!result.data) {
        return new Response(
          JSON.stringify({ error: result.status === 404 ? "Certificate not found or ID is invalid." : "Verification failed." }),
          { status: result.status, headers }
        );
      }
      return new Response(JSON.stringify(result.data), { status: 200, headers });
    }

    // 6. All other /api/* requests proxy straight through to Render backend
    if (pathname.startsWith("/api/")) {
      return proxyToBackend(request, env);
    }

    // 7. Social crawlers hitting /verify/:cert_id receive dynamic OG meta HTML
    const verifyPageMatch = pathname.match(/^\/verify\/([^/]+)$/);
    const userAgent = request.headers.get("user-agent") || "";
    if (verifyPageMatch && request.method === "GET" && CRAWLER_UA_REGEX.test(userAgent)) {
      const certId = decodeURIComponent(verifyPageMatch[1]).trim();
      if (CERT_ID_REGEX.test(certId)) {
        const { data } = await fetchPublicVerifyData(certId, env, ctx, request.url);
        const ogImageUrl = `${url.origin}/og/${encodeURIComponent(certId)}.svg`;
        const html = renderCrawlerVerifyHtml(data, certId, request.url, ogImageUrl);
        return new Response(html, {
          status: 200,
          headers: applySecurityHeaders(
            new Headers({
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "public, max-age=120",
            })
          ),
        });
      }
    }

    // 8. Default: serve built React SPA via Cloudflare Workers Static Assets (FREE, unlimited bandwidth)
    const assetRes = await env.ASSETS.fetch(request);
    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers: applySecurityHeaders(assetRes.headers),
    });
  },

  // Free Cron Trigger: ping Render /api/health every 14 min to reduce cold starts
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    if (env.ENABLE_KEEPALIVE_CRON !== "true") return;
    const backendOrigin = normalizeOrigin(env.BACKEND_ORIGIN);
    ctx.waitUntil(
      fetch(`${backendOrigin}/api/health`, {
        method: "GET",
        signal: AbortSignal.timeout(10_000),
      }).catch((err) => {
        console.warn("[KeepaliveCron] Ping failed:", err instanceof Error ? err.message : String(err));
      })
    );
  },
};
