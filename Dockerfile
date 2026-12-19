# syntax=docker/dockerfile:1
#
# Production image for Google Cloud Run (or any container host).
# Guide (Hebrew): docs/deploy-cloud-run.md
#
# Debian slim (glibc), so sharp's prebuilt Linux binaries load as is.
# Node 22 is the version the project is developed and tested with.
ARG NODE_VERSION=22

# --- 1. Dependencies -----------------------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# --- 2. Build ---------------------------------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# NEXT_PUBLIC_* values are written into the browser JavaScript by `next build`,
# so they must be given at BUILD time (docker build --build-arg ...). Setting
# them only on the Cloud Run service is too late for the browser code. The
# runner stage below carries the same values as runtime ENV for the server.
# They are public by design (the Supabase anon key included); never pass a
# secret as a build arg: build args stay readable in the image history.
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_PLAUSIBLE_DOMAIN
ARG NEXT_PUBLIC_PLAUSIBLE_SRC
ARG NEXT_PUBLIC_ENABLE_SW
# The search engine verification tokens are public too (they end up in a meta
# tag) and go into the library pages prerendered by the build.
ARG GOOGLE_SITE_VERIFICATION
ARG BING_SITE_VERIFICATION
# One id per build (cloudbuild.yaml passes the Cloud Build id). Next.js tags
# every navigation with it and RELOADS a page that was loaded from an older
# deploy, instead of letting old JavaScript talk to the new server. Without it
# a tab left open across a deploy (iPhone Safari keeps them for days) could
# hang on the loading screen or bounce between pages. Empty = off.
ARG NEXT_DEPLOYMENT_ID
ENV NEXT_DEPLOYMENT_ID=$NEXT_DEPLOYMENT_ID \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_PLAUSIBLE_DOMAIN=$NEXT_PUBLIC_PLAUSIBLE_DOMAIN \
    NEXT_PUBLIC_PLAUSIBLE_SRC=$NEXT_PUBLIC_PLAUSIBLE_SRC \
    NEXT_PUBLIC_ENABLE_SW=$NEXT_PUBLIC_ENABLE_SW \
    GOOGLE_SITE_VERIFICATION=$GOOGLE_SITE_VERIFICATION \
    BING_SITE_VERIFICATION=$BING_SITE_VERIFICATION

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# The library pages (/, /books, ...) are prerendered during the build and read
# the library. In Supabase mode that read needs SUPABASE_SERVICE_ROLE_KEY. It is
# passed as a BuildKit secret, which is mounted for this one command only and
# never stored in a layer:
#   docker build --secret id=supabase_service_role_key,env=SUPABASE_SERVICE_ROLE_KEY ...
# Without any Supabase setting (local mode) the build runs as before.
# A value counts as given only if it has a non-space character (like the
# trim() in src/lib/config.ts). A partial Supabase config (some of the secret,
# NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY given, but not all
# three) would silently build a local-mode image, so it fails the build
# instead. Supabase mode also needs NEXT_PUBLIC_SITE_URL: without it canonical
# links, the sitemap and the sign-in email links point at localhost.
# Optional second secret: NEXT_SERVER_ACTIONS_ENCRYPTION_KEY, which keeps the
# Server Actions key the same across builds (docs, section 6):
#   docker build --secret id=server_actions_encryption_key,env=NEXT_SERVER_ACTIONS_ENCRYPTION_KEY ...
# Like the service role key it is exported for this command only, never as
# ARG/ENV. Values are never printed.
RUN --mount=type=secret,id=supabase_service_role_key \
    --mount=type=secret,id=server_actions_encryption_key \
    is_set() { case $1 in *[![:space:]]*) return 0;; esac; return 1; }; \
    service_key=""; \
    if [ -s /run/secrets/supabase_service_role_key ]; then \
      service_key="$(cat /run/secrets/supabase_service_role_key)"; \
    fi; \
    supabase_set=0; \
    for value in "$service_key" "$NEXT_PUBLIC_SUPABASE_URL" "$NEXT_PUBLIC_SUPABASE_ANON_KEY"; do \
      if is_set "$value"; then supabase_set=$((supabase_set + 1)); fi; \
    done; \
    if [ "$supabase_set" -ne 0 ] && [ "$supabase_set" -ne 3 ]; then \
      echo "ERROR: partial Supabase config ($supabase_set of 3 set). Supabase mode needs all three: the secret supabase_service_role_key and the build args NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY. Give all three, or none for a local-mode build." >&2; \
      exit 1; \
    fi; \
    if [ "$supabase_set" -eq 3 ] && ! is_set "$NEXT_PUBLIC_SITE_URL"; then \
      echo "ERROR: Supabase mode needs the build arg NEXT_PUBLIC_SITE_URL (the public https address, e.g. the service's run.app URL). Without it canonical links, the sitemap and sign-in email links point at localhost. See docs/deploy-cloud-run.md, section 4." >&2; \
      exit 1; \
    fi; \
    if is_set "$service_key"; then export SUPABASE_SERVICE_ROLE_KEY="$service_key"; fi; \
    if [ -s /run/secrets/server_actions_encryption_key ]; then \
      actions_key="$(cat /run/secrets/server_actions_encryption_key)"; \
      if is_set "$actions_key"; then export NEXT_SERVER_ACTIONS_ENCRYPTION_KEY="$actions_key"; fi; \
    fi; \
    npm run build

# --- 3. Runtime ---------------------------------------------------------------------
FROM node:${NODE_VERSION}-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=8080 \
    HOSTNAME=0.0.0.0

# The same public build args again, kept as runtime ENV: server code that reads
# them by computed name (process.env[name], e.g. src/lib/config.ts and
# src/proxy.ts) is not inlined by `next build` and reads them when it runs.
# Without them the server would run in local mode with a localhost site URL.
# Public values only; runtime secrets come from Secret Manager (docs, section 3).
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_PLAUSIBLE_DOMAIN
ARG NEXT_PUBLIC_PLAUSIBLE_SRC
ARG NEXT_PUBLIC_ENABLE_SW
ARG GOOGLE_SITE_VERIFICATION
ARG BING_SITE_VERIFICATION
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_PLAUSIBLE_DOMAIN=$NEXT_PUBLIC_PLAUSIBLE_DOMAIN \
    NEXT_PUBLIC_PLAUSIBLE_SRC=$NEXT_PUBLIC_PLAUSIBLE_SRC \
    NEXT_PUBLIC_ENABLE_SW=$NEXT_PUBLIC_ENABLE_SW \
    GOOGLE_SITE_VERIFICATION=$GOOGLE_SITE_VERIFICATION \
    BING_SITE_VERIFICATION=$BING_SITE_VERIFICATION

RUN groupadd --system --gid 1001 nodejs \
 && useradd --system --uid 1001 --gid nodejs --no-create-home nextjs

# The standalone server: server.js plus only the node_modules it needs
# (sharp, and the PDF fonts listed in outputFileTracingIncludes).
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
# Static files are not part of the standalone output; server.js serves them from here.
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public

USER nextjs
EXPOSE 8080
CMD ["node", "server.js"]
