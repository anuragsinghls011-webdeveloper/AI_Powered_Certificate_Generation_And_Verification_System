# Cloudflare R2 Storage Setup (10 GB/mo Free, `$0` Egress)

Backend `services/storageService.js` ab **100% R2-ready + security hardened** hai (cross-tenant fallback bug fix, path traversal guards, `uploadAsset()` helper, `getPublicAssetUrl()`, `getStorageStatus()`). Jab tak aap card add karke R2 enable nahi karte, tab tak app local disk fallback par seamlessly chalta rahega.

## Account Details
- **Cloudflare Account ID (`R2_ACCOUNT_ID`):** `16f80ff30696e6f3619b5ba428cb59d2`
- **Free Tier Allowance:** `10 GB/mo` storage, `1M` Class A ops (writes), `10M` Class B ops (reads), **`$0` egress**

## Card Add Karne Ke Baad — 3 Minute Activation
1. Cloudflare Dashboard → **R2 Object Storage** → enable R2 (billing profile add karne ke baad free limit ke andar bill `$0` rehta hai).
2. **Create bucket** → naam rakho `campuscert-pdfs` (region: Automatic).
3. **Manage R2 API Tokens** → **Create API Token**:
   - Permissions: **Object Read & Write**
   - Specify bucket(s): **Apply to specific buckets only → `campuscert-pdfs`**
   - Copy karo `Access Key ID` aur `Secret Access Key`.
4. **Render Dashboard → Environment Variables** mein yeh 4 keys add karo (aur redeploy):
   ```env
   R2_ACCOUNT_ID=16f80ff30696e6f3619b5ba428cb59d2
   R2_ACCESS_KEY_ID=<your-r2-access-key-id>
   R2_SECRET_ACCESS_KEY=<your-r2-secret-access-key>
   R2_BUCKET_NAME=campuscert-pdfs
   ```
   *(Optional — sirf agar public template/AI images bucket se CDN URL serve karna ho:)*
   ```env
   R2_PUBLIC_BASE_URL=https://assets.yourdomain.com
   ```
   > **Security note:** `certificates/` prefix private rakho — public custom domain sirf `templates/` aur `ai-frames/` ke liye use karo, ya Worker se gate karo.
5. *(Optional)* `cloudflare-edge/wrangler.jsonc` mein `r2_buckets` block uncomment karke `npx wrangler deploy` run kar do agar Edge Worker se direct R2 access chahiye.

## Existing Local PDFs Backup Note
Aapke `backend/storage/certificates/` mein currently ~`1.38 GB` PDFs local hain. R2 enable karne ke baad aap `rclone` ya AWS CLI (`--endpoint-url https://16f80ff30696e6f3619b5ba428cb59d2.r2.cloudflarestorage.com`) se zaroori PDFs upload kar sakte ho (test PDFs upload karne ki zaroorat nahi — free `10 GB` bacha rahega!).

## Free Cloudflare AI Gateway (No Card Needed!)
R2 ke bina **aaj hi** Cloudflare Dashboard → **AI → AI Gateway** mein ek free gateway bana kar (e.g. `campuscert-ai`) backend env mein ye daal sakte ho:
```env
CF_AI_GATEWAY_URL=https://gateway.ai.cloudflare.com/v1/16f80ff30696e6f3619b5ba428cb59d2/campuscert-ai
```
Isse Gemini / OpenAI calls par **free analytics, token/cost tracking, caching, aur rate limiting** instantly on ho jayegi!

*(Paid Cloudflare Containers `wrangler.jsonc` hata diya gaya hai; `backend/Dockerfile` aur `.dockerignore` kisi bhi free Docker host ya future upgrade ke liye preserved hain. Active Free-Tier Edge config ab `cloudflare-edge/` folder mein hai.)*
