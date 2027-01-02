# Azure for Students — Complete Backend Deploy Guide (`$0`, No Credit Card)

Yeh guide aapke Express + MongoDB + BullMQ/Redis + PDFKit backend ko **Render Free** se **Azure for Students** (24/7 ON, zero sleep, India low-latency, **`$0` no card!**) par migrate karne ke liye hai. Same setup **Oracle Always Free / Hetzner / Hostinger VPS** par bhi kaam karta hai.

---

## Step 1: Azure for Students Activate Karo (2 min)
1. Open: [azure.microsoft.com/free/students](https://azure.microsoft.com/free/students/)
2. College email ID (ya **GitHub Student Developer Pack**) se verify karo.
3. **No credit card required** — `$100` credits + 12 months free Linux VM mil jata hai.

---

## Step 2: Free Linux VM Create Karo (3 min)
Azure Portal → **Virtual Machines** → **Create → Azure virtual machine**:
- **Subscription:** `Azure for Students`
- **Region:** **`Central India`** (Pune) ya **`South India`** (Chennai)
- **Image:** **`Ubuntu Server 24.04 LTS`** *(x64 for `B2ats_v2`/`B1s`, ya Arm64 for `B2pts_v2`)*
- **Size:** Pehle **`Standard_B2ats_v2`** (2 vCPU, 1 GiB RAM — free 750 hrs/mo) try karo; agar capacity unavailable ho to **`Standard_B1s`** (1 vCPU, 1 GiB RAM) ya **`Standard_B2pts_v2`** (2 vCPU ARM64, 1 GiB RAM).
- **Authentication:** `SSH public key` (key `.pem` safely download karo!)
- **Public inbound ports:** Allow selected ports → **`SSH (22)`**, **`HTTP (80)`**, **`HTTPS (443)`**
- **Disks:** OS disk size **`30 GB` Standard SSD** (credit bacha rahega — premium huge disk mat lena!).
- Click **Review + Create → Create**.
- VM banne ke baad **Public IP address** note karo (example: `20.198.45.12`).

---

## Step 3: VM Bootstrap Run Karo (2 min)
PowerShell / Terminal se SSH karo:
```bash
ssh -i <path-to-key.pem> azureuser@<VM_PUBLIC_IP>
```
VM ke andar bootstrap script chalao (**2 GB swap + Docker + UFW firewall + auto security updates**):
```bash
curl -fsSL https://raw.githubusercontent.com/anuragsinghls011-webdeveloper/AI_Powered_Certificate_Generation_And_Verification_System/main/AI_Powered_Certificate_Generation_And_Verification_System/backend/deploy/azure-bootstrap.sh | bash
exit
```
*(Exit karke dobara SSH karo taaki `docker` group permission apply ho jaye.)*

---

## Step 4: Repo Clone & `.env.production` Fill Karo (3 min)
```bash
ssh -i <path-to-key.pem> azureuser@<VM_PUBLIC_IP>
cd /opt/campuscert
git clone https://github.com/anuragsinghls011-webdeveloper/AI_Powered_Certificate_Generation_And_Verification_System.git repo
cd repo/AI_Powered_Certificate_Generation_And_Verification_System/backend

cp azure.env.example .env.production
nano .env.production
```
Important values set karo:
- **`API_DOMAIN`:** Agar domain nahi kharida hai to **free auto-HTTPS** use karo — apne VM IP ke dots ko dashes se replace karke `.sslip.io` lagao!
  - Example: VM IP `20.198.45.12` → `API_DOMAIN=20-198-45-12.sslip.io`
  - *(Ya custom domain ka `A` record VM IP par point karke `API_DOMAIN=api.yourdomain.com`.)*
- **`ACME_EMAIL`:** Aapka email (Let's Encrypt SSL notifications ke liye).
- **`MONGO_URL`, `REDIS_URL`, `JWT_SECRET`, `DATA_ENCRYPTION_KEY`, `GEMINI_API_KEY`, `BREVO_API_KEY`, `RESEND_API_KEY`, `SMTP_*`:** Apne **existing Render/local values** exact copy karo (taaki existing users & encrypted certificate emails kaam karte rahein!).
- **`CORS_ALLOWED_ORIGINS`:** `https://certils-gen.vercel.app,https://campuscert-edge.arjun730099.workers.dev`
- **Permission lock:** `chmod 600 .env.production`

---

## Step 5: Deploy & Verify! (2 min)
```bash
docker compose up -d --build
docker compose ps
docker compose logs -f backend
```
*(Pehli baar build + Let's Encrypt SSL issue hone mein ~1–2 min lagta hai.)*

Verify karo:
```bash
curl https://<API_DOMAIN>/api/health
curl https://<API_DOMAIN>/api/ready
```
`/api/ready` mein `"status":"ready","mongo":"connected","redis":"connected","queueSystem":"bullmq"` aana chahiye!

---

## Step 6: Frontend (Vercel) & Cloudflare Edge Cutover
Jab Azure live URL verify ho jaye:
1. **Vercel Dashboard → Settings → Environment Variables:**
   - `REACT_APP_BACKEND_URL` = `https://<API_DOMAIN>` → Redeploy!
2. **Repo mein update karo:**
   - `frontend/.env.production` → `REACT_APP_BACKEND_URL=https://<API_DOMAIN>`
   - `frontend/src/services/api.js` (line 4 fallback URL)
   - `frontend/vercel.json` (`connect-src` mein `https://<API_DOMAIN>` add karo)
   - `cloudflare-edge/wrangler.jsonc` (`BACKEND_ORIGIN` = `https://<API_DOMAIN>`, `ENABLE_KEEPALIVE_CRON` = `"false"` — ab sleep hota hi nahi!) → `cd cloudflare-edge && npx wrangler deploy`
3. **Render Free:** Verify ke 24h baad suspend/delete kar dena.

---

## Step 7: Optional Auto-Deploy on `git push` (GitHub Actions)
`.github/workflows/deploy-azure.yml` already ready hai!
GitHub Repo → **Settings → Secrets and variables → Actions → New repository secret**:
- `AZURE_VM_HOST` = `<VM_PUBLIC_IP>`
- `AZURE_VM_USER` = `azureuser`
- `AZURE_SSH_KEY` = private SSH key contents

*(Jab tak ye 3 secrets add nahi karte, workflow safely skip hota rahega — CI red nahi hoga!)*

---

## Useful Commands & Cost Safety
- **Manual update:** `cd /opt/campuscert/repo && git pull && cd AI_Powered_Certificate_Generation_And_Verification_System/backend && docker compose up -d --build`
- **Live RAM check:** `docker stats --no-stream` aur `free -h`
- **PDF storage:** Docker volume `cert_storage` persistent hai (redeploy par wipe nahi hoga!). Card add karne ke baad **Cloudflare R2** enable karke `.env.production` mein `R2_*` uncomment kar dena.
- **Keep `$100` credit safe:** Azure Portal → **Cost Management → Budgets** mein `$20` alert laga do. **Note:** VM delete karne se pehle backup le lena; OS ke andar `sudo shutdown` karne se billing nahi rukti — Portal se **"Stop (Deallocated)"** karna hota hai (humein 24/7 chalu rakhna hai free `750 hrs/mo` ke andar!).
- **12 months baad:** Ya to student status renew karo, ya same `docker-compose.yml` + `azure-bootstrap.sh` **Oracle Always Free / Hetzner (`~₹400/mo`) / Hostinger KVM VPS** par 10 min mein chala do!
