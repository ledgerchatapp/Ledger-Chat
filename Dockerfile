# 
# SOVEREIGN TERMINAL  INSTITUTIONAL MULTI-STAGE DOCKER PIPELINE
# Railway Hobby Plan: 8 vCPU / 8 GB RAM
# Architecture: 5-stage build  minimal production runner
# 

# Our own message engine in this build: "on", or nothing (lib/wire/config.ts). Here too because it chooses a stage.
ARG NEXT_PUBLIC_WIRE
# "slim": the image of ledgerchat.org carries only what runs (scripts/deploy/slim.mjs). Nothing: the whole folder, as always. No other word is
# known, and the build stops with it. Here because it chooses a stage.
ARG LEDGER_IMAGE

#  STAGE 1: RUNTIME BASE 
# Updated to ubuntu:24.04 to satisfy @aztec/bb.js requirements (GLIBCXX_3.4.32 / GCC 13).
FROM ubuntu:24.04 AS runtime
WORKDIR /app

ENV DEBIAN_FRONTEND=noninteractive

# Install runtime libraries + tools needed for Aztec PXE, and Node 22
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl \
    libstdc++6 \
    procps \
    curl \
    bash \
    ca-certificates \
    && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -y nodejs \
    && rm -rf /var/lib/apt/lists/*

# Aztec Network Node & Sequencer Configuration (October 2026 Upgrade Suite)
# Testnet node moves to v6.0.0-rc.3 (azteclabs/aztec:6.0.0-rc.3)
# Mainnet sequencer on v5.2.0 (Rollup deploy block: 25428902 with Nethermind 2.0.0)
# V6 Governance Signalling proposer payload: 0x68396cde7891ADCC65F11e8A5Cec1898AF6AD970
ENV AZTEC_TESTNET_IMAGE="azteclabs/aztec:6.0.0-rc.3" \
    AZTEC_TESTNET_VERSION="v6.0.0-rc.3" \
    AZTEC_MAINNET_VERSION="v5.2.0" \
    GOVERNANCE_PROPOSER_PAYLOAD_ADDRESS="0x68396cde7891ADCC65F11e8A5Cec1898AF6AD970" \
    AZTEC_ROLLUP_DEPLOY_BLOCK="25428902" \
    AZTEC_NETHERMIND_VERSION="2.0.0"

#  STAGE 2: BUILD DEPENDENCIES 
FROM runtime AS build-base

# Consolidate all build-time tools into one layer.
# Retry loop: if the mirror has a transient 404 (e.g. linux-libc-dev removed mid-roll),
# re-run apt-get update to pick up the refreshed index and retry the install.
RUN apt-get update && apt-get install -y --no-install-recommends \
    libc6-dev \
    python3 \
    make \
    g++ \
    gcc \
    cmake \
    git \
    build-essential \
    wget \
    pkg-config \
    libssl-dev \
    || (echo "[build-base] apt-get install failed  refreshing package index and retrying..." \
        && sleep 15 \
        && apt-get update \
        && apt-get install -y --no-install-recommends \
            libc6-dev \
            python3 \
            make \
            g++ \
            gcc \
            cmake \
            git \
            build-essential \
            wget \
            pkg-config \
            libssl-dev) \
    && rm -rf /var/lib/apt/lists/*

#  STAGE 3: INSTALL DEPENDENCIES 
FROM build-base AS deps
WORKDIR /app

COPY package.json package-lock.json ./
# Copy scripts/ before npm ci — required because the postinstall hook runs
# `node scripts/cross-fetch-patch.js` and needs the file to be present.
COPY scripts/ ./scripts/
# Using --legacy-peer-deps for compatibility with older Web3 libraries
# Note: npm ci is preferred for speed and deterministic builds in CI
RUN npm ci --legacy-peer-deps || npm install --legacy-peer-deps

#  STAGE 3b: THE MESSAGE ENGINE, only in a build that uses it
# From its source, in Ledger-Chat-Wire, at the commit that scripts/wire/source.txt says: there is no built program in the repository that
# somebody would have to trust. The workflow "Message engine" builds this same stage, and what it tries in the three browsers is what
# comes out of it. Without the switch, Docker does not even start "on", nor asks for the source.
# With a clone of it beside this one: docker build --build-context wire-source=../Ledger-Chat-Wire
# The steps of "wire-engine-on" are the ones of infra/wire/browser.Dockerfile over there, and both give the same bytes. That workflow checks it.
FROM rust:1.97.1-bookworm AS wire-fetched
COPY scripts/wire/source.sh scripts/wire/source.txt /scripts/wire/
RUN /scripts/wire/source.sh /wire
FROM scratch AS wire-source
COPY --from=wire-fetched /wire /
FROM rust:1.97.1-bookworm AS wire-engine-on
RUN apt-get update && apt-get install -y --no-install-recommends clang && rm -rf /var/lib/apt/lists/*
RUN rustup target add wasm32-unknown-unknown && cargo install wasm-bindgen-cli --version 0.2.131 --locked
COPY --from=wire-source / /src
RUN /src/scripts/wire/engine.sh /out
FROM runtime AS wire-engine-off
RUN mkdir -p /out
FROM wire-engine-${NEXT_PUBLIC_WIRE:-off} AS wire-engine-chosen
# Only to take it out and try it (.github/workflows/wire.yml)
FROM scratch AS wire-engine
COPY --from=wire-engine-chosen /out /

#  STAGE 4: BUILD 
FROM build-base AS builder
WORKDIR /app

# Carry over node_modules from deps stage
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Memory safety and worker controls for Next.js build:
# Restrict workers to 1 so memory is never duplicated across multiple builder cores.
# Set max-old-space-size to 6144MB to comfortably accommodate Next.js + Aztec + Webpack compilation without V8 heap exhaustion.
ENV NEXT_BUILD_WORKERS=1
ENV NODE_OPTIONS="--max-old-space-size=6144"
ENV NEXT_TELEMETRY_DISABLED=1
ENV CHECKPOINT_DISABLE=1
ENV SKIP_ENV_VALIDATION=true
ENV DATABASE_URL="postgresql://postgres:postgres@localhost:5432/dummy"
ENV DATABASE_URL_UNPOOLED="postgresql://postgres:postgres@localhost:5432/dummy"
ENV NEXTAUTH_SECRET="build_time_dummy_secret_ledgerchat_org_0123456789"
ENV NEXTAUTH_URL="https://ledgerchat.org"
ENV NEXT_PUBLIC_APP_URL="https://ledgerchat.org"

# Aztec wallet configuration, inlined into the client by `next build`.
# Railway passes service variables to a Dockerfile build only when they are
# declared with ARG (docs.railway.com/builds/dockerfiles#using-variables-at-build-time).
# Before 11 November 2026 none was declared, so every build used the defaults
# of lib/aztec/wallet/config.ts (test network, no tokens), whatever Railway held.
# All of them are public values (NEXT_PUBLIC_*), never secrets.
ARG NEXT_PUBLIC_AZTEC_NETWORK
ARG NEXT_PUBLIC_AZTEC_ALPHA_ENABLED
ARG NEXT_PUBLIC_AZTEC_NODE_URL
ARG NEXT_PUBLIC_AZTEC_L1_CHAIN_ID
ARG NEXT_PUBLIC_AZTEC_L1_FROM_BLOCK
ARG NEXT_PUBLIC_AZTEC_EXPLORER
ARG NEXT_PUBLIC_AZTEC_TOKENS
ARG NEXT_PUBLIC_AZTEC_AGREEMENT_CAPS
ARG NEXT_PUBLIC_AZTEC_VALUE_MODE
ARG NEXT_PUBLIC_AZTEC_RPC_MAX_BATCH
ARG NEXT_PUBLIC_AZTEC_SPONSORED_FPC
# Private fees through the shared PrivateFPC (lib/aztec/private-fees.ts): off unless "on".
ARG NEXT_PUBLIC_AZTEC_PRIVATE_FEES
# G7 v3 draft, viewing-key possession check (docs/aztec/G7_V3_IVSK_POSSESSION.md): off unless "on".
ARG NEXT_PUBLIC_G7_IVSK_POP
# Oxide (lib/aztec/oxide/flag.ts): off unless "on", and then only if deployments/aztec-mainnet.json allows it.
ARG NEXT_PUBLIC_OXIDE
# Adding money through Shield (lib/aztec/add-money/flag.ts): off unless "on", and then only if deployments/aztec-mainnet.json allows it.
ARG NEXT_PUBLIC_ADD_MONEY
# The notice on the landing page about the BN254 advisory: (lib/security/bn254-banner.ts): off unless "on".
ARG NEXT_PUBLIC_BN254_BANNER
ARG NEXT_PUBLIC_AZTEC_FAUCET
# Portal and receiver addresses (docs/PORTAL.md). Empty: the wallet says the portal is not deployed.
ARG NEXT_PUBLIC_HL_PORTAL
ARG NEXT_PUBLIC_HL_RECEIVER_FACTORY
ARG NEXT_PUBLIC_HL_RECEIVER_IMPLEMENTATION
ARG NEXT_PUBLIC_HL_PORTAL_L1_CHAIN_ID
ARG NEXT_PUBLIC_HL_PORTAL_ASSETS
ARG NEXT_PUBLIC_HL_PORTAL_TOKEN_ARTIFACT
ARG NEXT_PUBLIC_HL_PORTAL_DEPLOY_BLOCK
# WalletConnect (Reown) project for the sign-in on phones. Without this ARG the Railway variable never
# reached `next build` and the bundle used the fallback id in next.config.js. Its Reown project must list
# ledgerchat.org (and www.ledgerchat.org if served) in the domain allowlist, or the relay refuses every
# pairing and no wallet app opens.
ARG NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
ARG NEXT_PUBLIC_WC_PROJECT_ID
ARG NEXT_PUBLIC_ONE_CLICK_AUTH
# Calls: our own PeerJS signalling server (docs/CALLS.md). Without these ARGs the Railway variables never
# reach `next build`, and calls are set up on relay.ledgerchat.org, the default of lib/calls/media.ts. Never on the public PeerJS cloud.
ARG NEXT_PUBLIC_PEERJS_HOST
ARG NEXT_PUBLIC_PEERJS_PORT
ARG NEXT_PUBLIC_PEERJS_PATH
ARG NEXT_PUBLIC_PEERJS_KEY
# Ledger Relay (relay/README.md): switch, the organisation's relays, and the optional pin. Without these
# ARGs the Railway variables never reach `next build`, and an organisation's own relay is never used.
ARG NEXT_PUBLIC_LEDGER_RELAY
ARG NEXT_PUBLIC_LEDGER_RELAYS
ARG NEXT_PUBLIC_LEDGER_RELAY_PIN
ARG NEXT_PUBLIC_WAKE_RELAY
# Ledger Chat client settings. Without an ARG the Railway variable never reaches `next build` and the
# bundle silently uses the code default (web push, for one, needs NEXT_PUBLIC_VAPID_PUBLIC_KEY here).
# Names read by the code but deliberately not passed to the build are listed, with the reason, in
# test/unit/relay/dockerfile-args.test.ts (NOT_PASSED).
ARG NEXT_PUBLIC_AZTEC_NODE_RELAY
ARG NEXT_PUBLIC_AZTEC_PXE_URL
ARG NEXT_PUBLIC_AZTEC_RPC_URL
ARG NEXT_PUBLIC_DOMAIN
ARG NEXT_PUBLIC_ENCLAVE_PIN_LOCK
ARG NEXT_PUBLIC_LEDGER_RELAY_LIST_KEY
ARG NEXT_PUBLIC_R2_PUBLIC_URL
ARG NEXT_PUBLIC_RP_ID
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_STUN_URLS
ARG NEXT_PUBLIC_TURN_DOMAIN
ARG NEXT_PUBLIC_TURN_URLS
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY
ARG NEXT_PUBLIC_XMTP_ENV
ARG NEXT_PUBLIC_XMTP_BACKEND_URL
ARG NEXT_PUBLIC_XMTP_BACKEND_ID
ARG NEXT_PUBLIC_NAMES_LOG_KEY
ARG NEXT_PUBLIC_XMTP_SELF_HOSTED
ARG NEXT_PUBLIC_XMTP_NATIVE_HISTORY_SYNC
# Our own message engine instead of XMTP (lib/wire/config.ts): off unless "on" and with its server.
ARG NEXT_PUBLIC_WIRE
ARG NEXT_PUBLIC_WIRE_URL
ARG NEXT_PUBLIC_WIRE_LOG_KEY
# The address of a test copy of the app (lib/site/test-copy.ts). Never on ledgerchat.org
ARG LEDGER_TEST_COPY
# The address of a server that is not ledgerchat.org (lib/site/self-host.ts, selfhost/README.md). Never on ledgerchat.org
ARG LEDGER_SELF_HOST
# Only the files that each page needs, set apart: for the image of a server of one's own (stage "selfhost-packed")
ARG NEXT_OUTPUT_STANDALONE
ARG NEXT_PUBLIC_EVENTS_SSE
ARG NEXT_PUBLIC_CALL_ADAPT
ARG NEXT_PUBLIC_CALL_SEAL
ARG NEXT_PUBLIC_CALL_PACKETS
ARG NEXT_PUBLIC_CALL_REPATH
ARG NEXT_PUBLIC_GUESS
ARG NEXT_PUBLIC_CALL_SFU
ARG NEXT_PUBLIC_PERF_PROBE
ARG NEXT_PUBLIC_ZK_MODE
# Post-quantum layer in private chats (lib/xmtp/pq-bridge.ts): off unless "1".
ARG NEXT_PUBLIC_PQ_DM
# G8 feature flags (default off). NEXT_PUBLIC_HUMAN_GATE must be built in for the server's
# HUMAN_GATE_REQUIRED to take effect: without it the page cannot show the check (lib/g8/humanGate.ts).
ARG NEXT_PUBLIC_HUMAN_GATE
# Chat first, document later (lib/access/chat-without-document.ts): off unless "on", and only with the human gate.
ARG NEXT_PUBLIC_CHAT_WITHOUT_DOCUMENT
ARG NEXT_PUBLIC_PASSKEY_ACCOUNTS
# Second domain for backup passkeys (lib/auth/site-domains.ts). Empty: the feature does not exist in the build.
ARG NEXT_PUBLIC_PASSKEY_BACKUP_DOMAIN
ARG NEXT_PUBLIC_L2_RAILS
# Nemi link, read by the client bundle.
ARG NEXT_PUBLIC_NEMI_URL
# "Is it still the same person?" (docs/design/SAME_PERSON.md): on unless it says off.
ARG NEXT_PUBLIC_SAME_PERSON
# Claude on the phone with each person's own Anthropic key (docs/design/AGENT_ON_PHONE.md): "1" for everyone, "pilot" for
# AGENT_PILOT_ACCOUNTS (a server variable, not a build one), off otherwise.
ARG NEXT_PUBLIC_AGENT_CHAT
# Living chats (docs/design/LIVING_CHATS.md): works asked from a chat. "1" for everyone, "pilot" for AGENT_PILOT_ACCOUNTS, off otherwise.
ARG NEXT_PUBLIC_LIVING_CHATS
# The laboratory of the blind mailboxes (/lab, docs/research/BLIND_MAILBOXES.md). Empty: it says that there are no servers.
ARG NEXT_PUBLIC_BLIND_MAILBOX_A
ARG NEXT_PUBLIC_BLIND_MAILBOX_B
ARG NEXT_PUBLIC_BLIND_MAILBOX_B_OPERATOR
# strict: a token or cap that does not match deployments/aztec-mainnet.json fails the build, so the
# previous deployment keeps running. Every recorded token has been confirmed by the mainnet preflight.
# Set AZTEC_ALPHA_CONFIG_CHECK=warn on the service only to diagnose, never as the normal state.
ARG AZTEC_ALPHA_CONFIG_CHECK=strict

# Step 0: check the Alpha configuration against deployments/aztec-mainnet.json (no-op off Alpha)
RUN node scripts/aztec/check-alpha-config.mjs

# Step 1: Generate Prisma client
RUN npx prisma generate

# Step 1b: the open source licences shown in Settings › About (design 224), from package-lock.json
RUN node scripts/oss-licenses.mjs

# Step 1c: the message engine, in its place, if this build uses it: for the pages and for the agent
COPY --from=wire-engine-chosen /out/ /tmp/wire-engine/
RUN if [ "$NEXT_PUBLIC_WIRE" = on ]; then node scripts/wire/engine.mjs /tmp/wire-engine && node scripts/wire/agent.mjs --engine /tmp/wire-engine; fi; rm -rf /tmp/wire-engine

# Step 1d: the installer of Ledger Chat Agent for the computer (public/agent), from packages/ledgerchat-agent
RUN node scripts/agent-installer.mjs

# Step 2: Build Next.js application. The types and the lint are checked right after it and not inside it: apart, the most memory that
# this needs stays at 5.1 GB, and together it was 8.9 (measured on 29 Dec 2026). If either fails, nothing is published. After the
# build and not before: only then does TypeScript see what Next.js asks of each route (.next/types).
ENV BUILD_CHECKS=apart
RUN npx next build && npx tsc --noEmit && npx next lint

# Step 2b: the list of what this build gives to a browser, so that anybody can build it again and compare
# (docs/ops/reproducible-builds.md). After the build: the commit must not make Docker build again.
ARG RAILWAY_GIT_COMMIT_SHA
RUN node scripts/repro/write-release.mjs

# Step 2c: the pieces of the version that is serving now, for whoever has its page open when this one takes its place. After the list: they
# are not of this build. It never fails: without them this version has only its own. KEEP_BEFORE=off leaves them out.
ARG KEEP_BEFORE
RUN node scripts/deploy/keep-before.mjs

# Step 3: Remove build cache to keep final image compact
RUN rm -rf .next/cache

# STAGE 4b: A SERVER OF ONE'S OWN (selfhost/README.md). `selfhost/ledgerchat` and its workflow ask for these by name; in any other build
# Docker does not start them. One build is for every server: its address is written later (scripts/selfhost/stamp.mjs).
FROM builder AS selfhost-packed
RUN node scripts/selfhost/pack.mjs /packed
# What a browser downloads, for the door to give
FROM scratch AS selfhost-static
COPY --from=selfhost-packed /packed/static /
# The app, with what it runs and nothing of what builds it
FROM runtime AS selfhost-app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 CHECKPOINT_DISABLE=1 PORT=8080 HOSTNAME=0.0.0.0 HOME=/home/nextjs SERVE_CHILD=/app/server.js SHUTDOWN_GRACE_MS=2500
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs --create-home nextjs
COPY --from=selfhost-packed /packed/app ./
RUN mkdir -p .next/cache .data/chat-attachments && chown -R nextjs:nodejs .next/cache .data
USER nextjs
EXPOSE 8080
CMD ["sh", "/app/start.sh"]

# And all of a server in one container (selfhost/one/run.mjs), for fly.io and for a machine that runs one thing: the app, the messages, the
# relay, the door, the database, the calls and the copies.
FROM rust:1.97.1-bookworm AS selfhost-wire
WORKDIR /engine
COPY --from=wire-source /engine .
RUN cargo build --release --locked -p wire-server --features server
FROM selfhost-app AS selfhost-one
USER root
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-common && mkdir -p /etc/postgresql-common/createcluster.d && echo 'create_main_cluster = false' > /etc/postgresql-common/createcluster.d/none.conf \
    && /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y && apt-get install -y --no-install-recommends postgresql-17 redis-server coturn restic && rm -rf /var/lib/apt/lists/*
COPY --from=caddy:2.10-alpine /usr/bin/caddy /usr/local/bin/caddy
COPY --from=selfhost-wire /engine/target/release/wire-server /usr/local/bin/wire-server
COPY --from=selfhost-packed /packed/static /srv/now
COPY relay/package.json /relay/
RUN cd /relay && npm install --omit=dev --no-audit --no-fund && npm cache clean --force
COPY relay/src /relay/src
COPY relay/sfu/package.json relay/sfu/package-lock.json relay/sfu/worker.mjs /relay/sfu/
RUN cd /relay/sfu && npm ci --omit=dev --ignore-scripts --no-audit --no-fund && node worker.mjs && npm cache clean --force && find node_modules/mediasoup/worker -mindepth 1 -maxdepth 1 ! -name out -exec rm -rf {} +
COPY relay/sfu/src /relay/sfu/src
COPY relay/coturn/turnserver.conf /etc/coturn/turnserver.conf
COPY selfhost ./selfhost
COPY scripts/wire/new-key.mjs ./scripts/wire/
COPY infra/wire/after-restore.sql ./infra/wire/
# The program that reads what comes from outside has a user of its own, so that a fault in it does not read what the others were told.
RUN ln -s /app/selfhost/one/ledgerchat /usr/local/bin/ledgerchat && mkdir -p /data && useradd --system --no-create-home --shell /usr/sbin/nologin sfu
ENV DATA=/data HOME=/root
EXPOSE 80 443 3478
ENTRYPOINT ["node", "/app/selfhost/one/run.mjs"]

# STAGE 4c: WHAT GOES TO PRODUCTION (docs/runbooks/imagen-ligera.md). LEDGER_IMAGE=slim in the variables of the service takes out the packages
# that only build the app, and then checks that the code of every page and of every package that is asked for still loads. If one does not,
# this version is not published and the one before goes on serving. Without the variable nothing changes.
FROM builder AS built-whole
FROM builder AS built-slim
RUN node scripts/deploy/slim.mjs && node scripts/deploy/loads.mjs && node scripts/ops/starts.mjs --only-packages
FROM built-${LEDGER_IMAGE:-whole} AS built

# STAGE 5: PRODUCTION RUNNER 
FROM runtime AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV CHECKPOINT_DISABLE=1
ENV PORT=8080
ENV HOSTNAME="0.0.0.0"

# Create nextjs system user/group first
RUN id -u nextjs >/dev/null 2>&1 || (groupadd --system --gid 1001 nodejs 2>/dev/null || true; useradd --system --uid 1001 -g nodejs nextjs 2>/dev/null || useradd --system --uid 1001 nextjs 2>/dev/null || true)

# Copy verified production build and necessary runtime assets
COPY --from=built /app ./

# Fast permission setup: only .next cache and local attachment fallback need write access at runtime, NEVER chown 200,000+ files in node_modules
RUN mkdir -p /app/.next/cache /app/.data/chat-attachments && chown -R nextjs:nodejs /app/.next/cache /app/.data 2>/dev/null || true
# Room for the pieces of the version before (scripts/deploy/keep-before.mjs, in start.sh). The folders only: the files of this version stay as they were built.
RUN mkdir -p /app/public/.well-known && find /app/.next/static /app/public/.well-known -type d -exec chown nextjs:nodejs {} +

# 29 Nov 2026: the ZKPassport verifier (Barretenberg, @aztec/bb.js) downloads its reference string to
# $HOME/.bb-crs. A --system user has no home folder, so every local check failed with "Permission denied
# [/home/nextjs]" and fell back to ZKPassport's own API. Give the user a home folder it can write to.
RUN mkdir -p /home/nextjs/.bb-crs && chown -R nextjs:nodejs /home/nextjs
ENV HOME=/home/nextjs

# Final integrity checks
RUN test -f /app/start.sh || (echo "FATAL: start.sh missing" && exit 1)
RUN chmod +x /app/start.sh

USER nextjs

EXPOSE 3000 8080

# Execute the System boot sequence
CMD ["sh", "/app/start.sh"]

