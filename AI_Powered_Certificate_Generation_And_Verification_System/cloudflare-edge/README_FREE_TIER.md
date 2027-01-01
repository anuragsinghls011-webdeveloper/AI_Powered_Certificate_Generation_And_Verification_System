# CampusCert Pro — 100% Free-Tier Cloudflare SaaS Setup

Yeh `cloudflare-edge/` Worker **bina credit card ke**, 100% **Cloudflare Free Tier** par aapke SaaS ko upgrade karta hai — Render par sirf heavy Node compute (`PDFKit + BullMQ + MongoDB + SMTP`) rehta hai.

## Is Setup Mein Included Free Services
| Service | Free Limit | Is Project Mein Kaam |
| :--- | :--- | :--- |
| **Workers Static Assets** | 20,000 files, unlimited bandwidth | Built React frontend global CDN par serve (commercial SaaS OK) |
| **Workers Edge Proxy + Cache** | 100,000 req/day (`10 ms` CPU) | `/api/verify/:cert_id` edge cache + invalid bot blocker + real IP forwarding + security headers |
| **Dynamic SEO / OG Cards** | Included in Workers Free | LinkedIn/WhatsApp/X crawlers ko `/verify/:cert_id` par dynamic meta tags + `/og/:cert_id.svg` badge |
| **Workers AI** | 10,000 Neurons/day free | Protected backup AI endpoint `POST /edge/ai/assist` (`@cf/zai-org/glm-4.7-flash`) |
| **Cron Triggers** | 5 free crons | Every 14 min Render `/api/health` keep-alive ping (cold start kam karne ke liye) |
| **Workers Logs / Observability** | Included free | Request logs & error debugging |
| **AI Gateway** *(Dashboard toggle)* | Free on all plans | Backend env `CF_AI_GATEWAY_URL` se Gemini/OpenAI caching, token tracking & rate limiting |
| **R2** *(card add karne ke baad)* | 10 GB/mo, 1M writes, 10M reads, `$0` egress | Persistent PDFs & template/AI assets (`backend/cloudflare/R2_SETUP.md` dekho) |
| **KV / Queues** *(optional uncomment)* | KV 100k reads/day, Queues 10k ops/day | Revocation bypass index (`EDGE_CACHE`) + async webhooks (`CERT_EVENTS_QUEUE`) |

---

## Step 1: Ek Baar `workers.dev` Subdomain Activate Karo
Cloudflare Dashboard mein **Workers & Pages** kholo:
`https://dash.cloudflare.com/?to=/:account/workers/workers-and-pages`
*(Pehli baar open karte hi aapka free `*.workers.dev` subdomain create ho jayega.)*

## Step 2: Frontend Build & Edge Worker Deploy
PowerShell mein:
```powershell
cd "c:\Users\ANURAG SINGH\Downloads\AI_Powered_Certificate_Generation_And_Verification_System-main\AI_Powered_Certificate_Generation_And_Verification_System\frontend"
npm run build

cd ..\cloudflare-edge
npx wrangler login
npx wrangler deploy
```

*(Optional — internal cache purge + Workers AI backup endpoint enable karne ke liye strong random secret set karo:)*
```powershell
npx wrangler secret put EDGE_INTERNAL_SECRET
```

Deploy ke baad test karo:
- `https://campuscert-edge.<subdomain>.workers.dev/edge/health` (Render ko wake nahi karega!)
- `https://campuscert-edge.<subdomain>.workers.dev/` (React SaaS app from Cloudflare CDN!)
- `https://campuscert-edge.<subdomain>.workers.dev/og/CERT-2026-XXXX.svg` (Dynamic SVG verification badge!)
- `https://campuscert-edge.<subdomain>.workers.dev/api/verify/INVALID` (`400` blocked right at edge!)

## Step 3: Free Cloudflare AI Gateway On Karo (Aaj Hi, Bina Card Ke!)
1. Cloudflare Dashboard → **AI** → **AI Gateway** → **Create Gateway** → naam: `campuscert-ai`.
2. Render backend env vars mein add karo:
   ```env
   CF_AI_GATEWAY_URL=https://gateway.ai.cloudflare.com/v1/16f80ff30696e6f3619b5ba428cb59d2/campuscert-ai
   ```
3. Backend automatically Gemini/OpenAI requests ko AI Gateway se route karega (token analytics, caching, aur retries free milenge!).

## Step 4: Card Add Karne Ke Baad R2 Enable Karo
`backend/cloudflare/R2_SETUP.md` follow karo aur (optional) `cloudflare-edge/wrangler.jsonc` mein `r2_buckets` block uncomment kar do.

## Optional: KV & Queues Enable Karna (Card Ki Zaroorat Nahi!)
```powershell
cd cloudflare-edge
npx wrangler kv namespace create EDGE_CACHE
npx wrangler queues create campuscert-events
```
Milne wali ID `wrangler.jsonc` ke commented `kv_namespaces` / `queues` block mein paste karke uncomment karo → `npx wrangler deploy`.

## Notes
- **Render `TRUST_PROXY_HOPS`:** Agar frontend ko `campuscert-edge.<subdomain>.workers.dev` se API proxy karaoge, to Render par `TRUST_PROXY_HOPS=2` verify kar lena (Cloudflare Worker → Render Edge → Express).
- **CORS:** Deploy ke baad apne `https://campuscert-edge.<subdomain>.workers.dev` origin ko Render ke `CORS_ALLOWED_ORIGINS` mein add karo.
- **Keep-Alive Cron band karna ho:** `wrangler.jsonc` mein `"ENABLE_KEEPALIVE_CRON": "false"` set karke redeploy karo.
- **OG Image note:** LinkedIn/X kuch crawlers PNG prefer karte hain vs SVG — future mein static PNG fallback ya Worker-assisted PNG badge add kar sakte hain.
