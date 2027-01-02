# syntax=docker/dockerfile:1

FROM node:22-slim AS base

# CA certificates are required for TLS connections to MongoDB Atlas, Redis (rediss://),
# Cloudflare R2, Gemini, Brevo, and Resend.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install production dependencies deterministically from package-lock.json
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy only runtime backend code (never .env, tests, PDFs, uploads, or Python caches)
COPY --chown=node:node app.js server.js worker.js ./
COPY --chown=node:node config ./config
COPY --chown=node:node controllers ./controllers
COPY --chown=node:node middleware ./middleware
COPY --chown=node:node modules ./modules
COPY --chown=node:node queues ./queues
COPY --chown=node:node routes ./routes
COPY --chown=node:node services ./services
COPY --chown=node:node utils ./utils
COPY --chown=node:node storage/fonts ./storage/fonts

# Persistent volume mount (/data/certificates) and ephemeral scratch dir (/tmp/cert-storage),
# both owned by non-root `node` so Docker named volumes inherit writable permissions on first boot.
RUN mkdir -p /tmp/cert-storage /data/certificates && chown -R node:node /tmp/cert-storage /data/certificates

ENV NODE_ENV=production \
    PORT=8001 \
    CERT_STORAGE_DIR=/tmp/cert-storage

USER node
EXPOSE 8001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8001) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
